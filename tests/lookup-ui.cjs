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
      await p.waitForTimeout(100);
    };
    async function audit() {
      const misses = await p.evaluate(() => {
        const walk = document.createTreeWalker(
            document.body,
            NodeFilter.SHOW_TEXT,
          ),
          bad = [];
        while (walk.nextNode()) {
          const t = walk.currentNode;
          if (
            /[ぁ-ゖァ-ヶ]/u.test(t.data) &&
            !t.parentElement.closest("[data-word],rt,script,style,textarea")
          )
            bad.push(t.data.slice(0, 40));
        }
        return bad;
      });
      assert.deepEqual(
        misses,
        [],
        p.url() + " uncovered " + misses.join(" / "),
      );
      assert.equal(await p.locator("[data-word] [data-word]").count(), 0);
    }
    async function lookup(selector) {
      const target = p.locator(selector).first();
      await target.hover();
      const query = await target.getAttribute("data-word");
      assert.ok(query, selector);
      assert.equal(
        await target.evaluate((t) => getComputedStyle(t).textDecorationLine),
        "underline",
        selector,
      );
      const before = p.url();
      await target.dblclick();
      await p.waitForSelector("#lex-dialog[open] input");
      assert.equal(await p.inputValue("#lex-dialog input"), query);
      await p.keyboard.press("Escape");
      await p.waitForTimeout(80);
      assert.equal(p.url(), before);
      console.log("lookup", selector, query);
    }
    await audit();
    const homeURL = p.url();
    await p.click(".dict-link");
    await p.fill("#lex-dialog input", "食べる");
    await p.waitForSelector("#lex-dialog .lex-title");
    await p.keyboard.press("Escape");
    assert.equal(p.url(), homeURL);
    await p.keyboard.press("Control+k");
    await p.waitForSelector("#lex-dialog[open] input:focus");
    await p.click('[data-lex="expand"]');
    await p.waitForSelector("main .lex");
    await p.click(".dict-link");
    await p.waitForSelector("main .lex input:focus");
    await p.click(".brand");
    await p.waitForSelector(".hero");
    await lookup(".hero [data-word]");
    const daily = p.locator(".daily-phrase");
    assert.equal(await daily.count(), 1);
    assert(
      await daily.evaluate(
        (el) => el.getBoundingClientRect().bottom <= innerHeight,
      ),
    );
    assert.equal(await daily.locator('[data-do^="audio:g"]').count(), 1);
    await lookup(".quotejp [data-word]");
    await p.click("#voice-button");
    await audit();
    assert.equal(await p.locator("#voice-dialog .cast-chip").count(), 4);
    await p.keyboard.press("Escape");
    await p.evaluate(() => {
      db.stars = ["s0-1", "w0", "l0", "g0"];
    });
    for (const [routeName, selectors] of Object.entries({
      words: [".word [data-word]", ".reading [data-word]"],
      grammar: [".tile h3 [data-word]"],
      kana: [".kanacell [data-word]"],
      "point/30": [".jp [data-word]"],
      "flash/lesson/0": [".word-card .big [data-word]"],
      "lesson/0/3": [
        ".story-head [data-word]",
        ".gloss-list button [data-word]:visible",
        ".scene-lines mark [data-word]",
      ],
      "listen/0/2": [".ear-heading [data-word]"],
      "quiz/read/0": [],
      "train/order": [".tiles [data-word]"],
      saved: [".listrow strong [data-word]"],
      sources: [".resources [data-word]"],
      lessons: [],
      practice: [],
      "lesson/18": [],
      "lesson/36": [],
      "lesson/54": [],
      "dictionary/食べる": [],
    })) {
      await go(routeName);
      if (routeName === "dictionary/食べる") {
        await p.locator(".lex-title [data-word]").first().dblclick();
        await p.waitForSelector(".lex-title");
        await p.click("#voice-button");
        assert.equal(await p.locator("#voice-dialog .cast-chip").count(), 4);
        await p.keyboard.press("Escape");
        assert.equal(await p.inputValue(".lex input"), "食べる");
      }
      await audit();
      for (const sel of selectors) await lookup(sel);
      if (routeName === "flash/lesson/0") {
        await p.click('[data-do="reveal"]');
        await lookup(".usage [data-word]");
        await p.click('[data-do="open-index"]');
        await lookup("#index-dialog [data-word]");
        await p.keyboard.press("Escape");
      }
      if (routeName === "lesson/0/3") {
        const markTexts = await p.locator(".scene-lines mark").evaluateAll(els =>
          els.map(m => {
            const copy = m.cloneNode(true);
            copy.querySelectorAll("rt").forEach(rt => rt.remove());
            return copy.textContent;
          }),
        );
        assert.ok(markTexts.includes("何歳ですか") && markTexts.includes("だれですか"), JSON.stringify(markTexts));
        assert.ok(await p.locator(".scene-lines mark").first().locator("[data-word]").count() >= 3);
        await p.click('[data-do="tips:3"]');
        await audit();
        await p.keyboard.press("Escape");
      }
      if (routeName === "listen/0/2") {
        await p.click('[data-do="script"]');
        await lookup('.ear-line [data-word]');
      }
      if (routeName === "train/order") {
        assert.equal(await p.locator(".placed button").count(), 0);
        await p.locator(".tiles [data-word]").first().click();
        await p.waitForSelector(".placed button");
      }
      if (routeName === "kana")
        assert.equal(await p.locator(".kanacell.heard").count(), 0);
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})();
