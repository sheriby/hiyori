const { chromium } = require("playwright");
const assert = require("node:assert/strict");

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const mobile = process.argv.includes("--mobile");
    const page = await browser.newPage({
      viewport: mobile ? { width: 360, height: 740 } : { width: 1280, height: 720 },
      isMobile: mobile,
      hasTouch: mobile,
    });
    const errors = [];
    page.on("pageerror", (e) => {
      errors.push(e.message);
      console.error(e.stack.slice(0, 350));
    });
    page.setDefaultTimeout(2500);
    const base = process.env.HIYORI_URL || (mobile ? "http://127.0.0.1:5299/" : "http://127.0.0.1:5286/");
    await page.route("**/*.mp3*", (r) => r.fulfill({ status: 204 }));
    const go = async (hash, sel) => {
      await page.goto(base + "#" + hash);
      await page.locator(sel).first().waitFor({ state: "attached" });
      assert.deepEqual(errors, []);
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        hash,
      );
    };
    const click = (action) => page.locator('[data-do="' + action + '"]').first().click();

    // 1. Pre-unit Topic Overview & Lightweight Reference Sheets (v4)
    await go("topics", ".topic-card");
    assert.equal(await page.locator(".topic-card").count(), 7);
    await go("topic/0", ".topic-sheet");
    assert.ok((await page.locator(".topic-page-body").count()) >= 1);
    if (!mobile) {
      const box = await page.locator(".topic-page-body").boundingBox();
      assert.ok(box && box.width >= 500, `Desktop topic body too narrow: ${box?.width}`);
    }
    await go("topic/2", ".topic-sheet");
    assert.ok((await page.locator(".topic-page-body").innerText()).length > 20);

    // 2. Section 5 Reading: Read -> 3 Questions -> Unlocked Translation & Breakdown
    await go("lesson/23/4", '[data-study-title="阅读课文"]');
    assert.ok((await page.locator("[data-reading-source]").count()) >= 1);
    await click("sheet-next");
    for (const correct of [1, 0, 1]) {
      assert.ok((await page.locator(".sheet-choices button").count()) >= 3);
      await click("sheet-pick:" + correct);
      await click("sheet-next");
    }
    assert.equal(await page.locator(".sheet-right").count(), 3);
    assert.equal(await page.locator(".unlocked-translation").count(), 1);
    assert.ok((await page.locator(".reading-detail").count()) >= 1);

    // 3. Section 6 Speaking: Speak -> 3-Choice Discrimination -> Explanation & Collapsible Drill
    await go("lesson/22/5", '[data-study-title="口语接话"]');
    assert.equal(await page.locator(".turn-gap").count(), 0);
    assert.match(await page.locator(".turn-mission").innerText(), /事实与任务/);
    await click("sheet-next");
    assert.equal(await page.locator(".sheet-choices button").count(), 3);
    await click("sheet-speak:1");
    assert.match(await page.locator(".sheet-task").innerText(), /参考答法/);
    assert.equal(await page.locator(".speak-drill details").count(), 1);

    // 4. Grammar + Lesson Exam (15Q) + Unit Review
    await go("point/0/0/0", ".rule-slider");
    await click("rule-page:1");
    assert.match(await page.locator(".rule-main").innerText(), /は/);
    await go("quiz/read/23", ".quiz-stem");
    assert.match(await page.locator(".progresslabel").innerText(), /15/);
    await go("quiz/unit/21", ".quiz-stem");
    assert.match(await page.locator(".progresslabel").innerText(), /\d+/);
    console.log("N5 study v4", mobile ? "mobile" : "desktop", "OK");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
