const assert = require("node:assert/strict");
const { chromium } = require("playwright");

(async () => {
  const mobile = process.argv.includes("--mobile");
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 720 },
      hasTouch: mobile, isMobile: mobile, colorScheme: "dark",
    });
    page.setDefaultTimeout(4000);
    const errors = [];
    const check = (ok, name) => { if (!ok) errors.push(name); };
    const visit = async (hash, selector) => {
      await page.evaluate(h => location.hash = h, hash);
      await page.waitForSelector(selector);
    };
    await page.addInitScript(() => {
      window.starts = 0;
      HTMLMediaElement.prototype.play = () => { starts++; return new Promise(() => {}); };
    });
    await page.goto(process.env.HIYORI_URL || (mobile ? "http://127.0.0.1:5299/" : "http://127.0.0.1:5286/"));
    assert.deepEqual(await page.evaluate(() =>
      ["w0", "g0", "s10-0", "s0-0", "s0-1", "l3-2"].map(id => voiceFor(id))),
      [2, 2, 2, 8, 10, 8], "Actor 2 reads words/grammar/Nanase, actor 8 plays Kohane (a), actor 10 plays Yuzuha (b)");
    assert.deepEqual(await page.evaluate(() => {
      localStorage.setItem("hiyori-voices", JSON.stringify({reader: 0, a: 10, b: 8, volume: 63}));
      const legacy = preferences();
      localStorage.setItem("hiyori-voices", JSON.stringify({reader: 10, a: 10, b: 8, volume: 63}));
      const saved = preferences();
      localStorage.removeItem("hiyori-voices");
      return [[legacy.reader, legacy.a, legacy.b, legacy.volume], [saved.reader, saved.a, saved.b, saved.volume]];
    }), [[2, 10, 8, 63], [10, 10, 8, 63]]);
    await page.evaluate(() => {
      voices = { ...voices, reader: 10, a: 10, b: 8, volume: 63, speed: 0.9 };
      showVoices();
    });
    const reset = page.getByRole("button", { name: "恢复默认" });
    assert.equal(await reset.count(), 1);
    assert.equal(await page.locator('[name="lead"]').count(), 0);
    assert.equal(await page.locator("#voice-dialog .cast-chip").count(), 6);
    await page.locator("#voice-dialog .cast-chip").first().click();
    assert.ok(await page.evaluate(() => starts >= 1), "cast audition starts playback");
    const autoSwitch = page.locator('#voice-dialog [role="switch"][aria-label="词卡自动朗读"]');
    assert.equal(await autoSwitch.getAttribute("aria-checked"), "true");
    await autoSwitch.click();
    assert.equal(await autoSwitch.getAttribute("aria-checked"), "false");
    await reset.click();
    assert.deepEqual(await page.evaluate(() => draftVoices()),
      { reader: 2, a: 8, b: 10, volume: 100, speed: 1 });
    assert.equal(await autoSwitch.getAttribute("aria-checked"), "true");
    assert.equal(await page.evaluate(() => voices.reader), 10, "Only save on submit");
    await page.click("#voice-form [type=submit]");
    assert.equal(await page.evaluate(() => preferences().reader), 2);
    await visit("flash/lesson/0", ".word-card");
    await page.locator(".word-card [data-do^='audio:']").first().click();
    check(await page.evaluate(() => starts >= 2 && !!activeClip), "manual replay during automatic startup");
    if (mobile) {
      check(await page.locator(".word-card .word-body, .word-card .actions").evaluateAll(nodes =>
        nodes.every(el => ["rgba(0, 0, 0, 0)", getComputedStyle(el.closest(".panel")).backgroundColor]
          .includes(getComputedStyle(el).backgroundColor))), "continuous card surface");
      check(await page.locator(".word-card .actions").evaluate(el =>
        el.getBoundingClientRect().left - el.closest(".panel").getBoundingClientRect().left >= 14), "card inset");
    }
    check(await page.evaluate(() => kana.flat().every(k =>
      voiceSource(k.id, 2) === voiceSource(k.id, 0))), "same textbook recordings for all readers");
    await visit("lessons", ".tabbar");
    assert.deepEqual(await page.locator(".tabbar a").allTextContents(), ["课程","专题","五十音","词汇","语法"]);
    assert.equal(await page.locator(".unitgroup").count(), 8);
    assert.equal(await page.locator(".route-item").count(), 24);
    assert.equal(await page.locator("main .stages, .library-bar .section-link").count(),0);
    await page.locator(".route-item").first().click();
    await page.waitForSelector("#index-dialog[open] .section-entry");
    assert.equal(await page.locator(".section-entry").count(),await page.evaluate(()=>sections[0].length));
    check(await page.locator('[href="#flash/course/0"]').count(), "direct lesson cards");
    check((await page.locator("#index-dialog .course-shortcuts a").allTextContents()).join(",") === "整课单词,整课测验", "IndexDialog shortcuts clean");
    if (mobile) check(await page.locator(".library-bar").first().evaluate(el =>
      getComputedStyle(el).animationName === "none"), "stable course tabs");
    const progress = await page.evaluate(() => JSON.stringify(db.groups));
    await page.click('[href="#flash/course/0"]');
    await page.waitForSelector(".word-card");
    if (mobile) check(await page.locator(".practice-bar h1").count(), "compact flash header");
    assert.deepEqual(await page.evaluate(() => flash.ids),
      await page.evaluate(() => [...new Set(courseWords(0))]));
    await page.click('[data-do="grade:1"]');
    assert.equal(await page.evaluate(() => JSON.stringify(db.groups)), progress);
    await visit("lesson/0", ".scene-lines");
    if (mobile) {
      await page.click('[aria-label="更多操作"]');
      check(await page.locator(".sheet-content section + section").first().evaluate(el =>
        el.getBoundingClientRect().top - el.previousElementSibling.getBoundingClientRect().bottom >= 10),
        "separate sheet groups");
      await page.keyboard.press("Escape");
    }
    check(await page.evaluate((isMobile) => {
      const lines = document.querySelector(".scene-lines");
      const box = isMobile ? document.querySelector(".story-panel") : lines;
      box.style.cssText = "height:180px;flex:none;max-height:180px";
      const row = lines.children[2];
      box.scrollTop = row.getBoundingClientRect().top - box.getBoundingClientRect().top - 10;
      activeClip = row.querySelector('[data-do^="audio:"]').dataset.do.slice(6);
      activeAudio = storyClips(0).join(",");
      updatePlayback();
      const mid = el => el.getBoundingClientRect().top + el.clientHeight / 2;
      return Math.abs(mid(row) - mid(box)) < 3;
    }, mobile), "center visible sentence");
    if (mobile) {
      await visit(await page.evaluate(() => stepUrl(0, 2)), ".rule-slider");
      const ruleTabs = await page.locator(".rule-slider button").allInnerTexts();
      for (let index = 0; index < ruleTabs.length; index++) {
        await page.locator(".rule-slider button").nth(index).click();
        check(await page.locator('.rule-slider button[aria-pressed=true]').count()===1, "single grammar point");
        const expectedNext = index < ruleTabs.length - 1 ? ruleTabs[index + 1].trim() : "本节盲听";
        check((await page.locator(".sheet-footer .primary").innerText()).trim() ===
          expectedNext, "destination-only action " + index);
        check(await page.locator(".sheet-footer").evaluate(el =>
          el.getBoundingClientRect().bottom <= innerHeight+1), "visible grammar footer");
      }
    }
    await visit("quiz/word", ".options");
    await page.evaluate(() => {
      quiz.qs[0] = mkQ("word", WORDS.findIndex(w => w[0] !== w[1]));
      render(false);
    });
    check(!await page.locator(".quiz-media").count(), "no reading before answer");
    await page.locator(".option").first().click();
    check(await page.locator(".feedback[data-correct]").count(), "choice feedback");
    await visit("train/hear", ".drill-input");
    if (mobile) {
      check(await page.locator(".drill-input").evaluate(el => {
        const family = getComputedStyle(el).fontFamily.toLowerCase();
        return family.includes("sans-serif") && !family.includes("times");
      }), "Android sans");
      check(await page.locator(".drill").evaluate(el =>
        getComputedStyle(el).backgroundColor === getComputedStyle(document.body).backgroundColor), "continuous study surface");
    }
    for (const correct of [false, true]) {
      await page.evaluate(ok => {
        drill.qs[0] = drillWord({mode:"hear", w: WORDS.findIndex(w => w[0] === "天気")});
        drill.qs[0].ok = ok;
        render(false);
      }, correct);
      const result = page.locator(".drill-result");
      check(await result.getAttribute("data-correct") === String(correct), "drill state " + correct);
      check(await result.evaluate((el, ok) => {
        const [red, green] = getComputedStyle(el).backgroundColor.match(/\d+/g).map(Number);
        return ok ? green > red : red > green;
      }, correct), "drill color " + correct);
      check(await result.locator(".usage").evaluate(el =>
        getComputedStyle(el).backgroundColor === "rgba(0, 0, 0, 0)"), "flat example " + correct);
    }
    for (const [route, step] of [["lesson", "grammar"], ["listen", "quiz"]]) {
      if (mobile && route === "listen") {
        await visit("listen/0/0", ".ear-next");
        check((await page.locator(".ear-next").innerText()).trim() === "听写", "mobile listen write toggle");
        continue;
      }
      if (mobile) {
        await visit(route + "/0/0", ".lesson-picker");
        check((await page.locator(".section-stepper").count()) === 0, "no extra top section-stepper on mobile");
        await page.locator(".lesson-picker").tap();
        await page.waitForSelector("dialog.phone-sheet[open]");
        check((await page.locator(`dialog.phone-sheet .sheet-steps [data-step="${step}"]`).count()) === 1, "mobile sheet has step -> " + step);
        check((await page.locator("dialog.phone-sheet").innerText()).includes("整课测验"), "mobile sheet has exam link");
        await page.keyboard.press("Escape");
        await page.waitForSelector("dialog.phone-sheet[open]", { state: "detached" });
      } else {
        const stepSel = `.flowtabs [data-step="${step}"]`;
        await visit(route + "/0/0", stepSel);
        check((await page.locator(stepSel).count()) === 1, route + " has unified step nav -> " + step);
        check((await page.locator('.groupbar a.exam-tab[href="#quiz/read/0"]').count()) === 1, route + " has exam link in outline");
      }
    }
    assert.deepEqual(errors, []);
    console.log("Study surfaces, replay, navigation and feedback OK");
  } finally { await browser.close(); }
})();
