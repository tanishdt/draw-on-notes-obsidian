const { chromium } = require("playwright");
const assert = require("assert");
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 940, height: 460 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("file://" + __dirname + "/index.html");
  await page.waitForTimeout(300);
  // Select across a bold word and add a comment.
  await page.evaluate(() => {
    const p = document.querySelectorAll("p")[0], r = document.createRange();
    r.setStart(p.firstChild, 8); r.setEnd(p.querySelector("strong").firstChild, 4);
    getSelection().removeAllRanges(); getSelection().addRange(r);
  });
  await page.waitForSelector(".im-popup");
  await page.click(".im-popup >> text=Comment");
  await page.waitForSelector("#panel textarea");
  await page.fill("#panel textarea", "key assumption");
  await page.click('#panel [aria-label="green"]');
  await page.waitForTimeout(500);
  const state = () => page.evaluate(() => window.plugin.data.notes["n.md"]);
  let n = await state();
  assert.equal(n.highlights[0].color, "green");
  assert.equal(n.highlights[0].comment, "key assumption");
  assert.equal(await page.evaluate(() => [...CSS.highlights.get("im-green")][0].toString()), "competition has many");
  assert.equal(await page.textContent(".im-quote"), "competition has many");
  // Draw two strokes.
  await page.evaluate(() => window.plugin.toggleDrawing());
  const drag = async (a, b) => { await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...b, { steps: 10 }); await page.mouse.up(); };
  await drag([40, 230], [250, 235]);
  await drag([300, 180], [420, 260]);
  assert.equal((await state()).strokes.length, 2);
  await page.screenshot({ path: __dirname + "/.shot.png" });
  // Content inserted above moves the ink with its block.
  const y = () => page.evaluate(() => document.querySelector(".im-ink path").getBBox().y);
  const before = await y();
  await page.evaluate(() => { const d = document.createElement("div"); d.style.height = "50px"; d.textContent = "new"; document.querySelector(".markdown-preview-sizer").prepend(d); });
  await page.waitForTimeout(400);
  assert.ok(Math.abs((await y()) - before - 50) < 1, "ink follows block");
  await page.keyboard.press("Control+z");
  assert.equal((await state()).strokes.length, 1);
  await page.keyboard.press("Control+y");
  assert.equal((await state()).strokes.length, 2);
  await page.click('.im-toolbar [aria-label="Eraser"]');
  await drag([150, 270], [152, 300]);
  assert.equal((await state()).strokes.length, 1, "eraser");
  await page.keyboard.press("Escape");
  assert.equal(await page.$(".im-toolbar"), null);
  assert.deepEqual(errors, []);
  console.log("browser test passed");
  await browser.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
