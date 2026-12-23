const { chromium } = require("playwright"),
  { MongoMemoryReplSet } = require("mongodb-memory-server-core"),
  m = require("mongoose"),
  express = require("express"),
  assert = require("node:assert/strict");
const { once } = require("node:events");
async function smoke() {
  const db = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  let browser, server, site;
  try {
    await require("../config/db")(db.getUri());
    const origin = "http://localhost:4178";
    server = require("../app")(
      require("crypto").randomBytes(32).toString("hex"),
      origin,
    ).listen(5000, "localhost");
    await once(server, "listening");
    const web = express(),
      dist = require("path").resolve(__dirname, "../../frontend/dist");
    web.use(express.static(dist));
    web.use((req, res) => res.sendFile(dist + "/index.html"));
    site = web.listen(4178, "localhost");
    await once(site, "listening");
    browser = await chromium.launch({
      channel: process.env.BROWSER_CHANNEL || "msedge",
    });
    const p = await browser.newPage();
    p.setDefaultTimeout(7000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.route("**/*", (route) =>
      ["http://localhost:4178", "http://localhost:5000"].includes(
        new URL(route.request().url()).origin,
      )
        ? route.continue()
        : route.abort(),
    );
    await p.goto(origin);
    const button = (name) => p.getByRole("button", { name, exact: true });
    const fits = async () =>
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    await fits();
    await p.setViewportSize({ width: 375, height: 812 });
    await fits();
    await button("Toggle theme").click();
    assert.equal(await p.locator("html").getAttribute("data-theme"), "dark");
    await p.getByText("Sign up").click();
    await p.locator("[autocomplete=username]").fill("browser_test");
    for (const name of ["password", "confirm"])
      await p.locator("[name=" + name + "]").fill("Browser sample 4321");
    await button("Create account").click();
    await button("New note").click();
    await p.getByPlaceholder("Untitled").fill("Field notebook");
    await p.locator(".tiptap").fill("A lakeside trail");
    await p.getByText("Saved", { exact: true }).waitFor();
    await fits();
    await button("Close").click();
    await p.reload();
    await p.getByText("Field notebook").click();
    assert.equal(await p.locator(".tiptap").innerText(), "A lakeside trail");
    await p.getByLabel("Visibility").selectOption("unlisted");
    await button("Create link").click();
    await button("Revoke").click();
    await button("Close").click();
    await button("Trash note").click();
    await button("Move to trash").click();
    await button("Trash").click();
    await button("Restore").click();
    await fits();
    assert.deepEqual(errors, []);
    console.log("Browser smoke passed");
  } finally {
    await browser?.close();
    server?.close();
    site?.close();
    await m.disconnect();
    await db.stop();
  }
}
smoke().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
