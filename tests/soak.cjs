// Long-session soak & memory/DOM/listener leak stress test (Wave 5 W5-09).
// Runs 40+ high-intensity continuous operations (4-stage switches, 10x dictionary searches,
// 10x FSRS 4-grade ratings, #dojo & #kana-lab, 10x modal open/Esc cycles) using Chrome CDP
// Performance.enable + Performance.getMetrics, asserting 0 errors and bounded resource growth.
// Default: desktop (http://127.0.0.1:5286/). Pass --mobile for mobile dist/ (http://127.0.0.1:5299/).
// Preserves `module.exports = cycle` for tests/android-soak.cjs compatibility.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

// Exported browser-serializable soak step retained for tests/android-soak.cjs
async function cycle(i) {
  for (const target of ["words", "lesson/0", "listen/0", "train/recall", "dictionary", "home"]) {
    await new Promise((resolve) => {
      window.addEventListener("hashchange", () => requestAnimationFrame(() => resolve()), { once: true });
      location.hash = target;
    });
    if (target === "train/recall") {
      const input = document.querySelector(".drill-input");
      if (input) {
        input.value = "ねこ";
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }
    if (target === "dictionary") {
      const q = ["電車", "学校", "天気", "猫", "先生"][i % 5];
      const result = await window.soakLookup(q);
      if (!result.items.length) throw Error(q);
    }
    await new Promise((resolve) => setTimeout(resolve, 90));
  }
}

module.exports = cycle;

if (require.main === module) {
  (async () => {
    const mobile = process.argv.includes("--mobile");
    const baseUrl =
      process.env.HIYORI_URL ||
      (mobile ? "http://127.0.0.1:5299/" : "http://127.0.0.1:5286/");
    const started = Date.now();
    const browser = await chromium.launch({ channel: "chrome" });

    try {
      const context = await browser.newContext({
        viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 },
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
        localStorage.setItem("hiyori-welcomed", "1");
        HTMLMediaElement.prototype.play = () => Promise.resolve();
      });
      await page.route("**/*.mp3*", (route) =>
        route.fulfill({ status: 200, contentType: "audio/mpeg", body: Buffer.alloc(0) }),
      );

      const cdp = await context.newCDPSession(page);
      await cdp.send("Performance.enable");

      async function sampleMetrics(label) {
        await cdp.send("HeapProfiler.collectGarbage");
        await page.waitForTimeout(40);
        const { metrics } = await cdp.send("Performance.getMetrics");
        const map = Object.fromEntries(metrics.map((m) => [m.name, m.value]));
        const snap = {
          label,
          JSEventListeners: Math.round(map.JSEventListeners || 0),
          Nodes: Math.round(map.Nodes || 0),
          JSHeapUsedSize: Math.round(map.JSHeapUsedSize || 0),
          heapMiB: Number(((map.JSHeapUsedSize || 0) / 1048576).toFixed(2)),
        };
        console.log("SOAK_METRIC", JSON.stringify(snap));
        return snap;
      }

      async function switchStage(stageIdx, label) {
        await page.evaluate(() => {
          if (location.hash !== "#home") location.hash = "home";
        });
        if (mobile) {
          await page.locator(".profile-menu").waitFor({ state: "visible" });
          await page.locator(".profile-menu").click();
          await page.locator("dialog.phone-sheet[open]").waitFor({ state: "visible" });
          await page.locator('dialog.phone-sheet[open] button:has-text("学习阶段")').click();
        } else {
          await page.locator("#course").waitFor({ state: "visible" });
          await page.locator("#course").click();
        }
        await page.locator("#stage-dialog[open]").waitFor({ state: "visible" });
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
      }

      await page.goto(baseUrl + "#home");
      if (mobile) {
        await page.waitForFunction(() => typeof window.offlineLookup === "function");
      }
      await page.locator(mobile ? ".profile-menu" : "#course").waitFor({ state: "visible" });
      await sampleMetrics("cold");

      // ── Warmup: load all 4 lazy level packs, dictionary engine, dojo & kana-lab chunks once ──
      for (const [s, lv] of [
        [1, "N4"],
        [2, "N3"],
        [3, "N2"],
        [0, "N5"],
      ]) {
        await switchStage(s, lv);
      }
      await page.locator(".dict-link").click();
      await page.locator("#lex-dialog[open]").waitFor({ state: "visible" });
      const warmSearch = page.locator("#lex-dialog input").first();
      await warmSearch.waitFor({ state: "visible" });
      await warmSearch.fill("天気");
      await page.locator("#lex-dialog .lex-row[data-id]").first().waitFor({ state: "visible" });
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => !document.querySelector("#lex-dialog")?.open);

      for (const route of ["dojo/verbs", "kana-lab", "flash/course/0", "home"]) {
        await page.evaluate((r) => {
          location.hash = r;
        }, route);
        await page.waitForTimeout(80);
      }
      await page.locator(mobile ? ".profile-menu" : "#course").waitFor({ state: "visible" });
      const baseline = await sampleMetrics("baseline");

      let totalOps = 0;

      // ── Phase 1 (8 ops): Four-stage rotation + lesson / grammar / compareTables navigation ──
      const stageCycle = [
        [1, "N4"],
        [2, "N3"],
        [3, "N2"],
        [0, "N5"],
        [1, "N4"],
        [2, "N3"],
        [3, "N2"],
        [0, "N5"],
      ];
      for (const [s, lv] of stageCycle) {
        await switchStage(s, lv);
        const firstLesson = await page.evaluate((stage) => inStage("l", stage)[0], s);
        await page.evaluate((lid) => {
          location.hash = stepUrl(lid, 2);
        }, firstLesson);
        await page.locator(".lesson-sheet").first().waitFor({ state: "visible" });
        if (s > 0) {
          await page.evaluate(() => {
            const d = document.querySelector("details.cmp-block");
            if (d) d.open = true;
          });
        }
        totalOps++;
      }

      // ── Phase 2 (10 ops): 10 consecutive dictionary searches & modal open/close ──
      // Retains "約束" (N4 word) as a permanent regression sentinel for the 4,109-word courseStore PLAN P0.
      const queries = ["天気", "学校", "電車", "食べる", "図書館", "友達", "先生", "時間", "新聞", "約束"];
      await page.evaluate(() => {
        location.hash = "home";
      });
      await page.locator(".dict-link").waitFor({ state: "visible" });
      for (const q of queries) {
        await page.locator(".dict-link").click();
        await page.locator("#lex-dialog[open]").waitFor({ state: "visible" });
        const input = page.locator("#lex-dialog input").first();
        await input.waitFor({ state: "visible" });
        await input.fill(q);
        const firstRow = page.locator("#lex-dialog .lex-row[data-id]").first();
        await firstRow.waitFor({ state: "visible" });
        if (q === "約束") {
          // Exercise detail rendering on BOTH desktop (auto-opened) and mobile (tap row) to guard courseLocation crash.
          if (mobile) await firstRow.click();
          await page.locator("#lex-dialog .lex-detail h2").first().waitFor({ state: "visible" });
        }
        await page.keyboard.press("Escape");
        await page.waitForFunction(() => !document.querySelector("#lex-dialog")?.open);
        totalOps++;
      }

      // ── Phase 3 (10 ops): 10 consecutive flashcard flips & FSRS 4-grade ratings ──
      await page.evaluate(() => {
        location.hash = "flash/course/0";
      });
      await page.locator(".word-card").first().waitFor({ state: "visible" });
      for (let i = 0; i < 10; i++) {
        const flip = page.locator('[data-do="reveal"], [data-do="flip"]').first();
        if ((await flip.count()) > 0 && (await flip.isVisible())) {
          await flip.click();
        }
        const rating = (i % 4) + 1;
        const rateBtn = page.locator(`[data-do="rate:${rating}"]`).first();
        await rateBtn.waitFor({ state: "visible" });
        await rateBtn.click();
        await page.waitForTimeout(30);
        totalOps++;
      }

      // ── Phase 4 (4 ops): #dojo & #kana-lab interactive cycles ──
      for (let r = 0; r < 2; r++) {
        await page.evaluate(() => {
          location.hash = "dojo/verbs";
        });
        await page.locator(".dojo-stage").first().waitFor({ state: "visible" });
        const startBtn = page.locator('.dojo-stage button.primary:has-text("开始")').first();
        if ((await startBtn.count()) > 0 && (await startBtn.isVisible())) {
          await startBtn.click();
        }
        const dojoInput = page.locator(".dojo-stage input").first();
        await dojoInput.waitFor({ state: "visible" });
        await dojoInput.fill("たべて");
        totalOps++;

        await page.evaluate(() => {
          location.hash = "kana-lab";
        });
        await page.locator(".kana-lab").first().waitFor({ state: "visible" });
        const tabs = page.locator('.kana-lab [role="tab"]');
        const tabCount = await tabs.count();
        for (let ti = 0; ti < tabCount; ti++) {
          await tabs.nth(ti).click();
        }
        const opt = page.locator(".kana-lab .quiz-opt").first();
        if ((await opt.count()) > 0 && (await opt.isVisible())) {
          await opt.click();
        }
        totalOps++;
      }

      // ── Phase 5 (10 ops): 10 consecutive modal dialog open & Escape close cycles ──
      await page.evaluate(() => {
        location.hash = "home";
      });
      await page.locator(mobile ? ".profile-menu" : "#course").waitFor({ state: "visible" });

      if (!mobile) {
        const dialogCycle = [
          ["#course", "#stage-dialog"],
          ["#theme-button", "#theme-dialog"],
          ["#voice-button", "#voice-dialog"],
          ["#backup-button", "#backup-dialog"],
          [".dict-link", "#lex-dialog"],
        ];
        for (let round = 0; round < 2; round++) {
          for (const [triggerSel, dialogSel] of dialogCycle) {
            await page.locator(triggerSel).first().click();
            await page.locator(`${dialogSel}[open]`).first().waitFor({ state: "visible" });
            await page.keyboard.press("Escape");
            await page.waitForFunction((sel) => !document.querySelector(sel)?.open, dialogSel);
            totalOps++;
          }
        }
        // Plus StudyDialog open/Esc on #lesson/0/0
        await page.evaluate(() => {
          location.hash = "lesson/0/0";
        });
        await page.locator(".scene-lines").first().waitFor({ state: "visible" });
        await page.keyboard.press("?");
        await page.locator("#study-dialog[open]").first().waitFor({ state: "visible" });
        await page.keyboard.press("Escape");
        await page.waitForFunction(() => !document.querySelector("#study-dialog")?.open);
        totalOps++;
      } else {
        const mobileDialogs = [
          [".dict-link", "#lex-dialog"],
          [".profile-menu", "dialog.phone-sheet"],
        ];
        for (let k = 0; k < 10; k++) {
          const [triggerSel, dialogSel] = mobileDialogs[k % mobileDialogs.length];
          await page.locator(triggerSel).first().click();
          await page.locator(`${dialogSel}[open]`).first().waitFor({ state: "visible" });
          await page.keyboard.press("Escape");
          await page.waitForFunction((sel) => !document.querySelector(sel)?.open, dialogSel);
          totalOps++;
        }
      }

      // Return to #home so DOM baseline & final compare identical route
      await page.evaluate(() => {
        location.hash = "home";
      });
      await page.locator(mobile ? ".profile-menu" : "#course").waitFor({ state: "visible" });
      await page.waitForTimeout(150);

      const final = await sampleMetrics("final");
      const listenerDelta = final.JSEventListeners - baseline.JSEventListeners;
      const nodeDelta = final.Nodes - baseline.Nodes;
      const heapDeltaMiB = Number(((final.JSHeapUsedSize - baseline.JSHeapUsedSize) / 1048576).toFixed(2));

      assert.ok(totalOps >= 40, `Expected >= 40 soak operations, ran ${totalOps}`);
      assert.deepEqual(pageErrors, [], `Soak pageErrors: ${pageErrors.join("; ")}`);
      assert.deepEqual(consoleErrors, [], `Soak consoleErrors: ${consoleErrors.join("; ")}`);
      assert.deepEqual(failedResponses, [], `Soak HTTP >= 400 responses: ${failedResponses.join("; ")}`);
      assert.ok(
        listenerDelta < 150,
        `JSEventListeners leaked: baseline=${baseline.JSEventListeners}, final=${final.JSEventListeners} (delta=${listenerDelta} >= 150)`,
      );
      assert.ok(
        nodeDelta < 1500,
        `DOM Nodes leaked: baseline=${baseline.Nodes}, final=${final.Nodes} (delta=${nodeDelta} >= 1500)`,
      );
      assert.ok(
        heapDeltaMiB < 32,
        `JSHeapUsedSize grew excessively: baseline=${baseline.heapMiB}MiB, final=${final.heapMiB}MiB (delta=${heapDeltaMiB}MiB >= 32MiB)`,
      );

      console.log(
        `Soak OK (${mobile ? "mobile" : "desktop"}): ${totalOps} ops in ${((Date.now() - started) / 1000).toFixed(1)}s | ` +
          `listeners ${listenerDelta >= 0 ? "+" : ""}${listenerDelta} (<150), ` +
          `nodes ${nodeDelta >= 0 ? "+" : ""}${nodeDelta} (<1500), ` +
          `heap ${heapDeltaMiB >= 0 ? "+" : ""}${heapDeltaMiB}MiB (<32MiB)`,
      );
      await context.close();
    } finally {
      await browser.close();
    }
  })();
}
