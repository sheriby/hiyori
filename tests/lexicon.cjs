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
}
checkPlan();
