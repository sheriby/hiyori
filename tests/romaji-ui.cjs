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
        ["konnnichiha", "こんにちは"],
        ["honnya", "ほんや"],
        ["kanni", "かんい"],
        ["onnna", "おんな"],
        ["honnnya", "ほんにゃ"],
        ["shashin", "しゃしn"],
        ["shashinn", "しゃしん"],
        ["shashin'", "しゃしん"],
        ["shin'you", "しんよう"],
        ["nya", "にゃ"],
      ]) {
        await input.fill("");
        await input.pressSequentially(keys);
        assert.equal(await input.inputValue(), answer);
      }
      // Single 'n' must stay as 'n' until disambiguated by the next key.
      await input.fill("");
      await input.pressSequentially("n");
      assert.equal(await input.inputValue(), "n");
      await input.pressSequentially("i");
      assert.equal(await input.inputValue(), "に");
      await input.fill("");
      await input.pressSequentially("ten");
      assert.equal(await input.inputValue(), "てn");
      await input.pressSequentially("k");
      assert.equal(await input.inputValue(), "てんk");
      await input.pressSequentially("i");
      assert.equal(await input.inputValue(), "てんき");
      // Some IMEs commit without a final non-composing input event.
      async function commit(text) {
        await input.dispatchEvent("compositionstart", { bubbles: true });
        await input.evaluate((el, text) => {
          el.setRangeText(text, el.selectionStart, el.selectionEnd, "end");
          el.dispatchEvent(new InputEvent("input", {
            inputType: "insertCompositionText", isComposing: true, data: text,
          }));
        }, text);
        assert.ok((await input.inputValue()).endsWith(text));
        await input.dispatchEvent("compositionend", { data: text, bubbles: true });
      }
      await input.fill("");
      await commit("tenki");
      assert.equal(await input.inputValue(), "てんき");
      await input.fill("");
      await commit("n");
      await commit("ya");
      assert.equal(await input.inputValue(), "にゃ");
      await input.fill("");
      await commit("天気");
      assert.equal(await input.inputValue(), "天気");
      await input.fill("てんき");
      assert.equal(await input.inputValue(), "てんき");
      await input.fill("天気");
      assert.equal(await input.inputValue(), "天気");
      await input.fill("shashin");
      assert.equal(await input.inputValue(), "しゃしn");
      await input.pressSequentially("n");
      assert.equal(await input.inputValue(), "しゃしん");
      await input.fill("");
      await input.pressSequentially("tenka");
      await input.press("Backspace");
      await input.pressSequentially("ki");
      assert.equal(await input.inputValue(), "てんき");
      await input.fill("てき");
      await input.evaluate((el) => el.setSelectionRange(1, 1));
      await input.pressSequentially("n");
      assert.equal(await input.inputValue(), "てnき");
      assert.equal(await input.evaluate((el) => el.selectionStart), 2);
      await input.pressSequentially("a");
      assert.equal(await input.inputValue(), "てなき");
      await input.fill("てき");
      await input.evaluate((el) => el.setSelectionRange(1, 1));
      await input.pressSequentially("nn");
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

    // Listening dictation regressions: leading quote, substitution diff, mid-slot romaji,
    // n+i continuity, coordinate caret placement, cross-slot arrows, select-all backspace,
    // and Backspace history-back guard.
    await p.evaluate(() => (location.hash = "listen/3/1"));
    const writeBtn = p.locator('[data-do="write-line"]');
    await writeBtn.waitFor();
    await writeBtn.click();
    const dInput = p.locator(".dictate textarea");
    const slots = p.locator(".dictate-guide .d-slot");
    await dInput.waitFor();
    assert.equal(await slots.count(), 5);
    assert.equal(
      (await p.locator(".dictate-guide .d-punct-before").first().textContent()).trim(),
      "「",
    );

    const slotTexts = () =>
      slots.evaluateAll((els) =>
        els.map((el) =>
          [...el.querySelectorAll(".d-ch")].map((c) => c.textContent).join(""),
        ),
      );

    // Type continuously across bunsetsu boundaries including trailing n -> d transition.
    await dInput.focus();
    await dInput.pressSequentially("hoshizora");
    await dInput.pressSequentially("nokinoshitasan");
    assert.deepEqual((await slotTexts()).slice(0, 3), ["ほしぞら", "の", "きのしたさn"]);
    await dInput.pressSequentially("doyoubimo");
    await dInput.pressSequentially("hatarakimasuka");
    assert.deepEqual(await slotTexts(), [
      "ほしぞら",
      "の",
      "きのしたさん",
      "どようびも",
      "はたらきますか",
    ]);

    // Trailing 'n' must also finalize automatically on blur.
    await slots.nth(2).click();
    await p.keyboard.press("ControlOrMeta+a");
    await p.keyboard.press("Backspace");
    await dInput.pressSequentially("kinoshitasan");
    assert.equal((await slotTexts())[2], "きのしたさn");
    await p.locator(".ear-heading h2").click();
    assert.equal((await slotTexts())[2], "きのしたさん");

    // Replace ど with と via clear + retype, then check pure substitution diff (no spurious ＿).
    await slots.nth(3).click();
    await p.keyboard.press("ControlOrMeta+a");
    await p.keyboard.press("Backspace");
    assert.equal((await slotTexts())[2], "きのしたさん", "select-all backspace must not eat previous slot");
    await dInput.pressSequentially("toyoubimo");
    assert.deepEqual(await slotTexts(), [
      "ほしぞら",
      "の",
      "きのしたさん",
      "とようびも",
      "はたらきますか",
    ]);
    await p.click(".dictate-submit");
    assert.equal(await p.locator(".dictate-diff .d-wrong").textContent(), "と");
    assert.equal(await p.locator(".dictate-diff .d-miss").count(), 0);

    // Insert mid-slot 'u' right after と -> converts to う, keeps cursor at 2, leaves slot 4 intact.
    const yoBox = await slots.nth(3).locator(".d-ch").nth(1).boundingBox();
    await p.mouse.click(yoBox.x + 2, yoBox.y + yoBox.height / 2);
    await dInput.pressSequentially("u");
    assert.deepEqual(await slotTexts(), [
      "ほしぞら",
      "の",
      "きのしたさん",
      "とうようびも",
      "はたらきますか",
    ]);
    assert.equal(await dInput.evaluate((el) => el.selectionStart), 2);

    // Cross-slot ArrowLeft / ArrowRight navigation.
    const slot2Box = await slots.nth(2).boundingBox();
    await p.mouse.click(slot2Box.x + slot2Box.width - 2, slot2Box.y + slot2Box.height / 2);
    assert.equal(await dInput.evaluate((el) => el.selectionStart), 6);
    await p.keyboard.press("ArrowRight");
    assert.ok(await slots.nth(3).evaluate((el) => el.classList.contains("active")));
    assert.equal(await dInput.evaluate((el) => el.selectionStart), 0);
    await p.keyboard.press("ArrowLeft");
    assert.ok(await slots.nth(2).evaluate((el) => el.classList.contains("active")));
    assert.equal(await dInput.evaluate((el) => el.selectionStart), 6);

    // Clicking blank area outside .dictate-stage blurs, hides fake caret, and Backspace stays on page.
    await p.locator(".ear-heading h2").click();
    assert.equal(await p.locator(".dictate-guide .d-caret").count(), 0);
    await p.keyboard.press("Backspace");
    assert.equal(await p.evaluate(() => location.hash), "#listen/3/1");
    // Clicking inside .dictate-stage padding re-focuses and restores caret.
    const stageBox = await p.locator(".dictate-stage").boundingBox();
    await p.mouse.click(stageBox.x + 12, stageBox.y + stageBox.height - 10);
    assert.ok(await dInput.evaluate((el) => document.activeElement === el));
    assert.equal(await p.locator(".dictate-guide .d-caret").count(), 1);

    // Verify authored breakdown chunk parity on #listen/3/2 sentence 8 (今日の仕事は五時に終わります。五時半に寝ますか。).
    await p.evaluate(() => (location.hash = "listen/3/2/7"));
    await p.waitForFunction(
      () =>
        location.hash === "#listen/3/2/7" &&
        document.querySelectorAll(".dictate-guide .d-slot").length === 6,
    );
    await p.locator('[data-do="write-line"]').click();
    const hintBtn = p.locator(".d-hint-btn");
    await hintBtn.waitFor({ state: "visible" });
    for (let k = 0; k < 6; k++) await hintBtn.click();
    assert.deepEqual(await slotTexts(), [
      "きょうの",
      "しごとは",
      "ごじに",
      "おわります",
      "ごじはんに",
      "ねますか",
    ]);

    // Continuous n+i ("getsuyoubini") must stay together as げつようびに and click between よ|う hits index 3.
    await p.evaluate(() => {
      listening.lines = [
        ...listening.lines,
        ["ええ。{月曜日|げつようび}に{休|やす}みます。", "嗯。周一休息。"],
      ];
      listening.index = listening.lines.length - 1;
    });
    await p.waitForFunction(
      () => document.querySelectorAll(".dictate-guide .d-slot").length === 3,
    );
    await slots.nth(0).click();
    await dInput.pressSequentially("ee");
    await dInput.pressSequentially("getsuyoubini");
    assert.equal((await slotTexts())[1], "げつようびに");
    // Click near bottom edge of う (left side, between よ and う) -> cursor must land at 3, not 4 or end.
    const uBox = await slots.nth(1).locator(".d-ch").nth(3).boundingBox();
    await p.mouse.click(uBox.x + 2, uBox.y + uBox.height - 3);
    assert.ok(await slots.nth(1).evaluate((el) => el.classList.contains("active")));
    assert.equal(await dInput.evaluate((el) => el.selectionStart), 3);

    // Double-n "honnya" must commit ん and type ほんや (not ほんにゃ) in dictation.
    await p.evaluate(() => (location.hash = "listen/4/2/5"));
    await p.waitForFunction(
      () =>
        location.hash === "#listen/4/2/5" &&
        document.querySelectorAll(".dictate-guide .d-slot").length === 3,
    );
    if (!(await dInput.isVisible())) {
      await p.locator('[data-do="write-line"]').click();
      await dInput.waitFor();
    }
    await dInput.focus();
    await dInput.pressSequentially("hai");
    await dInput.pressSequentially("honnyahemo");
    await dInput.pressSequentially("ikimasu");
    assert.deepEqual(await slotTexts(), ["はい", "ほんやへも", "いきます"]);
    await p.click(".dictate-submit");
    assert.equal(await p.locator(".dictate-diff .d-wrong").count(), 0);
    assert.equal(await p.locator(".dictate-diff .d-miss").count(), 0);

    assert.deepEqual(errors, []);
    console.log("Live romaji typing, corrections, IME guard, dictation and submission OK");
  } finally {
    await browser.close();
  }
})();
