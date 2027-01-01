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
  // Unified workspace must remove the old redundant "分节学" wrapper everywhere.
  assert.ok(!(await page.locator(".flowhead").innerText()).includes("分节学"), "No 分节学 in flowhead");
  if (mobile) {
    assert.equal(await page.locator(".section-stepper").count(), 0, "Mobile must NOT render extra top section-stepper bar");
  } else {
    const deskHeadGeo = await page.evaluate(() => {
      const fh = document.querySelector(".flowhead");
      const sp = document.querySelector(".section-picker");
      const ft = document.querySelector(".flowtabs");
      const fhr = fh.getBoundingClientRect();
      const spr = sp.getBoundingClientRect();
      const ftr = ft.getBoundingClientRect();
      return {
        fhHeight: fhr.height,
        sameRow: Math.abs((spr.top + spr.height / 2) - (ftr.top + ftr.height / 2)) <= 8,
        leftToRight: spr.right < ftr.left,
      };
    });
    assert.ok(deskHeadGeo.fhHeight <= 64, `Desktop flowhead should be single-row (<=64px), got ${deskHeadGeo.fhHeight}`);
    assert.ok(deskHeadGeo.sameRow && deskHeadGeo.leftToRight, `Desktop section-picker and flowtabs must sit on same row left-to-right: ${JSON.stringify(deskHeadGeo)}`);
    await page.locator(".section-picker").click();
    await page.waitForSelector(".section-popover.open");
    const popGeo = await page.evaluate(() => {
      const pop = document.querySelector(".section-popover.open");
      const applied = [...pop.querySelectorAll("button")].filter(b => /阅读|口语/.test(b.textContent || ""));
      const examIcon = pop.querySelector("a.exam-tab svg.icon");
      return {
        appliedCount: applied.length,
        appliedAllHaveIcon: applied.every(b => Boolean(b.querySelector("svg.icon")?.children.length)),
        hasExam: Boolean(pop.querySelector("a.exam-tab") && examIcon && examIcon.children.length > 0),
      };
    });
    assert.ok(popGeo.appliedCount >= 2 && popGeo.appliedAllHaveIcon && popGeo.hasExam, `Popover outline invalid: ${JSON.stringify(popGeo)}`);
    await page.keyboard.press("Escape");
    await page.waitForSelector(".section-popover.open", { state: "detached" });
    assert.match(await page.evaluate(() => location.hash), /^#(lesson|flash|point|listen)/, "Escape must close popover without leaving lesson");
  }
  const jumpStep = async (step) => {
    if (mobile) {
      await page.locator(".lesson-picker").tap();
      await page.waitForSelector("dialog.phone-sheet[open]");
      await page.locator(`dialog.phone-sheet .sheet-steps [data-step="${step}"]`).tap();
    } else {
      await page.locator(`.flowtabs [data-step="${step}"]`).click();
    }
  };
  // Word stepper: forward and backward inside the section word cards.
  assert.match(await page.locator(".word-stepper").innerText(), /^1\s*\/\s*\d+$/);
  await click("word-next");
  assert.match(await page.locator(".word-stepper").innerText(), /^2\s*\/\s*\d+$/);
  await click("word-prev");
  assert.match(await page.locator(".word-stepper").innerText(), /^1\s*\/\s*\d+$/);
  // Free jump across all 5 steps inside the same section, including exiting mid-quiz and returning.
  await jumpStep("grammar");
  await page.waitForSelector(".rule-main");
  await jumpStep("listen");
  await page.waitForSelector(".ear");
  await jumpStep("quiz");
  await page.waitForSelector(".options");
  await jumpStep("read");
  await page.waitForSelector(".scene-lines");
  assert.equal(await page.locator('[data-do^="tips:"]').count(), 0, "StoryReader must not render 提示 button");
  await jumpStep("quiz");
  await page.waitForSelector(".options");
  await page.goBack();
  await page.waitForSelector(".scene-lines");
  await jumpStep("words");
  await page.waitForSelector(".word-card");
  if (mobile) {
    await page.locator(".lesson-picker").tap();
    await page.waitForSelector("dialog.phone-sheet[open]");
    assert.ok(!(await page.locator("dialog.phone-sheet").innerText()).includes("分节学"), "No 分节学 in mobile outline sheet");
    assert.equal(await page.locator("dialog.phone-sheet .sheet-steps [data-step]").count(), 5, "Outline sheet must contain 5 step buttons");
    const sheetGeo = await page.evaluate(() => {
      const dlg = document.querySelector("dialog.phone-sheet");
      const title = document.querySelector(".sheet-title");
      const dr = dlg.getBoundingClientRect();
      const tr = title.getBoundingClientRect();
      const appliedBtns = [...dlg.querySelectorAll("section button")].filter(b => /阅读|口语/.test(b.textContent || ""));
      return {
        overflow: getComputedStyle(dlg).overflow,
        titleInside: tr.left >= dr.left - 0.5 && tr.right <= dr.right + 0.5 && tr.top >= dr.top - 0.5,
        appliedCount: appliedBtns.length,
        appliedAllHaveIcon: appliedBtns.every(b => Boolean(b.querySelector("svg.icon"))),
      };
    });
    assert.equal(sheetGeo.overflow, "hidden", "phone-sheet must clip child square corners");
    assert.ok(sheetGeo.titleInside, "sheet-title must fit inside phone-sheet bounds");
    assert.ok(sheetGeo.appliedCount >= 2 && sheetGeo.appliedAllHaveIcon, "All applied outline rows must have icons");
    await page.keyboard.press("Escape");
    await page.waitForSelector("dialog.phone-sheet[open]", { state: "detached" });
  }
  await page.evaluate(() => {
    const s = groupSession(0);
    s.pos = PLAN[0][0][0].length - 1;
    s.cardPos = PLAN[0][0][0].length - 1;
    render(false);
  });
  await click("learn:1");
  assert.ok(await page.locator(".scene-lines").count(), "Last word opens the section text");
  // Finishing all words must NOT lock the user out of word cards.
  await jumpStep("words");
  await page.waitForSelector(".word-card");
  await jumpStep("read");
  await page.waitForSelector(".scene-lines");
  await click("section-grammar");
  await page.waitForSelector(".rule-main");
  await page.reload();
  await page.waitForSelector(".rule-main");
  await page.locator('[data-do^="rule-page:"]').last().click();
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
    ["lesson/2/4", "[data-reading-source]"],
    ["listen/3/1", ".ear"],
    ["flash/lesson/4", ".word-card"],
    ["lesson/10/0", ".scene-lines"],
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
  const count = await page.evaluate(() => quiz.qs.length);
  for (let j = 0; j < count; j++) {
    const answerIndex = await page.evaluate(() => {
      const q = quiz.qs[quiz.idx];
      return q.opts.indexOf(q.ans);
    });
    await page.locator(`[data-do="answer:${answerIndex}"]:not([aria-disabled="true"])`).click();
    const nextBtn = page.locator('[data-do="next"]');
    await nextBtn.waitFor();
    await nextBtn.click();
    if (j + 1 < count) {
      await nextBtn.waitFor({ state: "detached" });
    }
  }
  await page.waitForSelector(".word-card");
  assert.deepEqual(await page.evaluate(() => passed(0)), [0]);
  for (const i of [1, 10, 18]) {
    await page.goto(url + "#flash/lesson/" + i);
    await page.waitForSelector(".word-card");
    await page.evaluate(i => {
      groupSession(i).pos = PLAN[i][0][0].length + 1;
      render(false);
    }, i);
    await click("section-grammar");
    const isPack = await page.evaluate(i => episodes(i).length > 0, i);
    if (isPack) {
      if (await page.locator(".rule-slider button").count())
        await page.locator(".rule-slider button").last().click();
      assert.equal(await page.locator(".rule-main").count(), 1);
    } else assert.equal(await page.locator(".rule .panel-head").count(),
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
  await page.waitForSelector("[data-reading-source]");
  assert.equal(await page.locator(".groupbar button").count(), 6);
  if (mobile) {
    await click("sheet-next");
  } else {
    assert.equal(
      await page.locator('[data-do="sheet-next"]').count(),
      0,
      "UI-P1-04: desktop split reading hides redundant sheet-next before answering",
    );
  }
  for(let k=0;k<3;k++){
    await click("sheet-pick:0");
    await click("sheet-next");
    if(k===0)await page.reload();
    if(k===0)await page.waitForSelector(".sheet-choices");
  }
  assert.equal(await page.locator(".sheet-task .lesson-rule").count(),3);
  await click("sheet-done");
  for(let k=0;k<3;k++){
    await click("sheet-next");
    await click("sheet-speak:0");
    await page.waitForSelector(".sheet-task .turn-prompt");
    await click(k===2?"sheet-done":"sheet-next");
  }
  assert.deepEqual(await page.evaluate(()=>passed(5)),[0,1,2,3,4,5]);
  await page.goto(url+"#home");
  assert.equal(await resume.getAttribute("href"), "#quiz/read/5");
  const before = await page.evaluate(() => JSON.stringify([db.history, db.groups]));
  for(let i=0;i<24;i++){
    await page.goto(url + "#" + await page.evaluate(i => stepUrl(i, 2), i));
    await page.waitForSelector(".rule-main");
    assert.equal(await page.locator(".rule-main").count(),1);
    assert.equal(await page.locator(".groupbar button").count(),6);
    assert.ok(await page.locator(".rule-example, .gp-demo, .gp-ex-item").count()>=1);
    assert.equal(await page.locator(".sheet-footer a").first().getAttribute("href"),"#lesson/"+i+"/0");
  }
  assert.equal(await page.evaluate(() => JSON.stringify([db.history, db.groups])), before);
  assert.deepEqual(errors, []);
  await page.close();
};
