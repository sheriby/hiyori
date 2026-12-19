const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { lookup, styles, cacheClip } = require("../scripts/voice-data.cjs");
const clips = require("../assets/n5-audio.json");

assert.equal(cacheClip("w85"), "w85_level1");
assert.equal(cacheClip("x1234567"), "x1234567_level1");
assert.equal(clips.filter(path => /\/k[012]-/.test(path)).length, 104);
assert.deepEqual([...new Set(clips.filter(f => /\/[wglds]\d/.test(f))
  .map(f => f.split("/")[2]))].sort(), ["10", "11", "13", "14", "2", "20", "46", "8"]);
assert.ok(clips.filter(f => /\/2\/w\d/.test(f)).length >= 674);
assert.equal(new Set(clips).size, clips.length);

// B8 regression: extra word clips must follow stable X-ID slots, not physical row order.
const additionsLen = vm.runInNewContext(
  fs.readFileSync(path.join(__dirname, "../data/context.js"), "utf8") + "\nADDITIONS.length",
);
const { compileLevel } = require("../scripts/course-compiler.cjs");
const { extra } = compileLevel({ dir: path.join(__dirname, "../docs/n5/v4") });
for (const { id, jp, kana } of extra) {
  const slot = 8000 + additionsLen + Number(id.slice(1)) - 1;
  assert.deepEqual(lookup("w" + slot), [jp, kana], `X slot mismatch for ${id} (${jp})`);
}

// Sentence synthesis regression: {何|なん} must not be stripped back to ambiguous kanji 何,
// and the second tuple item must provide the full kana reading for Open JTalk verification.
const { createAnnotator } = require("../scripts/ruby-annotator.cjs");
const { recordingsForLevel } = require("../scripts/level-recordings.cjs");
const { annotate } = createAnnotator({ level: "N5" });
const { map: recMap } = recordingsForLevel(compileLevel({ dir: path.join(__dirname, "../docs/n5/v4") }), { prefix: "", annotate });
const naniClip = Object.values(recMap).map((v) => v[0]).find((k) => lookup(k)?.[0]?.includes("なんですか？"));
const naniPair = lookup(naniClip);
assert.ok(naniPair && naniPair[0].includes("なんですか？"), `Expected なんですか？ in spoken text, got: ${naniPair?.[0]}`);
assert.ok(!/[一-龯々]/.test(naniPair[1]), `Expected pure-kana verification reading, got: ${naniPair?.[1]}`);

const { speechBytes } = require("../scripts/audio-bytes.cjs");
for (const file of clips) {
  const match = /^assets\/voices\/(\d+)\/(demo|[wdg]\d+|[lkpsg]\d+-\d+)\.mp3$/.exec(file);
  assert.ok(match && styles.has(match[1]) && lookup(match[2]), file);
  assert.ok(fs.existsSync(file), "Missing " + file);
  const audio = speechBytes(fs.readFileSync(file));
  assert.ok(audio.length > 1500 && audio.length % 240 === 0, file);
  assert.equal(speechBytes(audio), audio, file);
}
console.log(clips.length, "bundled N5 clips checked");
