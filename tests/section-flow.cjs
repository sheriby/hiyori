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
  assert.deepEqual(errors, []);
  await page.close();
};
