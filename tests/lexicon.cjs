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
