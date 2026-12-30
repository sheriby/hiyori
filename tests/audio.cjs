const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { lookup, styles, cacheClip } = require("../scripts/voice-data.cjs");
const clips = require("../assets/n5-audio.json");

assert.equal(cacheClip("w85"), "w85_level1");
assert.equal(cacheClip("x1234567"), "x1234567_level1");

// Wave 8A: Shadowing gap persistence key & normalization guard (audioShadowing.ts).
const {
  SHADOW_GAP_STORAGE_KEY,
  DEFAULT_SHADOW_GAP,
  normalizeShadowGap,
} = require("../src/stores/audioShadowing.ts");
assert.equal(SHADOW_GAP_STORAGE_KEY, "hiyori-shadow-gap");
assert.equal(DEFAULT_SHADOW_GAP, 1.2);
assert.equal(normalizeShadowGap(1), 1);
assert.equal(normalizeShadowGap("1"), 1);
assert.equal(normalizeShadowGap("1.0"), 1);
assert.equal(normalizeShadowGap(1.2), 1.2);
assert.equal(normalizeShadowGap(" 1.2 "), 1.2);
assert.equal(normalizeShadowGap(1.5), 1.5);
assert.equal(normalizeShadowGap("1.5"), 1.5);
for (const bad of [0, -1, 0.8, 1.1, 2, NaN, Infinity, -Infinity, "", " ", "abc", null, undefined, {}, []]) {
  assert.equal(
    normalizeShadowGap(bad),
    1.2,
    `Expected invalid shadow gap ${JSON.stringify(bad)} to fall back to 1.2`,
  );
}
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
const clipSet = new Set(clips);

// Verify Android CourseAudio.java regex matches 100% of bundled N5 clips (including g<id>-<j> grammar audio).
const courseAudioJava = fs.readFileSync(
  path.join(__dirname, "../android/app/src/main/java/app/hiyori/study/CourseAudio.java"),
  "utf8",
);
const javaReMatch = courseAudioJava.match(/path\.matches\(\s*"([^"]+)"\s*\)/);
assert.ok(javaReMatch, "CourseAudio.java must define path.matches(...) allowlist");
const javaAllowRe = new RegExp("^" + javaReMatch[1].replaceAll("\\\\", "\\") + "$");
assert.ok(
  javaAllowRe.test("assets/voices/2/g0-0.mp3"),
  `CourseAudio.java regex must allow grammar audio g<id>-<j>.mp3 (got: ${javaReMatch[1]})`,
);

// Verify VoiceDialog castSamples avatars and audition clips all resolve to existing bundled MP3s.
const voiceDialogSrc = fs.readFileSync(
  path.join(__dirname, "../src/components/VoiceDialog.vue"),
  "utf8",
);
const castBlock = voiceDialogSrc.match(/const castSamples\s*=\s*\[([\s\S]*?)\];/);
assert.ok(castBlock, "VoiceDialog.vue must define castSamples");
const castEntries = [...castBlock[1].matchAll(/\{\s*[\s\S]*?key:\s*"([^"]+)"[\s\S]*?avatar:\s*"([^"]+)"[\s\S]*?clip:\s*"([^"]+)"[\s\S]*?\}/g)];
assert.ok(castEntries.length >= 4, `Expected >=4 castSamples in VoiceDialog.vue, got ${castEntries.length}`);
const meta = require("../data/course-meta.js");
const n5AudioCtx = {};
vm.runInNewContext(
  ["words", "grammar", "plan", "context", "n5"]
    .map((f) => fs.readFileSync(path.join(__dirname, "../data", f + ".js"), "utf8"))
    .join("\n") + "\nthis.N5_AUDIO = N5_AUDIO;",
  n5AudioCtx,
);
for (const [, key, avatar, clipId] of castEntries) {
  assert.ok(
    fs.existsSync(path.join(__dirname, "..", avatar)),
    `VoiceDialog castSample "${key}" missing avatar file: ${avatar}`,
  );
  const rec = n5AudioCtx.N5_AUDIO[clipId];
  assert.ok(rec, `VoiceDialog castSample "${key}" clip "${clipId}" missing from N5_AUDIO`);
  const [fileId, roleOrVoice] = rec;
  const actor =
    roleOrVoice === "a" || roleOrVoice === "b" || roleOrVoice === "reader"
      ? meta.voiceDefaults[roleOrVoice]
      : Number(roleOrVoice);
  const rel = `assets/voices/${actor}/${fileId}.mp3`;
  assert.ok(
    clipSet.has(rel) && fs.existsSync(path.join(__dirname, "..", rel)),
    `VoiceDialog castSample "${key}" clip "${clipId}" resolved to missing bundled file: ${rel}`,
  );
}

// Bounded-concurrency 240B alignment + MPEG sync + VOICEVOX 44-frame silent padding fingerprint check.
const SILENT_PADDING = 44 * 240;
(async () => {
  const queue = clips.slice();
  async function worker() {
    const headBuf = Buffer.allocUnsafe(SILENT_PADDING + 240);
    while (queue.length) {
      const file = queue.pop();
      const match = /^assets\/voices\/(\d+)\/(demo|sample|[wdg]\d+|[lkpsg]\d+-\d+)\.mp3$/.exec(file);
      assert.ok(match && styles.has(match[1]) && lookup(match[2]), file);
      assert.ok(javaAllowRe.test(file), `CourseAudio.java allowlist rejected bundled clip: ${file}`);
      assert.ok(fs.existsSync(file), "Missing " + file);
      const fh = await fs.promises.open(file, "r");
      let size, bytesRead;
      try {
        size = (await fh.stat()).size;
        ({ bytesRead } = await fh.read(headBuf, 0, Math.min(size, headBuf.length), 0));
      } finally {
        await fh.close();
      }
      assert.ok(size > 1500 && size % 240 === 0, `${file} bad size (${size}B)`);
      assert.equal(headBuf.readUInt16BE(0), 0xfff3, `${file} invalid MPEG header`);
      const sampleSlice = headBuf.subarray(0, bytesRead);
      assert.equal(speechBytes(sampleSlice), sampleSlice, `${file} contains legacy VOICEVOX silent padding`);
    }
  }
  await Promise.all(Array.from({ length: 24 }, worker));
  console.log(clips.length, "bundled N5 clips, CourseAudio.java allowlist & VoiceDialog castSamples checked");
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
