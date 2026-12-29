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

    // 1b. Section 1 Dialogue: Single-bunsetsu breakdown with authored chunk note
    await go("lesson/0/0", ".scene-lines .dialogline");
    await page.locator(".scene-lines .dialogline").first().click();
    await page.locator(".chunk-detail .chunk-note").first().waitFor({ state: "visible" });
    assert.ok((await page.locator(".chunk-flow .chunk").count()) >= 1);
    assert.ok((await page.locator(".chunk-detail .chunk-note").first().innerText()).trim().length >= 4);
    await click("clear-line");

    // 1c. Lesson 4 Dialogue: Verify cleaned vocabulary & authored breakdown
    await go("lesson/3/0", ".scene-lines .dialogline");
    const l4Text = await page.locator(".scene-lines").evaluate((el) => {
      const clone = el.cloneNode(true);
      clone.querySelectorAll("rt").forEach((rt) => rt.remove());
      return clone.textContent || "";
    });
    assert.match(l4Text, /朝の授業/);
    assert.doesNotMatch(l4Text, /ホームルーム|セーフ/);
    await page.locator(".scene-lines .dialogline").nth(2).click();
    await page.locator(".chunk-detail .chunk-note").first().waitFor({ state: "visible" });
    assert.ok((await page.locator(".chunk-detail .chunk-note").first().innerText()).trim().length >= 4);
    await click("clear-line");

    // 2. Section 5 Reading: Read -> 3 Questions -> Unlocked Translation & Breakdown
    await go("lesson/23/4", '[data-study-title="阅读课文"]');
    assert.ok((await page.locator("[data-reading-source]").count()) >= 1);
    if (mobile) {
      await click("sheet-next");
    } else {
      assert.equal(
        await page.locator('[data-do="sheet-next"]').count(),
        0,
        "UI-P1-04: desktop split reading hides redundant sheet-next before answering",
      );
    }
    const readingAnswers = await page.evaluate(() =>
      STORIES[23 * 6 + 4].tasks.map((t) => t.answer),
    );
    assert.equal(readingAnswers.length, 3, "Lesson 24 reading must have 3 tasks");
    for (const correct of readingAnswers) {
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
    await go("quiz/read/0", ".quiz-stem");
    assert.match(await page.locator(".progresslabel").innerText(), /词汇[\s\S]*01 \/ 15/);
    assert.equal(await page.locator(".quiz-sources").count(), 0);
    const examContracts = await page.evaluate(() => ({
      paper: N5_PAPERS[0]?.readingRange,
      review: N5_REVIEWS[0]?.readingRange,
      readOk: [6, 7, 8].every(
        (k) => N5_PAPERS[0].questions[k].kind === "阅读理解" && N5_PAPERS[0].questions[k].hasBlocks === true,
      ),
      audioOk: [9, 10, 11, 12].every(
        (k) => N5_PAPERS[0].questions[k].kind === "听力" && N5_PAPERS[0].questions[k].hasBlocks === false,
      ),
      oralOk: [13, 14].every((k) => N5_PAPERS[0].questions[k].oral === false),
    }));
    assert.deepEqual(examContracts.paper, [6, 8]);
    assert.deepEqual(examContracts.review, [0, 3]);
    assert.equal(examContracts.readOk, true);
    assert.equal(examContracts.audioOk, true);
    assert.equal(examContracts.oralOk, true);

    await go("quiz/read/23", ".quiz-stem");
    assert.match(await page.locator(".progresslabel").innerText(), /15/);

    await go("quiz/unit/2", ".quiz-sources");
    const sourceText = await page.locator(".quiz-sources").evaluate((el) => {
      const clone = el.cloneNode(true);
      clone.querySelectorAll("rt").forEach((rt) => rt.remove());
      return clone.textContent || "";
    });
    assert.match(sourceText, /日本語の教室/);
    assert.doesNotMatch(sourceText, /（うけつけ）/);
    assert.match(await page.locator(".progresslabel").innerText(), /阅读理解[\s\S]*01 \/ 12/);
    assert.equal(await page.locator(".oral-options").count(), 0);
    // Advance R1 Q01..Q04 (reading) to Q05 (listening) and confirm audio shown + NO reading sources attached
    for (let step = 0; step < 4; step++) {
      await page.locator(".option").first().click();
      await page.locator('[data-do="next-q"], button:has-text("下一题")').first().click();
    }
    assert.match(await page.locator(".progresslabel").innerText(), /听力[\s\S]*05 \/ 12/);
    assert.equal(await page.locator(".quiz-sources").count(), 0);
    assert.ok((await page.locator('[data-do^="audio:"]').count()) >= 1);

    await go("quiz/unit/21", ".quiz-stem");
    assert.match(await page.locator(".progresslabel").innerText(), /阅读理解[\s\S]*12/);
    console.log("N5 study v4", mobile ? "mobile" : "desktop", "OK");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
