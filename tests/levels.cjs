const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const read = name => fs.readFileSync("data/" + name + ".js", "utf8");
const { courseStoreCode } = require("./helpers/load-course-store.cjs");
const init = courseStoreCode();
const inventory = vm.runInNewContext(
  ["words", "grammar", "context", "plan", "n5"].map(read).join("\n") +
  "\n" + require("../scripts/level-data.cjs")() + "\n" + init + "\n({ WORDS, GRAMMAR, LESSONS, CLOZE, CUES, LISTEN, offsets, loadedLevels, spellings, releaseLevels })",
);
const json = value => JSON.parse(JSON.stringify(value));
const { WORDS, GRAMMAR, LESSONS, CLOZE, CUES, LISTEN, offsets, loadedLevels, spellings } = inventory;
assert.equal(WORDS[0][0], "会う");
assert.equal(loadedLevels.size, 1);
const original = read("n4") + "\n" + read("advanced");
for (const s of [3, 1, 2]) {
  const prefix = "N" + (5 - s) + "_";
  const [words, grammar] = vm.runInNewContext(original +
    "\n[" + ["WORDS","GRAMMAR"].map(k => prefix + k) + "]");
  const { w, g } = offsets[s];
  const check = (rows, start, expected) =>
    assert.deepEqual(json(rows.slice(start, start + expected.length)), json(expected));
  check(WORDS, w, words);
  assert.equal(loadedLevels.has(s), true);
  assert.equal(loadedLevels.size, 2 + [3, 1, 2].indexOf(s));
  check(spellings, w, words.map(row => row[0]));
  check(GRAMMAR, g, grammar);
}
console.log("Lazy levels and stable course IDs OK");
inventory.releaseLevels(2);
assert.deepEqual([...loadedLevels], [0, 2]);
assert.equal(WORDS[offsets[1].w][0], "あ");
assert.equal(loadedLevels.has(1), true);
