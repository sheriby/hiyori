// Cross-platform Playwright E2E suite for Wave 4 Flagship Engines (M1-M8):
//   M1: FSRS-6 4-grade rating pills (data-do="rate:1..4"), live interval preview, daily goal, 7d forecast bars, #flash/leech
//   M2: N4/N3/N2 cross-stage drills (#train/recall)
//   M3: Conjugation Dojo (WordGuideView -> #dojo, live romaji -> kana, wrong-answer rule breakdown)
//   M4: Shadowing Studio 2.0 (ShadowingBar shadow-toggle / loop-toggle / live speed / G & L keys)
//   M5: Kana Mastery Lab (#kana-lab 3 tabs + interactive quiz)
//   M6: Sentence Mining (lookup with context -> .mining-quote on WordCard + #saved search/filter -> #flash/custom)
//   M7 & M8: Non-blocking WelcomeSheet (empty context 1s skip -> hiyori-welcomed; 0 display for existing users) + SessionResult character closure
// Supports desktop (default) and --mobile.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

(async () => {
  const mobile = process.argv.includes("--mobile");
  const browser = await chromium.launch({ channel: "chrome" });
  const baseUrl =
    process.env.HIYORI_URL ||
    (mobile ? "http://127.0.0.1:5299/" : "http://127.0.0.1:5286/");

  const viewport = mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 };

  async function openCleanPage(initFn) {
    const context = await browser.newContext({
      viewport,
      isMobile: mobile,
      hasTouch: mobile,
      colorScheme: "dark",
    });
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    const pageErrors = [];
    const consoleErrors = [];
    const failedResponses = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("response", (res) => {
      if (res.status() >= 400 && !/\.mp3(\?|$)/.test(res.url())) {
        failedResponses.push(`${res.status()} ${res.url()}`);
      }
    });
    await page.addInitScript(() => {
      localStorage.setItem("hiyori-auto", "off");
      HTMLMediaElement.prototype.play = () => Promise.resolve();
    });
    if (initFn) await page.addInitScript(initFn);
    await page.route("**/*.mp3*", (route) =>
      route.fulfill({ status: 200, contentType: "audio/mpeg", body: Buffer.alloc(0) }),
    );
    return { context, page, pageErrors, consoleErrors, failedResponses };
  }

  try {
    // ── M8 Part A: Fresh empty context shows non-blocking WelcomeSheet; 1-click skip sets hiyori-welcomed ──
    {
      const { context, page, pageErrors, consoleErrors, failedResponses } = await openCleanPage();
      try {
        await page.goto(baseUrl + "#home");
        const welcome = page.locator(".welcome-card").first();
        await welcome.waitFor({ state: "visible" });
        // Must be non-modal (hero CTA behind/below remains present in DOM & clickable without backdrop dialog)
        assert.equal(await page.locator("dialog[open] .welcome-card").count(), 0, "WelcomeSheet must be non-modal inline card");

        const skipBtn = welcome
          .locator('button:has-text("跳过"), button[aria-label*="跳过"], button[aria-label*="关闭"]')
          .first();
        await skipBtn.click();
        await welcome.waitFor({ state: "detached" });
        assert.equal(
          await page.evaluate(() => localStorage.getItem("hiyori-welcomed")),
          "1",
          "Skipping WelcomeSheet must persist hiyori-welcomed=1",
        );

        await page.reload();
        await page.waitForSelector(".hero");
        assert.equal(await page.locator(".welcome-card").count(), 0, "WelcomeSheet must not reappear after skip");

        assert.deepEqual(pageErrors, [], `M8-A pageErrors: ${pageErrors.join("; ")}`);
        assert.deepEqual(consoleErrors, [], `M8-A consoleErrors: ${consoleErrors.join("; ")}`);
        assert.deepEqual(failedResponses, [], `M8-A failedResponses: ${failedResponses.join("; ")}`);
      } finally {
        await context.close();
      }
    }

    // ── M8 Part B: Existing user with progress NEVER sees WelcomeSheet (even without hiyori-welcomed) ──
    {
      const { context, page, pageErrors, consoleErrors, failedResponses } = await openCleanPage(() => {
        localStorage.removeItem("hiyori-welcomed");
      });
      try {
        await page.goto(baseUrl + "#home");
        await page.waitForSelector(".hero");
        await page.evaluate(() => {
          db.done = [0];
          save();
          localStorage.removeItem("hiyori-welcomed");
        });
        await page.reload();
        await page.waitForSelector(".hero");
        assert.equal(
          await page.locator(".welcome-card").count(),
          0,
          "Existing user with progress must NEVER see WelcomeSheet",
        );
        assert.deepEqual(pageErrors, [], `M8-B pageErrors: ${pageErrors.join("; ")}`);
        assert.deepEqual(consoleErrors, [], `M8-B consoleErrors: ${consoleErrors.join("; ")}`);
        assert.deepEqual(failedResponses, [], `M8-B failedResponses: ${failedResponses.join("; ")}`);
      } finally {
        await context.close();
      }
    }

    // ── Main Flagship Session: M1 + M2 + M3 + M4 + M5 + M6 + M7 ──
    const { context, page, pageErrors, consoleErrors, failedResponses } = await openCleanPage(() => {
      localStorage.setItem("hiyori-welcomed", "1");
    });

    try {
      await page.goto(baseUrl + "#home");
      await page.waitForSelector("#course");

      async function switchStage(stageIdx, label) {
        await page.evaluate(() => {
          if (location.hash !== "#home") location.hash = "home";
        });
        await page.waitForSelector(".hero", { state: "visible" });
        await page.waitForSelector("#course", { state: "visible" });
        await page.locator("#course").click();
        await page.waitForSelector("#stage-dialog[open]");
        await page.locator(`#stage-dialog [data-do="stage:${stageIdx}"]`).click();
        await page.waitForFunction(
          (want) => document.querySelector("#course")?.textContent?.includes(want),
          label,
        );
        await page.waitForFunction((s) => {
          if (typeof inStage !== "function") return false;
          const lessons = inStage("l", s);
          return lessons.length > 0 && (typeof episodes !== "function" || episodes(lessons[0]).length > 0);
        }, stageIdx);
        await page.waitForFunction(() => !document.querySelector("#stage-dialog[open]"));
      }

      // ── M1: FSRS-6 4-grade rating buttons + interval previews + keyboard P0-1 guard + daily goal + 7d forecast bars + #flash/leech ──
      await page.evaluate(() => {
        location.hash = "flash/course/0";
      });
      await page.waitForSelector(".word-card");

      if (!mobile) {
        // Security P0-1 regression #1: pressing ArrowLeft on an unflipped card must ONLY flip (never advance idx or prematurely grade)
        const beforeFlip = await page.evaluate(() => ({
          idx: flash.idx,
          flip: Boolean(flash.flip),
          reviewed: Object.keys(db.review || {}).length,
        }));
        assert.equal(beforeFlip.idx, 0);
        assert.equal(beforeFlip.flip, false);
        await page.keyboard.press("ArrowLeft");
        await page.locator('[data-do="rate:1"]').first().waitFor({ state: "visible" });
        const afterArrowLeft = await page.evaluate(() => ({
          idx: flash.idx,
          flip: Boolean(flash.flip),
          reviewed: Object.keys(db.review || {}).length,
        }));
        assert.equal(afterArrowLeft.idx, beforeFlip.idx, "ArrowLeft on unflipped card must not advance card index");
        assert.equal(afterArrowLeft.flip, true, "ArrowLeft on unflipped card must flip to reveal meaning");
        assert.equal(afterArrowLeft.reviewed, beforeFlip.reviewed, "ArrowLeft on unflipped card must not prematurely grade");
      } else {
        const flipBtn = page.locator('[data-do="reveal"], [data-do="flip"]').first();
        await flipBtn.click();
      }

      for (const r of [1, 2, 3, 4]) {
        const btn = page.locator(`[data-do="rate:${r}"]`).first();
        await btn.waitFor({ state: "visible" });
        const txt = (await btn.innerText()).trim();
        assert.match(txt, /(分|时|天|月|年)/, `rate:${r} button must display interval preview, got "${txt}"`);
      }

      // Exercise rating submission & Security P0-1 regression #2: ArrowRight on flipped card must grade ONCE (idx + 1, next card unflipped)
      if (!mobile) {
        const beforeArrowRight = await page.evaluate(() => ({
          idx: flash.idx,
          reviewed: Object.keys(db.review || {}).length,
        }));
        await page.keyboard.press("ArrowRight");
        await page.locator('[data-do="rate:1"]').first().waitFor({ state: "detached" });
        const afterArrowRight = await page.evaluate(() => ({
          idx: flash.idx,
          flip: Boolean(flash.flip),
          reviewed: Object.keys(db.review || {}).length,
        }));
        assert.equal(afterArrowRight.idx, beforeArrowRight.idx + 1, "ArrowRight on flipped card must advance index by exactly +1 (no double-grade skip)");
        assert.equal(afterArrowRight.flip, false, "Next card after ArrowRight rating must start unflipped");
        assert.equal(afterArrowRight.reviewed, beforeArrowRight.reviewed + 1, "ArrowRight must grade exactly 1 card");

        // Also verify Digit3 shortcut on flipped card
        await page.locator('[data-do="reveal"], [data-do="flip"]').first().click();
        await page.locator('[data-do="rate:3"]').first().waitFor({ state: "visible" });
        await page.keyboard.press("Digit3");
        await page.waitForFunction((want) => flash.idx === want, afterArrowRight.idx + 1);
      } else {
        await page.locator('[data-do="rate:3"]').first().click();
        await page.waitForFunction(() => Object.keys(db.review || {}).length >= 1);
      }

      // Daily goal selector on flashcard view (if rendered inline or in flash/due)
      await page.evaluate(() => {
        const now = Date.now();
        const DAY = 86400000;
        // Seed upcoming reviews across next 7 days + 1 high-lapse leech card
        db.review[0] = {
          level: 1,
          due: now - 60000,
          card: {
            due: new Date(now - 60000).toISOString(),
            last_review: new Date(now - DAY).toISOString(),
            stability: 1.2,
            difficulty: 7.8,
            elapsed_days: 1,
            scheduled_days: 1,
            reps: 9,
            lapses: 8,
            state: 2,
          },
        };
        db.review[1] = { level: 2, due: now + DAY };
        db.review[2] = { level: 2, due: now + 2 * DAY };
        db.review[3] = { level: 3, due: now + 4 * DAY };
        save();
        location.hash = "flash/due";
      });
      await page.waitForSelector(".word-card");
      const goalBtn30 = page.locator('[data-do="daily-goal:30"], button:has-text("30")').first();
      if ((await goalBtn30.count()) > 0 && (await goalBtn30.isVisible())) {
        await goalBtn30.click();
        await page.waitForFunction(() => localStorage.getItem("hiyori-daily-goal") === "30");
      }

      // HomeView 7-day forecast micro-bars + #flash/leech reachability
      await page.evaluate(() => {
        location.hash = "home";
      });
      const forecastBars = page.locator(".forecast-bars");
      await forecastBars.waitFor({ state: "visible" });
      assert.ok(
        (await forecastBars.locator("> *, .forecast-bar, .bar").count()) >= 7,
        "HomeView .forecast-bars must render 7 daily forecast bars",
      );

      await page.evaluate(() => {
        location.hash = "flash/leech";
      });
      await page.waitForSelector(".word-card");

      // ── M2: N4 / N3 / N2 cross-stage #train/recall drills ──
      for (const [stageIdx, label] of [
        [1, "N4"],
        [2, "N3"],
        [3, "N2"],
      ]) {
        await switchStage(stageIdx, label);
        await page.evaluate(() => {
          location.hash = "train/recall";
        });
        await page.waitForSelector(".drill .drill-input");
        const headerText = await page.evaluate(() => document.querySelector("#app")?.innerText || "");
        assert.ok(
          !headerText.includes("仅支持 N5") && (headerText.includes(label) || await page.locator(".drill-input").isVisible()),
          `${label} #train/recall must run natively for ${label}`,
        );
        if (stageIdx === 1) {
          // Verify actual answer submission & grading on N4 recall drill
          const expectedAns = await page.evaluate(() => drill?.qs?.[drill.idx]?.answer || "");
          assert.ok(expectedAns.length > 0, "N4 recall drill must generate a non-empty question");
          await page.locator(".drill-input").fill(expectedAns);
          await page.locator('[data-do="drill-check"]').click();
          await page.waitForSelector('.drill-result[data-correct="true"]');
        }
      }

      // ── M3: Conjugation Dojo (WordGuideView -> #dojo, romaji -> kana, wrong-answer explanation) ──
      await switchStage(0, "N5");
      await page.evaluate(() => {
        location.hash = "guide";
      });
      const dojoLink = page.locator('a[href^="#dojo"]').first();
      await dojoLink.waitFor({ state: "visible" });
      await dojoLink.click();
      await page.waitForSelector(".dojo-stage");

      // Enter active session if config panel is shown
      const startDojoBtn = page.locator('.dojo-stage button.primary:has-text("开始"), .dojo-stage [data-do="dojo-start"]').first();
      if ((await startDojoBtn.count()) > 0 && (await startDojoBtn.isVisible())) {
        await startDojoBtn.click();
      }
      const dojoInput = page.locator(".dojo-stage input").first();
      await dojoInput.waitFor({ state: "visible" });
      await dojoInput.click();
      await dojoInput.type("kaette", { delay: 15 });
      const typedVal = await dojoInput.inputValue();
      assert.match(typedVal, /[ぁ-ん]/, `Dojo input must live-convert romaji to hiragana, got "${typedVal}"`);

      // Submit guaranteed wrong answer to verify rule explanation renders cleanly
      await dojoInput.fill("ぜったいまちがい");
      const dojoSubmit = page.locator('.dojo-stage button[type="submit"], .dojo-stage button.primary').first();
      await dojoSubmit.click();
      await page.waitForFunction(() => {
        const el = document.querySelector(".dojo-stage");
        return el && (el.querySelector(".feedback, .drill-result, [data-correct='false']") !== null || /参考答案|规律|变形|正确/.test(el.innerText));
      });
      assert.equal(
        await page.evaluate(() => document.scrollingElement.scrollWidth > document.scrollingElement.clientWidth + 1),
        false,
        "DojoView must not overflow horizontally",
      );

      // ── M4: ShadowingBar (shadow-toggle / loop-toggle / speed pill / G & L keys) ──
      await page.evaluate(() => {
        location.hash = "listen/0/0";
      });
      const shadowBar = page.locator(".shadow-bar").first();
      await shadowBar.waitFor({ state: "visible" });
      const shadowToggle = shadowBar.locator('[data-shortcut="shadow-toggle"]').first();
      const loopToggle = shadowBar.locator('[data-shortcut="loop-toggle"]').first();
      await shadowToggle.waitFor({ state: "visible" });
      await loopToggle.waitFor({ state: "visible" });

      await shadowToggle.click();
      assert.equal(await shadowToggle.getAttribute("aria-pressed"), "true", "shadow-toggle must activate");
      await loopToggle.click();
      assert.equal(await loopToggle.getAttribute("aria-pressed"), "true", "loop-toggle must activate");

      if (!mobile) {
        await page.keyboard.press("KeyG");
        assert.equal(await shadowToggle.getAttribute("aria-pressed"), "false", "KeyG must toggle shadow off");
        await page.keyboard.press("KeyL");
        assert.equal(await loopToggle.getAttribute("aria-pressed"), "false", "KeyL must toggle loop off");
      }

      // Also verify ShadowingBar mounts on StoryReader (#lesson/0/0) with zero horizontal overflow
      await page.evaluate(() => {
        location.hash = "lesson/0/0";
      });
      await page.locator(".shadow-bar").first().waitFor({ state: "visible" });
      assert.equal(
        await page.evaluate(() => document.scrollingElement.scrollWidth > document.scrollingElement.clientWidth + 1),
        false,
        "StoryReader with ShadowingBar must not overflow horizontally",
      );

      // ── M5: Kana Mastery Lab (#kana -> #kana-lab 3 tabs + quiz interaction) ──
      await page.evaluate(() => {
        location.hash = "kana";
      });
      const kanaLabLink = page.locator('a[href="#kana-lab"]').first();
      await kanaLabLink.waitFor({ state: "visible" });
      await kanaLabLink.click();
      const kanaLabEl = page.locator(".kana-lab").first();
      await kanaLabEl.waitFor({ state: "visible" });

      const labTabs = kanaLabEl.locator('[role="tab"]');
      const labTabCount = await labTabs.count();
      assert.ok(labTabCount >= 4, `KanaLabView must have 4 segmented tabs (incl. 音调诊所), got ${labTabCount}`);
      for (let ti = 0; ti < labTabCount; ti++) {
        await labTabs.nth(ti).click();
        assert.equal(await labTabs.nth(ti).getAttribute("aria-selected"), "true");
      }
      // Exercise a quiz option in the last tab (平↔片互认测) + P1-1B desktop Digit1 keyboard answering guard
      const labOpt = kanaLabEl.locator(".quiz-opt, .option, .choice, [data-kana-opt]").first();
      await labOpt.waitFor({ state: "visible" });
      if (!mobile) {
        await page.keyboard.press("Digit1");
      } else {
        await labOpt.click();
      }
      await page.waitForFunction(() => {
        const el = document.querySelector(".kana-lab");
        if (!el) return false;
        const firstOpt = el.querySelector(".quiz-opt");
        return Boolean(
          firstOpt?.disabled ||
            firstOpt?.classList?.contains("correct") ||
            firstOpt?.classList?.contains("wrong") ||
            el.querySelector(".quiz-feedback, .feedback, [data-correct]"),
        );
      });
      assert.equal(
        await page.evaluate(() => document.scrollingElement.scrollWidth > document.scrollingElement.clientWidth + 1),
        false,
        "KanaLabView must not overflow horizontally",
      );

      // ── M6: Sentence Mining -> .mining-quote on WordCard + #saved search/filter -> #flash/custom ──
      await page.evaluate(() => {
        db.stars = [...new Set([...(db.stars || []), "w0", "w1"])];
        db.lexicon = db.lexicon || { history: [] };
        db.lexicon.contexts = db.lexicon.contexts || {};
        db.lexicon.contexts["w0"] = {
          jp: "{図書館|としょかん}の前で{友達|ともだち}に{会|あ}います。",
          zh: "在图书馆门前见朋友。",
          clip: "s0-2",
          source: "N5 第 1 课",
        };
        save();
        location.hash = "saved";
      });
      await page.waitForSelector(".saved-tools, .mining-quote");
      const savedQuote = page.locator(".mining-quote").first();
      await savedQuote.waitFor({ state: "visible" });
      assert.match(await savedQuote.innerText(), /図書館/, "SavedView must render mined sentence quote");

      // Search & filter in SavedView
      const savedSearch = page.locator('.saved-tools input[type="search"], .saved-tools input, .catalog-search input').first();
      if ((await savedSearch.count()) > 0 && (await savedSearch.isVisible())) {
        await savedSearch.fill("図書館");
        await page.waitForFunction(() => document.querySelector("#app")?.innerText?.includes("図書館"));
        await savedSearch.fill("");
      }

      // One-click review of filtered words -> #flash/custom -> WordCard displays .mining-quote on flip
      const customReviewBtn = page.locator('a[href="#flash/custom"], button:has-text("复习")').first();
      await customReviewBtn.waitFor({ state: "visible" });
      await customReviewBtn.click();
      await page.waitForSelector(".word-card");
      const customFlip = page.locator('[data-do="reveal"], [data-do="flip"]').first();
      if ((await customFlip.count()) > 0 && (await customFlip.isVisible())) {
        await customFlip.click();
      }
      await page.locator(".word-card .mining-quote").first().waitFor({ state: "visible" });

      // ── M7: SessionResult Hoshikawa character gentle closure note ──
      await page.evaluate(() => {
        location.hash = "quiz/word";
      });
      await page.waitForSelector(".options");
      await page.evaluate(() => {
        // Shorten active quiz to 1 question so answering + next immediately reaches SessionResult
        quiz.qs = quiz.qs.slice(0, 1);
        quiz.idx = 0;
        quiz.answers = [];
        render(false);
      });
      const ansIdx = await page.evaluate(() => quiz.qs[0].opts.indexOf(quiz.qs[0].ans));
      await page.locator(`[data-do="answer:${ansIdx}"]`).click();
      const nextBtn = page.locator('[data-do="next"]');
      await nextBtn.waitFor({ state: "visible" });
      await nextBtn.click();
      await page.waitForSelector(".session-summary, .session-result");
      const closureAvatar = page.locator('.session-summary img[src*="avatar-"], .session-result img[src*="avatar-"]').first();
      await closureAvatar.waitFor({ state: "visible" });

      assert.deepEqual(pageErrors, [], `Main session pageErrors: ${pageErrors.join("; ")}`);
      assert.deepEqual(consoleErrors, [], `Main session consoleErrors: ${consoleErrors.join("; ")}`);
      assert.deepEqual(failedResponses, [], `Main session failedResponses: ${failedResponses.join("; ")}`);

      // ── Wave 8A-1: Offline dictionary live romaji preview + mattemasu -> 待つ + 10-form conjugation table ──
      await page.evaluate(() => {
        location.hash = "home";
      });
      if (mobile) {
        await page.waitForFunction(() => typeof window.offlineLookup === "function");
      }
      await page.locator(".dict-link").first().waitFor({ state: "visible" });
      await page.locator(".dict-link").first().click();
      await page.locator("#lex-dialog[open]").waitFor({ state: "visible" });
      const lexInput = page.locator("#lex-dialog input").first();
      await lexInput.waitFor({ state: "visible" });
      await lexInput.fill("mattemasu");

      const romajiHint = page.locator("#lex-dialog .lex-romaji-hint").first();
      await romajiHint.waitFor({ state: "visible" });
      assert.match(await romajiHint.innerText(), /まってます/, "Dictionary romaji preview must show まってます");

      const firstLexRow = page.locator("#lex-dialog .lex-row[data-id]").first();
      await firstLexRow.waitFor({ state: "visible" });
      assert.match(await firstLexRow.innerText(), /待つ/, "mattemasu top dictionary hit must be 待つ");
      if (mobile) {
        await firstLexRow.click();
      }
      const conjDetails = page.locator("#lex-dialog details.lex-conj").first();
      await conjDetails.waitFor({ state: "visible" });
      await conjDetails.locator("summary").click();
      await page.waitForFunction(() => document.querySelector("#lex-dialog details.lex-conj")?.open === true);
      const conjRowCount = await conjDetails.locator(".lex-conj-row").count();
      assert.equal(conjRowCount, 10, `Expected 10 verb conjugation rows for 待つ, got ${conjRowCount}`);
      const conjText = await conjDetails.innerText();
      assert.match(conjText, /待って/, "Conjugation table must include 待って");
      assert.match(conjText, /待たない/, "Conjugation table must include 待たない");
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => !document.querySelector("#lex-dialog")?.open);

      // ── Wave 8A-2: VocabBook (#vocab) live search -> dictionary modal + pack quiz (#quiz/pack/:id) ──
      await page.evaluate(() => {
        location.hash = "vocab";
      });
      const vbSearch = page.locator(".vb-search-input").first();
      await vbSearch.waitFor({ state: "visible" });
      await vbSearch.fill("天気");
      const vbHit = page.locator(".vb-search-row").first();
      await vbHit.waitFor({ state: "visible" });
      await vbHit.click();
      await page.locator("#lex-dialog[open]").waitFor({ state: "visible" });
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => !document.querySelector("#lex-dialog")?.open);

      const vbClear = page.locator(".vb-search-clear").first();
      if ((await vbClear.count()) > 0 && (await vbClear.isVisible())) {
        await vbClear.click();
      } else {
        await vbSearch.fill("");
      }
      const packQuizBtn = page.locator(".vb-pack-quiz").first();
      await packQuizBtn.waitFor({ state: "visible" });
      await packQuizBtn.click();
      await page.waitForFunction(() => /^#quiz\/pack\//.test(location.hash));
      await page.locator('.options [data-do^="answer:"]').first().waitFor({ state: "visible" });
      assert.equal(
        await page.locator('.options [data-do^="answer:"]').count(),
        4,
        "#quiz/pack/:id must render a valid 4-option multiple-choice question",
      );

      // ── Wave 8A-3: Grammar point mastery toggle (#point/0) + reload persistence + #grammar chapter progress ──
      await page.evaluate(() => {
        location.hash = "point/0";
      });
      const masteryBtn = page.locator("button.gp-mastery-btn").first();
      await masteryBtn.waitFor({ state: "visible" });
      if ((await masteryBtn.getAttribute("aria-pressed")) !== "true") {
        await masteryBtn.click();
      }
      await page.locator(".gp-mastery-pill.is-mastered").first().waitFor({ state: "visible" });
      await page.reload();
      if (mobile) {
        await page.waitForFunction(() => typeof window.offlineLookup === "function");
      }
      await page.locator(".gp-mastery-pill.is-mastered").first().waitFor({ state: "visible" });

      await page.evaluate(() => {
        location.hash = "grammar";
      });
      // G0 belongs to Chapter 2 (ch2-particles, 12 items); verify Chapter 2 progress updates to 1 / 12 & width > 0%.
      const ch2Sec = page.locator('.grammar-ch-sec', { has: page.locator('a[href="#point/0"]') }).first();
      await ch2Sec.waitFor({ state: "visible" });
      const chMetaText = (await ch2Sec.locator(".ch-progress-meta").innerText()).trim();
      assert.equal(
        chMetaText,
        "已掌握 1 / 12 条",
        `Expected Chapter 2 (containing G0) progress to be "已掌握 1 / 12 条", got: "${chMetaText}"`,
      );
      const chFillWidth = await ch2Sec.locator(".ch-progress-fill").evaluate((el) => el.style.width);
      assert.ok(
        parseFloat(chFillWidth) > 0,
        `Expected Chapter 2 .ch-progress-fill width > 0%, got "${chFillWidth}"`,
      );

      // ── Wave 8A-4: ShadowingBar gap multiplier persistence (hiyori-shadow-gap) across reload ──
      await page.evaluate(() => {
        location.hash = "listen/0";
      });
      const w8ShadowToggle = page.locator('[data-shortcut="shadow-toggle"]').first();
      await w8ShadowToggle.waitFor({ state: "visible" });
      if ((await w8ShadowToggle.getAttribute("aria-pressed")) !== "true") {
        await w8ShadowToggle.click();
      }
      const gap15Btn = page.locator('.shadow-seg-btn[data-gap-mult="1.5"]').first();
      await gap15Btn.waitFor({ state: "visible" });
      await gap15Btn.click();
      assert.equal(await gap15Btn.getAttribute("aria-pressed"), "true");
      assert.equal(
        await page.evaluate(() => localStorage.getItem("hiyori-shadow-gap")),
        "1.5",
        "hiyori-shadow-gap must persist 1.5",
      );
      await page.reload();
      if (mobile) {
        await page.waitForFunction(() => typeof window.offlineLookup === "function");
      }
      await page.locator('[data-shortcut="shadow-toggle"]').first().waitFor({ state: "visible" });
      assert.equal(
        await page.evaluate(() => localStorage.getItem("hiyori-shadow-gap")),
        "1.5",
        "hiyori-shadow-gap must survive page reload",
      );
      if ((await page.locator('[data-shortcut="shadow-toggle"]').first().getAttribute("aria-pressed")) !== "true") {
        await page.locator('[data-shortcut="shadow-toggle"]').first().click();
      }
      await page.locator('.shadow-seg-btn[data-gap-mult="1.5"]').first().waitFor({ state: "visible" });
      assert.equal(
        await page.locator('.shadow-seg-btn[data-gap-mult="1.5"]').first().getAttribute("aria-pressed"),
        "true",
        "Reloaded ShadowingBar must restore 1.5× gap multiplier",
      );

      // ── Wave 8A-5: DojoView mastery persistence (hiyori-dojo-stats) + .dojo-weak-preset one-tap start ──
      await page.evaluate(() => {
        localStorage.removeItem("hiyori-dojo-stats");
        location.hash = "dojo/verbs";
      });
      const w8DojoInput = page.locator(".dojo-stage input").first();
      await w8DojoInput.waitFor({ state: "visible" });
      await w8DojoInput.fill("たべて");
      await page.locator('[data-do="dojo-check"]').first().click();
      await page.locator(".dojo-stage .drill-result").first().waitFor({ state: "visible" });
      const savedDojoRaw = await page.evaluate(() => localStorage.getItem("hiyori-dojo-stats"));
      assert.ok(savedDojoRaw && Object.keys(JSON.parse(savedDojoRaw)).length >= 1, "Dojo answer must persist hiyori-dojo-stats");

      await page.reload();
      if (mobile) {
        await page.waitForFunction(() => typeof window.offlineLookup === "function");
      }
      await page.locator(".dojo-stage").first().waitFor({ state: "visible" });
      const reloadedDojoRaw = await page.evaluate(() => localStorage.getItem("hiyori-dojo-stats"));
      assert.equal(reloadedDojoRaw, savedDojoRaw, "hiyori-dojo-stats must persist across reload");

      // Inject weak-form stats and verify .dojo-weak-preset appears on #dojo setup after cold reload and starts active drill
      await page.evaluate(() => {
        localStorage.setItem(
          "hiyori-dojo-stats",
          JSON.stringify({ te: { ok: 1, total: 5 }, nai: { ok: 0, total: 4 } }),
        );
        location.hash = "dojo";
      });
      await page.waitForFunction(() => location.hash === "#dojo");
      await page.reload();
      if (mobile) {
        await page.waitForFunction(() => typeof window.offlineLookup === "function");
      }
      const weakPresetBtn = page.locator(".dojo-weak-preset").first();
      await weakPresetBtn.waitFor({ state: "visible" });
      assert.match(await weakPresetBtn.innerText(), /专攻薄弱变形/, ".dojo-weak-preset label mismatch");
      await weakPresetBtn.click();
      await page.locator(".dojo-stage .dojo-card").first().waitFor({ state: "visible" });
      await page.locator(".dojo-stage input").first().waitFor({ state: "visible" });

      // ── Wave 11B-4: DojoView desktop-only .dojo-kbd-hint + mistake completion -> [data-dojo-retry-mistakes] ──
      if (!mobile) {
        await page.locator(".dojo-kbd-hint").first().waitFor({ state: "visible" });
      } else {
        assert.equal(await page.locator(".dojo-kbd-hint").count(), 0, "Mobile DojoView must hide .dojo-kbd-hint");
      }
      // Complete active Dojo session with intentional skips/mistakes to reach result & verify [data-dojo-retry-mistakes]
      for (let step = 0; step < 12; step++) {
        if ((await page.locator("[data-dojo-retry-mistakes]").count()) > 0) break;
        const skipBtn = page.locator('.dojo-stage button.btn:has-text("不会")').first();
        if ((await skipBtn.count()) > 0 && (await skipBtn.isVisible())) {
          await skipBtn.click();
        }
        const nextBtn = page.locator('[data-do="dojo-next"]').first();
        await nextBtn.waitFor({ state: "visible" });
        await nextBtn.click();
      }
      const retryMistakesBtn = page.locator("[data-dojo-retry-mistakes]").first();
      await retryMistakesBtn.waitFor({ state: "visible" });
      await retryMistakesBtn.click();
      await page.locator(".dojo-stage .dojo-card").first().waitFor({ state: "visible" });
      await page.locator(".dojo-stage input").first().waitFor({ state: "visible" });

      // ── Wave 10A-1 + 11B-3: Pitch Accent Clinic (#kana-lab/pitch -> 4 classes + 7 pairs -> 10-question real-voice quiz + hiyori-kana-lab-stats persistence) ──
      await page.evaluate(() => {
        localStorage.removeItem("hiyori-kana-lab-stats");
        location.hash = "kana-lab/pitch";
      });
      const pitchClinic = page.locator(".pitch-clinic").first();
      await pitchClinic.waitFor({ state: "visible" });
      assert.equal(
        await pitchClinic.locator(".pitch-class-card").count(),
        4,
        "PitchClinicTab must render 4 pitch-class cards",
      );
      assert.equal(
        await pitchClinic.locator(".pitch-pair-card").count(),
        7,
        "PitchClinicTab must render 7 homophone pair cards",
      );
      const pitchQuizCta = pitchClinic.locator(".pitch-quiz-cta").first();
      await pitchQuizCta.waitFor({ state: "visible" });
      await pitchQuizCta.click();
      const pitchOpt = page.locator(".kana-lab .quiz-opt").first();
      await pitchOpt.waitFor({ state: "visible" });
      assert.ok((await page.locator(".kana-lab .quiz-opt").count()) >= 2, "Pitch quiz must render >=2 options");
      await pitchOpt.click();
      await page.waitForFunction(() => {
        const el = document.querySelector(".kana-lab");
        const firstOpt = el?.querySelector(".quiz-opt");
        return Boolean(
          firstOpt?.disabled ||
            firstOpt?.classList?.contains("correct") ||
            firstOpt?.classList?.contains("wrong") ||
            el?.querySelector(".quiz-feedback, .feedback, [data-correct]"),
        );
      });
      const kanaStatsRaw = await page.evaluate(() => localStorage.getItem("hiyori-kana-lab-stats"));
      assert.ok(kanaStatsRaw, "KanaLab quiz answer must persist hiyori-kana-lab-stats");
      const kanaStatsParsed = JSON.parse(kanaStatsRaw);
      assert.ok(
        Object.values(kanaStatsParsed).reduce((acc, s) => acc + (s?.total || 0), 0) >= 1,
        `Expected >= 1 total recorded attempt in hiyori-kana-lab-stats, got ${kanaStatsRaw}`,
      );
      await page.reload();
      if (mobile) {
        await page.waitForFunction(() => typeof window.offlineLookup === "function");
      }
      await page.locator(".kana-lab").first().waitFor({ state: "visible" });
      assert.equal(
        await page.evaluate(() => localStorage.getItem("hiyori-kana-lab-stats")),
        kanaStatsRaw,
        "hiyori-kana-lab-stats must persist across reload",
      );

      // ── Wave 10A-2: Kanji reading cards (新幹線 -> 3 .lex-kanji-card + .lex-kanji-okuri + 含此字词 → 新) ──
      await page.evaluate(() => {
        location.hash = "home";
      });
      await page.locator(".dict-link").first().waitFor({ state: "visible" });
      await page.locator(".dict-link").first().click();
      await page.locator("#lex-dialog[open]").waitFor({ state: "visible" });
      const kanjiLexInput = page.locator("#lex-dialog input").first();
      await kanjiLexInput.waitFor({ state: "visible" });
      await kanjiLexInput.fill("新幹線");
      const shinkansenRow = page.locator('#lex-dialog .lex-row[data-id]:has-text("新幹線")').first();
      await shinkansenRow.waitFor({ state: "visible" });
      if (mobile) {
        await shinkansenRow.click();
      }
      await page.locator("#lex-dialog .lex-kanji-card").first().waitFor({ state: "visible" });
      assert.equal(
        await page.locator("#lex-dialog .lex-kanji-card").count(),
        3,
        "新幹線 must render 3 .lex-kanji-card items (新/幹/線)",
      );
      assert.ok(
        (await page.locator("#lex-dialog .lex-kanji-okuri").count()) >= 1,
        "新幹線 kanji cards must highlight okurigana via .lex-kanji-okuri",
      );
      const kanjiSearchBtns = page.locator("#lex-dialog button.lex-kanji-search");
      assert.equal(await kanjiSearchBtns.count(), 3, "Expected 3 button.lex-kanji-search buttons");
      await kanjiSearchBtns.first().click();
      await page.waitForFunction(() => document.querySelector("#lex-dialog input")?.value === "新");
      await page.waitForFunction(() => {
        const texts = [...document.querySelectorAll("#lex-dialog .lex-row[data-id]")].map((el) => el.textContent || "");
        return texts.some((t) => t.includes("新聞")) && texts.some((t) => t.includes("新しい"));
      });
      if (mobile) {
        const backBtn = page.locator('#lex-dialog [data-lex="results"]').first();
        if ((await backBtn.count()) > 0 && (await backBtn.isVisible())) {
          await backBtn.click();
        }
        await page.locator('#lex-dialog .lex-row[data-id]:has-text("新聞")').first().waitFor({ state: "visible" });
      }
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => !document.querySelector("#lex-dialog")?.open);

      // ── Wave 10A-3: HomeView daily goal ring (.goal-ring-wrap / svg.goal-ring -> .goal-ring-done green ring + checkmark) ──
      await page.locator(".goal-ring-wrap").first().waitFor({ state: "visible" });
      await page.locator("svg.goal-ring").first().waitFor({ state: "visible" });
      await page.evaluate(() => {
        const d = new Date();
        const pad2 = (n) => String(n).padStart(2, "0");
        const todayStr = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
        localStorage.setItem(
          "hiyori-review-done",
          JSON.stringify({ date: todayStr, stages: { "0": 60 }, count: 60 }),
        );
      });
      await page.reload();
      if (mobile) {
        await page.waitForFunction(() => typeof window.offlineLookup === "function");
      }
      await page.locator(".goal-ring-wrap.goal-ring-done").first().waitFor({ state: "visible" });
      await page.locator("svg.goal-ring.goal-ring-done").first().waitFor({ state: "visible" });
      assert.equal(
        await page.locator("svg.goal-ring.goal-ring-done path").count(),
        1,
        "Completed daily goal ring must display checkmark <path>",
      );

      // ── Wave 10A-4 + 11B-3: PracticeView cockpit hub (#practice -> #kana-lab row + mastery badge, saved corpus row, Dojo weak badge) ──
      await page.evaluate(() => {
        localStorage.setItem(
          "hiyori-dojo-stats",
          JSON.stringify({ te: { ok: 1, total: 5 }, nai: { ok: 0, total: 4 } }),
        );
        location.hash = "practice";
      });
      await page.locator('a.cockpit-row[href="#kana-lab"]').first().waitFor({ state: "visible" });
      const kanaBadge = page.locator('a.cockpit-row[href="#kana-lab"] .practice-tool-badge').first();
      await kanaBadge.waitFor({ state: "visible" });
      assert.match(
        await kanaBadge.innerText(),
        /已练\s+[1-9]\d*\s*题\s*·\s*\d+%/,
        "PracticeView KanaLab row must display mastery badge from hiyori-kana-lab-stats",
      );
      await page.locator('a.cockpit-row:has-text("语料库收藏复习")').first().waitFor({ state: "visible" });
      const dojoWarnBadge = page.locator('a[href="#dojo"] .cockpit-badge.is-warn').first();
      await dojoWarnBadge.waitFor({ state: "visible" });
      assert.match(await dojoWarnBadge.innerText(), /\d+\s*项薄弱/, "PracticeView Dojo row must display weak count badge");

      // ── Wave 11B-1: WordGuideView (#guide/verbs) .wg-search live filter, empty state & clear recovery ──
      await page.evaluate(() => {
        location.hash = "guide/verbs";
      });
      const wgInput = page.locator(".wg-search input").first();
      await wgInput.waitFor({ state: "visible" });
      await page.locator(".guide-row").first().waitFor({ state: "visible" });
      const wgInitialCount = await page.locator(".guide-row").count();
      assert.ok(wgInitialCount >= 5, `Expected >= 5 rows in WordGuideView, got ${wgInitialCount}`);
      await wgInput.fill("食べる");
      await page.locator(".wg-search-count").first().waitFor({ state: "visible" });
      const wgHitCount = await page.locator(".guide-row").count();
      assert.ok(wgHitCount >= 1 && wgHitCount < wgInitialCount, `Expected filtered WordGuide rows (1..${wgInitialCount - 1}), got ${wgHitCount}`);
      await wgInput.fill("zzz不存在词999");
      const wgEmpty = page.locator(".guide-empty").first();
      await wgEmpty.waitFor({ state: "visible" });
      await wgEmpty.locator("button").click();
      assert.equal(await wgInput.inputValue(), "", "Clearing empty WordGuide search must reset input");
      await page.locator(".guide-row").first().waitFor({ state: "visible" });
      assert.equal(await page.locator(".guide-row").count(), wgInitialCount, "Clearing WordGuide search must restore full row list");

      // ── Wave 11B-2: SavedView (#saved) .saved-export-bar Markdown copy & TSV export buttons ──
      await page.evaluate(() => {
        db.stars = [...new Set([...(db.stars || []), "w0", "w1"])];
        save();
        location.hash = "saved";
      });
      const exportBar = page.locator(".saved-export-bar").first();
      await exportBar.waitFor({ state: "visible" });
      const mdBtn = exportBar.locator('[data-export="md"]').first();
      const tsvBtn = exportBar.locator('[data-export="tsv"]').first();
      await mdBtn.waitFor({ state: "visible" });
      await tsvBtn.waitFor({ state: "visible" });
      await mdBtn.click();
      await tsvBtn.click();

      // ── Wave 12B-1 + 13B: 5 major reference pages romaji instant search (#words, #grammar, #vocab, #guide/adjectives, #saved) ──
      // 1) #words: taberu -> 食べる
      await page.evaluate(() => {
        location.hash = "words";
      });
      const wordsSearch = page.locator(".catalog-search input").first();
      await wordsSearch.waitFor({ state: "visible" });
      await wordsSearch.fill("taberu");
      await page.locator('#results .listrow:has-text("食べる")').first().waitFor({ state: "visible" });
      await wordsSearch.fill("");

      // 2) #grammar: temoii -> てもいい
      await page.evaluate(() => {
        location.hash = "grammar";
      });
      const grammarSearch = page.locator(".catalog-search input").first();
      await grammarSearch.waitFor({ state: "visible" });
      await grammarSearch.fill("temoii");
      await page.locator('#results .tile:has-text("てもいい")').first().waitFor({ state: "visible" });
      await grammarSearch.fill("");

      // 3) #vocab: taberu -> 食べる
      await page.evaluate(() => {
        location.hash = "vocab";
      });
      const vocabRomajiInput = page.locator(".vb-search-input").first();
      await vocabRomajiInput.waitFor({ state: "visible" });
      await vocabRomajiInput.fill("taberu");
      await page.locator('.vb-search-row:has-text("食べる")').first().waitFor({ state: "visible" });
      await vocabRomajiInput.fill("");

      // 4) #guide/adjectives: shizuka -> 静か
      await page.evaluate(() => {
        location.hash = "guide/adjectives";
      });
      const adjGuideSearch = page.locator(".wg-search input").first();
      await adjGuideSearch.waitFor({ state: "visible" });
      await adjGuideSearch.fill("shizuka");
      await page.locator('.guide-pair-row:has-text("静か"), .guide-row:has-text("静か")').first().waitFor({ state: "visible" });
      await adjGuideSearch.fill("");

      // 5) #saved (Wave 13B): taberu -> 食べる + count badge + clear recovery
      await page.evaluate(() => {
        const taberuIdx = Array.isArray(WORDS) ? WORDS.findIndex((w) => w && w[0] === "食べる") : 368;
        const taberuKey = "w" + (taberuIdx >= 0 ? taberuIdx : 368);
        db.stars = [...new Set([...(db.stars || []), "w0", "w1", taberuKey])];
        save();
        location.hash = "saved";
      });
      const savedRomajiInput = page.locator(".saved-search input").first();
      await savedRomajiInput.waitFor({ state: "visible" });
      await page.locator(".saved-row").first().waitFor({ state: "visible" });
      const savedInitialCount = await page.locator(".saved-row").count();
      assert.ok(savedInitialCount >= 3, `Expected >= 3 saved rows before romaji filter, got ${savedInitialCount}`);
      await savedRomajiInput.fill("taberu");
      await page.locator('.saved-row:has-text("食べる")').first().waitFor({ state: "visible" });
      const savedCountBadge = page.locator(".saved-search .catalog-search-count").first();
      await savedCountBadge.waitFor({ state: "visible" });
      assert.match(await savedCountBadge.innerText(), /[1-9]\d*\s*项/, "SavedView romaji search count badge mismatch");
      const savedFilteredCount = await page.locator(".saved-row").count();
      assert.ok(
        savedFilteredCount >= 1 && savedFilteredCount < savedInitialCount,
        `Expected SavedView romaji filter to narrow rows (1..${savedInitialCount - 1}), got ${savedFilteredCount}`,
      );
      await page.locator('.saved-search button[aria-label="清空搜索"]').first().click();
      assert.equal(await savedRomajiInput.inputValue(), "", "Clearing SavedView search must reset input");
      assert.equal(
        await page.locator(".saved-row").count(),
        savedInitialCount,
        "Clearing SavedView search must restore full saved row list",
      );

      // ── Wave 12B-2: Clickable HomeView daily goal ring (a.goal-ring-link -> #flash / #flash/due, >=40px target) ──
      await page.evaluate(() => {
        location.hash = "home";
      });
      const goalRingLink = page.locator("a.goal-ring-link").first();
      await goalRingLink.waitFor({ state: "visible" });
      const goalRingHref = await goalRingLink.getAttribute("href");
      assert.match(
        String(goalRingHref || ""),
        /^#flash(?:\/due)?$/,
        `a.goal-ring-link href must target #flash or #flash/due, got "${goalRingHref}"`,
      );
      const goalRingBox = await goalRingLink.boundingBox();
      assert.ok(
        goalRingBox && goalRingBox.width >= 40 && goalRingBox.height >= 40,
        `a.goal-ring-link hit target must be >= 40x40px, got ${JSON.stringify(goalRingBox)}`,
      );
      await goalRingLink.click();
      await page.waitForFunction(() => /^#flash(?:\/due)?$/.test(location.hash));
      await page.locator('.narrow[data-vue-managed="1"]').first().waitFor({ state: "visible" });

      // ── Wave 8A-6: Multi-device zero horizontal overflow sweep (iPad 768x1024 & 1024x768 / Mobile 320x568) ──
      const responsiveViewports = mobile
        ? [{ label: "320x568", width: 320, height: 568 }]
        : [
            { label: "768x1024", width: 768, height: 1024 },
            { label: "1024x768", width: 1024, height: 768 },
          ];
      const overflowRoutes = [
        ["home", "#course"],
        ["vocab", ".vb-view"],
        ["dojo", ".dojo-stage"],
        ["kana-lab", ".kana-lab"],
      ];
      for (const vp of responsiveViewports) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        for (const [route, readySel] of overflowRoutes) {
          await page.evaluate((r) => {
            location.hash = r;
          }, route);
          await page.locator(readySel).first().waitFor({ state: "visible" });
          await page.waitForTimeout(60);
          const metrics = await page.evaluate(() => ({
            sw: document.scrollingElement.scrollWidth,
            cw: document.scrollingElement.clientWidth,
          }));
          assert.ok(
            metrics.sw <= metrics.cw + 1,
            `Horizontal overflow on ${mobile ? "mobile" : "desktop"} ${vp.label} #${route}: scrollWidth=${metrics.sw} > clientWidth=${metrics.cw}`,
          );
        }
      }

      assert.deepEqual(pageErrors, [], `Wave 8 session pageErrors: ${pageErrors.join("; ")}`);
      assert.deepEqual(consoleErrors, [], `Wave 8 session consoleErrors: ${consoleErrors.join("; ")}`);
      assert.deepEqual(failedResponses, [], `Wave 8 session failedResponses: ${failedResponses.join("; ")}`);

      console.log(
        `Flagship Wave 4+8+10+11+12+13 E2E OK (${mobile ? "mobile" : "desktop"}): M1-M8, Lexicon Romaji+10-form Conj+KanjiCards, VocabBook Search+PackQuiz, Grammar Mastery+Progress, ShadowGap, DojoStats+WeakPreset+RetryMistakes, PitchClinic+KanaStats, GoalRingLink, PracticeCockpit, WordGuideSearch, SavedExport, 5-Page RomajiSearch & ${responsiveViewports.map((v) => v.label).join("/")} 0-overflow`,
      );
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
})();
