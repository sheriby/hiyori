const assert = require("node:assert/strict");
const path = require("node:path");
const { compileLevel } = require("../scripts/course-compiler.cjs");
const { createAnnotator } = require("../scripts/ruby-annotator.cjs");
const { recordingsForLevel } = require("../scripts/level-recordings.cjs");
const { annotate } = createAnnotator({ level: "N5" });
const { map, clips } = recordingsForLevel(compileLevel({ dir: path.join(__dirname, "../docs/n5/v4") }), { prefix: "", annotate });

assert.ok(map["s0-0"], "首句必须有对应的新录音");
assert.equal(map["s0-0"][1], "a");
assert.equal(map["s0-1"][1], "b");
assert.equal(clips.get(map["s0-0"][0]), "おはよう！{１年|いちねん}{２組|にくみ}ですか。");
assert.equal(clips.get(map["s0-1"][0]), "あ、おはようございます。はい、{１年|いちねん}{２組|にくみ}です。");
assert.equal(Object.keys(map).filter((k) => /^t\d+-0$/.test(k)).length, 224);
assert.ok(map["e0-0-0"]);
assert.ok(map["th0-0-0"], "专题 01 必须生成可听音片段");
console.log("n5-audio v4 OK:", clips.size, "unique clips");
