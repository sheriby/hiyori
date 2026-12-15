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

    // 1. Pre-unit Topic Overview & Interactive Study + Speed Drill
    await go("topics", ".topic-card");
    assert.equal(await page.locator(".topic-card").count(), 7);
    await go("topic/0", ".topic-sheet");
    assert.ok((await page.locator(".topic-clips .rule-example").count()) >= 1);
    await page.locator('[data-do="topic-page:4"]').click();
    // Scroll down in quiz and pick an option: must not jump scrollTop back to 0.
    await page.evaluate(() => {
      const b = document.querySelector(".topic-sheet .sheet-body");
      if (b) b.scrollTop = 180;
    });
    const beforeScroll = await page.evaluate(() => document.querySelector(".topic-sheet .sheet-body")?.scrollTop || 0);
    await page.locator('[data-do="topic-pick:2-1"]').click();
    const afterScroll = await page.evaluate(() => document.querySelector(".topic-sheet .sheet-body")?.scrollTop || 0);
    if (beforeScroll > 50) assert.ok(afterScroll >= beforeScroll - 20, `topic-pick jumped scroll from ${beforeScroll} to ${afterScroll}`);
    for (let q = 0; q < 6; q++) {
      await page.locator(`[data-do="topic-pick:${q}-1"]`).click();
    }
    await click("topic-submit");
    await page.locator(".reading-summary").waitFor();
    assert.ok(await page.evaluate(() => db.topics.includes("T01")));
    // Verify Topic 03 Page 1 exposes clear kinship legend & Desktop no-clips topic centers body.
    await go("topic/2", ".topic-table-legend");
    assert.match(await page.locator(".topic-table-legend").innerText(), /当面/);
    if (!mobile) {
      await go("topic/1", ".topic-sheet");
      await page.locator('[data-do="topic-page:2"]').click();
      const box = await page.locator(".topic-page-body").boundingBox();
      assert.ok(box && box.width >= 700, `Desktop no-clips topic body too narrow: ${box?.width}`);
    }

    // 2. Section 5 Reading: Read -> 3 Questions -> Unlocked Translation & Breakdown
    await go("lesson/23/4", '[data-study-title="阅读课文"]');
    assert.equal(await page.locator("[data-reading-source]").count(), 2);
    await click("sheet-next");
    for (const correct of [1, 3, 1]) {
      assert.equal(await page.locator(".sheet-choices button").count(), 4);
      await click("sheet-pick:" + correct);
      await click("sheet-next");
    }
    assert.equal(await page.locator(".sheet-right").count(), 3);
    assert.equal(await page.locator(".unlocked-translation").count(), 1);
    assert.ok((await page.locator(".reading-detail").count()) >= 3);

    // 3. Section 6 Speaking: Speak -> 3-Choice Discrimination -> Explanation & Collapsible Drill
    await go("lesson/22/5", '[data-study-title="口语接话"]');
    assert.equal(await page.locator(".turn-gap").count(), 0);
    assert.match(await page.locator(".turn-mission").innerText(), /尚未完成/);
    await click("sheet-next");
    assert.equal(await page.locator(".sheet-choices button").count(), 3);
    await click("sheet-speak:1");
    assert.match(await page.locator(".sheet-task").innerText(), /参考答法/);
    assert.equal(await page.locator(".speak-drill details").count(), 1);

    // 4. Grammar + Pre-topic backlink + Unit/Lesson Quizzes
    await go("point/26/0/0", ".rule-slider");
    assert.equal(await page.locator(".theme-backlink").count(), 1);
    await click("rule-page:1");
    assert.match(await page.locator(".rule-main").innerText(), /は/);
    await go("quiz/read/23", ".quiz-stem");
    assert.match(await page.locator(".progresslabel").innerText(), /20/);
    await go("quiz/unit/21", ".quiz-stem");
    assert.match(await page.locator(".progresslabel").innerText(), /16/);
    console.log("N5 study v3", mobile ? "mobile" : "desktop", "OK");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
