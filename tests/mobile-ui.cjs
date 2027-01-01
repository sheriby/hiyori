// Run against a local static server serving the generated dist/ directory.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { lookup } = require("../scripts/voice-data.cjs");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.setDefaultTimeout(5000);
    await page.goto(process.env.HIYORI_URL || "http://127.0.0.1:5299/");
    await page.waitForFunction(() => typeof window.offlineLookup === "function");
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (
        url.origin === new URL(page.url()).origin &&
        !url.pathname.startsWith("/api/")
      )
        return route.continue();
      errors.push(url.pathname);
      return route.abort();
    });
    // A transient asset read failure must not poison the worker until restart.
    await page.route("**/dictionary.bin", (r) => r.abort(), { times: 1 });
    await assert.rejects(
      page.evaluate(() => offlineLookup("q=天気")),
      /Failed to fetch/,
    );
    await page.route("**/dictionary.bin", route => route.fulfill({
      body: require("node:zlib").gzipSync(Buffer.from("short")),
    }), { times: 1 });
    await assert.rejects(page.evaluate(() => offlineLookup("q=朝")), /词库大小异常/);
    const hit = await page.evaluate(
      async () => (await offlineLookup("q=天気")).items[0],
    );
    assert.equal(hit.kana, "てんき");
    const { outputFiles } = require("esbuild").buildSync({
      entryPoints: [require.resolve("../mobile/lesson.js")],
      bundle: true,
      globalName: "manifest",
      write: false,
    });
    await page.addScriptTag({ content: outputFiles[0].text });
    const { files, n4Ok } = await page.evaluate(() => ({
      files: LESSONS.slice(0, 24).map((_, i) => manifest.lessonFiles(i)),
      n4Ok: LESSONS.slice(24).every((_, k) => Array.isArray(manifest.lessonFiles(24 + k))),
    }));
    assert.equal(files.length, 24);
    assert.equal(n4Ok, true, "N4 manifest.lessonFiles must not throw");
    for (const clips of files)
      for (const file of clips)
        assert.ok(lookup(file.split("/").pop().slice(0, -4)), file);
    const grammarIds = [];
    for (let ch = 1; ch <= 7; ch++) {
      const mod = require(`../src/domain/levels/n5/grammar/ch${ch}.ts`);
      for (const entry of mod[`CH${ch}_ENTRIES`] || []) {
        entry.examples.forEach((_, j) => grammarIds.push(`g${entry.id}-${j}`));
        (entry.contrast?.pair || []).forEach((_, j) =>
          grammarIds.push(`g${entry.id}-${4 + j}`),
        );
      }
    }
    const n5 = await page.evaluate(([lessons, gIds]) => {
      const paths = [
        ...lessons.flat(),
        ...kana.flat().map(k => voiceSource(k.id, voices.reader).split("?")[0]),
        ...N5_DAILY.map((_, i) => voiceSource("d" + i, voices.reader).split("?")[0]),
        ...gIds.map(id => voiceSource(id, voices.reader).split("?")[0]),
        ...VOICE_STYLES.map(({id}) => voiceSource("demo", id).split("?")[0]),
      ];
      return [...new Set(paths)].sort();
    }, [files.slice(0, 24), grammarIds]);
    assert.deepEqual(n5, require("../assets/n5-audio.json"));
    const missing = await page.evaluate(
      paths => paths.filter(p => !mobileAudio.source(p)), n5,
    );
    assert.equal(missing.length, 0, "Missing offline audio " + missing.slice(0, 3));
    assert.deepEqual(await page.evaluate(() => [...bundledAudio].sort()), n5,
      "Only the course manifest is packaged, even with a populated synthesis cache");
    await page.evaluate(() => location.hash = "dictionary");
    const search = page.locator("#app .lex input");
    await search.fill("天気");
    const result = page.locator("#app .lex-row").first();
    await result.tap();
    await page.locator("#app .lex-title").waitFor();
    assert.ok((await page.locator("#app .lex-detail").boundingBox()).width > 300);
    await page.locator("#app [data-lex=results]").tap();
    assert.equal(await search.inputValue(), "天気");
    await result.waitFor();
    // Switching catalog tabs should go straight from tabbar to clean content with no redundant toolbar row.
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      let baseline;
      for (const route of ["words", "grammar"]) {
        await page.evaluate(route => location.hash = route, route);
        await page.locator("#results > *").first().waitFor();
        assert.equal(await page.locator("#results .library-tools").count(), 0);
        const top = await page.locator("#results").evaluate(el => Math.round(el.getBoundingClientRect().top));
        baseline ??= top;
        assert.equal(top, baseline, route + " top at " + width);
      }
    }
    // Practice tab owns both word flashcards and grammar fill-in-the-blank.
    await page.evaluate(() => location.hash = "practice");
    await page.locator('.drill-grid a[href="#flash"]').waitFor();
    await page.locator('.drill-grid a[href="#quiz/grammar"]').waitFor();
    assert.equal(await page.locator(".scope-picker").count(), 0);
    await page.evaluate(() => location.hash = "grammar");
    assert.equal(await page.locator(".lesson-number").first().innerText(), "01");
    const touch = await page.context().newCDPSession(page);
    async function swipe(x, y, dx, dy = 0) {
      const send = (type, touchPoints) =>
        touch.send("Input.dispatchTouchEvent", { type, touchPoints });
      await send("touchStart", [{ x, y }]);
      for (let j = 1; j <= 5; j++)
        await send("touchMove", [{ x: x + dx * j / 5, y: y + dy * j / 5 }]);
      await send("touchEnd", []);
    }
    async function swipeAcross(selector, direction) {
      const box = await page.locator(selector).first().boundingBox();
      const y = box.y + Math.min(box.height / 2, 240);
      const distance = Math.min(160, box.width * 0.7);
      await swipe(box.x + (box.width + direction * distance) / 2, y, -direction * distance);
    }
    const menuItem = (name) =>
      page
        .locator(".phone-sheet[open]")
        .getByRole("button", { name, exact: true });
    await page.locator(".tab[href='#words']").tap();
    await waitForTab("words");
    await swipeAcross(".tabbar", 1);
    await waitForTab("grammar");
    // The URL changes before hashchange replaces the tab bar. Only send
    // the next gesture once the destination tab is actually on screen.
    async function waitForTab(route) {
      await page.waitForURL("**/#" + route);
      await page.locator(`.tabbar .active[href="#${route}"]`).waitFor();
    }
    await swipeAcross("#results", -1);
    await waitForTab("words");
    await swipeAcross(".tabbar", 1);
    await waitForTab("grammar");
    await page.locator(".tab[href='#words']").tap();
    await waitForTab("words");
    await page.locator(".listrow").first().waitFor();
    assert.equal(await page.locator(".listrow .level-tag").count(), 0);
    await page.locator("#nav a[href='#lessons']").tap();
    await page.locator(".lessonmap").waitFor();
    assert.equal(await page.locator(".library-tools").count(), 0);
    const number = page.locator(".route-num").first();
    assert.equal((await number.innerText()).trim(), "01");
    const badge = await number.boundingBox();
    assert.ok(Math.abs(badge.width - badge.height) < 0.01, `badge not square: ${badge.width}x${badge.height}`);
    await page.locator('[data-do="course-index:0"]').tap();
    await page.locator("#index-dialog .section-entry").first().tap();
    await page.locator(".lesson-picker").tap();
    await page.waitForSelector("dialog.phone-sheet[open]");
    await page.locator('dialog.phone-sheet .sheet-steps [data-step="read"]').tap();
    await page.locator(".scene-lines").waitFor();
    await page.reload();
    const quickLookup = page.locator(".story-foot .touch-gloss");
    await quickLookup.tap();
    await page.locator(".glossary.expanded .gloss-list [data-line]").first().waitFor();
    const sheet = page.locator(".gloss-sheet[open]");
    await sheet.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
    assert.deepEqual(await sheet.boundingBox(), {x:0, y:422, width:390, height:422});
    await sheet.getByRole("button", {name:"收起速查"}).tap();
    await sheet.waitFor({state:"hidden"});
    assert.equal(await page.locator(".glossary").isVisible(), false);
    await swipeAcross(".scene-lines", 1);
    await page.locator('.scene-lines[data-scene="1"]').waitFor();
    assert.equal(await quickLookup.count(), 1);
    await swipeAcross(".scene-lines", -1);
    await page.locator('.scene-lines[data-scene="0"]').waitFor();
    for (let n = 1; n < 4; n++) {
      await swipeAcross(".scene-lines", 1);
      await page.waitForFunction(previous => document.querySelector(".scene-lines")?.dataset.scene !== previous, String(n - 1));
      assert.equal(await page.locator(".scene-lines").getAttribute("data-scene"), String(n));
    }
    await swipeAcross(".scene-lines", 1);
    await page.waitForSelector("[data-reading-source]");
    await swipe(280, 240, -180);
    await page.waitForSelector(".turn-prompt");
    await swipe(90, 240, 180);
    await page.waitForSelector("[data-reading-source]");
    await page.evaluate(()=>location.hash=N5Study.pointUrl(0,0));
    const tabs=page.locator(".rule-slider");
    await tabs.waitFor();
    const activePattern=()=>tabs.locator('[aria-pressed=true]').getAttribute("data-do");
    await swipe(280,240,-180);
    assert.equal(await activePattern(),"rule-page:1");
    await swipe(90,240,180);
    assert.equal(await activePattern(),"rule-page:0");
    await page.locator(".lesson-picker").tap();
    await page.waitForSelector("dialog.phone-sheet[open]");
    await page.locator('dialog.phone-sheet .sheet-steps [data-step="listen"]').tap();
    await page.locator(".album").waitFor();
    await swipeAcross(".album", 1);
    await page.waitForURL(/#(?:listen\/0\/1|lesson\/0\/1\/listen)/);
    await page.locator('.groupbar button.chosen[data-do="group:1"]').waitFor({state: "attached"});
    await swipeAcross(".album", -1);
    await page.waitForURL(/#(?:listen\/0\/0|lesson\/0\/0\/listen)/);
    await page.locator('.groupbar button.chosen[data-do="group:0"]').waitFor({state: "attached"});
    await swipeAcross(".segments", 1);
    assert.equal(await page.evaluate(() => listening.index), 1);
    await swipeAcross(".segments", -1);
    assert.equal(await page.evaluate(() => listening.index), 0);
    assert.equal(await page.evaluate(() => activeClip), "");
    const play = page.locator("[data-do=hear]");
    await page.evaluate(() =>
      Promise.all(
        document
          .querySelector(".listening")
          .getAnimations()
          .map((a) => a.finished),
      ),
    );
    const position = await play.boundingBox();
    await page.locator("[data-do=script]").tap();
    await page.locator(".ear-line [lang=ja]").waitFor();
    assert.ok(Math.abs(position.y - (await play.boundingBox()).y) < 2);
    await page.locator(".study-bar button:last-child").tap();
    await menuItem("听写").tap();
    await page.locator(".dictate textarea").waitFor();
    await swipeAcross(".segments", 1);
    assert.equal(await page.evaluate(() => listening.index), 0);
    for (const hash of [
      "lessons",
      "words",
      "kana",
      "grammar",
      "flash/lesson/0",
      "lesson/0/0",
      "listen/0",
      "practice",
      "quiz/daily",
      "roadmap",
      "saved",
    ]) {
      await page.evaluate((hash) => (location.hash = hash), hash);
      await page.waitForTimeout(250);
      assert.ok(
        await page.evaluate(
          () =>
            document.body.scrollWidth <= innerWidth &&
            app.scrollWidth <= app.clientWidth + 1,
        ),
        hash,
      );
      if (hash === "kana") {
        for (const type of ["kt", "kg"]) {
          await swipeAcross(`.filters:has([data-do="${type}:0"])`, 1);
          await page.locator(`.active[data-do="${type}:1"]`).waitFor();
        }
      }
      if (hash === "lesson/0/0") {
        const storyPlay = page.locator('.story-head [data-do^="story:"]');
        await storyPlay.tap();
        await page.locator('.story-head .playing[data-do^="story:"]').waitFor();
        const stopVisible = await storyPlay.locator("svg rect").isVisible();
        await storyPlay.tap();
        assert.ok(await storyPlay.locator("svg path").isVisible());
        const ruby = page.locator(".read-switches [data-do=ruby]");
        const modes = [];
        for (let i = 0; i < 3; i++) {
          await ruby.tap();
          modes.push(await ruby.textContent());
        }
        assert.deepEqual({ stopVisible, modes }, {
          stopVisible: true, modes: ["生词假名", "隐藏假名", "全部假名"],
        });
        const avatars = page.locator(".scene-lines .chat-avatar");
        assert.equal(await page.locator(".scene-lines .speaker").count(), 0);
        const rin = avatars.first();
        const mio = avatars.nth(1);
        assert.match(await rin.getAttribute("aria-label"), /心羽/);
        assert.match(await mio.getAttribute("aria-label"), /柚叶/);
        assert.ok((await rin.boundingBox()).x > (await mio.boundingBox()).x);
        const bubbles = page.locator(".scene-lines .dialogline > div");
        const bounds = () => bubbles.evaluateAll((list) =>
          list.slice(0, 2).map((el) => [el.offsetWidth, el.offsetHeight]),
        );
        const before = await bounds();
        for (const [index, avatar] of [rin, mio].entries()) {
          await avatar.tap();
          await page.locator(`.turn-${index === 0 ? 1 : 0}.current .chat-avatar.playing`).first().waitFor();
          const accentRgb = await page.evaluate(() => {
            const probe = document.createElement("span");
            probe.style.color = "var(--accent)";
            document.body.append(probe);
            const c = getComputedStyle(probe).color;
            probe.remove();
            return c;
          });
          const highlighted = await bubbles.evaluateAll((list, color) =>
            list.map((el) => getComputedStyle(el).boxShadow.includes(color)),
            accentRgb,
          );
          assert.deepEqual(highlighted, highlighted.map((_, i) => i === index));
          assert.deepEqual(await bounds(), before);
        }
        await mio.tap();
        const translate = page.locator(".read-switches [data-do=trans]");
        await translate.tap();
        await page.locator(".scene-lines .hint").first().waitFor();
        assert.equal(await avatars.count(), await page.evaluate(()=>STORIES[0].lines.length));
        await translate.tap();
        await page.locator(".scene-lines [data-word]").first().tap();
        await page.locator(".detail-pane:not([hidden]) .chunk-flow .chunk").first().waitFor();
        assert.equal(await page.locator("#lex-dialog[open]").count(), 0);
        await page.locator(".detail-pane [data-lookup]").first().tap();
        await page.locator("#lex-dialog[open] .lex-title").waitFor();
        assert.equal(await page.locator("#lex-dialog .lex-list").isVisible(), false);
        await page.evaluate(() =>
          document.querySelector("#lex-dialog").close(),
        );
        await page.locator('.detail-pane [data-do="clear-line"]').tap();
      }
    }
    await page.evaluate(() => {
      db.stars = ["w0", "w1", "g20", "s0-1", "l0"];
      render(false);
    });
    await swipeAcross(".saved-filters", 1);
    assert.equal(await page.locator(".saved-filters [aria-pressed=true]").getAttribute("value"), "w");
    assert.equal(await page.locator(".listrow:visible").count(), 2);
    await page.locator("[data-do='star:w0']").tap();
    assert.equal(await page.locator(".listrow:visible").count(), 1);
    await page.locator(".saved-filters [value=s]").tap();
    assert.equal(await page.locator(".listrow:visible").count(), 1);
    await touch.detach();
    await page.setViewportSize({ width: 320, height: 700 });
    await page.evaluate(() => {
      db.review[0] = { due: 1 };
      db.grammarReview[0] = { due: 1 };
      db.mistakes.test = { type: "word", i: 0 };
      location.hash = "practice";
    });
    await page.locator(".practice-review").waitFor();
    assert.equal(await page.locator(".daily-drill .actions a").count(), 1);
    assert.deepEqual(
      await page
        .locator(".practice-review a")
        .evaluateAll((rows) => rows.map((a) => a.hash)),
      ["#flash/due", "#quiz/revisit", "#quiz/wrong"],
    );
    assert.ok(
      await page
        .locator(".daily-drill")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    );
    const title = await page.locator(".daily-drill h2").boundingBox();
    const start = await page.locator(".daily-drill .primary").boundingBox();
    assert.equal(start.x, title.x);
    const count = await page.locator(".daily-drill .count").boundingBox();
    const review = await page.locator(".practice-review").boundingBox();
    assert.equal(count.x, title.x);
    const [titleText, labelText] = await page
      .locator(".daily-drill h2, .daily-drill .count")
      .evaluateAll((elements) =>
        elements.map((element) => {
          const range = document.createRange();
          range.selectNodeContents(element);
          return range.getBoundingClientRect().left;
        }),
      );
    assert.equal(titleText, count.x);
    assert.ok(labelText > titleText);
    assert.ok(count.y >= title.y + title.height - 1);
    assert.ok(start.y >= count.y + count.height);
    assert.ok(review.y >= start.y + start.height);
    assert.equal(review.x, start.x);
    assert.equal(review.width, start.width);
    assert.equal(
      await page
        .locator(".daily-drill")
        .evaluate((el) => getComputedStyle(el, "::after").gridColumnStart),
      "2",
    );
    await page.locator(".daily-drill .primary").tap();
    await page.waitForURL("**/#quiz/daily");
    await page.locator(".options").waitFor();
    for (let i = 0; i < 5; i++) {
      const choice = await page.evaluate((correct) => {
        const q = quiz.qs[quiz.idx];
        return q.opts.findIndex((option) => (option === q.ans) === correct);
      }, i > 0);
      await page.locator(".option").nth(choice).tap();
      await page.locator(`.feedback[data-correct="${i > 0}"]`).waitFor();
      await page.locator("[data-do=next]").tap();
    }
    await page.locator(".score-ring").waitFor();
    assert.equal(await page.locator(".score-ring").innerText(), "4 / 5");
    assert.equal(await page.locator(".session-result article").count(), 1);
    for (const mode of ["hear", "recall"]) {
      await page.evaluate((mode) => location.hash = "train/" + mode, mode);
      const field = page.locator(".drill-input");
      await field.waitFor();
      await page.evaluate((mode) => {
        drill.qs[0] = drillWord({ mode, w: WORDS.findIndex((w) => w[0] === "天気") });
        render(false);
      }, mode);
      assert.equal(await field.getAttribute("inputmode"), "none");
      const pad = page.locator(".romaji-pad");
      const keys = await pad.boundingBox();
      const actions = await page.locator(".practice-actions").boundingBox();
      const gap = keys.y - actions.y - actions.height;
      assert.ok(gap >= 8 && gap <= 16, "Dock keyboard below actions");
      assert.equal(keys.width, page.viewportSize().width);
      assert.ok(Math.abs(page.viewportSize().height - keys.y - keys.height) <= 1);
      const keyFor = (name) => pad.getByRole("button", { name, exact: true });
      for (const name of ["切换为系统键盘", "空格，确认或跳至下一词", "收起内置罗马音键盘"]) {
        assert.equal(await keyFor(name).locator("svg").count(), 1);
      }
      await keyFor("收起内置罗马音键盘").tap();
      assert.ok(await pad.isHidden());
      await field.tap();
      assert.ok(await pad.isVisible());
      for (const key of "tenka⌫ki") {
        await pad.getByText(key, { exact: true }).tap();
      }
      assert.equal(await field.inputValue(), "てんき");
      await keyFor("空格，确认或跳至下一词").tap();
      assert.equal(await field.inputValue(), "てんき ");
      await keyFor("退格删除，长按连续删除").tap();
      await keyFor("切换为系统键盘").tap();
      assert.equal(await field.getAttribute("inputmode"), "text");
      await page.getByText("内置键盘", { exact: true }).tap();
      assert.equal(await field.inputValue(), "てんき");
      await page.locator("[data-do=drill-check]").tap();
      await page.locator('.drill-result[data-correct="true"]').waitFor();
      assert.equal(await pad.count(), 0);
    }
    await page.evaluate(() => location.hash = "train/order");
    await page.locator(".tiles button").first().tap();
    await page.locator(".placed button").first().tap();
    const size = await page.evaluate(() => drill.qs.length);
    for (let i = 0; i < size; i++) {
      await page.locator("[data-do=drill-skip]").tap();
      await page.locator("[data-do=drill-next]").tap();
    }
    assert.equal(await page.locator(".session-result article").count(), size);
    await page.locator("[data-do=drill-retry]").tap();
    await page.locator(".tiles").first().waitFor();
    const covers = new Set();
    for (let i = 0; i < 24; i++) {
      await page.evaluate((i) => location.hash = "listen/" + i, i);
      await page.waitForFunction((i) =>
        route === "listen" && Number(arg) === i && document.querySelector(".n5-cover"), i);
      covers.add(await page.locator(".album").evaluate((el) => {
        const style = getComputedStyle(el);
        return style.backgroundImage + style.backgroundPosition;
      }));
    }
    assert.equal(covers.size, 24);
    await require("./section-flow.cjs")(browser, true);
    assert.deepEqual(errors, []);
    console.log("Mobile layout, lookup and 24 audio manifests OK");
  } finally {
    await browser.close();
  }
})();
