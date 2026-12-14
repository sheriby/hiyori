const assert = require("node:assert/strict");
const { recordings } = require("../scripts/n5-recordings.cjs");
const { map, clips } = recordings();

assert.ok(map["s0-0"], "首句必须有对应的新录音");
assert.equal(map["s0-0"][1], "a");
assert.equal(map["s0-1"][1], "b");
assert.equal(clips.get(map["s0-0"][0]), "おはようございます！");
assert.equal(clips.get(map["s0-1"][0]), "おはようございます。");
assert.equal(Object.keys(map).filter((k) => /^t\d+-0$/.test(k)).length, 208);
assert.ok(map["e0-0-0"]);
assert.ok(map["th0-0-0"], "专题 01 必须生成可听音片段");
console.log("n5-audio v3 OK:", clips.size, "unique clips");
