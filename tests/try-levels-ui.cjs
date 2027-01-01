// Full-stage E2E test for TRY! levels (N4/N3/N2 async chunk loading, 137 compareTables,
// CatalogView native search, HomeView touchable heatmap, and UI-P1-04 / UI-P1-05 regressions).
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
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 },
      isMobile: mobile,
      hasTouch: mobile,
      colorScheme: "dark",
    });
    page.setDefaultTimeout(6000);

    const pageErrors = [];
    const consoleErrors = [];
    const failedResponses = [];

    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("response", (res) => {
      const url = res.url();
      if (res.status() >= 400 && !/\.mp3(\?|$)/.test(url)) {
        failedResponses.push(`${res.status()} ${url}`);
      }
    });

    await page.addInitScript(() => localStorage.setItem("hiyori-auto", "off"));
    await page.route("**/*.mp3*", (route) => route.abort());

    await page.goto(baseUrl);
    await page.waitForSelector(mobile ? ".profile-menu" : "#course");

    async function switchStage(stageIdx, label) {
      // Return to #home first so the topbar control is visible on mobile (study views hide <header> by design)
      await page.evaluate(() => {
        if (location.hash !== "#home") location.hash = "home";
      });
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
      await page.locator(`#stage-dialog [data-do="stage:${stageIdx}"]`).click();
      await page.waitForFunction(
        (want) => {
          const btn = document.querySelector("#course");
          return btn && btn.textContent && btn.textContent.includes(want);
        },
        label,
      );
      // Wait for async stage pack + grammar guide to finish hydrating
      await page.waitForFunction(
        (s) => {
          if (typeof inStage !== "function") return false;
          const lessons = inStage("l", s);
          if (!lessons.length) return false;
          return typeof episodes === "function" ? episodes(lessons[0]).length > 0 : true;
        },
        stageIdx,
      );
    }

    // 1. Switch across N4 (1), N3 (2), N2 (3): verify async chunk loading, CompareTablesCard rendering,
    //    zero raw ruby / raw bold, and zero horizontal overflow.
    for (const [stageIdx, label] of [
      [1, "N4"],
      [2, "N3"],
      [3, "N2"],
    ]) {
      await switchStage(stageIdx, label);
      const firstLessonId = await page.evaluate((s) => inStage("l", s)[0], stageIdx);
      assert.equal(typeof firstLessonId, "number", `${label} must resolve first lesson ID`);

      // Navigate to lesson grammar sheet (section 0) via stepUrl(lessonId, 2)
      await page.evaluate((lid) => {
        location.hash = stepUrl(lid, 2);
      }, firstLessonId);
      await page.waitForSelector(".lesson-sheet");

      // Expand CompareTablesCard if rendered inside a collapsed <details class="cmp-block">
      const cmpBlock = page.locator("details.cmp-block").first();
      await cmpBlock.waitFor({ state: "attached" });
      await page.evaluate(() => {
        for (const d of document.querySelectorAll("details.cmp-block")) {
          d.open = true;
        }
      });

      const cmpTable = page.locator(".cmp-table").first();
      await cmpTable.waitFor({ state: "visible" });

      // If multiple compareTables tabs exist, exercise switching to the second tab too
      const cmpTabs = page.locator(".cmp-tabs .cmp-tab");
      if ((await cmpTabs.count()) > 1) {
        await cmpTabs.nth(1).click();
        await cmpTable.waitFor({ state: "visible" });
      }

      const cmpCheck = await page.evaluate(() => {
        const tables = [...document.querySelectorAll(".cmp-table")];
        const rows = tables.reduce((n, t) => n + t.querySelectorAll("tr").length, 0);
        const text = tables.map((t) => t.innerText || "").join("\n");
        const docEl = document.scrollingElement;
        const sheet = document.querySelector(".lesson-sheet .sheet-body");
        return {
          count: tables.length,
          rows,
          hasRawRuby: /\{[^|{}]+\|[^{}]+\}/.test(text),
          hasRawBold: text.includes("**"),
          docOverflow: docEl ? docEl.scrollWidth > docEl.clientWidth + 1 : false,
          sheetOverflow: sheet ? sheet.scrollWidth > sheet.clientWidth + 1 : false,
        };
      });

      assert.ok(cmpCheck.count >= 1, `${label} must render at least one .cmp-table`);
      assert.ok(cmpCheck.rows >= 2, `${label} .cmp-table must render >= 2 rows`);
      assert.equal(cmpCheck.hasRawRuby, false, `${label} .cmp-table leaked raw {ruby|kana}`);
      assert.equal(cmpCheck.hasRawBold, false, `${label} .cmp-table leaked raw **`);
      assert.equal(cmpCheck.docOverflow, false, `${label} page overflows horizontally with .cmp-table`);
      assert.equal(cmpCheck.sheetOverflow, false, `${label} .sheet-body overflows horizontally with .cmp-table`);
    }

    // 2. CatalogView native search box: filter by kanji / kana / Chinese and clear back to full list
    await switchStage(0, "N5");
    await page.evaluate(() => {
      location.hash = "words";
    });
    const searchInput = page.locator('.catalog-search input[type="search"], .catalog-search input').first();
    await searchInput.waitFor({ state: "visible" });
    await page.waitForSelector("#results .listrow");

    const beforeWordsCount = await page.locator("#results .listrow").count();
    await searchInput.fill("天気");
    await page.waitForSelector(".catalog-search-count", { state: "visible" });
    await page.waitForFunction(() => {
      const box = document.querySelector("#results");
      return box && box.innerText.includes("天気");
    });
    const kanjiCount = await page.locator("#results .listrow").count();
    assert.ok(
      kanjiCount >= 1 && kanjiCount < Math.max(beforeWordsCount, 20),
      `Catalog search must filter by kanji (got ${kanjiCount} vs initial ${beforeWordsCount})`,
    );

    await searchInput.fill("てんき");
    await page.waitForFunction(() => {
      const box = document.querySelector("#results");
      return box && box.innerText.includes("天気");
    });

    await searchInput.fill("天气");
    await page.waitForFunction(() => {
      const box = document.querySelector("#results");
      return box && box.innerText.includes("天気");
    });

    // Clear via clear button ("清除搜索") if visible, else Escape key
    const clearBtn = page.locator('.catalog-search button[aria-label="清除搜索"], .catalog-search button').first();
    if ((await clearBtn.count()) > 0 && (await clearBtn.isVisible())) {
      await clearBtn.click();
    } else {
      await searchInput.press("Escape");
    }
    await page.waitForFunction(() => {
      const input = document.querySelector('.catalog-search input[type="search"], .catalog-search input');
      return input && input.value === "";
    });

    // Also verify CatalogView search on #grammar
    await page.evaluate(() => {
      location.hash = "grammar";
    });
    await searchInput.waitFor({ state: "visible" });
    await searchInput.fill("から");
    await page.waitForFunction(() => {
      const box = document.querySelector("#results");
      return box && box.innerText.includes("から");
    });
    await searchInput.fill("");

    // 3. HomeView touchable heatmap detail badge
    await page.evaluate(() => {
      const d = new Date();
      const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      db.times = db.times || {};
      db.times[ymd] = Math.max(db.times[ymd] || 0, 12 * 60 * 1000);
      save();
      location.hash = "home";
    });
    const heatCell = page
      .locator(".heatmap [data-date], .heatmap [data-heat]")
      .last();
    await heatCell.waitFor({ state: "visible" });
    await heatCell.click();
    const heatDetail = page.locator(".heat-detail").first();
    await heatDetail.waitFor({ state: "visible" });
    const heatText = (await heatDetail.innerText()).trim();
    assert.match(heatText, /\d{4}-\d{2}-\d{2}/, `Heatmap detail should include date, got: ${heatText}`);
    // Second tap/click collapses detail badge cleanly
    await heatCell.click();
    await heatDetail.waitFor({ state: "detached" });

    // 4. UI-P1-04 (desktop): split reading pane shows Q1 options immediately and hides redundant "开始答题" CTA
    if (!mobile) {
      await page.evaluate(() => {
        location.hash = "lesson/0/4";
      });
      await page.waitForSelector(".lesson-sheet");
      await page.waitForSelector(".sheet-choices .choice");
      const startQuizVisible = await page.evaluate(() => {
        return [...document.querySelectorAll("button, a")].some((el) => {
          const txt = (el.textContent || "").trim();
          if (!txt.includes("开始答题")) return false;
          const r = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          return r.width > 0 && r.height > 0 && style.visibility !== "hidden" && style.display !== "none";
        });
      });
      assert.equal(startQuizVisible, false, "UI-P1-04: desktop split reading must hide redundant 开始答题 CTA");
    }

    // 5. UI-P1-05 (mobile): on #point/26 check tab, answering reveals .gp-next-q completely above floating #nav
    if (mobile) {
      await page.evaluate(() => {
        location.hash = "point/26";
      });
      const checkTab = page.getByRole("tab", { name: /测验|小测|练/ }).first();
      await checkTab.waitFor({ state: "visible" });
      await checkTab.tap();
      const firstOpt = page.locator(".gp-opt").first();
      await firstOpt.waitFor({ state: "visible" });
      await firstOpt.tap();
      const nextQ = page.locator(".gp-next-q").first();
      await nextQ.waitFor({ state: "visible" });
      // Allow smooth scrollIntoView / nav avoidance to settle
      await page.waitForTimeout(350);
      const geometry = await page.evaluate(() => {
        const btn = document.querySelector(".gp-next-q");
        const nav = document.querySelector("#nav");
        const btnRect = btn.getBoundingClientRect();
        const navRect = nav ? nav.getBoundingClientRect() : null;
        const navVisible =
          navRect && navRect.height > 0 && getComputedStyle(nav).display !== "none";
        return {
          btnBottom: btnRect.bottom,
          innerHeight: window.innerHeight,
          navTop: navVisible ? navRect.top : window.innerHeight,
        };
      });
      assert.ok(
        geometry.btnBottom <= geometry.navTop + 1,
        `UI-P1-05: .gp-next-q bottom (${geometry.btnBottom.toFixed(1)}) overlaps #nav top (${geometry.navTop.toFixed(1)})`,
      );
      assert.ok(
        geometry.btnBottom <= geometry.innerHeight + 1,
        `UI-P1-05: .gp-next-q bottom (${geometry.btnBottom.toFixed(1)}) exceeds viewport (${geometry.innerHeight})`,
      );
    }

    assert.deepEqual(pageErrors, [], `Page errors: ${pageErrors.join("; ")}`);
    assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join("; ")}`);
    assert.deepEqual(failedResponses, [], `HTTP >= 400 responses: ${failedResponses.join("; ")}`);
    console.log(
      `TRY! levels E2E OK (${mobile ? "mobile" : "desktop"}): N4/N3/N2 lazy load, CompareTablesCard, Catalog search, heatmap & UI-P1-04/05`,
    );
  } finally {
    await browser.close();
  }
})();
