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
}
checkPlan();
