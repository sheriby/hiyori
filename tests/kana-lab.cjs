// Pure unit & asset-integrity test for Wave 4 M5 Kana Mastery Lab (src/domain/kanaLab.ts):
// 10 confusable groups, 4 minimal-pair phonetic categories, cross-script quiz generator,
// and 100% bundled MP3 existence in assets/n5-audio.json + on-disk assets/voices/.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const kanaLab = require("../src/domain/kanaLab.ts");

const { CONFUSABLE_GROUPS, MINIMAL_PAIRS, buildKanaLabQuiz } = kanaLab;

assert.ok(Array.isArray(CONFUSABLE_GROUPS), "kanaLab.ts must export CONFUSABLE_GROUPS array");
assert.ok(Array.isArray(MINIMAL_PAIRS), "kanaLab.ts must export MINIMAL_PAIRS array");
assert.equal(typeof buildKanaLabQuiz, "function", "kanaLab.ts must export buildKanaLabQuiz(mode, count)");

// 1. Confusable groups: >= 10 high-frequency katakana + hiragana pairs with Chinese tips & kana items
assert.ok(
  CONFUSABLE_GROUPS.length >= 10,
  `Expected >= 10 CONFUSABLE_GROUPS, got ${CONFUSABLE_GROUPS.length}`,
);

const allConfusableGlyphs = new Set();
const seenConfusableIds = new Set();
for (const [idx, group] of CONFUSABLE_GROUPS.entries()) {
  const loc = `CONFUSABLE_GROUPS[${idx}]`;
  assert.ok(group && typeof group === "object", `${loc} must be an object`);
  const gid = String(group.id || group.title || idx);
  assert.ok(!seenConfusableIds.has(gid), `Duplicate confusable group id: ${gid}`);
  seenConfusableIds.add(gid);

  const items = group.items || group.chars || group.kana || [];
  assert.ok(Array.isArray(items) && items.length >= 2, `${loc} must have >= 2 kana items`);

  const groupTip = String(group.summary || group.tip || group.note || group.mnemonic || group.hint || group.rule || "");
  let hasAnyTip = groupTip.trim().length >= 4;
  for (const item of items) {
    const ch = String(item.kana || item.char || item.glyph || item.text || "");
    assert.match(ch, /[ぁ-んァ-ヴー]/, `${loc} item missing kana glyph: ${JSON.stringify(item)}`);
    allConfusableGlyphs.add(ch);
    const itemTip = String(item.strokeHint || item.tip || item.note || item.cue || item.hint || "");
    if (itemTip.trim().length >= 2) hasAnyTip = true;
  }
  assert.ok(hasAnyTip, `${loc} must include a non-empty Chinese differentiation tip`);
}

// Verify iconic katakana & hiragana confusable anchors are covered
for (const mustHave of ["シ", "ツ", "ソ", "ン", "ぬ", "め", "わ", "れ", "ね", "る", "ろ"]) {
  assert.ok(
    allConfusableGlyphs.has(mustHave),
    `CONFUSABLE_GROUPS missing essential confusable kana "${mustHave}"`,
  );
}

// 2. Minimal pairs: >= 4 phonetic contrast categories (清浊/长短/促音/拗音) with distinct contrasting entries
assert.ok(MINIMAL_PAIRS.length >= 4, `Expected >= 4 MINIMAL_PAIRS entries, got ${MINIMAL_PAIRS.length}`);

// Support both flat array of pair items (with `category`/`kind`/`type`) and grouped array of categories (with `pairs`/`items`)
const flatPairs = [];
const categories = new Set();
for (const entry of MINIMAL_PAIRS) {
  const cat = String(entry.category || entry.kind || entry.type || entry.id || entry.title || "");
  if (cat) categories.add(cat);
  if (Array.isArray(entry.pairs)) {
    for (const p of entry.pairs) flatPairs.push({ ...p, _cat: cat });
  } else {
    flatPairs.push({ ...entry, _cat: cat });
  }
}

assert.ok(
  categories.size >= 4,
  `MINIMAL_PAIRS must cover >= 4 contrast categories (清浊/长短/促音/拗音), got ${categories.size}: ${[...categories].join(", ")}`,
);
assert.ok(flatPairs.length >= 8, `Expected >= 8 minimal pairs across 4 categories, got ${flatPairs.length}`);

for (const [idx, pair] of flatPairs.entries()) {
  const loc = `MINIMAL_PAIRS[${idx}]`;
  const sides = Array.isArray(pair.items)
    ? pair.items
    : [pair.a || pair.left, pair.b || pair.right, pair.c].filter(Boolean);
  assert.ok(sides.length >= 2, `${loc} must have >= 2 contrasting items`);
  const texts = sides.map((s) => String(s.kana || s.text || s.jp || s.word || "").trim());
  assert.ok(texts.every(Boolean), `${loc} has empty contrasting text`);
  assert.equal(new Set(texts).size, texts.length, `${loc} contrasting items must be distinct: ${JSON.stringify(texts)}`);
}

// 3. Quiz generator: all 3 modes ("confusable", "cross-script", "minimal-pair")
function extractQuizItems(res) {
  return Array.isArray(res) ? res : res?.questions || res?.qs || [];
}

const quizClips = [];
for (const mode of ["confusable", "cross-script", "minimal-pair"]) {
  const qs = extractQuizItems(buildKanaLabQuiz(mode, 10));
  assert.ok(qs.length >= 5 && qs.length <= 10, `buildKanaLabQuiz("${mode}", 10) returned ${qs.length} questions`);
  for (const [qi, q] of qs.entries()) {
    const loc = `quiz(${mode})[${qi}]`;
    const opts = q.opts || q.options || q.choices || [];
    assert.ok(Array.isArray(opts) && opts.length >= 2, `${loc} must have >= 2 options`);
    const optLabels = opts.map((o) => (typeof o === "string" ? o : String(o.label ?? o.kana ?? o.text ?? o.value ?? "")));
    assert.equal(new Set(optLabels).size, optLabels.length, `${loc} has duplicate options: ${JSON.stringify(optLabels)}`);

    if (typeof q.ans === "number") {
      assert.ok(q.ans >= 0 && q.ans < opts.length, `${loc} ans index OOB: ${q.ans}`);
    } else if (typeof q.answer === "number") {
      assert.ok(q.answer >= 0 && q.answer < opts.length, `${loc} answer index OOB: ${q.answer}`);
    } else {
      const ansStr = String(q.ans ?? q.answer ?? "");
      assert.ok(ansStr && optLabels.includes(ansStr), `${loc} answer "${ansStr}" not in options ${JSON.stringify(optLabels)}`);
    }

    if (mode === "cross-script") {
      const prompt = String(q.cue || q.prompt || q.stem || q.target || q.kana || "");
      const ansIdx = typeof q.answerIndex === "number" ? q.answerIndex : typeof q.ans === "number" ? q.ans : typeof q.answer === "number" ? q.answer : -1;
      const ansText = ansIdx >= 0 ? optLabels[ansIdx] : String(q.ans ?? q.answer ?? "");
      const promptHira = /[ぁ-ん]/.test(prompt);
      const promptKata = /[ァ-ヴ]/.test(prompt);
      const ansHira = /[ぁ-ん]/.test(ansText);
      const ansKata = /[ァ-ヴ]/.test(ansText);
      assert.ok(
        (promptHira && ansKata) || (promptKata && ansHira),
        `${loc} cross-script must pair hiragana <-> katakana (prompt="${prompt}", ans="${ansText}")`,
      );
    }

    // Collect any audio clips referenced by quiz questions
    for (const k of ["audioClip", "clip", "audio", "audioId", "sound"]) {
      if (typeof q[k] === "string" && q[k].trim()) quizClips.push(q[k].trim());
    }
  }
}

// 4. Audio clip integrity: 100% of clips referenced in kanaLab.ts must exist in assets/n5-audio.json and on disk
const bundledManifest = require("../assets/n5-audio.json");
const bundledSet = new Set(bundledManifest);

// Build clipId -> bundled relative path lookup from assets/n5-audio.json + N5_AUDIO
const n5Ctx = {};
vm.runInNewContext(
  ["words", "grammar", "plan", "context", "n5"]
    .map((f) => fs.readFileSync(path.join(root, "data", f + ".js"), "utf8"))
    .join("\n") + "\nthis.N5_AUDIO = N5_AUDIO;",
  n5Ctx,
);
const VOICE_NUM = { reader: 2, a: 8, b: 10 };

function resolveClipPaths(clipId) {
  const id = String(clipId || "").trim();
  if (!id) return [];
  if (id.startsWith("assets/voices/")) return [id];
  const candidates = [];
  if (n5Ctx.N5_AUDIO && n5Ctx.N5_AUDIO[id]) {
    const [fileId, role] = n5Ctx.N5_AUDIO[id];
    const v = typeof role === "number" ? role : VOICE_NUM[role] ?? 2;
    candidates.push(`assets/voices/${v}/${fileId}.mp3`);
  }
  if (/^k\d+-\d+$/.test(id)) {
    candidates.push(`assets/voices/0/${id}.mp3`);
  } else {
    candidates.push(`assets/voices/2/${id}.mp3`, `assets/voices/0/${id}.mp3`, `assets/voices/8/${id}.mp3`, `assets/voices/10/${id}.mp3`);
  }
  return candidates;
}

const collectedClips = new Set(quizClips);
function collectClipsRecursive(node) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const el of node) collectClipsRecursive(el);
    return;
  }
  for (const [k, v] of Object.entries(node)) {
    if (
      typeof v === "string" &&
      v.trim() &&
      /^(?:clip|audio|audioId|sound|clipA|clipB|voiceClip)$/i.test(k)
    ) {
      collectedClips.add(v.trim());
    } else if (v && typeof v === "object") {
      collectClipsRecursive(v);
    }
  }
}
collectClipsRecursive(CONFUSABLE_GROUPS);
collectClipsRecursive(MINIMAL_PAIRS);

assert.ok(
  collectedClips.size >= 20,
  `Expected >= 20 unique audio clips across kanaLab.ts, found ${collectedClips.size}`,
);

const missingClips = [];
const badFiles = [];
for (const clipId of collectedClips) {
  const candidates = resolveClipPaths(clipId);
  const hit = candidates.find((rel) => bundledSet.has(rel));
  if (!hit) {
    missingClips.push(`${clipId} (tried ${candidates.join(", ")})`);
    continue;
  }
  const full = path.join(root, hit);
  if (!fs.existsSync(full)) {
    badFiles.push(`${hit} missing on disk`);
    continue;
  }
  const st = fs.statSync(full);
  if (st.size < 1500 || st.size % 240 !== 0) {
    badFiles.push(`${hit} invalid MPEG size (${st.size}B)`);
  }
}

assert.equal(missingClips.length, 0, `kanaLab clips missing from assets/n5-audio.json:\n${missingClips.join("\n")}`);
assert.equal(badFiles.length, 0, `kanaLab audio file errors:\n${badFiles.join("\n")}`);

console.log(
  `Kana Mastery Lab OK: ${CONFUSABLE_GROUPS.length} confusable groups, ${flatPairs.length} minimal pairs (${categories.size} categories), 3 quiz modes & ${collectedClips.size}/${collectedClips.size} bundled MP3 clips verified`,
);

// 5. Wave 11B: Kana Lab persistent accuracy stats (src/domain/kanaLabStats.ts)
const {
  KANA_LAB_STATS_KEY,
  KANA_LAB_MODES,
  createEmptyKanaLabStats,
  sanitizeKanaLabStats,
  recordKanaLabAttempt,
  summarizeKanaLabStats,
} = require("../src/domain/kanaLabStats.ts");

assert.equal(KANA_LAB_STATS_KEY, "hiyori-kana-lab-stats");
assert.deepEqual([...KANA_LAB_MODES], ["confusable", "minimal-pair", "pitch", "cross-script"]);

const emptyStats = createEmptyKanaLabStats();
assert.equal(Object.getPrototypeOf(emptyStats), null, "createEmptyKanaLabStats must use null prototype");
for (const mode of KANA_LAB_MODES) {
  assert.deepEqual(emptyStats[mode], { ok: 0, total: 0 });
}

// sanitizeKanaLabStats: prototype pollution, non-objects, arrays, negative/NaN/overflow clamping & ok <= total
for (const bad of [null, undefined, [], "bad", 123]) {
  const clean = sanitizeKanaLabStats(bad);
  for (const mode of KANA_LAB_MODES) assert.deepEqual(clean[mode], { ok: 0, total: 0 });
}
const hostile = JSON.parse(
  '{"__proto__":{"ok":9,"total":9},"constructor":{"ok":2,"total":2},"prototype":{"ok":3,"total":3},"evil":{"ok":1,"total":1},"confusable":{"ok":150000,"total":120000},"minimal-pair":{"ok":99,"total":10},"pitch":{"ok":-5,"total":4.9},"cross-script":{"ok":3,"total":-2}}',
);
const cleanStats = sanitizeKanaLabStats(hostile);
assert.equal(({}).ok, undefined, "sanitizeKanaLabStats must never pollute Object.prototype");
assert.equal(Object.getPrototypeOf(cleanStats), null);
assert.deepEqual(cleanStats.confusable, { ok: 100000, total: 100000 });
assert.deepEqual(cleanStats["minimal-pair"], { ok: 10, total: 10 });
assert.deepEqual(cleanStats.pitch, { ok: 0, total: 4 });
assert.deepEqual(cleanStats["cross-script"], { ok: 0, total: 0 });

// recordKanaLabAttempt: immutability, clamping at 100000, ignoring invalid modes
const frozenInput = Object.freeze({
  confusable: Object.freeze({ ok: 2, total: 3 }),
  "minimal-pair": Object.freeze({ ok: 0, total: 0 }),
  pitch: Object.freeze({ ok: 0, total: 0 }),
  "cross-script": Object.freeze({ ok: 0, total: 0 }),
});
const afterHit = recordKanaLabAttempt(frozenInput, "confusable", true);
assert.deepEqual(frozenInput.confusable, { ok: 2, total: 3 }, "recordKanaLabAttempt must not mutate input");
assert.deepEqual(afterHit.confusable, { ok: 3, total: 4 });

const afterMiss = recordKanaLabAttempt(afterHit, "pitch", false);
assert.deepEqual(afterMiss.pitch, { ok: 0, total: 1 });

const afterInvalid = recordKanaLabAttempt(afterMiss, "__proto__", true);
assert.deepEqual(afterInvalid.confusable, { ok: 3, total: 4 });
assert.deepEqual(afterInvalid.pitch, { ok: 0, total: 1 });

const afterCap = recordKanaLabAttempt({ pitch: { ok: 100000, total: 100000 } }, "pitch", true);
assert.deepEqual(afterCap.pitch, { ok: 100000, total: 100000 });

// summarizeKanaLabStats: per-mode and aggregate totals & rounded integer rates
const emptySum = summarizeKanaLabStats({});
assert.equal(emptySum.total, 0);
assert.equal(emptySum.ok, 0);
assert.equal(emptySum.rate, 0);

const sum = summarizeKanaLabStats({
  confusable: { ok: 3, total: 4 },
  "minimal-pair": { ok: 2, total: 3 },
  pitch: { ok: 1, total: 1 },
  "cross-script": { ok: 0, total: 2 },
});
assert.deepEqual(sum.byMode.confusable, { ok: 3, total: 4, rate: 75 });
assert.deepEqual(sum.byMode["minimal-pair"], { ok: 2, total: 3, rate: 67 });
assert.deepEqual(sum.byMode.pitch, { ok: 1, total: 1, rate: 100 });
assert.deepEqual(sum.byMode["cross-script"], { ok: 0, total: 2, rate: 0 });
assert.equal(sum.ok, 6);
assert.equal(sum.total, 10);
assert.equal(sum.rate, 60);
console.log("Wave 11B Kana Lab persistent stats (kanaLabStats.ts) OK");
