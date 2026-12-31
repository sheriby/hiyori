const assert = require("node:assert/strict");
const { search } = require("../scripts/search.cjs");
const { open, detail } = require("../scripts/lexicon.cjs");
const { lookup } = require("../scripts/voice-data.cjs");
assert.equal(open().prepare("select count(*) n from words").get().n, 217506);
for (const [word, qs] of Object.entries({
  食べる: "吃 食べる 食べなかった 食べている 食べてる taberu タベル たべる",
  見る: "看 みる",
  天気: "天气 tenki",
  今日: "kyou 今日",
  勉強: "勉強しました",
  コピー: "コピーする",
  すごい: "すげえ",
  わかる: "わかんない",
  する: "何してんの",
  行く: "行った",
  読む: "読んでる",
  ゆっくり: "ゆっくりと",
}))
  for (const q of qs.split(" "))
    assert.equal(search(q).items[0]?.word, word, q);
const entry = detail(1358280);
assert.deepEqual(lookup("x1358280"), ["食べる", "たべる"]);
assert.ok(entry.senses[1][0].includes("生活") && entry.kanji[0][0] === "食");
assert.ok(search("看").contrast.includes("診る"));
assert.equal(search("  ").items.length, 0);
console.log("Japanese and Chinese offline search OK");
for (const [q, read] of [
  ["は", "わ"],
  ["へ", "え"],
  ["を", "お"],
  ["の", "の"],
  ["ます", "ます"],
]) {
  const x = search(q).items[0];
  assert.equal(x.word, q);
  assert.equal(lookup("x" + x.id)[1], read);
}
const words = require("node:vm").runInNewContext(
  require("node:fs").readFileSync("data/words.js", "utf8") + "\nN5_WORDS",
);
// Verify all 674 core N5_WORDS exist in offline dictionary with matching reading & Chinese sense.
for (const [word, reading] of words) {
  assert.ok(
    search(word).items.some(({ id }) => {
      const x = detail(id);
      return (
        x.variants.includes(word) &&
        x.variants.includes(reading) &&
        x.senses[0][0].length
      );
    }),
    word,
  );
}
console.log(
  words.length +
    " N5 entries have matching spelling, reading and Chinese senses",
);

// Exercise the JSON boundary used by the Android reader.
async function checkPlan() {
  const { plan, query } = require("../scripts/search.cjs");
  const { statements, runAsync } = require("../scripts/lookup.cjs");
  const json = (value) => JSON.parse(JSON.stringify(value));
  const read = async (batch) =>
    json(batch.map(([key, ...args]) =>
      open().prepare(statements[key]).all(...args.map(String)),
    ));
  for (const params of [
    "q=看", "q=勉強しました", "q=は", "q=tenki", "id=1358280", "q=貸出カード", "id=9000064", "id=0", "q=",
  ]) {
    const url = new URL("https://localhost/?" + params);
    assert.deepEqual(json(await runAsync(plan(url), read)), json(query(url)));
  }
  // Legacy broadcast-club / anime-club synthetic course entries must be removed.
  assert.equal(detail(9000021), null, "Deprecated 放送部 (9000021) course entry must be removed");
  assert.equal(detail(9000146), null, "Deprecated アニメ部 (9000146) course entry must be removed");

  // Wave 5C blind-review A/B deinflection positive & anti-pollution regression gates.
  const positiveDeinflections = [
    ["食べさせられた", ["食べる"]],
    ["変更せざるを得ない", ["変更"]],
    ["見直されつつある", ["見直す"]],
    ["解けっこない", ["解く", "解ける"]],
    ["起こりかねない", ["起こる"]],
    ["忘れまい", ["忘れる"]],
    ["知らずに", ["知る"]],
    ["思わぬ", ["思う"]],
    ["せぬ", ["する"]],
    ["持ちきれっこない", ["持ち切る"]],
    ["食べちゃいけませんでした", ["食べる"]],
    ["行かなくてもかまいません", ["行く"]],
    ["食べなきゃいけません", ["食べる"]],
  ];
  for (const [q, expectedWords] of positiveDeinflections) {
    const items = search(q).items;
    assert.ok(
      items.some((x) => expectedWords.includes(x.word)),
      `Expected ${q} to deinflect to ${expectedWords.join("/")}, got ${JSON.stringify(items.slice(0, 5).map((x) => [x.word, x.hint]))}`,
    );
  }

  // Obligation vs prohibition semantic tag guard (must NOT mislabel obligation as "禁止").
  for (const [q, expectedWord] of [
    ["行かなくてはいけませんでした", "行く"],
    ["食べなくちゃいけません", "食べる"],
    ["食べなきゃいけません", "食べる"],
  ]) {
    const hit = search(q).items.find((x) => x.word === expectedWord);
    assert.ok(hit, `Expected ${q} to match ${expectedWord}`);
    assert.ok(
      String(hit.hint || "").includes("必须"),
      `Expected ${q} hint to include "必须", got: ${hit.hint}`,
    );
    assert.ok(
      !String(hit.hint || "").includes("禁止"),
      `Expected ${q} hint NOT to include "禁止", got: ${hit.hint}`,
    );
  }

  // Anti-pollution negative guards (prevent spurious する / まい / ず / ぬ false deinflections).
  const oshimai = search("おしまい").items;
  assert.ok(
    !oshimai.some((x) => x.word === "尾" || (x.word === "お" && /する/.test(x.hint || ""))),
    `おしまい must not pollute with 尾 or お [する 动词], got ${JSON.stringify(oshimai.slice(0, 6))}`,
  );
  const hanasaserareta = search("話させられた").items;
  assert.ok(hanasaserareta.some((x) => x.word === "話す"), "話させられた must match 話す");
  assert.ok(
    !hanasaserareta.some((x) => x.word === "話" && /する/.test(x.hint || "")),
    `話させられた must not pollute with noun 話 [する 动词], got ${JSON.stringify(hanasaserareta.slice(0, 6))}`,
  );
  for (const [q, forbiddenWords, hintPattern] of [
    ["うまい", ["売る", "う"], /まい/],
    ["あまい", ["ある"], /まい/],
    ["ちず", ["散る"], /ず/],
    ["まず", ["放る", "ん"], /ず/],
    ["きず", ["切る"], /ず/],
    ["きぬ", ["切る"], /ぬ/],
  ]) {
    const items = search(q).items;
    assert.ok(
      !items.some((x) => forbiddenWords.includes(x.word) && hintPattern.test(x.hint || "")),
      `${q} must not produce false deinflection ${forbiddenWords.join("/")} (${hintPattern}), got ${JSON.stringify(items.slice(0, 6))}`,
    );
  }
  console.log("Wave 5C deinflection positive & anti-pollution gates OK");

  // Wave 8A: Romaji deinflection & ranking gates (mattemasu -> 待つ, long-vowel shorthands, zero collateral damage).
  for (const [q, expectedTop] of [
    ["mattemasu", "待つ"],
    ["まってます", "待つ"],
    ["ohayo", "おはよう"],
    ["arigato", "ありがとう"],
    ["honto", "本当"],
    ["neko", "猫"],
    ["doko", "どこ"],
    ["hito", "人"],
  ]) {
    const items = search(q).items;
    assert.equal(
      items[0]?.word,
      expectedTop,
      `Expected top hit for "${q}" to be "${expectedTop}", got ${JSON.stringify(items.slice(0, 3).map((x) => [x.word, x.kana, x.hint]))}`,
    );
  }

  // Wave 8A: dictionaryConjugation.ts unit tests across all 6 POS classes, irregulars, nouns/null & Object.freeze safety.
  const { buildDictionaryConjugations } = require("../src/features/dictionary/dictionaryConjugation.ts");
  assert.equal(typeof buildDictionaryConjugations, "function");

  const byKey = (table) => Object.fromEntries(table.rows.map((r) => [r.key, r.form]));

  // Verify real SQLite JMdict entries for all 6 POS classes & irregulars (with deep Object.freeze immutability guard).
  const freezeEntry = (e) => {
    if (!e || typeof e !== "object") return e;
    if (Array.isArray(e.senses)) {
      e.senses.forEach((s) => Object.freeze(s));
      Object.freeze(e.senses);
    }
    return Object.freeze(e);
  };

  const realDictCases = [
    ["食べる", "一段", 10, { masu: "食べます", te: "食べて", nai: "食べない", ta: "食べた", imperative: "食べろ" }],
    ["待つ", "五段", 10, { masu: "待ちます", te: "待って", nai: "待たない", ta: "待った" }],
    ["行く", "五段", 10, { masu: "行きます", te: "行って", nai: "行かない", ta: "行った" }],
    ["する", "サ变", 10, { masu: "します", te: "して", nai: "しない", ta: "した", potential: "できる" }],
    ["来る", "カ变", 10, { masu: "来ます", te: "来て", nai: "来ない", ta: "来た" }],
    ["ある", "五段", 10, { masu: "あります", te: "あって", nai: "ない", ta: "あった" }],
    ["勉強", "サ变", 10, { masu: "勉強します", te: "勉強して", nai: "勉強しない", ta: "勉強した" }],
    ["コピー", "サ变", 10, { masu: "コピーします", te: "コピーして", nai: "コピーしない", ta: "コピーした" }],
    ["問う", "五段", 10, { masu: "問います", te: "問うて", nai: "問わない", ta: "問うた" }],
    ["愛する", "五段", 10, { masu: "愛します", te: "愛して", nai: "愛さない", ta: "愛した" }],
    ["信ずる", "サ变", 10, { masu: "信じます", te: "信じて", nai: "信じない", ta: "信じた" }],
    ["高い", "い形容词", 5, { negative: "高くない", past: "高かった", pastNegative: "高くなかった", te: "高くて", adverb: "高く" }],
    ["いい", "い形容词", 5, { negative: "よくない", past: "よかった", pastNegative: "よくなかった", te: "よくて", adverb: "よく" }],
    ["良い", "い形容词", 5, { negative: "良くない", past: "良かった", pastNegative: "良くなかった", te: "良くて", adverb: "良く" }],
    ["静か", "な形容词", 5, { negative: "静かじゃない", past: "静かだった", pastNegative: "静かじゃなかった", te: "静かで", adverb: "静かに" }],
  ];
  for (const [w, kindSubstr, rowCount, checks] of realDictCases) {
    const hit = search(w).items.find((x) => x.word === w) || search(w).items[0];
    assert.ok(hit, `Dictionary search failed for ${w}`);
    const entryObj = freezeEntry(detail(hit.id));
    const table = buildDictionaryConjugations(entryObj);
    assert.ok(table, `Expected conjugation table for ${w}`);
    assert.ok(
      table.kindLabel.includes(kindSubstr),
      `Expected ${w} kindLabel to include "${kindSubstr}", got "${table.kindLabel}"`,
    );
    assert.equal(table.rows.length, rowCount, `Expected ${rowCount} conjugation rows for ${w}`);
    const map = byKey(table);
    for (const [k, expected] of Object.entries(checks)) {
      assert.equal(map[k], expected, `${w}.${k}: expected "${expected}", got "${map[k]}"`);
    }
  }

  // Explicit frozen checks for 請う (u-onbin) & いらっしゃる (both kana & kanji headwords)
  const kouTable = buildDictionaryConjugations(
    freezeEntry({ word: "請う", kana: "こう", senses: [["请求", "五段动词 · 他动词"]] }),
  );
  assert.ok(kouTable && kouTable.rows.length === 10);
  assert.equal(byKey(kouTable).te, "請うて");
  assert.equal(byKey(kouTable).ta, "請うた");

  const irassharuKana = buildDictionaryConjugations(
    freezeEntry({ word: "いらっしゃる", kana: "いらっしゃる", senses: [["去；来；在", "五段动词 · 自动词"]] }),
  );
  assert.ok(irassharuKana && irassharuKana.rows.length === 10);
  assert.equal(byKey(irassharuKana).masu, "いらっしゃいます");
  assert.equal(byKey(irassharuKana).imperative, "いらっしゃい");

  const irassharuKanji = buildDictionaryConjugations(
    freezeEntry({ word: "居らっしゃる", kana: "いらっしゃる", senses: [["去；来；在", "五段动词 · 自动词"]] }),
  );
  assert.ok(irassharuKanji && irassharuKanji.rows.length === 10);
  assert.equal(byKey(irassharuKanji).masu, "居らっしゃいます");
  assert.equal(byKey(irassharuKanji).imperative, "居らっしゃい");

  // Pure nouns, null, undefined, and empty entries must return null with zero errors.
  const nekoHit = search("猫").items.find((x) => x.word === "猫");
  assert.ok(nekoHit);
  assert.equal(buildDictionaryConjugations(freezeEntry(detail(nekoHit.id))), null, "Pure noun 猫 must return null");
  assert.equal(buildDictionaryConjugations(null), null, "null must return null");
  assert.equal(buildDictionaryConjugations(undefined), null, "undefined must return null");
  assert.equal(buildDictionaryConjugations(freezeEntry({ word: "", kana: "", senses: [] })), null);

  // Wave 9B Blind-Review A 217,506-entry full-corpus conjugation regression gates:
  // P0-1: 1-kanji suru verbs (関する/達する/恋する) must use literary せよ/し得る (never ×しろ/×できる),
  //       while 2-kanji suru nouns (勉強/予約/確認/コピー) retain できる/しろ.
  for (const [w, stem] of [
    ["関する", "関"],
    ["達する", "達"],
    ["恋する", "恋"],
  ]) {
    const hit = search(w).items.find((x) => x.word === w);
    assert.ok(hit, `SQLite search missing ${w}`);
    const table = buildDictionaryConjugations(freezeEntry(detail(hit.id)));
    assert.ok(table && table.rows.length === 10, `Expected 10-form table for ${w}`);
    const map = byKey(table);
    assert.equal(map.imperative, stem + "せよ", `${w} imperative must be ${stem}せよ (not ${stem}しろ)`);
    assert.notEqual(map.imperative, stem + "しろ");
    assert.equal(map.potential, stem + "し得る", `${w} potential must be ${stem}し得る (not ${stem}できる)`);
    assert.notEqual(map.potential, stem + "できる");
  }
  for (const suruNoun of ["勉強", "予約", "確認", "コピー"]) {
    const hit = search(suruNoun).items.find((x) => x.word === suruNoun);
    assert.ok(hit, `SQLite search missing suru noun ${suruNoun}`);
    const table = buildDictionaryConjugations(freezeEntry(detail(hit.id)));
    assert.ok(table && table.kindLabel.includes("サ变") && table.rows.length === 10, `Expected 10-form suru verb for ${suruNoun}`);
    const map = byKey(table);
    assert.equal(map.potential, suruNoun + "できる", `${suruNoun} potential must be ${suruNoun}できる`);
    assert.equal(map.imperative, suruNoun + "しろ", `${suruNoun} imperative must be ${suruNoun}しろ`);
  }

  // P0-2 + P1-3: 暇[N5] must conjugate as な形容词 (never サ变动词); non-suru nouns/adverbs must return null.
  {
    const himaHit = search("暇").items.find((x) => x.word === "暇");
    assert.ok(himaHit, "SQLite search missing 暇");
    const himaTable = buildDictionaryConjugations(freezeEntry(detail(himaHit.id)));
    assert.ok(himaTable, "暇 must return a conjugation table");
    assert.ok(himaTable.kindLabel.includes("な形容词"), `暇 must be な形容词, got "${himaTable.kindLabel}"`);
    assert.ok(!himaTable.kindLabel.includes("サ变"), "暇 must NOT be classified as サ变动词");
    assert.equal(himaTable.rows.length, 5);
    assert.equal(byKey(himaTable).negative, "暇じゃない");
  }
  for (const nonConj of ["帽子", "お茶", "ノート", "科学", "仲良し", "すぐ", "まだ", "味", "茶"]) {
    const hit = search(nonConj).items.find((x) => x.word === nonConj);
    assert.ok(hit, `SQLite search missing ${nonConj}`);
    assert.equal(
      buildDictionaryConjugations(freezeEntry(detail(hit.id))),
      null,
      `Non-conjugable word "${nonConj}" must return null (not spurious suru verb)`,
    );
  }

  // P1-1 + P1-2: Compound 〜いい, compound keigo godan, and 〜てくれる vs ひねくれる.
  for (const [w, kana, wantNeg] of [
    ["居心地いい", "いごこちいい", "居心地よくない"],
    ["ダサかっこいい", "ダサかっこいい", "ダサかっこよくない"],
    ["かわいい", "かわいい", "かわいくない"],
  ]) {
    const t = buildDictionaryConjugations(freezeEntry({ word: w, kana, senses: [["形容词", "い形容词"]] }));
    assert.ok(t && t.rows.length === 5, `Expected 5-form adj-i table for ${w}`);
    assert.equal(byKey(t).negative, wantNeg, `${w} negative must be ${wantNeg}`);
  }
  for (const [w, kana, wantMasu] of [
    ["でござる", "でござる", "でございます"],
    ["ご覧なさる", "ごらんなさる", "ご覧なさいます"],
  ]) {
    const t = buildDictionaryConjugations(freezeEntry({ word: w, kana, senses: [["敬语", "五段动词 · 自动词"]] }));
    assert.ok(t && t.rows.length === 10, `Expected 10-form keigo godan table for ${w}`);
    assert.equal(byKey(t).masu, wantMasu, `${w} masu must be ${wantMasu}`);
  }
  {
    const dashite = buildDictionaryConjugations(
      freezeEntry({ word: "出してくれる", kana: "だしてくれる", senses: [["给拿出", "一段动词 · 他动词"]] }),
    );
    assert.ok(dashite && dashite.rows.length === 10);
    assert.equal(byKey(dashite).imperative, "出してくれ", "出してくれる imperative must be 出してくれ");

    const hinekureru = buildDictionaryConjugations(
      freezeEntry({ word: "ひねくれる", kana: "ひねくれる", senses: [["乖僻", "一段动词 · 自动词"]] }),
    );
    assert.ok(hinekureru && hinekureru.rows.length === 10);
    assert.equal(byKey(hinekureru).imperative, "ひねくれろ", "ひねくれる imperative must remain ひねくれろ");
  }

  console.log("Wave 8A+9B romaji ranking & dictionaryConjugation (6 POS + 217k-corpus P0/P1 guards) OK");

  // Wave 10A: Single-kanji compound search quality regression gate (preserve Chinese exact-sense top hits).
  for (const [kanji, mustInclude] of [
    ["新", ["新聞", "新しい"]],
    ["食", ["食べ物", "食べる"]],
    ["学", ["学校", "学生"]],
  ]) {
    const words = search(kanji).items.map((x) => x.word);
    for (const target of mustInclude) {
      assert.ok(
        words.includes(target),
        `Single-kanji search("${kanji}") must include "${target}", got ${JSON.stringify(words.slice(0, 12))}`,
      );
    }
  }
  {
    const denTop3 = search("電").items.slice(0, 3).map((x) => x.word);
    for (const target of ["電話", "電気", "電車"]) {
      assert.ok(
        denTop3.includes(target),
        `Single-kanji search("電") top 3 must include "${target}", got ${JSON.stringify(denTop3)}`,
      );
    }
  }
  assert.equal(search("吃").items[0]?.word, "食べる", 'Chinese search("吃") top hit must remain 食べる');
  assert.equal(search("看").items[0]?.word, "見る", 'Chinese search("看") top hit must remain 見る');
  console.log("Wave 10A single-kanji search quality gate OK");

  // Wave 12A: Deinflection ranking & false-positive regression gates.
  for (const [q, expectedTop, forbiddenWords = []] of [
    ["nomaserareta", "飲む", ["乗る", "載る"]],
    ["のませられた", "飲む", ["乗る", "載る"]],
    ["yomaserareta", "読む", ["寄る"]],
    ["saserareta", "する", ["差す"]],
    ["shitewaikenai", "する", ["知る", "刷る"]],
    ["shitewaikemasen", "する", ["知る", "刷る"]],
    ["tabetewaikenai", "食べる", []],
    ["nondewaikenai", "飲む", []],
    ["行ってわいけない", "行く", []],
  ]) {
    const items = search(q).items;
    assert.equal(
      items[0]?.word,
      expectedTop,
      `Wave 12: Expected #1 hit for "${q}" to be "${expectedTop}", got ${JSON.stringify(items.slice(0, 4).map((x) => [x.word, x.kana, x.hint]))}`,
    );
    for (const bad of forbiddenWords) {
      assert.ok(
        !items.some((x) => x.word === bad),
        `Wave 12: "${q}" must not pollute with "${bad}", got ${JSON.stringify(items.slice(0, 6).map((x) => [x.word, x.hint]))}`,
      );
    }
  }
  for (const [q, expectedTop] of [
    ["ikanakutewaikenai", "行く"],
    ["tabenakutewaikemasen", "食べる"],
  ]) {
    const items = search(q).items;
    assert.equal(
      items[0]?.word,
      expectedTop,
      `Wave 12: Expected #1 hit for "${q}" to be "${expectedTop}", got ${JSON.stringify(items.slice(0, 4).map((x) => [x.word, x.kana, x.hint]))}`,
    );
    assert.ok(
      String(items[0]?.hint || "").includes("必须"),
      `Wave 12: Expected "${q}" hint to include "必须", got: ${items[0]?.hint}`,
    );
    assert.ok(
      !String(items[0]?.hint || "").includes("禁止"),
      `Wave 12: Expected "${q}" hint NOT to include "禁止", got: ${items[0]?.hint}`,
    );
  }
  console.log("Wave 12A deinflection ranking & prohibition/obligation gates OK");

  // P1-A2: Simplified Chinese search ranking & Shinjitai mapping regression gates.
  {
    const ting = search("听").items;
    assert.equal(
      ting[0]?.word,
      "聞く",
      `Chinese search("听") #1 must be 聞く (not rare homograph 听 ポンド), got ${JSON.stringify(ting.slice(0, 5).map((x) => [x.word, x.kana, x.level]))}`,
    );
    const mai = search("卖").items;
    assert.ok(
      mai.slice(0, 2).some((x) => x.word === "売る"),
      `Chinese search("卖") top 2 must include 売る, got ${JSON.stringify(mai.slice(0, 5).map((x) => [x.word, x.level]))}`,
    );
    const yu = search("语").items;
    assert.ok(
      yu.slice(0, 2).some((x) => x.word === "言葉" || x.word === "語"),
      `Chinese search("语") top 2 must prioritize 言葉/語 over unranked ワード, got ${JSON.stringify(yu.slice(0, 5).map((x) => [x.word, x.level]))}`,
    );
    const guan = search("馆").items;
    assert.ok(
      guan.slice(0, 5).some((x) => x.word.includes("館")),
      `Chinese search("馆") top 5 must include 館 compounds, got ${JSON.stringify(guan.slice(0, 5).map((x) => [x.word, x.level]))}`,
    );
  }
  console.log("P1 Simplified Chinese ranking & Shinjitai mapping gates OK");
}
checkPlan();
