// With the local Hiyori service running and Playwright installed.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const p = await browser.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(4000);
    await p.route("**/*.mp3*", (r) => r.abort());
    await p.goto(
      (process.env.HIYORI_URL || "http://127.0.0.1:5286/") + "#practice",
    );
    const input = p.locator(".drill-input");
    for (const mode of ["hear", "recall"]) {
      await p.click('a[href="#train/' + mode + '"]');
      await input.waitFor();
      await p.evaluate((mode) => {
        drill.qs = ["天気", "カメラ"].map((word) =>
          drillWord({ mode, w: WORDS.findIndex((row) => row[0] === word) }),
        );
        render(false);
      }, mode);
      for (const [keys, answer] of [
        ["gakkou", "がっこう"],
        ["konnichiha", "こんにちは"],
        ["shashin", "しゃしん"],
        ["shin'you", "しんよう"],
        ["nya", "にゃ"],
      ]) {
        await input.fill("");
        await input.pressSequentially(keys);
        assert.equal(await input.inputValue(), answer);
      }
      await input.fill("てんき");
      assert.equal(await input.inputValue(), "てんき");
      await input.fill("天気");
      assert.equal(await input.inputValue(), "天気");
      await input.fill("shashin");
      assert.equal(await input.inputValue(), "しゃしん");
      await input.fill("");
      await input.pressSequentially("tenka");
      await input.press("Backspace");
      await input.pressSequentially("ki");
      assert.equal(await input.inputValue(), "てんき");
      await input.fill("てき");
      await input.evaluate((el) => el.setSelectionRange(1, 1));
      await input.pressSequentially("n");
      assert.equal(await input.inputValue(), "てんき");
      assert.equal(await input.evaluate((el) => el.selectionStart), 2);
      await input.dispatchEvent("keydown", {
        code: "Enter",
        isComposing: true,
        bubbles: true,
      });
      assert.equal(await p.locator(".drill-result").count(), 0);
      await input.press("Enter");
      assert.equal(await p.evaluate(() => drill.qs[0].ok), true);
      await p.keyboard.press("Enter");
      await input.pressSequentially("kamera");
      assert.equal(await input.inputValue(), "カメラ");
      await p.click('[data-do="drill-check"]');
      assert.equal(await p.evaluate(() => drill.qs[1].ok), true);
      await p.click(".navlink[href='#practice']");
    }
    assert.deepEqual(errors, []);
    console.log("Live romaji typing, corrections, IME guard and submission OK");
  } finally {
    await browser.close();
  }
})();
