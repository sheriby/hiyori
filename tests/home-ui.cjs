// Run against a local Hiyori server with Playwright installed.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    channel: "chrome",
    ignoreDefaultArgs: ["--hide-scrollbars"],
    args: ["--disable-features=OverlayScrollbar"],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 720 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(4000);
    await page.addInitScript(() => localStorage.setItem("hiyori-auto", "off"));
    await page.route("**/*.mp3*", (r) => r.abort());
    await page.goto(
      (process.env.HIYORI_URL || "http://127.0.0.1:5286/") + "#home",
    );
    await page.waitForSelector(".dashboard");
    assert.equal(
      await page.locator(".chain,.unitgroup,main .stages,.home-weak").count(),
      0,
    );
    let baseline;
    for (const [width, height] of [
      [1478, 950],
      [1478, 1080],
      [1440, 800],
      [1280, 720],
    ]) {
      await page.setViewportSize({ width, height });
      const { rows, overflow } = await page.evaluate(() => ({
        rows: [".home-main", ".home-stats"].map(
          (selector) => document.querySelector(selector).offsetHeight,
        ),
        overflow: document.documentElement.scrollHeight - innerHeight,
      }));
      if (width === 1478) {
        baseline ??= rows;
        assert.deepEqual(
          rows,
          baseline,
          "Cards should not stretch on tall screens",
        );
      }
      assert.equal(overflow, 0);
    }
    assert.equal(await page.locator(".heatmap i").count(), 112);
    assert.equal(
      await page.innerText(".home-activity dl div:last-child dd"),
      "—",
    );
    await page.evaluate(() => {
      db.history[0] = { i: 0, step: 0 };
      db.groups[0] = { passed: [0, 1, 2], active: 3, sessions: {} };
      db.review[0] = { level: 3, due: 1 };
      db.grammarReview[1] = { level: 1, due: 1 };
      db.skills.hear[0] = { level: 1, due: 1 };
      db.mistakes["word-0"] = mkQ("word", 0);
      delete db.weak;
      save();
    });
    await page.reload();
    await page.waitForSelector(".home-weak");
    for (const hash of [
      "flash/due",
      "quiz/revisit",
      "train/due",
      "quiz/wrong",
      "quiz/daily",
    ])
      assert.equal(
        await page.locator('.home-task[href="#' + hash + '"]').count(),
        1,
      );
    assert.match(await page.innerText(".hero .primary"), /继续第 4 节/);
    assert.equal(await page.innerText(".stage-row:first-of-type b"), "1");
    assert.ok(
      await page
        .locator(".home-stats")
        .evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight),
    );
    await page.click(".hero .primary");
    await page.waitForSelector(".word-card");
    assert.equal(await page.evaluate(() => nextGroup(0)), 3);
    await page.click(".brand");
    await page.click(".weak-link");
    await page.waitForSelector(".option");
    assert.ok(page.url().endsWith("#quiz/word/0"));
    await page.click(".brand");
    await page.click("#course");
    await page.click('#stage-dialog [data-do="stage:1"]');
    await page.waitForSelector('.home-progress:has-text("N4")');
    assert.equal(await page.locator(".home-weak").count(), 0);
    assert.equal(
      await page.locator('.home-task[href="#flash/due"]').count(),
      1,
    );
    await page.click(".home-progress .section-link");
    await page.waitForSelector(".lessonmap");
    assert.equal(await page.locator(".unitgroup").count(), 6);
    // Force a classic scrollbar so short and long pages exercise the same header.
    await page.addStyleTag({ content: "html::-webkit-scrollbar {width:16px}" });
    const positions = () =>
      page
        .locator(".brand,.navlink,.dict-link,#course,#voice-button")
        .evaluateAll((nodes) =>
          nodes.map((el) => el.getBoundingClientRect().x),
        );
    for (const height of [840, 520]) {
      await page.setViewportSize({ width: 1300, height });
      const expected = await positions();
      for (const name of ["home", "lessons", "practice", "saved", "home"]) {
        await page.click('#nav a[href="#' + name + '"]');
        await page.waitForSelector('#nav a.active[href="#' + name + '"]');
        assert.deepEqual(await positions(), expected, name);
      }
      await page.click(".hero .primary");
      await page.waitForSelector(".flowhead");
      assert.deepEqual(await positions(), expected, "lesson");
    }
    assert.deepEqual(await page.locator("#nav a").allTextContents(), [
      "首页",
      "课程",
      "练习",
      "收藏",
    ]);
    await page.click('#nav a[href="#lessons"]');
    await page.waitForSelector("#query");
    assert.equal(await page.locator("main .titleline").count(), 0);
    await page.fill("#query", "zzzzzz");
    assert.equal(await page.innerText(".library-tools .count"), "0 课");
    await page.fill("#query", "");
    await page.click('[data-do="scope:N5"]');
    assert.equal(await page.locator(".lessonmap .route-item").count(), 18);
    await page.click('#nav a[href="#practice"]');
    await page.waitForSelector(".daily-drill");
    assert.equal(await page.locator(".drill-grid a").count(), 6);
    await page.click('#nav a[href="#saved"]');
    await page.waitForSelector(".saved-tools");
    assert.equal(await page.locator(".saved-tools .count").count(), 0);
    assert.deepEqual(errors, []);
    console.log("Home, resume, reviews, weak topics and course map OK");
  } finally {
    await browser.close();
  }
})();
