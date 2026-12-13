const assert = require("node:assert/strict");

module.exports = async function sectionFlow(browser, mobile) {
  const page = await browser.newPage(mobile
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
    : { viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(3500);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem("hiyori-auto", "off"));
  const url = process.env.HIYORI_URL || "http://127.0.0.1:" + (mobile ? 5299 : 5286) + "/";
  const click = action => page.locator(`[data-do="${action}"]`).click();
  await page.goto(url + "#flash/lesson/0");
  await page.waitForSelector(".word-card");
  await page.evaluate(() => {
    groupSession(0).pos = PLAN[0][0][0].length - 1;
    render(false);
  });
  await click("learn:1");
  assert.ok(await page.locator(".scene-lines").count(), "Last word opens the section text");
  await click("section-grammar");
  await page.waitForSelector(".pattern-form");
  await page.reload();
  await page.waitForSelector(".pattern-form");
  const forward = page.locator('[data-do="section-listen"]');
  const bounds = await forward.boundingBox();
  assert.ok(bounds.y + bounds.height <= page.viewportSize().height, "Listening button within viewport");
  await click("section-reading");
  await click("section-grammar");
  await click("section-listen");
  await page.waitForSelector(".ear");
  assert.equal(await page.evaluate(() => activeClip), "");
  await click("script");
  await click("trans");
  await page.waitForSelector(".ear-line .hint");
  await click("seek-next");
  assert.equal(await page.locator(".ear-line").innerText(), "");
  await page.reload();
  await page.waitForSelector(".ear");
  assert.equal(await page.evaluate(() => listening.index), 1);
  await page.evaluate(() => document.querySelector('[data-do="group:1"]').click());
  await page.waitForSelector(".word-card");
  await page.evaluate(() => document.querySelector('[data-do="group:0"]').click());
  await page.waitForSelector(".ear");
  assert.equal(await page.evaluate(() => listening.index), 1);
  // Browsing a different section, lesson or level must not move the home bookmark.
  await page.evaluate(() => document.querySelector('[data-do="group:2"]').click());
  await page.waitForSelector(".word-card");
  for (const [hash, selector] of [
    ["lesson/2/4", ".scene-lines"],
    ["listen/3/1", ".ear"],
    ["flash/lesson/4", ".word-card"],
    ["lesson/18", ".dialogline"],
    ["home", ".hero .primary"],
  ]) {
    await page.goto(url + "#" + hash);
    await page.waitForSelector(selector);
  }
  await page.reload();
  const resume = page.locator(".hero .primary");
  assert.equal(await resume.getAttribute("href"), "#flash/lesson/0");
  assert.match(mobile ? await resume.getAttribute("aria-label") : await resume.innerText(), /继续第 1 节.*盲听/);
  await resume.click();
  await page.waitForSelector(".ear");
  assert.equal(await page.evaluate(() => listening.index), 1);
  await click("start-section");
  await page.waitForSelector(".options");
  await page.reload();
  await page.waitForSelector(".options");
  assert.equal(await page.evaluate(() => quiz.type), "group");
  await page.evaluate(() => {
    const count = quiz.qs.length;
    for (let j = 0; j < count; j++) {
      const q = quiz.qs[quiz.idx];
      document.querySelector(`[data-do="answer:${q.opts.indexOf(q.ans)}"]`).click();
      document.querySelector('[data-do="next"]').click();
    }
  });
  await page.waitForSelector(".word-card");
  assert.deepEqual(await page.evaluate(() => passed(0)), [0]);
  for (const i of [1, 18, 36, 54]) {
    await page.goto(url + "#flash/lesson/" + i);
    await page.waitForSelector(".word-card");
    await page.evaluate(i => {
      groupSession(i).pos = PLAN[i][0][0].length + 1;
      render(false);
    }, i);
    await click("section-grammar");
    assert.equal(await page.locator(".rule .panel-head").count(),
      await page.evaluate(i => PLAN[i][0][1].length, i));
    await click("section-listen");
    assert.ok(await page.evaluate(i => JSON.stringify(listening.ids) ===
      JSON.stringify(episodes(i).length ? storyClips(6 * i) : passageClips(passageId(i, 0))), i));
  }
  // Old builds could save a browse-only lesson and even an empty section over a real session.
  await page.evaluate(() => {
    db.groups = { 3: { passed: [], active: 2, sessions: {
      1: { pos: 3 }, 2: { pos: 0 },
    } } };
    db.history[0] = { i: 5, step: 1 };
    selectStage(0);
    save();
    location.hash = "home";
  });
  await page.waitForSelector(".hero");
  assert.equal(await resume.getAttribute("href"), "#flash/lesson/3");
  await resume.click();
  await page.waitForSelector(".word-card");
  assert.equal(await page.evaluate(() => nextGroup(3)), 1);
  await page.goto(url + "#flash/lesson/5");
  await page.waitForSelector(".word-card");
  await click("learn:1");
  await page.goto(url + "#home");
  assert.equal(await resume.getAttribute("href"), "#flash/lesson/5");
  await page.evaluate(() => {
    db.groups[5].passed = [0, 1, 2, 3];
    delete db.groups[5].sessions[0];
    save();
  });
  await page.reload();
  assert.equal(await resume.getAttribute("href"), "#flash/lesson/5");
  assert.match(await page.innerText(".lesson-completion"), /4 \/ 6/);
  await resume.click();
  await page.waitForSelector('.scene-lines[data-scene="34"]');
  assert.equal(await page.locator(".groupbar button").count(), 6);
  await click("section-grammar");
  await page.reload();
  await page.waitForSelector(".chunked");
  if (mobile) assert.match(await page.innerText(".lesson-picker"), /长句拆解/);
  else assert.ok(await page.locator(".application .examples").evaluate(el =>
    el.offsetHeight - el.lastElementChild.offsetHeight < 120), "Compact example panel");
  await click("start-section");
  const answer = async () => {
    const index = await page.evaluate(() => {
      const q = quiz.qs[quiz.idx];
      return q.opts.indexOf(q.ans);
    });
    await click("answer:" + index);
    await click("next");
  };
  await answer();
  await page.reload();
  await page.waitForSelector(".options");
  assert.equal(await page.evaluate(() => quiz.idx), 1);
  await answer();
  await page.waitForSelector('.scene-lines[data-scene="35"]');
  await click("section-grammar");
  await click("section-listen");
  await click("seek-next");
  await page.reload();
  await page.waitForSelector(".ear");
  assert.equal(await page.evaluate(() => listening.index), 1);
  await click("section-reply");
  if (mobile) assert.match(await page.innerText(".lesson-picker"), /接话/);
  await page.locator(".scene-reply summary").click();
  await click("start-section");
  await answer();
  assert.deepEqual(await page.evaluate(() => passed(5)), [0, 1, 2, 3, 4, 5]);
  await page.goto(url + "#home");
  assert.equal(await resume.getAttribute("href"), "#quiz/read/5");
  await page.evaluate(() => {
    for (let i = 0; i < 18; i++) {
      for (const n of [4, 5]) {
        for (const q of groupTest(i, n).qs) {
          if (q.source[0] !== i * 6 + n || new Set(q.opts).size !== 3 || !q.opts.includes(q.ans))
            throw Error("Invalid section question " + q.id);
        }
      }
    }
    startQuiz("daily", "");
  });
  const before = await page.evaluate(() => JSON.stringify([db.history, db.groups]));
  for (let i = 0; i < 18; i++) {
    await page.goto(url + "#" + await page.evaluate(i => stepUrl(i, 2), i));
    await page.waitForSelector(".pattern-tabs");
    const tabs = page.locator(".pattern-tabs button");
    const types = page.locator(".explain-types button");
    assert.deepEqual(await types.allTextContents(), ["情景讲解", "长句拆解", "口语精讲"]);
    assert.deepEqual(await tabs.allTextContents(), await page.evaluate(i =>
      episodes(i).slice(0, 4).map(scene => scene.label), i));
    assert.ok(await page.locator(".pattern-tabs").evaluate(el =>
      el.scrollWidth <= el.clientWidth + 1 &&
      el.previousElementSibling.getBoundingClientRect().bottom <= el.getBoundingClientRect().top &&
      el.getBoundingClientRect().bottom <= document.querySelector(".rule").getBoundingClientRect().top
    ));
    await tabs.nth(2).click();
    await types.nth(1).click();
    assert.equal(await tabs.count(), 0);
    await page.waitForSelector(".chunked");
    assert.equal(await page.locator(".story-next a").first().getAttribute("href"), "#lesson/" + i + "/4");
    await page.locator(".story-next .primary").click();
    assert.equal(await page.innerText(".explain-types .chosen"), "口语精讲");
    assert.equal(await page.locator(".application article").count(), 2);
    assert.equal(await page.locator(".story-next .primary").getAttribute("href"), "#listen/" + i);
    assert.equal(await page.locator("[data-do^=section-]").count(), 0);
    await types.first().click();
    assert.equal(await page.locator(".pattern-tabs .chosen").getAttribute("data-do"), "pattern:2");
  }
  assert.equal(await page.evaluate(() => JSON.stringify([db.history, db.groups])), before);
  assert.deepEqual(errors, []);
  await page.close();
};
