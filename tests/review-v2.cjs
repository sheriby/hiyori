// Unit tests for Wave 4 M1 FSRS-6 2.0 pure scheduling & analytics APIs in src/domain/review.ts:
// grade4(1/2/3/4), previewIntervals(), forecastDue(7d), and detectLeeches().
const assert = require("node:assert/strict");
const reviewMod = require("../src/domain/review.ts");
const { grade, master, studyDayStart, Review } = reviewMod;

const grade4 = reviewMod.grade4 || Review.grade4;
const previewIntervals = reviewMod.previewIntervals || Review.previewIntervals;
const forecastDue = reviewMod.forecastDue || Review.forecastDue;
const detectLeeches = reviewMod.detectLeeches || Review.detectLeeches;

assert.equal(typeof grade4, "function", "review.ts must export grade4(card, rating, now)");
assert.equal(typeof previewIntervals, "function", "review.ts must export previewIntervals(card, now)");
assert.equal(typeof forecastDue, "function", "review.ts must export forecastDue(reviewMap, wordIds, days, now)");
assert.equal(typeof detectLeeches, "function", "review.ts must export detectLeeches(reviewMap, wordIds, lapseThreshold)");

const DAY = 86400000;
const BASE_NOW = new Date(2026, 4, 10, 12, 0, 0).getTime(); // 2026-05-10 12:00 local

// 1. grade4(1/2/3/4) on a fresh card: valid FSRS-6 state & monotonic intervals
const r1 = grade4(null, 1, BASE_NOW);
const r2 = grade4(null, 2, BASE_NOW);
const r3 = grade4(null, 3, BASE_NOW);
const r4 = grade4(null, 4, BASE_NOW);

for (const [rating, rec] of [
  [1, r1],
  [2, r2],
  [3, r3],
  [4, r4],
]) {
  assert.ok(rec && rec.card, `grade4(${rating}) must return { level, due, card }`);
  assert.ok(Number.isFinite(rec.due) && rec.due > BASE_NOW, `grade4(${rating}) due must be > now`);
  assert.ok(
    Number.isFinite(rec.card.stability) && rec.card.stability > 0,
    `grade4(${rating}) stability must be finite > 0`,
  );
  assert.ok(
    Number.isFinite(rec.card.difficulty) && rec.card.difficulty >= 1 && rec.card.difficulty <= 10,
    `grade4(${rating}) difficulty must be in [1, 10]`,
  );
}

assert.ok(r1.due <= r2.due, `Again (${r1.due}) must be <= Hard (${r2.due})`);
assert.ok(r2.due <= r3.due, `Hard (${r2.due}) must be <= Good (${r3.due})`);
assert.ok(r3.due < r4.due, `Good (${r3.due}) must be < Easy (${r4.due})`);
assert.ok(r1.due < r3.due, `Again (${r1.due}) must be < Good (${r3.due})`);

// Backward compatibility with 2-grade API
const legacyGood = grade(null, true, BASE_NOW);
const legacyAgain = grade(null, false, BASE_NOW);
assert.equal(r3.due, legacyGood.due, "grade4(null, 3) must align with grade(null, true)");
assert.equal(r1.due, legacyAgain.due, "grade4(null, 1) must align with grade(null, false)");

// 2. Permanent `known: true` preservation for Hard/Good/Easy, reset on Again
const mastered = master(null, BASE_NOW);
for (const passRating of [2, 3, 4]) {
  const kept = grade4(mastered, passRating, BASE_NOW + DAY);
  assert.equal(kept.known, true, `grade4(mastered, ${passRating}) must preserve known=true`);
}
const unmastered = grade4(mastered, 1, BASE_NOW + DAY);
assert.ok(!unmastered.known, "grade4(mastered, 1) must clear known flag and re-enter active review");
assert.equal(unmastered.level, 0);
assert.ok(unmastered.due < BASE_NOW + 2 * DAY);

// 3. Multi-step progression & clock rollback safety
const step2 = grade4(r3, 3, r3.due);
const step3 = grade4(step2, 4, step2.due);
assert.ok(
  step3.due - step2.due > step2.due - r3.due,
  "Subsequent Good -> Easy reviews must expand interval",
);
const lapsed = grade4(step2, 1, step2.due);
assert.ok((lapsed.card.lapses || 0) >= 1, "Again on a Review card must increment lapses");

const rolledBack = grade4(step2, 3, BASE_NOW - 10 * DAY);
assert.ok(Number.isFinite(rolledBack.due), "Clock rollback must never yield NaN due");
assert.ok(rolledBack.due >= step2.due, "Clock rollback must clamp effectiveNow >= last_review");

// 4. previewIntervals(card, now): side-effect-free 4-rating preview with Chinese labels & monotonic ms
function extractPreviewMs(entry, now) {
  if (typeof entry === "number") return entry;
  if (!entry || typeof entry !== "object") return NaN;
  if (Number.isFinite(entry.ms)) return entry.ms;
  if (Number.isFinite(entry.intervalMs)) return entry.intervalMs;
  if (Number.isFinite(entry.due)) return entry.due - now;
  if (Number.isFinite(entry.days)) return entry.days * DAY;
  return NaN;
}
function extractPreviewLabel(entry) {
  if (typeof entry === "string") return entry;
  if (entry && typeof entry === "object") {
    return String(entry.label ?? entry.text ?? "");
  }
  return "";
}

const snapshotBefore = JSON.stringify(step2);
const preview = previewIntervals(step2, step2.due);
assert.equal(JSON.stringify(step2), snapshotBefore, "previewIntervals must not mutate input card");
assert.ok(preview && typeof preview === "object", "previewIntervals must return an object");

const previewMs = [];
for (const rating of [1, 2, 3, 4]) {
  const entry = preview[rating];
  assert.ok(entry != null, `previewIntervals missing rating ${rating}`);
  const label = extractPreviewLabel(entry);
  assert.match(label, /(分|时|天|月|年)/, `previewIntervals[${rating}] label must be concise Chinese, got "${label}"`);
  const ms = extractPreviewMs(entry, step2.due);
  assert.ok(Number.isFinite(ms) && ms > 0, `previewIntervals[${rating}] must include positive numeric duration`);
  previewMs.push(ms);
}
assert.ok(
  previewMs[0] <= previewMs[1] && previewMs[1] <= previewMs[2] && previewMs[2] <= previewMs[3] && previewMs[0] < previewMs[3],
  `previewIntervals durations must be monotonic: ${JSON.stringify(previewMs)}`,
);

// 5. forecastDue(reviewMap, wordIds, days = 7, now): 7-day load projection respecting 04:00 study day rollover
const day0Start = studyDayStart(BASE_NOW, 0);
const forecastMap = {
  1: { level: 1, due: day0Start - 3600000 }, // overdue -> day 0
  2: { level: 2, due: BASE_NOW }, // due today -> day 0
  3: { level: 2, due: studyDayStart(BASE_NOW, 1) + 60000 }, // tomorrow -> day 1
  4: { level: 2, due: studyDayStart(BASE_NOW, 1) + 5 * 3600000 }, // tomorrow -> day 1
  5: { level: 3, due: studyDayStart(BASE_NOW, 2) - 60000 }, // 03:59 next day = STILL day 1 before 04:00 rollover!
  6: { level: 3, due: studyDayStart(BASE_NOW, 3) + 3600000 }, // day 3
  7: { level: 5, due: day0Start - 1000, known: true }, // mastered -> MUST be excluded
  8: { level: 3, due: studyDayStart(BASE_NOW, 12) }, // outside 7d window -> excluded
  999: { level: 1, due: BASE_NOW }, // outside wordIds -> MUST be excluded
};
const scopeIds = [1, 2, 3, 4, 5, 6, 7, 8];
const forecast = forecastDue(forecastMap, scopeIds, 7, BASE_NOW);
assert.ok(Array.isArray(forecast) && forecast.length === 7, `forecastDue(7) must return 7 buckets, got ${forecast?.length}`);
const counts = forecast.map((item) =>
  typeof item === "number" ? item : Number(item.count ?? item.due ?? 0),
);
assert.deepEqual(counts, [2, 3, 0, 1, 0, 0, 0], `7-day forecast buckets mismatch: ${JSON.stringify(counts)}`);

// 6. detectLeeches(reviewMap, wordIds, lapseThreshold = 6): active high-lapse cards sorted descending
const leechMap = {
  10: { level: 1, due: BASE_NOW, card: { lapses: 0 } },
  11: { level: 1, due: BASE_NOW, card: { lapses: 5 } }, // below default threshold 6
  12: { level: 1, due: BASE_NOW, card: { lapses: 6 } }, // leech
  13: { level: 1, due: BASE_NOW, card: { lapses: 9 } }, // worst leech
  14: { level: 5, due: BASE_NOW, known: true, card: { lapses: 11 } }, // mastered -> excluded
  15: { level: 1, due: BASE_NOW, card: { lapses: 12 } }, // out of wordIds -> excluded
};
const leeches = detectLeeches(leechMap, [10, 11, 12, 13, 14], 6);
assert.ok(Array.isArray(leeches), "detectLeeches must return an array");
const leechIds = leeches.map((item) =>
  typeof item === "number" ? item : Number(item.id ?? item.wordId ?? item.w),
);
assert.deepEqual(leechIds, [13, 12], `detectLeeches should return [13, 12] descending by lapses, got ${JSON.stringify(leeches)}`);

// Custom lower threshold
const leeches4 = detectLeeches(leechMap, [10, 11, 12, 13, 14], 5);
const leechIds4 = leeches4.map((item) =>
  typeof item === "number" ? item : Number(item.id ?? item.wordId ?? item.w),
);
assert.deepEqual(leechIds4, [13, 12, 11]);

// 7. P1-A1: Production FSRS fuzz enabled by default to prevent review avalanches,
//    while deterministic seed / enableFuzz:false guarantees reproducible unit testing.
assert.equal(
  reviewMod.FSRS_DEFAULT_PARAMS?.enable_fuzz,
  true,
  "Production FSRS engine must enable fuzz (enable_fuzz: true) to scatter same-day reviews",
);
{
  // Mature card (stability ~15d) graded across 30 distinct seeds must spread across >= 2 distinct days
  const mature = grade4(grade4(grade4(null, 3, BASE_NOW), 3, BASE_NOW + 3 * DAY), 3, BASE_NOW + 12 * DAY);
  const dueDays = new Set();
  for (let i = 0; i < 30; i++) {
    const next = grade4(mature, 3, mature.due, { fuzzSeed: `card-${i}` });
    dueDays.add(Math.round((next.due - mature.due) / DAY));
  }
  assert.ok(
    dueDays.size >= 2,
    `Fuzz enabled should spread 30 mature cards across >= 2 distinct due days, got ${JSON.stringify([...dueDays])}`,
  );
  // Deterministic seed gives exact repeatability
  const detA = grade4(mature, 3, mature.due, { fuzzSeed: "fixed-seed-42" });
  const detB = grade4(mature, 3, mature.due, { fuzzSeed: "fixed-seed-42" });
  assert.equal(detA.due, detB.due, "Same explicit fuzzSeed must be 100% deterministic");
  // Disabling fuzz explicitly gives exact repeatability regardless of seed
  const noFuzzA = grade4(mature, 3, mature.due, { enableFuzz: false, fuzzSeed: "a" });
  const noFuzzB = grade4(mature, 3, mature.due, { enableFuzz: false, fuzzSeed: "b" });
  assert.equal(noFuzzA.due, noFuzzB.due, "enableFuzz: false must produce identical deterministic due dates");
}

console.log("FSRS-6 2.0 OK: grade4(1..4), previewIntervals, 7d forecastDue (04:00 rollover), detectLeeches & fuzz verified");
