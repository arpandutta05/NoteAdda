const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
async function run() {
  const browser = await chromium.launch({ channel: "msedge" });
  try {
    const a = await browser.newPage({ viewport: { width: 375, height: 812 } }),
      b = await browser.newPage(),
      c = await browser.newPage();
    const errors = [];
    for (const p of [a, b, c]) {
      p.setDefaultTimeout(15000);
      p.on("pageerror", (e) => errors.push(e.message));
    }
    const url = process.argv[2] || "http://localhost:5173/transfer";
    if (!process.argv[2]) {
      let uploads = 0;
      a.on("request", (r) => {
        if (r.url().includes("/api/notes")) uploads++;
      });
      await a.goto("http://localhost:5173/");
      await a.getByText("Write without login").click();
      await a.getByText("New note", { exact: true }).click();
      await a.getByPlaceholder("Untitled").fill("Browser only");
      await a.locator(".tiptap").fill("Local test message");
      await a.locator(".tiptap").press("Enter");
      await a.locator(".tiptap").pressSequentially("Second paragraph");
      await a.getByRole("button", { name: "Share", exact: true }).click();
      await a
        .getByRole("dialog", { name: "Share note" })
        .getByRole("button", { name: "Close" })
        .click();
      await a.getByText("Saved", { exact: true }).waitFor();
      await a.reload();
      await a.getByText("Browser only", { exact: true }).waitFor();
      await a.getByRole("button", { name: "Share note" }).click();
      const href = await a.getByText("WhatsApp").getAttribute("href");
      assert.equal(
        new URL(href).searchParams.get("text"),
        "Browser only\n\nLocal test message\nSecond paragraph",
      );
      await a.getByText("Read-only link").click();
      const link = await a.getByLabel("Note link").inputValue();
      await b.goto(link);
      await b.getByText("Local test message").waitFor();
      assert.equal(await b.locator("[contenteditable=true]").count(), 0);
      assert.equal(uploads, 0);
      console.log("Device reload passed");
    }
    await a.goto(url);
    await b.goto(url);
    await c.goto(url);
    await a.getByText(/\d+ other active/).waitFor();
    await a.locator("textarea").fill("Transfer test");
    await a.getByText("Create room", { exact: true }).click();
    const code = await a.locator("code").innerText();
    assert.match(code, /^[A-Z0-9]{5}$/);
    for (const page of [b, c]) {
      await page.getByLabel("Room code").fill(code.toLowerCase());
      await page.getByText("Join room", { exact: true }).click();
      await page.getByText("Transfer test", { exact: true }).waitFor();
    }
    for (const [page, value] of [
      [a, "Arpan"],
      [b, "Maya"],
    ]) {
      await page.getByText("Set name", { exact: true }).click();
      await page.getByLabel("Display name").fill(value);
      await page.getByText("Save name").click();
      await c
        .locator(".memberList")
        .getByText(value, { exact: false })
        .waitFor();
    }
    await b.getByLabel("Message", { exact: true }).fill("Reply from guest");
    await b.getByText("Send", { exact: true }).click();
    await a.getByText("Reply from guest").waitFor();
    await c.locator("input[type=file]").setInputFiles({
      name: "return.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("back to sender"),
    });
    await c.getByText("Send", { exact: true }).click();
    for (const p of [a, b]) {
      const download = p.waitForEvent("download");
      await p.getByLabel("Download return.txt").click();
      assert.equal(
        require("node:fs").readFileSync(await (await download).path(), "utf8"),
        "back to sender",
      );
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
    await b.reload();
    await b.locator(".memberList").getByText(/Maya/).waitFor();
    await b.getByText("Edit name").click();
    await b.getByLabel("Display name").fill("Maya D");
    await b.getByText("Save name").click();
    await a
      .locator(".bubble")
      .getByText(/Maya D/)
      .waitFor();
    await b.getByText("Reply from guest").waitFor();
    await b.getByText("Leave room").click();
    await a.getByText("End room").click();
    await c.getByText("This room has closed.").waitFor();
    assert.deepEqual(errors, []);
    console.log("Transfer passed");
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
