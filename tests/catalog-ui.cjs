const assert = require("node:assert/strict");
const { chromium } = require("playwright");

async function expand() {
  const times = [];
  const more = () => document.querySelector('[data-do="more"]');
  const row = () => document.querySelector("#results .listrow, #results .tile");
  const initial = row();
  let retained;
  while (more() && times.length < 40) {
    more().scrollIntoView({ block: "center" });
    await new Promise(resolve => setTimeout(resolve, 90));
    if (!more()) break;
    const start = performance.now();
    more().click();
    void document.body.offsetHeight;
    times.push(Math.round(performance.now() - start));
    retained ??= initial === row();
  }
  await new Promise(resolve => setTimeout(resolve, 200));
  return { retained, nodes: document.querySelectorAll("*").length,
    rows: document.querySelectorAll("#results .listrow, #results .tile").length,
    times, last: document.querySelector("#results").innerText.trim().split("\n").at(-1) };
}

async function main() {
  const onlyDesktop = process.argv.includes("--desktop");
  const onlyMobile = process.argv.includes("--mobile");
  const modes = onlyDesktop ? [false] : onlyMobile ? [true] : [false, true];
  const browser = await chromium.launch({channel:"chrome"});
  try {
    for (const mobile of modes) {
      const page = await browser.newPage({viewport: mobile ? {width:390,height:844} : {width:1440,height:900}});
      const url = (mobile ? (process.env.MOBILE_URL || (onlyMobile ? process.env.HIYORI_URL : "")) : process.env.HIYORI_URL) || "http://127.0.0.1:" + (mobile ? 5299 : 5286) + "/";
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      await page.goto(url + "#words");
      await page.waitForSelector(".listrow");
      const stable = await page.evaluate(() => {
        const bar = document.querySelector(".library-bar .tabbar");
        selectStage(1);
        const same = bar && bar === document.querySelector(".library-bar .tabbar");
        selectStage(0);
        return same;
      });
      if (!process.env.BASELINE) assert.ok(stable, "keep the catalog tabbar when changing levels");
      const result = await page.evaluate(expand);
      console.log(mobile ? "mobile" : "desktop", JSON.stringify(result));
      if (process.env.BASELINE) continue;
      assert.ok(result.retained);
      assert.ok(result.rows < 150);
      assert.equal(await page.locator(".listrow").last().locator(".word").textContent(), await page.evaluate(() => WORDS[inStage("w",0).at(-1)][0]));
      await page.evaluate(() => { window.scrollTo(0,0); document.querySelector("#app").scrollTop = 0; });
      await page.waitForFunction(() => document.querySelector(".listrow .word")?.textContent === "会う");
      await page.evaluate(() => location.hash="grammar");
      await page.waitForSelector("#results .tile");
      assert.ok((await page.evaluate(expand)).retained);
      assert.deepEqual(errors, []);
    }
  } finally {
    await browser.close();
  }
}
if (require.main === module) main();
module.exports = expand;
