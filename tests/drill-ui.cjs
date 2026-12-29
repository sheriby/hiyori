const { chromium } = require("playwright");
const assert = require("node:assert/strict");

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const mobile = process.argv.includes("--mobile");
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 },
      isMobile: mobile, hasTouch: mobile,
    });
    page.setDefaultTimeout(3500);
    const url = process.env.HIYORI_URL || (mobile ? "http://127.0.0.1:5299/" : "http://127.0.0.1:5286/");
    await page.goto(url + "#train/order");
    const prompt = await page.waitForSelector(".drill h2");
    assert.match(await page.evaluate(() => HiyoriCore.renderDrill(
      {qs: [], idx: 0, score: 0, used: []},
      {header: "", btn: () => "", link: () => ""},
    )), /暂时没有到期训练/);
    const bank = page.locator(".tiles:not(.placed) button");
    const original = await bank.allTextContents();
    // Click the padding, outside the double-click dictionary target.
    const tap = { position: { x: 6, y: 6 } };
    await bank.nth(1).click(tap);
    await bank.first().click(tap);
    assert.ok(await prompt.evaluate(el => el.isConnected), "Moving a tile must preserve the prompt");
    assert.deepEqual(await page.locator(".placed button").allTextContents(), [original[1], original[0]]);
    await page.locator(".placed button").first().click(tap);
    await page.locator(".placed button").first().click(tap);
    assert.deepEqual(await bank.allTextContents(), original);
    await page.click('[data-do="drill-check"]');
    assert.equal(await page.locator(".drill-result").count(), 0);
    await page.evaluate(() => {
      const q = drill.qs[drill.idx];
      q.answer = q.tiles.join("");
    });
    for (const tile of original) await bank.first().click(tap);
    await page.click('[data-do="drill-check"]');
    assert.equal(await page.evaluate(() => drill.score), 1);
    await page.locator(".placed button").first().evaluate(el => el.click());
    assert.equal(await page.locator(".placed button").count(), original.length);
    await page.goto(url+"#train/lesson/23");
    await page.waitForFunction(()=>drill?.mode==="lesson",{},{timeout:1000});
    assert.equal(await page.evaluate(()=>drill.qs.at(-1).i),23);
    await page.goto(url+"#train/verb");
    await page.waitForSelector('[href="#flash/lesson/3"]');
    // N5 v4 grammar milestones: ます形(L04/i=3), て形(L14/i=13), ない形(L17/i=16), た形(L19/i=18)
    for (const [i, expected] of [
      [3, ["ます形"]],
      [12, ["ます形"]],
      [13, ["ます形", "て形"]],
      [16, ["ます形", "て形", "ない形"]],
      [18, ["ます形", "て形", "ない形", "た形"]],
    ]) {
      const forms=await page.evaluate(i=>{
        db.history[0]={i,step:0};
        return [...new Set(newDrill("verb").qs.map(q=>q.stem.split(" → ")[1]))];
      },i);
      assert.deepEqual(forms.sort(),expected.sort());
    }
    console.log("Drill tile order, stable prompt and grading OK");
  } finally {
    await browser.close();
  }
})();
