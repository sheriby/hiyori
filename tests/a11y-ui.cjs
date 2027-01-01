// Automated WCAG AA & WAI-ARIA Accessibility Regression Gate (Wave 5 W5-09):
//   1. .skip-link Tab reachability & focus handoff to #app
//   2. Dialog focus trap (Tab / Shift+Tab loop inside dialog, zero background escape)
//      & 100% focus restoration to original trigger button on Escape across Stage/Theme/Voice/Backup/Study/Lexicon dialogs
//   3. #a11y-announcer polite live-region announcements on route & stage switches
//   4. WAI-ARIA role="tablist" ArrowRight / ArrowLeft keyboard navigation in GrammarGuideBody & CompareTablesCard
// Supports desktop (default) and --mobile.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

(async () => {
  const mobile = process.argv.includes("--mobile");
  const browser = await chromium.launch({ channel: "chrome" });
  const baseUrl =
    process.env.HIYORI_URL ||
    (mobile ? "http://127.0.0.1:5299/" : "http://127.0.0.1:5286/");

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
    await page.route("**/*.mp3*", (route) => route.abort());

    await page.goto(baseUrl + "#home");
    await page.waitForSelector(mobile ? ".profile-menu" : "#course", { state: "visible" });

    // ── 1. .skip-link Tab reachability and focus landing on #app ──
    const skipLink = page.locator("a.skip-link").first();
    assert.equal(await skipLink.count(), 1, "App.vue must render a.skip-link");
    if (!mobile) {
      await page.evaluate(() => {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      });
      await page.keyboard.press("Tab");
      const focusedSkip = await page.evaluate(() =>
        Boolean(document.activeElement?.classList?.contains("skip-link")),
      );
      assert.equal(focusedSkip, true, "First Tab from top must focus .skip-link");
      await page.keyboard.press("Enter");
      await page.waitForFunction(() => {
        const app = document.getElementById("app");
        return app && (document.activeElement === app || app.contains(document.activeElement));
      });
    } else {
      assert.equal(await page.locator("#app").getAttribute("tabindex"), "-1", "#app must have tabindex=-1 for skip-link target");
    }

    // Helper: verify dialog focus trap (Tab / Shift+Tab stays inside) + Escape restores focus to original trigger
    async function verifyDialogFocus(triggerSelector, dialogSelector, label, openViaKey = "Enter") {
      const trigger = page.locator(triggerSelector).first();
      await trigger.waitFor({ state: "visible" });
      await trigger.focus();
      const focusedBefore = await trigger.evaluate((el) => document.activeElement === el);
      assert.equal(focusedBefore, true, `${label}: failed to focus trigger ${triggerSelector}`);

      if (openViaKey === "click") {
        await trigger.click();
      } else {
        await page.keyboard.press(openViaKey);
      }

      await page.waitForSelector(`${dialogSelector}[open]`);
      await page.waitForTimeout(50);

      // Focus must enter the dialog
      const enteredDialog = await page.evaluate((sel) => {
        const d = document.querySelector(sel);
        return Boolean(d && d.contains(document.activeElement));
      }, dialogSelector);
      assert.equal(enteredDialog, true, `${label}: opening ${dialogSelector} must move focus inside dialog`);

      // Tab and Shift+Tab must remain trapped inside dialog
      for (const key of ["Tab", "Tab", "Tab", "Tab", "Shift+Tab", "Shift+Tab", "Shift+Tab", "Shift+Tab"]) {
        await page.keyboard.press(key);
        const inside = await page.evaluate((sel) => {
          const d = document.querySelector(sel);
          return Boolean(d && d.contains(document.activeElement));
        }, dialogSelector);
        assert.equal(inside, true, `${label}: ${key} escaped ${dialogSelector} focus trap`);
      }

      // Pressing Escape must close dialog and restore focus to original trigger
      await page.keyboard.press("Escape");
      await page.waitForFunction((sel) => !document.querySelector(sel)?.open, dialogSelector);
      await page.waitForTimeout(40);

      const restored = await trigger.evaluate((el) => document.activeElement === el);
      assert.equal(
        restored,
        true,
        `${label}: closing ${dialogSelector} with Escape must restore focus to ${triggerSelector}`,
      );
    }

    // ── 2. Modal dialog focus trap & restoration ──
    if (!mobile) {
      await verifyDialogFocus("#course", "#stage-dialog", "StageDialog");
      await verifyDialogFocus("#theme-button", "#theme-dialog", "ThemeDialog");
      await verifyDialogFocus("#voice-button", "#voice-dialog", "VoiceDialog");
      await verifyDialogFocus("#backup-button", "#backup-dialog", "BackupDialog");
      await verifyDialogFocus(".dict-link", "#lex-dialog", "LexiconDialog");

      // StudyDialog: opened via '?' while focused on a control on #lesson/0/0, restores focus on Escape
      await page.evaluate(() => {
        location.hash = "lesson/0/0";
      });
      await page.waitForSelector(".scene-lines");
      const studyTrigger = page.locator(".flowhead .back, .story-head button").first();
      await studyTrigger.waitFor({ state: "visible" });
      await verifyDialogFocus(".flowhead .back, .story-head button", "#study-dialog", "StudyDialog", "?");
    } else {
      assert.equal(await page.locator("#course").isVisible(), false, "Mobile header must hide redundant #course switcher");
      await verifyDialogFocus(".dict-link", "#lex-dialog", "LexiconDialog (mobile)", "click");
      await verifyDialogFocus(".profile-menu", "dialog.phone-sheet", "ActionSheet (mobile)", "click");
    }

    // ── 3. #a11y-announcer polite live-region announcements on route & stage switches ──
    const announcer = page.locator("#a11y-announcer");
    assert.equal(await announcer.count(), 1, "App.vue must render #a11y-announcer");
    assert.equal(await announcer.getAttribute("aria-live"), "polite", "#a11y-announcer must have aria-live=polite");

    await page.evaluate(() => {
      location.hash = "lessons";
    });
    await page.waitForFunction(() => (document.getElementById("a11y-announcer")?.textContent || "").trim().length > 0);
    const lessonsMsg = (await announcer.textContent()).trim();
    assert.ok(lessonsMsg.length > 0, "#a11y-announcer must announce route change to #lessons");

    await page.evaluate(() => {
      location.hash = "dojo";
    });
    await page.waitForSelector(".dojo-stage");
    await page.waitForFunction(
      (prev) => {
        const txt = (document.getElementById("a11y-announcer")?.textContent || "").trim();
        return txt.length > 0 && txt !== prev;
      },
      lessonsMsg,
    );

    // Switch stage to N4 -> verify announcer announces stage change & prepares for CompareTablesCard tablist check
    await page.evaluate(() => {
      location.hash = "home";
    });
    const preStageMsg = (await announcer.textContent()).trim();
    if (mobile) {
      await page.waitForSelector(".profile-menu", { state: "visible" });
      await page.locator(".profile-menu").click();
      await page.waitForSelector("dialog.phone-sheet[open]");
      await page.locator('dialog.phone-sheet[open] button:has-text("学习阶段")').click();
    } else {
      await page.waitForSelector("#course", { state: "visible" });
      await page.locator("#course").click();
    }
    await page.waitForSelector("#stage-dialog[open]");
    await page.locator('#stage-dialog [data-do="stage:1"]').click();
    await page.waitForFunction(() => document.querySelector("#course")?.textContent?.includes("N4"));
    await page.waitForFunction(
      (prev) => {
        const txt = (document.getElementById("a11y-announcer")?.textContent || "").trim();
        return txt.length > 0 && (txt.includes("N4") || txt !== prev);
      },
      preStageMsg,
    );
    await page.waitForFunction(() => {
      const lessons = inStage("l", 1);
      return lessons.length > 0 && episodes(lessons[0]).length > 0;
    });

    // ── 4. WAI-ARIA role="tablist" ArrowRight / ArrowLeft navigation ──
    async function verifyTablistArrows(tablistSelector, label) {
      const tabs = page.locator(`${tablistSelector} [role="tab"]`);
      const count = await tabs.count();
      assert.ok(count >= 2, `${label}: expected >= 2 [role="tab"] items in ${tablistSelector}`);
      const first = tabs.nth(0);
      const second = tabs.nth(1);
      await first.click();
      await first.focus();
      assert.equal(await first.getAttribute("aria-selected"), "true", `${label}: tab 0 must start selected`);

      await page.keyboard.press("ArrowRight");
      assert.equal(await second.getAttribute("aria-selected"), "true", `${label}: ArrowRight must select tab 1`);
      const secondFocused = await second.evaluate((el) => document.activeElement === el);
      assert.equal(secondFocused, true, `${label}: ArrowRight must move focus to tab 1`);

      await page.keyboard.press("ArrowLeft");
      assert.equal(await first.getAttribute("aria-selected"), "true", `${label}: ArrowLeft must return to tab 0`);
      const firstFocused = await first.evaluate((el) => document.activeElement === el);
      assert.equal(firstFocused, true, `${label}: ArrowLeft must return focus to tab 0`);
    }

    // 4a. CompareTablesCard role="tablist" on N4 Lesson 1 grammar sheet
    const n4FirstLesson = await page.evaluate(() => inStage("l", 1)[0]);
    await page.evaluate((lid) => {
      location.hash = stepUrl(lid, 2);
    }, n4FirstLesson);
    await page.waitForSelector(".lesson-sheet");
    await page.evaluate(() => {
      for (const d of document.querySelectorAll("details.cmp-block")) d.open = true;
    });
    await page.locator('.cmp-tabs[role="tablist"]').first().waitFor({ state: "visible" });
    await verifyTablistArrows('.cmp-tabs[role="tablist"]', "CompareTablesCard");

    // 4b. GrammarGuideBody role="tablist" on #point/0
    await page.evaluate(() => {
      location.hash = "point/0";
    });
    await page.locator('.gp-seg[role="tablist"]').first().waitFor({ state: "visible" });
    await verifyTablistArrows('.gp-seg[role="tablist"]', "GrammarGuideBody");

    // ── 5. Wave 10A "/" instant search focus shortcut & safety guards (editable + open dialog non-hijack) ──
    await page.evaluate(() => {
      location.hash = "vocab";
    });
    const vbInput = page.locator(".vb-search-input").first();
    await vbInput.waitFor({ state: "visible" });
    await page.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    });
    await page.keyboard.press("/");
    const focusedVb = await vbInput.evaluate((el) => document.activeElement === el);
    assert.equal(focusedVb, true, 'Pressing "/" on #vocab must focus .vb-search-input');
    assert.equal(await vbInput.inputValue(), "", '"/" shortcut must preventDefault so "/" is not typed into .vb-search-input');

    // Editable guard: pressing "/" while focused inside an input must type "/" normally and never hijack focus
    await page.keyboard.press("/");
    assert.equal(await vbInput.inputValue(), "/", 'Pressing "/" while typing in .vb-search-input must insert "/" normally');
    assert.equal(await vbInput.evaluate((el) => document.activeElement === el), true);
    await vbInput.fill("");

    // Wave 11B: WordGuide route (#guide/verbs) "/" focus -> .wg-search input
    await page.evaluate(() => {
      location.hash = "guide/verbs";
    });
    const wgSearchInput = page.locator(".wg-search input").first();
    await wgSearchInput.waitFor({ state: "visible" });
    await page.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    });
    await page.keyboard.press("/");
    assert.equal(
      await wgSearchInput.evaluate((el) => document.activeElement === el),
      true,
      'Pressing "/" on #guide/verbs must focus .wg-search input',
    );
    assert.equal(await wgSearchInput.inputValue(), "", '"/" shortcut on #guide/verbs must preventDefault');

    // Catalog route (#words) "/" focus + open <dialog> non-steal guard
    await page.evaluate(() => {
      location.hash = "words";
    });
    const catInput = page.locator(".catalog-search input").first();
    await catInput.waitFor({ state: "visible" });
    await page.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    });
    await page.keyboard.press("/");
    assert.equal(
      await catInput.evaluate((el) => document.activeElement === el),
      true,
      'Pressing "/" on #words must focus .catalog-search input',
    );
    assert.equal(await catInput.inputValue(), "");

    // Open <dialog> guard: pressing "/" while a modal dialog is open must NOT steal focus to background search input
    await page.locator(".dict-link").first().waitFor({ state: "visible" });
    await page.locator(".dict-link").first().click();
    await page.locator("#lex-dialog[open]").waitFor({ state: "visible" });
    const lexClose = page.locator("#lex-dialog .lex-close").first();
    await lexClose.waitFor({ state: "visible" });
    await lexClose.focus();
    await page.keyboard.press("/");
    const stayedInDialog = await page.evaluate(() => {
      const d = document.getElementById("lex-dialog");
      return Boolean(d?.open && d.contains(document.activeElement));
    });
    assert.equal(stayedInDialog, true, 'Pressing "/" while #lex-dialog is open must NOT steal focus to background search');
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("#lex-dialog")?.open);

    assert.deepEqual(pageErrors, [], `A11y pageErrors: ${pageErrors.join("; ")}`);
    assert.deepEqual(consoleErrors, [], `A11y consoleErrors: ${consoleErrors.join("; ")}`);
    assert.deepEqual(failedResponses, [], `A11y HTTP >= 400 responses: ${failedResponses.join("; ")}`);

    console.log(
      `Accessibility E2E OK (${mobile ? "mobile" : "desktop"}): skip-link, dialog focus trap & restore, #a11y-announcer, CompareTablesCard & GrammarGuideBody ArrowRight/ArrowLeft tablists, "/" instant search & safety guards`,
    );
    await context.close();
  } finally {
    await browser.close();
  }
})();
