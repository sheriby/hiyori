// Run against the desktop server with Playwright installed.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

(async () => {
  const browser = await chromium.launch({ channel: "chrome", ignoreDefaultArgs: ["--hide-scrollbars"] });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.setDefaultTimeout(5000);
    await page.addInitScript(() => localStorage.setItem("hiyori-auto", "off"));
    await page.route("**/*.mp3*", r => r.abort());
    await page.goto(process.env.HIYORI_URL || "http://127.0.0.1:5286/");
    const visit = async (hash, selector) => {
      await page.evaluate(h => location.hash = h, hash);
      await page.waitForSelector(selector);
    };
    await visit("lessons", ".catalog .lesson-cover");
    const covers = page.locator(".catalog .lesson-cover");
    assert.equal(await covers.count(), 18);
    for (const width of [1440, 1024, 1280]) {
      await page.setViewportSize({width, height: 800});
      assert.ok(await covers.evaluateAll(items => items.every(cover => {
        const tile = cover.closest(".tile");
        const box = tile.getBoundingClientRect();
        const image = cover.getBoundingClientRect();
        const text = tile.querySelector("h3").getBoundingClientRect();
        return Math.abs(image.left - box.left - tile.clientLeft) < 1 &&
          Math.abs(image.top - box.top - tile.clientTop) < 1 &&
          Math.abs(image.height - tile.clientHeight) < 1 &&
          image.right + 12 <= text.left;
      })), "Flush lesson covers at " + width);
    }
    await visit("words", ".word-list");
    assert.equal(await page.locator(".word-list .level-tag").count(), 0);
    await page.click('[data-do="scope:all"]');
    await page.waitForSelector(".word-list .level-tag");
    await page.evaluate(() => db.stars = ["w0", "s0-1", "g0", "l0"]);
    await visit("saved", ".saved-filters");
    await page.click('.saved-filters button[value="s"]');
    assert.equal(await page.locator(".listrow:visible").count(), 1);
    await visit("lesson/0", ".scene-lines .speaker img");
    await page.waitForFunction(() => document.querySelector(".speaker img").naturalWidth > 0);
    await visit("listen/0", ".ear .lesson-cover");
    await page.click('[data-do="script"]');
    assert.ok(await page.innerText(".ear-line"));
    await page.click('[data-do="seek-next"]');
    assert.equal(await page.innerText(".ear-line"), "");
    await visit("quiz/daily", ".options");
    for (let i = 0; i < 5; i++) {
      const wrong = await page.evaluate(() => {
        const q = quiz.qs[quiz.idx];
        return q.opts.findIndex(o => o !== q.ans);
      });
      await page.click('[data-do="answer:' + wrong + '"]');
      await page.click('[data-do="next"]');
    }
    assert.equal(await page.locator(".session-result article").count(), 5);
    for (const [width, height] of [[1280, 720], [1440, 900]]) {
      await page.setViewportSize({ width, height });
      const actions = await page.locator(".session-result .actions").boundingBox();
      assert.ok(actions.y + actions.height <= height);
    }
    await visit("train/recall", ".drill-input");
    const total = await page.evaluate(() => drill.qs.length);
    for (let i = 0; i < total; i++) {
      await page.click('[data-do="drill-skip"]');
      await page.click('[data-do="drill-next"]');
    }
    assert.equal(await page.locator(".session-result article").count(), total);
    await page.click('[data-do="drill-retry"]');
    await page.waitForSelector(".drill-input");
    await visit("dictionary/天気", ".lex");
    for (const [width, height] of [[1280, 720], [1440, 900]]) {
      await page.setViewportSize({ width, height });
      assert.equal(await page.evaluate(() => document.documentElement.scrollHeight), height);
    }
    await require("./section-flow.cjs")(browser, false);
    assert.deepEqual(errors, []);
    console.log("Desktop catalog, favorites, reading, listening, quiz review and dictionary OK");
  } finally {
    await browser.close();
  }
})();
