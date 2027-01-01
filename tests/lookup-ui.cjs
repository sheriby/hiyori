// With the local Hiyori service running and Playwright available:
// node tests/lookup-ui.cjs
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const origin = process.env.HIYORI_URL || "http://127.0.0.1:5286/";

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const p = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(3500);
    await p.addInitScript(() => localStorage.setItem("hiyori-auto", "off"));
    await p.route("**/*.mp3*", (r) => r.abort());
    await p.goto(origin + "#home");

    const go = async (h) => {
      await p.evaluate((h) => {
        location.hash = h;
      }, h);
      await p.waitForFunction((h) => route === h.split("/")[0], h);
      await p.waitForTimeout(150);
    };

    async function assertLookupWorks(selector) {
      const target = p.locator(selector).first();
      await target.waitFor({ state: "visible" });
      await target.hover();
      const query = await target.getAttribute("data-word");
      assert.ok(query, selector + " missing data-word");
      assert.equal(
        await target.evaluate((t) => getComputedStyle(t).textDecorationLine),
        "underline",
        selector + " should underline on hover",
      );
      const before = p.url();
      await target.dblclick();
      await p.waitForSelector("#lex-dialog[open] input");
      assert.equal(await p.inputValue("#lex-dialog input"), query);
      await p.keyboard.press("Escape");
      await p.waitForTimeout(80);
      assert.equal(p.url(), before);
      console.log("lookup OK:", selector, query);
    }

    async function assertControlHasNoLookup(selector, allowStaticSpan = false) {
      const ctrl = p.locator(selector).first();
      await ctrl.waitFor({ state: "visible" });
      await ctrl.hover();
      const hasWord = await ctrl.locator("[data-word]").count();
      const line = await ctrl.evaluate((el) => {
        const inner = el.querySelector("[data-word]") || el;
        return getComputedStyle(inner).textDecorationLine;
      });
      if (!allowStaticSpan) {
        assert.equal(hasWord, 0, selector + " must NOT contain injected [data-word]");
      }
      assert.notEqual(line, "underline", selector + " must NOT show lookup underline on hover");
      console.log("no-lookup control OK:", selector);
    }

    // 1. Dictionary dialog & Cmd/Ctrl+K still work
    const homeURL = p.url();
    await p.click(".dict-link");
    await p.fill("#lex-dialog input", "食べる");
    await p.waitForSelector("#lex-dialog .lex-title");
    await p.keyboard.press("Escape");
    assert.equal(p.url(), homeURL);
    await p.keyboard.press("Control+k");
    await p.waitForSelector("#lex-dialog[open] input:focus");
    await p.keyboard.press("Escape");

    // 2. Daily quote on #home is a clickable <a> link -> NO lookup underline, instant navigation
    await p.locator(".daily-phrase .quotejp").hover();
    const quoteLine = await p.locator(".daily-phrase .quotejp").evaluate((el) => {
      const inner = el.querySelector("[data-word]") || el;
      return getComputedStyle(inner).textDecorationLine;
    });
    assert.notEqual(quoteLine, "underline", ".quotejp link must NOT show lookup underline");
    console.log("no-lookup link OK: .daily-phrase .quotejp");

    // 3. Dialogue lines support lookup; clickable section picker & popover items do NOT and switch instantaneously (<260ms)
    await go("lesson/0/3");
    await assertLookupWorks(".scene-lines mark [data-word]");
    await assertControlHasNoLookup(".section-picker");
    await p.locator(".section-picker").click();
    await p.waitForSelector(".section-popover.open");
    await assertControlHasNoLookup(".groupbar button");
    const markTexts = await p.locator(".scene-lines mark").evaluateAll((els) =>
      els.map((m) => {
        const copy = m.cloneNode(true);
        copy.querySelectorAll("rt").forEach((rt) => rt.remove());
        return copy.textContent;
      }),
    );
    assert.ok(markTexts.includes("何歳ですか") && markTexts.includes("だれですか"), JSON.stringify(markTexts));

    // Verify section tab click responds immediately (no 380ms stall) and closes popover
    const t0 = Date.now();
    await p.locator(".groupbar button").nth(1).click();
    await p.waitForFunction(() => location.hash.startsWith("#lesson/0/1"));
    const elapsed = Date.now() - t0;
    assert.ok(elapsed < 260, `Section tab click delayed too much: ${elapsed}ms`);
    await p.waitForSelector(".section-popover.open", { state: "detached" });
    console.log("instant tab click OK:", elapsed + "ms");

    // 4. N4 lesson tabs (お店のメモと限定メニュー) have zero [data-word] & zero underline, cloze text DOES have lookup
    await p.evaluate(() => {
      localStorage.setItem("hiyori-level", "N4");
    });
    await p.goto(origin + "#lesson/26/3", { waitUntil: "networkidle" });
    await p.waitForTimeout(250);
    await p.locator(".section-picker").click();
    await p.waitForSelector(".section-popover.open");
    await assertControlHasNoLookup('.groupbar button:has-text("限定")');
    await assertControlHasNoLookup(".rule-slider button");
    await assertLookupWorks(".cloze-text [data-word]");
    await assertControlHasNoLookup(".cloze-blank");

    // 4b. Verify "文法" step from dialogue section 0 navigates into grammar sheet
    if (!(await p.locator(".section-popover.open").count())) {
      await p.locator(".section-picker").click();
      await p.waitForSelector(".section-popover.open");
    }
    await p.locator('.groupbar [data-do="group:0"]').click();
    await p.waitForSelector('.flowtabs [data-step="grammar"]');
    await p.locator('.flowtabs [data-step="grammar"]').click();
    await p.waitForSelector(".gp-embedded-wrap");
    assert.match(p.url(), /#lesson\/26\/0\/grammar|#point\//, 'grammar step must open grammar sheet');
    console.log("FlowHeader grammar step OK:", p.url());

    // 5. Grammar point example sentences support lookup
    await p.evaluate(() => {
      location.hash = "#point/30";
    });
    await p.waitForSelector(".gp-jp [data-word]");
    await assertLookupWorks(".gp-jp [data-word]");

    // 6. Listening line supports lookup
    await p.evaluate(() => {
      localStorage.setItem("hiyori-level", "N5");
      location.hash = "#listen/0/2";
    });
    await p.waitForSelector('[data-do="script"]');
    await p.click('[data-do="script"]');
    await assertLookupWorks(".ear-line [data-word]");

    // 7. Clickable catalog/kana/quiz tiles do NOT underline on hover or open lookup on dblclick
    await go("grammar");
    await assertControlHasNoLookup(".tile", true);
    await p.locator(".tile").first().dblclick({ force: true }).catch(() => {});
    await p.waitForTimeout(80);
    assert.equal(await p.locator("#lex-dialog[open]").count(), 0, ".tile dblclick must NOT open #lex-dialog");
    await go("kana");
    await assertControlHasNoLookup(".kanacell", true);
    assert.equal(await p.locator(".kanacell.heard").count(), 0);
    await go("train/order");
    await assertControlHasNoLookup(".tiles button", true);
    await p.locator(".tiles button").first().click();
    await p.waitForSelector(".placed button");

    assert.deepEqual(errors, []);
    console.log("Scoped lookup & instant control click OK");
  } finally {
    await browser.close();
  }
})();
