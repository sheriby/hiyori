const { chromium } = require("playwright");
const assert = require("node:assert/strict");

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const mobile = process.argv.includes("--mobile");
    const page = await browser.newPage(mobile ? {viewport:{width:390,height:844},isMobile:true,hasTouch:true} : {});
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(process.env.HIYORI_URL || (mobile ? "http://127.0.0.1:5299/" : "http://127.0.0.1:5286/"));
    for (const raw of ["{", '{"groups":{"0":{"passed":"bad"}}}', '{"version":99}']) {
      await page.evaluate(text => localStorage.setItem("hiyori-progress-3", text), raw);
      await page.reload();
      const after = await page.evaluate(() => {
        save();
        return localStorage.getItem("hiyori-progress-3");
      });
      assert.equal(after, raw, "Never overwrite unreadable or newer progress");
    }
    await page.evaluate(() => localStorage.setItem("hiyori-progress-3", JSON.stringify({
      stars: ["w0"], done: [0], groups: { 0: { passed: [0], sessions: {} } },
    })));
    await page.reload();
    await page.evaluate(() => save());
    await page.reload();
    const snapshot = await page.evaluate(() => db);
    assert.deepEqual(snapshot.groups[0].passed, [0]);
    assert.deepEqual(snapshot.stars, ["w0"]);
    assert.equal(snapshot.version, 2);
    assert.deepEqual(snapshot.skills.hear, {});
    async function manage() {
      if (mobile) await page.click(".profile-menu");
      await page.getByRole("button", {name:"进度备份", exact:true}).click();
    }
    await manage();
    await page.getByRole("button", {name:"备份到本机"}).click();
    await page.evaluate(() => localStorage.setItem("hiyori-progress-3", "{"));
    await page.reload();
    await manage();
    page.once("dialog", d => d.accept());
    await Promise.all([page.waitForEvent("load"), page.getByRole("button", {name:/恢复手动备份/}).click()]);
    assert.deepEqual(await page.evaluate(() => db.stars), ["w0"]);
    assert.equal(await page.evaluate(() => localStorage.getItem("hiyori-progress-3-damaged")), "{");
    // Populate all three review tracks. Keep room for both snapshot slots.
    const result = await page.evaluate(() => {
      const entry = Review.grade(null, true);
      for (const table of [db.review, db.skills.recall, db.skills.hear])
        for (let i = 0; i < WORDS.length; i++) table[i] = entry;
      const first = progress.save();
      db.review[1] = Review.grade(entry, false);
      return { saved: [first, progress.save(), progress.backup()], row: JSON.stringify(db.review[1]) };
    });
    assert.deepEqual(result.saved, [true, true, true]);
    await page.reload();
    assert.deepEqual(await page.evaluate(() => JSON.parse(JSON.stringify(db.review[1]))), JSON.parse(result.row));
    const wordTotal = await page.evaluate(() => WORDS.length);
    assert.ok(wordTotal >= 4970, "Expected >= 4970 words across N5-N2, got " + wordTotal);
    assert.equal(await page.evaluate(() => Object.keys(db.skills.hear).length), wordTotal);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})();
