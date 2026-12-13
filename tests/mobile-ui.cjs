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
    const files = await page.evaluate(() =>
      LESSONS.map((_, i) => manifest.lessonFiles(i)),
    );
    assert.equal(files.length, 72);
    for (const clips of files)
      for (const file of clips)
        assert.ok(lookup(file.split("/").pop().slice(0, -4)), file);
    const n5 = await page.evaluate((lessons) => {
      const paths = [
        ...lessons.flat(),
        ...kana.flat().map(k => voiceSource(k.id, voices.reader).split("?")[0]),
        ...N5_DAILY.map((_, i) => voiceSource("d" + i, voices.reader).split("?")[0]),
        ...VOICE_STYLES.map(({id}) => voiceSource("demo", id).split("?")[0]),
      ];
      return [...new Set(paths)].sort();
    }, files.slice(0, 18));
    assert.deepEqual(n5, require("../assets/n5-audio.json"));
    const missing = await page.evaluate(
      paths => paths.filter(p => !mobileAudio.source(p)), n5,
    );
    assert.equal(missing.length, 0, "Missing offline audio " + missing.slice(0, 3));
    assert.ok(await page.evaluate(() => bundledAudio.every(p => !p.includes("/x"))));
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
    // Switching catalog tabs should not move the picker, action or first row.
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      let baseline;
      for (const [route, href] of [["words", "#flash"], ["lessons", "#roadmap"], ["grammar", "#quiz/grammar"]]) {
        await page.evaluate(route => location.hash = route, route);
        const toolbar = page.locator("#results .library-tools");
        await toolbar.locator(`a[href="${href}"]`).waitFor();
        assert.equal(await toolbar.locator("a").count(), 1);
        const layout = await toolbar.evaluate(bar => {
          const picker = bar.querySelector(".scope-picker");
          const action = bar.querySelector("a");
          const box = el => el.getBoundingClientRect();
          return [box(picker).x, box(picker).y, box(picker).height,
            box(action).right, box(action).y, box(action).height,
            getComputedStyle(action).backgroundImage, box(bar.nextElementSibling).top];
        });
        baseline ??= layout;
        assert.deepEqual(layout, baseline, route + " toolbar at " + width);
      }
    }
    assert.equal(await page.locator(".lesson-number").first().innerText(), "01");
    // Linux Chrome can omit the click from a Playwright tap after a CDP
    // swipe. Exercise the touch handlers here and native swipes separately.
    async function swipe(x, y, dx, dy = 0) {
      await page.evaluate(({ x, y, dx, dy }) => {
        const target = document.elementFromPoint(x, y);
        function send(type, progress) {
          const point = new Touch({
            identifier: 1, target, clientX: x + dx * progress, clientY: y + dy * progress,
          });
          const touches = type === "touchend" ? [] : [point];
          target.dispatchEvent(new TouchEvent(type, {
            bubbles: true, cancelable: true, touches, targetTouches: touches, changedTouches: [point],
          }));
        }
        send("touchstart", 0);
        for (let j = 1; j <= 5; j++) send("touchmove", j / 5);
        send("touchend", 1);
      }, { x, y, dx, dy });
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
    // The URL changes before hashchange replaces the tab bar. Only send
    // the next gesture once the destination tab is actually on screen.
    async function waitForTab(route) {
      await page.waitForURL("**/#" + route);
      await page.locator(`.tabbar .active[href="#${route}"]`).waitFor();
    }
    await swipeAcross(".tabbar", 1);
    assert.equal(await page.locator(".tabbar .active").getAttribute("href"), "#grammar");
    await swipeAcross("#results", -1);
    await waitForTab("lessons");
    await swipeAcross(".tabbar", 1);
    await waitForTab("grammar");
    await page.locator(".tab[href='#words']").tap();
    await waitForTab("words");
    await page.locator(".listrow").first().waitFor();
    assert.equal(await page.locator(".listrow .level-tag").count(), 0);
    await page.locator(".scope-picker").tap();
    await menuItem("全部等级").tap();
    await page.locator(".listrow .level-tag").first().waitFor();
    const aligned = await page.locator(".listrow").evaluateAll((rows) => {
      const box = (row, selector) => row.querySelector(selector).getBoundingClientRect();
      const mid = ({ y, height }) => y + height / 2;
      return rows.slice(0, 8).every((row) => {
        const word = box(row, ".word");
        const reading = box(row, ".reading");
        const tag = box(row, ".level-tag");
        const gloss = box(row, ".gloss");
        const play = box(row, "[data-do^='audio:']");
        const star = box(row, "[data-do^='star:']");
        return word.right < reading.left && reading.right < tag.left &&
          Math.abs(mid(word) - mid(tag)) < 1 && Math.abs(mid(word) - mid(reading)) < 1 &&
          gloss.left === word.left && gloss.top > word.bottom &&
          play.right < star.left && Math.abs(mid(play) - mid(star)) < 1;
      });
    });
    assert.ok(aligned);
    await page.locator(".scope-picker").tap();
    await menuItem("N5").tap();
    await page.locator("#nav a[href='#lessons']").tap();
    await page.locator(".scope-picker").waitFor();
    assert.equal(await page.locator("#query").isVisible(), false);
    await page.locator(".scope-picker").tap();
    await menuItem("搜索课文").tap();
    await page.fill("#query", "初次");
    const number = page.locator(".lesson-number").first();
    assert.equal((await number.innerText()).trim(), "01");
    const badge = await number.boundingBox();
    assert.equal(badge.width, badge.height);
    await page.locator(".searchbox button").tap();
    assert.equal(await page.locator("#query").isVisible(), false);
    await page.locator("#results a[href='#lesson/0']").first().tap();
    await page.locator(".scene-lines").waitFor();
    await swipeAcross(".scene-lines", 1);
    await page.locator('.scene-lines[data-scene="1"]').waitFor();
    await swipeAcross(".scene-lines", -1);
    await page.locator('.scene-lines[data-scene="0"]').waitFor();
    for (let n = 1; n < 6; n++) {
      await page.locator(".story-foot .phone-next").tap();
      await page.waitForFunction(previous => document.querySelector(".scene-lines")?.dataset.scene !== previous, String(n - 1));
      assert.equal(await page.locator(".scene-lines").getAttribute("data-scene"), String(n));
    }
    await swipeAcross(".scene-lines", 1);
    assert.equal(await page.locator(".scene-lines").getAttribute("data-scene"), "5");
    assert.match(await page.locator(".story-foot .phone-next").getAttribute("href"), /#point\//);
    await page.locator(".story-foot .phone-next").tap();
    const tabs = page.locator(".pattern-tabs");
    await tabs.waitFor();
    const activePattern = () => page.locator(".pattern-tabs .chosen, .application .explain-types .chosen").getAttribute("data-do");
    const bar = await tabs.boundingBox();
    await swipe(290, bar.y + bar.height / 2, -180);
    assert.equal(await activePattern(), "pattern:1");
    await swipe(90, 240, 180);
    assert.equal(await activePattern(), "pattern:0");
    await swipe(90, 240, 180);
    assert.equal(await activePattern(), "pattern:0");
    await tabs.locator("button").nth(3).tap();
    await tabs.locator('[data-do="pattern:3"].chosen').waitFor();
    await swipe(280, 240, -160);
    assert.equal(await activePattern(), "pattern:4");
    await swipe(280, 240, -160);
    assert.equal(await activePattern(), "pattern:5");
    await swipe(280, 240, -160);
    assert.equal(await activePattern(), "pattern:5");
    await swipe(200, 470, -20, -150);
    assert.equal(await activePattern(), "pattern:5");
    await swipeAcross(".explain-types", -1);
    assert.equal(await activePattern(), "pattern:4");
    await swipe(90, 240, 180);
    assert.equal(await activePattern(), "pattern:3");
    await page.locator(".lesson-picker").tap();
    await menuItem("盲听").tap();
    await page.locator(".album").waitFor();
    await swipeAcross(".album", 1);
    await page.waitForURL("**/#listen/0/1");
    await page.locator('.chapter-bar a.chosen[href="#listen/0/1"]').waitFor({state: "attached"});
    await swipeAcross(".album", -1);
    await page.waitForURL("**/#listen/0/0");
    await page.locator('.chapter-bar a.chosen[href="#listen/0/0"]').waitFor({state: "attached"});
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
    await page.locator(".dictate input").waitFor();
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
        assert.match(await rin.getAttribute("aria-label"), /凛/);
        assert.match(await mio.getAttribute("aria-label"), /美绪/);
        assert.ok((await rin.boundingBox()).x < (await mio.boundingBox()).x);
        const bubbles = page.locator(".scene-lines .dialogline > div");
        const bounds = () => bubbles.evaluateAll((list) =>
          list.slice(0, 2).map((el) => [el.offsetWidth, el.offsetHeight]),
        );
        const before = await bounds();
        for (const [index, avatar] of [rin, mio].entries()) {
          await avatar.tap();
          await page.locator(`.turn-${index}.current .chat-avatar.playing`).first().waitFor();
          const highlighted = await bubbles.evaluateAll((list) =>
            list.map((el) => getComputedStyle(el).boxShadow.includes("rgb(0, 122, 255)")),
          );
          assert.deepEqual(highlighted, highlighted.map((_, i) => i === index));
          assert.deepEqual(await bounds(), before);
        }
        await mio.tap();
        const translate = page.locator(".read-switches [data-do=trans]");
        await translate.tap();
        await page.locator(".scene-lines .hint").first().waitFor();
        assert.equal(await avatars.count(), 10);
        await translate.tap();
        await page.locator(".scene-lines [data-word]").first().tap();
        await page.locator("#lex-dialog[open] .lex-title").waitFor();
        assert.equal(await page.locator("#lex-dialog .lex-list").isVisible(), false);
        await page.evaluate(() =>
          document.querySelector("#lex-dialog").close(),
        );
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
    await page.setViewportSize({ width: 320, height: 700 });
    await page.evaluate(() => {
      db.review[0] = { due: 1 };
      db.grammarReview[0] = { due: 1 };
      db.mistakes.test = true;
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
      for (const name of ["系统键盘", "空格", "收起"]) {
        assert.equal(await keyFor(name).locator("svg").count(), 1);
      }
      await keyFor("收起").tap();
      assert.ok(await pad.isHidden());
      await field.tap();
      assert.ok(await pad.isVisible());
      for (const key of "tenka⌫ki") {
        await pad.getByText(key, { exact: true }).tap();
      }
      assert.equal(await field.inputValue(), "てんき");
      await keyFor("空格").tap();
      assert.equal(await field.inputValue(), "てんき ");
      await keyFor("退格").tap();
      await keyFor("系统键盘").tap();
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
    for (let i = 0; i < 18; i++) {
      await page.evaluate((i) => location.hash = "listen/" + i, i);
      await page.waitForFunction((i) =>
        route === "listen" && Number(arg) === i && document.querySelector(".n5-cover"), i);
      covers.add(await page.locator(".album").evaluate((el) => {
        const style = getComputedStyle(el);
        return style.backgroundImage + style.backgroundPosition;
      }));
    }
    assert.equal(covers.size, 18);
    await page.evaluate(() => location.hash = "lessons");
    await waitForTab("lessons");
    const touch = await page.context().newCDPSession(page);
    try {
      for (const [selector, direction, route] of [[".tabbar", 1, "grammar"], ["#results", -1, "lessons"]]) {
        const box = await page.locator(selector).boundingBox();
        const y = box.y + Math.min(box.height / 2, 240);
        for (let i = 0; i <= 5; i++) {
          const x = box.x + box.width / 2 + direction * (80 - 32 * i);
          await touch.send("Input.dispatchTouchEvent", {
            type: i ? "touchMove" : "touchStart", touchPoints: [{ x, y }],
          });
        }
        await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        await waitForTab(route);
      }
    } finally {
      await touch.detach();
    }
    await require("./section-flow.cjs")(browser, true);
    assert.deepEqual(errors, []);
    console.log("Mobile layout, lookup and 72 audio manifests OK");
  } finally {
    await browser.close();
  }
})();
