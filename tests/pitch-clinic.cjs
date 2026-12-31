// Unit & asset integrity gate for Wave 10 Pitch Accent Clinic (src/domain/pitchClinic.ts).
// Verifies:
//   1. 4 pitch classes x 4 samples = 16 words & 7 homophone pairs x 2 = 14 words -> 30 unique clips
//   2. 100% of ALL_PITCH_CLINIC_CLIPS hit assets/n5-audio.json and exist on disk under assets/voices/2/*.mp3
//   3. 100% of all 30 words' accent numbers match src/data/pitch.json
//   4. 20 consecutive rounds of buildPitchClinicQuiz(10): unique options, valid answerIndex, valid compareClips, 0 redundant X（X） parens
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const {
  PITCH_CLASS_GUIDES,
  PITCH_HOMOPHONE_PAIRS,
  ALL_PITCH_CLINIC_CLIPS,
  buildDynamicPitchPool,
  buildPitchClinicQuiz,
} = require("../src/domain/pitchClinic.ts");
const n5AudioList = require("../assets/n5-audio.json");
const pitchJson = require("../src/data/pitch.json");

// 1. Structural inventory: 4 classes x 4 samples = 16, 7 pairs x 2 = 14 -> 30 unique clips
assert.equal(PITCH_CLASS_GUIDES.length, 4, "Expected 4 Tokyo pitch accent classes");
const classSamples = PITCH_CLASS_GUIDES.flatMap((g) => {
  assert.equal(g.samples.length, 4, `Expected 4 sample words in pitch class ${g.key}`);
  return g.samples;
});
assert.equal(classSamples.length, 16);

assert.equal(PITCH_HOMOPHONE_PAIRS.length, 7, "Expected 7 minimal homophone pairs");
const pairById = new Map(PITCH_HOMOPHONE_PAIRS.map((p) => [p.id, p]));
for (const nonIsolatable of ["hana", "fuku"]) {
  const pair = pairById.get(nonIsolatable);
  assert.ok(pair, `Expected homophone pair "${nonIsolatable}" in PITCH_HOMOPHONE_PAIRS`);
  assert.equal(
    pair.audibleInIsolation,
    false,
    `Pair "${nonIsolatable}" must set audibleInIsolation === false (indistinguishable or devoiced in single-word citation form)`,
  );
}
const nonAudiblePairClips = new Set(
  PITCH_HOMOPHONE_PAIRS.filter((p) => !p.audibleInIsolation).flatMap((p) => [p.left.clip, p.right.clip]),
);

const pairSides = PITCH_HOMOPHONE_PAIRS.flatMap((p) => {
  assert.ok(p.left && p.right, `Pair ${p.id} missing left/right`);
  assert.notEqual(
    p.left.accent,
    p.right.accent,
    `Homophone pair ${p.id} must have distinct accent numbers`,
  );
  return [p.left, p.right];
});
assert.equal(pairSides.length, 14);

assert.equal(ALL_PITCH_CLINIC_CLIPS.length, 30, "Expected 30 unique pitch clinic clips");
assert.equal(new Set(ALL_PITCH_CLINIC_CLIPS).size, 30, "ALL_PITCH_CLINIC_CLIPS must be unique");

// 2. 100% of ALL_PITCH_CLINIC_CLIPS exist in assets/n5-audio.json and on disk at assets/voices/2/<clip>.mp3
const manifestSet = new Set(n5AudioList);
for (const clip of ALL_PITCH_CLINIC_CLIPS) {
  const rel = `assets/voices/2/${clip}.mp3`;
  assert.ok(
    manifestSet.has(rel),
    `Pitch clinic clip "${clip}" missing from assets/n5-audio.json (expected ${rel})`,
  );
  const abs = path.join(root, rel);
  assert.ok(fs.existsSync(abs), `Pitch clinic audio file missing on disk: ${rel}`);
  assert.ok(fs.statSync(abs).size > 1500, `Pitch clinic audio file suspiciously small: ${rel}`);
}

// 3. 100% of all 30 words' accent numbers match src/data/pitch.json
const allEntries = [...classSamples, ...pairSides];
assert.equal(allEntries.length, 30);
for (const item of allEntries) {
  const key = `${item.word}|${item.kana}`;
  const expected = pitchJson[key] ?? pitchJson[item.kana];
  assert.equal(
    item.accent,
    expected,
    `Pitch accent mismatch for ${key}: pitchClinic has ${item.accent}, src/data/pitch.json has ${expected}`,
  );
}

// 4. 20 consecutive rounds of buildPitchClinicQuiz(10) + Wave 10D Blind-Review A phonetics redlines
const clipSet = new Set(ALL_PITCH_CLINIC_CLIPS);
const DUP_PAREN_RE = /([^（）()\s]+)（\1）/;
let pitchClassChecked = 0;
let atsuiChecked = 0;

for (let round = 0; round < 20; round++) {
  const qs = buildPitchClinicQuiz(10);
  assert.equal(qs.length, 10, `Round ${round}: expected 10 questions, got ${qs.length}`);
  const seenIds = new Set();
  for (const [qi, q] of qs.entries()) {
    const tag = `Round ${round} Q${qi + 1} (${q.id})`;
    assert.ok(!seenIds.has(q.id), `${tag}: duplicate question id`);
    seenIds.add(q.id);
    if (q.audioClip) {
      assert.ok(clipSet.has(q.audioClip), `${tag}: audioClip "${q.audioClip}" not in ALL_PITCH_CLINIC_CLIPS`);
    } else {
      assert.ok(
        q.kind !== "homophone" && q.kind !== "pitch-class",
        `${tag}: audio listening question (${q.kind}) must provide a valid audioClip`,
      );
    }
    assert.ok(Array.isArray(q.options) && q.options.length >= 2, `${tag}: invalid options`);
    assert.ok(q.options.every((o) => typeof o === "string" && o.trim().length > 0), `${tag}: blank option`);
    assert.equal(new Set(q.options).size, q.options.length, `${tag}: duplicate options ${JSON.stringify(q.options)}`);
    assert.ok(
      Number.isInteger(q.answerIndex) && q.answerIndex >= 0 && q.answerIndex < q.options.length,
      `${tag}: answerIndex ${q.answerIndex} out of bounds`,
    );
    assert.equal(q.answer, q.options[q.answerIndex], `${tag}: answer does not match options[answerIndex]`);
    assert.ok(Array.isArray(q.compareClips) && q.compareClips.length >= 1, `${tag}: missing compareClips`);
    for (const cmp of q.compareClips) {
      assert.ok(cmp.label && cmp.label.trim().length > 0, `${tag}: empty compareClip label`);
      assert.ok(clipSet.has(cmp.clip), `${tag}: compareClip "${cmp.clip}" not in ALL_PITCH_CLINIC_CLIPS`);
      assert.ok(!DUP_PAREN_RE.test(cmp.label), `${tag}: redundant X（X） in compareClip "${cmp.label}"`);
    }
    for (const text of [q.prompt, q.cue, q.explanation, ...q.options]) {
      assert.ok(!DUP_PAREN_RE.test(String(text || "")), `${tag}: redundant X（X） in "${text}"`);
    }

    // Phonetics Redline 1: Isolated single-word pitch-class listening must NEVER pit 平板型 against 尾高型 (3-way only).
    if (q.kind === "pitch-class") {
      pitchClassChecked++;
      const hasHeiban = q.options.some((o) => o.includes("平板型"));
      const hasOdaka = q.options.some((o) => o.includes("尾高型"));
      assert.ok(
        !(hasHeiban && hasOdaka),
        `${tag}: isolated pitch-class quiz must never include both 平板型 and 尾高型 (${JSON.stringify(q.options)})`,
      );
      assert.ok(
        !hasOdaka,
        `${tag}: isolated pitch-class quiz must exclude 尾高型 (${JSON.stringify(q.options)})`,
      );
      assert.equal(
        q.options.length,
        3,
        `${tag}: isolated pitch-class quiz must offer exactly 3 options (平板/頭高/中高), got ${q.options.length}`,
      );
    }

    // Phonetics Redline 2 & 3: Homophone isolated blind-listening rules
    if (q.kind === "homophone") {
      // fuku & hana must NEVER appear in isolated homophone blind-listening questions
      assert.ok(
        !nonAudiblePairClips.has(q.audioClip) &&
          !/-fuku-|-hana-/.test(q.id) &&
          !["ふく", "はな"].includes(q.pitchInfo?.kana),
        `${tag}: non-isolatable pair (fuku/hana) must never appear in isolated homophone quiz`,
      );
      // atsui (厚い ⓪ vs 暑い ②): cueSub must guide listener to final mora 尾拍/い, never 第一拍
      if (q.id.includes("atsui") || q.pitchInfo?.kana === "あつい") {
        atsuiChecked++;
        const sub = String(q.cueSub || "");
        assert.ok(
          /(?:尾拍|い)/.test(sub),
          `${tag}: atsui cueSub must reference 尾拍 or い, got "${sub}"`,
        );
        assert.ok(
          !sub.includes("第一拍"),
          `${tag}: atsui cueSub must NOT mention 第一拍 (both start low), got "${sub}"`,
        );
      }
    }
  }
}

assert.ok(pitchClassChecked >= 20, `Expected >=20 pitch-class questions verified across 20 rounds, got ${pitchClassChecked}`);
assert.ok(atsuiChecked >= 1, `Expected >=1 atsui homophone question verified across 20 rounds, got ${atsuiChecked}`);

// 5. P1-C: Dynamic N5 pitch pool built from pitch.json + verified N5 SBV2 audio expands far beyond 30 static words
{
  const n5Words = require("node:vm").runInNewContext(
    fs.readFileSync(path.join(root, "data/words.js"), "utf8") + "\nN5_WORDS",
  );
  const bundledWordClips = new Set(
    n5AudioList
      .map((p) => /^assets\/voices\/2\/(w\d+)\.mp3$/.exec(p)?.[1])
      .filter(Boolean),
  );
  const pool = buildDynamicPitchPool(n5Words, pitchJson, bundledWordClips);
  assert.ok(
    pool.totalWords >= 400,
    `Dynamic N5 pitch pool should expand to >= 400 verified words, got ${pool.totalWords}`,
  );
  for (const cls of ["heiban", "atamadaka", "nakadaka", "odaka"]) {
    assert.ok(
      pool.byClass[cls].length >= 20,
      `Dynamic pool class "${cls}" expected >= 20 words, got ${pool.byClass[cls].length}`,
    );
  }
  const seenDynamicClips = new Set();
  for (let r = 0; r < 15; r++) {
    const dynQs = buildPitchClinicQuiz(10, Math.random, pool);
    assert.equal(dynQs.length, 10);
    for (const q of dynQs) {
      assert.ok(
        bundledWordClips.has(q.audioClip),
        `Dynamic quiz clip "${q.audioClip}" must exist in verified N5 audio manifest`,
      );
      seenDynamicClips.add(q.audioClip);
      if (q.kind === "pitch-class") {
        assert.equal(q.options.length, 3);
        assert.ok(!q.options.some((o) => o.includes("尾高型")));
      }
    }
  }
  assert.ok(
    seenDynamicClips.size > 40,
    `15 dynamic rounds should sample > 40 unique N5 words (beyond static 30), got ${seenDynamicClips.size}`,
  );
  console.log(
    `Dynamic Pitch Clinic pool OK: ${pool.totalWords} N5 verified words (H=${pool.byClass.heiban.length}, A=${pool.byClass.atamadaka.length}, N=${pool.byClass.nakadaka.length}, O=${pool.byClass.odaka.length}), ${seenDynamicClips.size} unique clips sampled`,
  );
}

console.log(
  `Pitch Clinic OK: ${PITCH_CLASS_GUIDES.length} classes (16 words) + ${PITCH_HOMOPHONE_PAIRS.length} homophone pairs (14 words) = ${ALL_PITCH_CLINIC_CLIPS.length} verified clips & pitch.json matches, 20x10 quiz rounds + phonetics redlines passed (${pitchClassChecked} pitch-class, ${atsuiChecked} atsui)`,
);
