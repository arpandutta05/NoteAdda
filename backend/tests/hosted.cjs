// Explicit live smoke test. Creates its own short-lived test account and room.
const { chromium } = require("playwright");
const { randomBytes } = require("node:crypto");
const assert = require("node:assert/strict");
async function run() {
  const origin = process.argv[2];
  if (!/^https:\/\/noteadda(-[a-z0-9-]+)?\.vercel\.app$/.test(origin))
    throw Error("Supply the NoteAdda deployment URL");
  const browser = await chromium.launch({ channel: "msedge" });
  const a = await browser.newPage(),
    b = await browser.newPage();
  const username = "qa_" + randomBytes(9).toString("hex"),
    password = randomBytes(20).toString("hex");
  const headers = { "X-Notepad": "1", Origin: origin };
  let registered = false,
    room;
  for (const page of [a, b]) {
    page.setDefaultTimeout(20000);
    page.on("pageerror", (e) => console.log("Browser error", e.name));
    page.on("response", (r) => {
      if (r.status() >= 400)
        console.log(
          "HTTP",
          r.status(),
          new URL(r.url()).pathname.split("/").slice(0, 4).join("/"),
        );
    });
  }
  const api = async (page, path, method = "GET", data, extra = {}) =>
    page.request.fetch(origin + "/api/" + path, {
      method,
      headers: { ...headers, ...extra },
      data,
    });
  try {
    const health = await api(a, "health");
    console.log("API", health.status(), health.headers()["content-type"]);
    assert.equal((await health.json()).ready, true);
    if (!process.env.TRANSFER_ONLY) {
      await a.goto(origin + "/register");
      await a.locator("[autocomplete=username]").fill(username);
      for (const name of ["password", "confirm"])
        await a.locator("[name=" + name + "]").fill(password);
      await a.getByRole("button", { name: "Create account" }).click();
      await a.waitForURL("**/notes");
      registered = true;
      console.log("Registration passed");
      assert.equal(
        (
          await api(b, "auth/register", "POST", {
            username: username.toUpperCase(),
            password,
          })
        ).status(),
        409,
      );
      await a.getByRole("button", { name: "New note", exact: true }).click();
      await a.getByPlaceholder("Untitled").fill("Test notebook");
      await a.locator(".tiptap").fill("Temporary check");
      await a.getByRole("button", { name: "Save", exact: true }).click();
      await a.getByText("Test notebook", { exact: true }).waitFor();
      const doc = (await (await api(a, "notes")).json()).items[0];
      assert.equal(doc.plainText, "Temporary check");
      assert.equal((await api(b, "notes/" + doc._id)).status(), 401);
      const shared = await (
        await api(a, "notes/" + doc._id + "/visibility", "PATCH", {
          visibility: "unlisted",
        })
      ).json();
      await b.goto(origin + "/s/" + shared.shareId);
      await b.getByText("Temporary check").waitFor();
      await api(a, "notes/" + doc._id + "/visibility", "PATCH", {
        visibility: "private",
      });
      assert.equal(
        (await api(b, "public/notes/" + shared.shareId)).status(),
        404,
      );
      assert.equal((await api(b, "public/notes")).status(), 200);
      console.log("Private notes, link revocation and Explore passed");
      assert.equal((await api(a, "auth/logout", "POST")).status(), 204);
      await a.goto(origin + "/login");
      await a.locator("[autocomplete=username]").fill(username);
      await a.locator("[name=current]").fill(password);
      await a.getByRole("button", { name: "Log in" }).click();
      await a.getByText("Test notebook", { exact: true }).waitFor();
      console.log("Login passed");
    }
    await a.goto(origin + "/transfer");
    await a.getByRole("button", { name: "Create room" }).click();
    const code = await a.locator("code").innerText();
    room = await a.evaluate(() =>
      JSON.parse(sessionStorage.getItem("notefolio:room:/transfer")),
    );
    await b.goto(origin + "/transfer");
    await b.getByLabel("Room code").fill(code);
    await b.getByRole("button", { name: "Join room" }).click();
    const box = b.getByLabel("Message", { exact: true });
    await box.fill("Group");
    await box.press("Shift+Enter");
    await box.pressSequentially("check");
    assert.equal(await box.inputValue(), "Group\ncheck");
    await box.press("Enter");
    await a.getByText("Group check", { exact: true }).waitFor();
    let interrupted = false;
    await a.route("**/api/transfers/upload", async (route) => {
      if (!interrupted && route.request().headers()["x-final"] === "1") {
        // Drop the first final chunk to simulate a network interruption.
        interrupted = true;
        return route.abort("failed");
      }
      return route.continue();
    });
    const bytes = Buffer.alloc(5 * 1024 * 1024, 43);
    await a.locator("input[type=file]").setInputFiles({
      name: "roundtrip.bin",
      mimeType: "application/octet-stream",
      buffer: bytes,
    });
    await a.getByText("Send", { exact: true }).click();
    const control = b.getByLabel("Download roundtrip.bin");
    await control.waitFor({ timeout: 60000 });
    await a.getByLabel("Message", { exact: true }).waitFor({ timeout: 60000 });
    assert.ok(interrupted);
    const [file] = await Promise.all([
      b.waitForEvent("download", { timeout: 60000 }),
      control.click(),
    ]);
    assert.ok(
      require("node:fs")
        .readFileSync(await file.path())
        .equals(bytes),
    );
    assert.equal(await control.count(), 1);
    console.log("Guest message and 5 MiB file round trip passed");
  } finally {
    try {
      if (room)
        console.log(
          "Test room cleanup",
          (
            await api(
              a,
              "transfers/cancel",
              "POST",
              {},
              { "X-Code": room.code, "X-Transfer": room.token },
            )
          ).status(),
        );
      if (registered) {
        let result = await api(a, "users/account", "DELETE", {
          confirm: username,
          current: password,
        });
        if (result.status() === 401) {
          await api(a, "auth/login", "POST", { username, password });
          result = await api(a, "users/account", "DELETE", {
            confirm: username,
            current: password,
          });
        }
        console.log("Test account cleanup", result.status());
      }
    } finally {
      await browser.close();
    }
  }
}
run().catch((e) => {
  console.error(
    e.name,
    e.message.slice(0, 180),
    e.stack
      .split("\n")
      .filter((l) => l.includes("hosted.cjs"))
      .slice(-1),
  );
  process.exitCode = 1;
});
