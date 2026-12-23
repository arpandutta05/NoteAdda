const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
async function run() {
  const browser = await chromium.launch({ channel: "msedge" });
  try {
    const p = await browser.newPage({
      viewport: { width: 1350, height: 920 },
      hasTouch: true,
    });
    p.setDefaultTimeout(9000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto("http://localhost:5173/device");
    const btn = (name) => p.getByRole("button", { name, exact: true });
    async function add(name, color) {
      await btn("New " + color + " note").click();
      await p.getByPlaceholder("Untitled").fill(name);
      await p.locator(".tiptap").fill("Notes on the board");
      if (color === "sky") {
        await p.getByText("Saved", { exact: true }).waitFor();
        await btn("Save").click();
      } else {
        await p.keyboard.press("Control+s");
      }
      await p.locator("dialog").waitFor({ state: "detached" });
      await p.getByText(name, { exact: true }).waitFor();
    }
    await add("Notebook", "sky");
    const paper = p.locator(".sticky.sky");
    const position = () =>
      paper.evaluate((el) => [el.offsetLeft, el.offsetTop]);
    const initial = await position();
    const box = await paper.boundingBox();
    await p.mouse.move(box.x + 80, box.y + 90);
    await p.mouse.down();
    await p.mouse.move(box.x + 420, box.y + 240, { steps: 12 });
    await p.mouse.up();
    const moved = await position();
    assert.ok(moved[0] > initial[0] + 300 && moved[1] > initial[1] + 120);
    assert.equal(await p.locator("dialog").count(), 0);
    await p.reload();
    await paper.waitFor();
    assert.deepEqual(await position(), moved);
    await btn("Move Notebook").tap();
    const board = await p.locator(".board").boundingBox();
    await p.touchscreen.tap(board.x + 180, board.y + 160);
    assert.ok((await position())[0] < 100);
    await add("Shopping", "rose");
    await btn("Tidy up").click();
    assert.equal(await p.locator(".sticky").count(), 2);
    await btn("List view").click();
    await p.locator(".stack").waitFor();
    await btn("Board view").click();
    await p.setViewportSize({ width: 375, height: 812 });
    await btn("Move Notebook").tap();
    await p.locator(".board").tap({ position: { x: 28, y: 170 } });
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await btn("Tidy up").click();
    await p.getByText("Notebook", { exact: true }).tap();
    await p.locator(".tiptap").waitFor();
    assert.deepEqual(errors, []);
    console.log(
      "Board desktop drag, persistence, touch placement, tidy, mobile layout and editor passed",
    );
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
