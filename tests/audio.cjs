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

// Wave 14 permanent pure-SBV2 binary integrity gate across ALL 3,390 assets/voices/*/*.mp3:
//   - Exact 1:1 disk parity with assets/n5-audio.json (no rogue/unlisted MP3s)
//   - Zero ID3 / Xing / Info dirty headers
//   - Strict MPEG-2 Layer III 24kHz mono 80kbps frame sync across EVERY 240B frame (size >= 1440 && size % 240 === 0)
//   - Zero legacy VOICEVOX 44-frame silent padding fingerprints
const rootDir = path.resolve(__dirname, "..");
const voicesRoot = path.join(rootDir, "assets/voices");
const diskMp3s = [];
for (const entry of fs.readdirSync(voicesRoot, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  for (const name of fs.readdirSync(path.join(voicesRoot, entry.name))) {
    if (name.endsWith(".mp3")) diskMp3s.push(`assets/voices/${entry.name}/${name}`);
  }
}
assert.equal(
  diskMp3s.length,
  clips.length,
  `Disk assets/voices/*/*.mp3 count (${diskMp3s.length}) must match assets/n5-audio.json (${clips.length})`,
);
for (const rel of diskMp3s) {
  assert.ok(clipSet.has(rel), `Unlisted MP3 file on disk outside assets/n5-audio.json: ${rel}`);
}

const ID3_TAG = Buffer.from("ID3");
const XING_TAG = Buffer.from("Xing");
const INFO_TAG = Buffer.from("Info");

(async () => {
  const queue = clips.slice();
  let totalFramesChecked = 0;
  async function worker() {
    while (queue.length) {
      const file = queue.pop();
      const match = /^assets\/voices\/(\d+)\/(demo|sample|[wdg]\d+|[lkpsg]\d+-\d+)\.mp3$/.exec(file);
      assert.ok(match && styles.has(match[1]) && lookup(match[2]), file);
      assert.ok(javaAllowRe.test(file), `CourseAudio.java allowlist rejected bundled clip: ${file}`);
      const absPath = path.join(rootDir, file);
      assert.ok(fs.existsSync(absPath), "Missing " + file);
      const buf = await fs.promises.readFile(absPath);
      const size = buf.length;
      assert.ok(size >= 1440 && size % 240 === 0, `${file} bad size (${size}B; must be >= 1440 and 240B-aligned)`);
      assert.ok(!buf.subarray(0, 3).equals(ID3_TAG), `${file} contains forbidden ID3 header`);
      const firstFrame = buf.subarray(0, 240);
      assert.ok(!firstFrame.includes(XING_TAG), `${file} contains forbidden Xing VBR header`);
      assert.ok(!firstFrame.includes(INFO_TAG), `${file} contains forbidden Info VBR header`);
      // Verify MPEG-2 Layer III 24kHz mono 80kbps leading frame header (0xFFF3, bitrate=80kbps/24kHz=0x94, mono=0xC0 mask)
      assert.equal(buf.readUInt16BE(0), 0xfff3, `${file} invalid MPEG-2 Layer III sync header`);
      assert.equal(buf[2] & 0xfc, 0x94, `${file} unexpected MPEG-2 bitrate/sample-rate byte 0x${buf[2].toString(16)} (expected 80kbps/24kHz)`);
      assert.equal(buf[3] & 0xc0, 0xc0, `${file} expected mono channel mode (got 0x${buf[3].toString(16)})`);
      // Verify EVERY 240-byte frame across the entire file begins with a valid MPEG-2 Layer III sync word
      for (let off = 0; off < size; off += 240) {
        assert.ok(
          buf[off] === 0xff && (buf[off + 1] & 0xfe) === 0xf2,
          `${file} corrupted MPEG-2 frame sync at offset ${off}`,
        );
        totalFramesChecked++;
      }
      assert.equal(speechBytes(buf), buf, `${file} contains legacy VOICEVOX 44-frame silent padding`);
    }
  }
  await Promise.all(Array.from({ length: 24 }, worker));
  console.log(
    `${clips.length} bundled pure-SBV2 clips (${totalFramesChecked} MPEG-2 240B frames, 0 ID3/Xing/Info, 0 VOICEVOX), CourseAudio.java allowlist & VoiceDialog castSamples checked`,
  );
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
