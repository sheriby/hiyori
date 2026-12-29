const assert = require("node:assert/strict");
const { resumeSection } = require("../core/sections.ts");
assert.equal(resumeSection(6), 0);
const group = { active: 5, passed: [0], sessions: { 1: { pos: 2 }, 5: { flip: true } } };
assert.equal(resumeSection(6, group), 1);
group.sessions[5].phase = "read";
assert.equal(resumeSection(6, group), 5);
assert.equal(resumeSection(3, group), 1);
assert.equal(resumeSection(1, group), -1);

const { openProgress, migrateV2ToV3, encodeProgress, decodeProgress, mergeProgress } = require("../core/progress.ts");
const disk = new Map();
let quota = false;
const open = () => openProgress(() => ({
  getItem: k => disk.get(k) ?? null,
  setItem(k, v) { if (quota) throw Error("quota"); disk.set(k, v); }
}), "test");
disk.set("test", JSON.stringify({version:1, stars:["w0"]}));
const a = open(), stale = open();
assert.equal(a.state.version, 2);
assert.equal(a.save(), true);
assert.equal(JSON.parse(disk.get("test")).catalogue,2);
assert.equal(stale.save(), false);
assert.equal(stale.conflict, true);
a.state.stars.push("g1");
quota = true;
assert.equal(a.save(), false);
quota = false;
assert.deepEqual(open().state.stars, ["w0"]);
assert.equal(a.save(), true);
assert.equal(JSON.parse(disk.get("test")).catalogue,2);
assert.equal(a.backup(), true);
disk.set("test", disk.get("test").replace("w0", "w1"));
const broken = open();
assert.equal(broken.readOnly, true);
assert.equal(broken.save(), false);
assert.equal(broken.restore("manual"), true);
assert.deepEqual(open().state.stars, ["w0", "g1"]);
disk.set("test", "{");
assert.equal(open().restore("previous"), true);
assert.deepEqual(open().state.stars, ["w0"]);
disk.set("test", '{"version":99}');
assert.equal(open().restore("manual"), false);
assert.equal(disk.get("test"), '{"version":99}');
for (const bad of [{stars:["w42"]}, {history:{0:{i:7}}}, {review:{100:{}}}, {groups:{0:{sessions:{0:{quiz:{}}},passed:[]}}}]) {
  disk.set("test", JSON.stringify(bad));
  assert.equal(openProgress(() => ({getItem: k => disk.get(k)}), "test",
    { w:1, g:1, l:1, sections:[1], lines:[2] }).readOnly, true);
}
disk.set("test", JSON.stringify({stars:["p0-0","l0-0","s0-0"]}));
assert.equal(openProgress(() => ({getItem: k => disk.get(k)}), "test",
  {w:1,g:1,l:1,sections:[1],lines:{s:[1],p:[1],l:[1]}}).readOnly, false);

// Progress v2 -> v3 migration preserves word/grammar/kana progress while isolating N5 v2 lessons.
const mDisk = new Map();
const mStore = () => ({ getItem: k => mDisk.get(k) ?? null, setItem: (k, v) => mDisk.set(k, v) });
const v2 = openProgress(mStore, "p2");
v2.state.stars.push("w5", "g3", "s0-0", "l1", "l24");
v2.state.done.push(0, 1, 24);
v2.state.heard.push("k0-0");
v2.state.groups[0] = { passed: [0, 1], sessions: {} };
v2.state.groups[24] = { passed: [0], sessions: {} };
v2.save();
assert.equal(migrateV2ToV3(mStore, "p2", "p3"), true);
const v3 = openProgress(mStore, "p3");
assert.deepEqual(v3.state.stars, ["w5", "g3", "l24"]);
assert.deepEqual(v3.state.done, [24]);
assert.deepEqual(v3.state.heard, ["k0-0"]);
assert.ok(!v3.state.groups[0] && v3.state.groups[24]);
assert.deepEqual(v3.state.topics, []);

// Permanently known words survive encode/decode round-trips and win in mergeProgress when newer.
const baseNow = Date.UTC(2026, 1, 1);
const oldReviewed = {
  level: 2,
  due: baseNow + 86400000,
  card: {
    due: new Date(baseNow + 86400000).toISOString(),
    last_review: new Date(baseNow).toISOString(),
    stability: 2,
    difficulty: 5,
    elapsed_days: 0,
    scheduled_days: 1,
    reps: 1,
    lapses: 0,
    learning_steps: 0,
    state: 2,
  },
};
const knownEntry = {
  level: 5,
  due: baseNow + 100 * 365 * 86400000,
  known: true,
  card: {
    ...oldReviewed.card,
    due: new Date(baseNow + 100 * 365 * 86400000).toISOString(),
    last_review: new Date(baseNow + 60000).toISOString(),
    reps: 2,
  },
};
const kState = openProgress(() => ({ getItem: () => null, setItem() {} }), "k").state;
kState.review[1] = knownEntry;
const decoded = decodeProgress(encodeProgress(kState));
assert.equal(decoded.review[1].known, true);
assert.equal(decoded.review[1].level, 5);
const olderState = openProgress(() => ({ getItem: () => null, setItem() {} }), "o").state;
olderState.review[1] = oldReviewed;
const mergedKnown = mergeProgress(olderState, decoded);
assert.equal(mergedKnown.review[1].known, true);
assert.equal(mergedKnown.review[1].level, 5);
// Symmetric check: known:true also wins when present on the left-hand side of mergeProgress.
const mergedKnownRev = mergeProgress(decoded, olderState);
assert.equal(mergedKnownRev.review[1].known, true);

// Prototype pollution defense in decodeProgress and mergeProgress.
const evilJson =
  '{"version":1,"review":{"__proto__":{"polluted":true},"1":{"level":1,"due":1}},"groups":{"constructor":{"passed":[],"sessions":{}}},"days":{"__proto__":5}}';
const evilDecoded = decodeProgress(evilJson);
if (evilDecoded) {
  mergeProgress(evilDecoded, olderState);
}
assert.equal(({}).polluted, undefined, "decodeProgress/mergeProgress must never pollute Object.prototype");

// Out-of-bounds legacy v2 records must be sanitized during migrateV2ToV3 so upgraded users are never locked read-only.
const oobDisk = new Map();
const oobStore = () => ({ getItem: (k) => oobDisk.get(k) ?? null, setItem: (k, v) => oobDisk.set(k, v) });
const oobLimits = { w: 100, g: 50, l: 40, sections: Array(40).fill(6), lines: { s: [], p: [], l: [] } };
oobDisk.set(
  "p2-oob",
  JSON.stringify({
    version: 1,
    stars: ["w5", "w9999", "l24"],
    done: [0, 24, 999],
    points: [1, 999],
    review: { 5: oldReviewed, 9999: oldReviewed },
    grammarReview: { 2: oldReviewed, 999: oldReviewed },
    skills: { hear: { 5: oldReviewed, 9999: oldReviewed }, recall: {} },
    groups: { 0: { passed: [0], sessions: {} }, 24: { passed: [0, 99], sessions: {} }, 999: { passed: [0], sessions: {} } },
    history: { 0: { i: 5 }, 1: { i: 24 }, 2: { i: 999 } },
  }),
);
assert.equal(migrateV2ToV3(oobStore, "p2-oob", "p3-oob", oobLimits), true);
const migratedOob = openProgress(oobStore, "p3-oob", oobLimits);
assert.equal(migratedOob.readOnly, false, "Migrated v3 state must open writable after sanitizing OOB v2 entries");
assert.deepEqual(migratedOob.state.stars, ["w5", "l24"]);
assert.deepEqual(migratedOob.state.done, [24]);
assert.deepEqual(migratedOob.state.points, [1]);
assert.equal(migratedOob.state.review[9999], undefined);
assert.equal(migratedOob.state.grammarReview[999], undefined);

// FSRS clock rollback, missing last_review/learning_steps, known retention, and 04:00 local day boundary regressions (M-P0-44).
const fs = require("node:fs");
const path = require("node:path");
const { Review } = require("../src/domain/review.ts");

const t0 = new Date(2026, 4, 10, 10, 0, 0).getTime();
const graded = Review.grade(null, true, t0);
assert.ok(Number.isFinite(graded.due) && graded.due > t0);
// Clock rollback (now < last_review) must never poison stability/difficulty/due with NaN.
const rolledBack = Review.grade(graded, true, t0 - 3600_000);
assert.ok(Number.isFinite(rolledBack.due), "Clock rollback must produce finite due");
assert.ok(Number.isFinite(rolledBack.card.stability), "Clock rollback must produce finite stability");
assert.ok(Number.isFinite(rolledBack.card.difficulty), "Clock rollback must produce finite difficulty");
assert.ok(rolledBack.card.elapsed_days >= 0, "Clock rollback must clamp elapsed_days >= 0");

// Missing last_review & missing learning_steps in legacy card must degrade safely without NaN.
const incompleteCard = {
  level: 2,
  due: t0,
  card: {
    due: new Date(t0).toISOString(),
    stability: 2,
    difficulty: 5,
    elapsed_days: 0,
    scheduled_days: 1,
    reps: 1,
    lapses: 0,
    state: 2,
  },
};
const repaired = Review.grade(incompleteCard, true, t0 + 1000);
assert.ok(Number.isFinite(repaired.due) && Number.isFinite(repaired.card.stability));

// master(null) creates valid Review state with positive stability, and grading known card OK keeps known:true.
const mastered = Review.master(null, t0);
assert.equal(mastered.known, true);
assert.equal(mastered.card.state, 2, "master(null) must set FSRS State.Review (2)");
assert.ok(Number.isFinite(mastered.card.stability) && mastered.card.stability > 0);
const stillKnown = Review.grade(mastered, true, t0 + 86400000);
assert.equal(stillKnown.known, true, "Grading an already-known card as Good must keep known:true");

// Local 04:00 study day boundary (not UTC midnight) in review.ts.
const reviewSrc = fs.readFileSync(path.join(__dirname, "../src/domain/review.ts"), "utf8");
assert.match(reviewSrc, /\b4\b/, "src/domain/review.ts must implement local 04:00 study day boundary");
const snoozeQueue = {
  1: { level: 1, due: t0 - 2000 },
  2: { level: 1, due: t0 - 1000 },
  3: Review.master(null, t0),
};
const snoozedCount = Review.snoozeDue(snoozeQueue, t0, { keep: 1, dailyGoal: 1 });
assert.equal(snoozedCount, 1);
assert.equal(snoozeQueue[3].known, true);
const tomorrow04 = new Date(2026, 4, 11, 4, 0, 0, 0).getTime();
assert.ok(
  snoozeQueue[2].due >= tomorrow04,
  `Snoozed card due (${new Date(snoozeQueue[2].due).toISOString()}) must land on/after tomorrow 04:00 local (${new Date(tomorrow04).toISOString()})`,
);
console.log("Core progress, security, migration & FSRS invariants OK");
