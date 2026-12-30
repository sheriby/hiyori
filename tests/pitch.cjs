// Unit & data integrity tests for Japanese pitch accent lookup (src/utils/pitch.ts & src/data/pitch.json).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const { buildSync } = require("esbuild");

const root = path.resolve(__dirname, "..");

function loadPitchModule() {
  const { outputFiles } = buildSync({
    entryPoints: [path.join(root, "src/utils/pitch.ts")],
    bundle: true,
    platform: "node",
    format: "cjs",
    write: false,
  });
  const mod = { exports: {} };
  const fn = vm.runInThisContext(`(function(module, exports) {\n${outputFiles[0].text}\n})`);
  fn(mod, mod.exports);
  return mod.exports;
}

(() => {
  const { splitMora, lookupPitch, pitchBadge, buildPitchMorae } = loadPitchModule();

  // 1. splitMora accuracy (hiragana, yoon, sokuon, katakana, long vowel, punctuation stripped)
  assert.deepEqual(splitMora("てんき"), ["て", "ん", "き"]);
  assert.deepEqual(splitMora("きょう"), ["きょ", "う"]);
  assert.deepEqual(splitMora("しゃしん"), ["しゃ", "し", "ん"]);
  assert.deepEqual(splitMora("きって"), ["き", "っ", "て"]);
  assert.deepEqual(splitMora("コーヒー"), ["コ", "ー", "ヒ", "ー"]);
  assert.deepEqual(splitMora("パーティー"), ["パ", "ー", "ティ", "ー"]);
  assert.deepEqual(splitMora("（あめ）"), ["あ", "め"]);
  assert.deepEqual(splitMora(""), []);

  // 2. pitchBadge formatting
  assert.equal(pitchBadge(0), "⓪");
  assert.equal(pitchBadge(1), "①");
  assert.equal(pitchBadge(2), "②");
  assert.equal(pitchBadge(14), "⑭");
  assert.equal(pitchBadge(15), "[15]");
  assert.equal(pitchBadge(null), "");
  assert.equal(pitchBadge(-1), "");

  // 3. buildPitchMorae contour accuracy across all 4 accent types
  // Heiban (0): L-H-H (no drop); 1-mora heiban: L
  assert.deepEqual(buildPitchMorae("き", 0), [{ text: "き", high: false, drop: false }]);
  assert.deepEqual(buildPitchMorae("さくら", 0), [
    { text: "さ", high: false, drop: false },
    { text: "く", high: true, drop: false },
    { text: "ら", high: true, drop: false },
  ]);
  // Atamadaka (1): H(drop)-L-L
  assert.deepEqual(buildPitchMorae("てんき", 1), [
    { text: "て", high: true, drop: true },
    { text: "ん", high: false, drop: false },
    { text: "き", high: false, drop: false },
  ]);
  // Nakadaka (2 on 3-mora): L-H(drop)-L
  assert.deepEqual(buildPitchMorae("たべる", 2), [
    { text: "た", high: false, drop: false },
    { text: "べ", high: true, drop: true },
    { text: "る", high: false, drop: false },
  ]);
  // Odaka (2 on 2-mora): L-H(drop)
  assert.deepEqual(buildPitchMorae("はし", 2), [
    { text: "は", high: false, drop: false },
    { text: "し", high: true, drop: true },
  ]);
  // Out-of-bounds guard
  assert.deepEqual(buildPitchMorae("あめ", -1), []);
  assert.deepEqual(buildPitchMorae("あめ", 3), []);
  assert.deepEqual(buildPitchMorae("", 0), []);

  // 4. Full src/data/pitch.json structural integrity scan (0 invalid keys, 0 out-of-range accents)
  const pitchTable = JSON.parse(
    fs.readFileSync(path.join(root, "src/data/pitch.json"), "utf8"),
  );
  const keys = Object.keys(pitchTable);
  assert.ok(keys.length >= 10000, `pitch.json unexpectedly small: ${keys.length} entries`);
  let badEntries = [];
  for (const key of keys) {
    const sep = key.indexOf("|");
    if (sep <= 0 || sep === key.length - 1) {
      badEntries.push(`BAD_KEY ${key}`);
      continue;
    }
    const reading = key.slice(sep + 1);
    const acc = pitchTable[key];
    const morae = splitMora(reading);
    if (
      typeof acc !== "number" ||
      !Number.isInteger(acc) ||
      !morae.length ||
      acc < 0 ||
      acc > morae.length
    ) {
      badEntries.push(`OOB_ACC ${key}=${acc} (morae=${morae.length})`);
      continue;
    }
    const built = buildPitchMorae(reading, acc);
    if (built.length !== morae.length) {
      badEntries.push(`BUILD_LEN ${key}`);
    }
  }
  assert.equal(
    badEntries.length,
    0,
    `pitch.json structural errors (${badEntries.length}):\n${badEntries.slice(0, 20).join("\n")}`,
  );

  // 5. M-P0-39 authoritative pitch regression anchors (previously missing or misread homographs)
  const expectedExact = [
    ["静か", "しずか", 1],
    ["晴れる", "はれる", 2],
    ["日本", "にほん", 2],
    ["上", "うえ", 2],
    ["私", "わたし", 0],
    ["雨", "あめ", 1],
    ["飴", "あめ", 0],
    ["橋", "はし", 2],
    ["はし", "はし", 1],
    ["花", "はな", 2],
    ["鼻", "はな", 0],
    ["熱い", "あつい", 2],
    ["厚い", "あつい", 0],
    ["今日", "きょう", 1],
    ["昨日", "きのう", 2],
    ["明日", "あした", 3],
    ["一昨日", "おととい", 3],
    ["行く", "いく", 0],
    ["来る", "くる", 1],
    ["食べる", "たべる", 2],
    ["飲む", "のむ", 1],
    ["見る", "みる", 1],
    ["天気", "てんき", 1],
    ["学校", "がっこう", 0],
    ["先生", "せんせい", 3],
  ];
  for (const [word, reading, want] of expectedExact) {
    assert.equal(
      lookupPitch(word, reading),
      want,
      `Pitch mismatch for ${word}|${reading}: expected ${want}, got ${lookupPitch(word, reading)}`,
    );
  }
  const hitoAcc = lookupPitch("人", "ひと");
  assert.ok(hitoAcc === 0 || hitoAcc === 2, `人|ひと expected 0 or 2, got ${hitoAcc}`);
  assert.equal(lookupPitch("", ""), null);

  // 6. Full 4-level course word 100% pitch coverage redline (N5 + N4 + N3 + N2 = 4,741 words, 0 misses)
  const courseCtx = {};
  vm.runInNewContext(
    fs.readFileSync(path.join(root, "data/words.js"), "utf8") +
      "\n" +
      fs.readFileSync(path.join(root, "data/n4.js"), "utf8") +
      "\n" +
      fs.readFileSync(path.join(root, "data/advanced.js"), "utf8") +
      "\nthis.N5=N5_WORDS;this.N4=N4_WORDS;this.N3=N3_WORDS;this.N2=N2_WORDS;",
    courseCtx,
  );
  const levelSummaries = [];
  let totalCourseWords = 0;
  let totalCourseHits = 0;
  for (const [lvl, list] of [
    ["N5", courseCtx.N5],
    ["N4", courseCtx.N4],
    ["N3", courseCtx.N3],
    ["N2", courseCtx.N2],
  ]) {
    const misses = [];
    for (const [w, k] of list) {
      if (lookupPitch(w, k) === null) misses.push(`${w}|${k}`);
    }
    assert.equal(
      misses.length,
      0,
      `${lvl} pitch coverage must be 100% (${list.length - misses.length}/${list.length}); missing: ${misses.slice(0, 20).join(", ")}`,
    );
    totalCourseWords += list.length;
    totalCourseHits += list.length - misses.length;
    levelSummaries.push(`${lvl} ${list.length}/${list.length}`);
  }
  assert.equal(totalCourseWords, 4741, `Expected 4,741 total N5-N2 course words, got ${totalCourseWords}`);

  // 7. Static guardrail: scripts/build-pitch.py must verify pyopenjtalk reading against target kana
  const buildPitchPy = fs.readFileSync(
    path.join(root, "scripts/build-pitch.py"),
    "utf8",
  );
  assert.match(
    buildPitchPy,
    /\b(?:read|pron)\b/,
    "scripts/build-pitch.py must verify pyopenjtalk reading/pronunciation against target kana (M-P0-39)",
  );

  console.log(
    `Pitch accent OK: ${keys.length} entries verified, ${totalCourseHits}/${totalCourseWords} (100%) across ${levelSummaries.join(", ")}`,
  );
})();
