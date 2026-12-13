const assert = require("node:assert/strict");
const fs = require("node:fs");
const { lookup, styles, cacheClip } = require("../scripts/voice-data.cjs");
const clips = require("../assets/n5-audio.json");

assert.equal(cacheClip("w85"), "w85_level1");
assert.equal(cacheClip("x1234567"), "x1234567_level1");
assert.equal(clips.filter(path => /\/k[012]-/.test(path)).length, 104);
assert.deepEqual([...new Set(clips.filter(f => /\/[wglds]\d/.test(f))
  .map(f => f.split("/")[2]))].sort(), ["10", "11", "14", "2", "8"]);
assert.equal(clips.filter(f => /\/2\/w\d/.test(f)).length, 816);
assert.equal(new Set(clips).size, clips.length);
const { speechBytes } = require("../scripts/audio-bytes.cjs");
for (const file of clips) {
  const match = /^assets\/voices\/(\d+)\/(demo|[wdg]\d+|[lkps]\d+-\d+)\.mp3$/.exec(file);
  assert.ok(match && styles.has(match[1]) && lookup(match[2]), file);
  assert.ok(fs.existsSync(file), "Missing " + file);
  const audio = speechBytes(fs.readFileSync(file));
  assert.ok(audio.length > 1500 && audio.length % 240 === 0, file);
  assert.equal(speechBytes(audio), audio, file);
}
console.log(clips.length, "bundled N5 clips checked");
