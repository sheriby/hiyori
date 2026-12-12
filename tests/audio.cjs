const assert = require("node:assert/strict");
const fs = require("node:fs");
const { lookup, styles } = require("../scripts/voice-data.cjs");
const clips = require("../assets/n5-audio.json");

assert.ok(clips.length > 0);
assert.equal(new Set(clips).size, clips.length);
const lead = fs.readFileSync("assets/voices/2/sample.mp3").subarray(0, 44 * 240);
for (const file of clips) {
  const match = /^assets\/voices\/(\d+)\/(demo|[wdg]\d+|[lkps]\d+-\d+)\.mp3$/.exec(file);
  assert.ok(match && styles.has(match[1]) && lookup(match[2]), file);
  assert.ok(fs.existsSync(file), "Missing " + file);
  const audio = fs.readFileSync(file);
  assert.ok(audio.length > lead.length + 1500 && audio.length % 240 === 0, file);
  assert.ok(audio.subarray(0, lead.length).equals(lead), file);
}
console.log(clips.length, "bundled N5 clips checked");
