const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  openProgress,
  encodeProgress,
  decodeProgress,
  mergeProgress,
  mergeStudyTimes,
} = require("../core/progress.ts");

// 1. Bidirectional progress merge: union lessons/stars/topics, newest FSRS review wins, max days/time.
const cardOld = {
  level: 2,
  due: Date.UTC(2026, 4, 2),
  card: {
    due: new Date(Date.UTC(2026, 4, 2)).toISOString(),
    last_review: new Date(Date.UTC(2026, 4, 1)).toISOString(),
    stability: 1.5,
    difficulty: 5.0,
    elapsed_days: 1,
    scheduled_days: 1,
    reps: 1,
    lapses: 0,
    learning_steps: 0,
    state: 2,
  },
};
const cardNew = {
  level: 3,
  due: Date.UTC(2026, 4, 6),
  card: {
    due: new Date(Date.UTC(2026, 4, 6)).toISOString(),
    last_review: new Date(Date.UTC(2026, 4, 3)).toISOString(),
    stability: 4.2,
    difficulty: 4.8,
    elapsed_days: 2,
    scheduled_days: 3,
    reps: 2,
    lapses: 0,
    learning_steps: 0,
    state: 2,
  },
};

const pc = decodeProgress(
  JSON.stringify({
    version: 1,
    stars: ["w1", "g2"],
    done: [0, 1],
    points: [0, 2],
    heard: ["k0-0"],
    topics: ["T01"],
    review: { 10: cardOld, 20: cardOld },
    grammarReview: { 1: cardNew },
    skills: { hear: { 5: cardOld }, recall: {} },
    days: { "2026-04-01": 5, "2026-04-02": 2 },
    groups: {
      0: { passed: [0, 1], active: 2, sessions: { 2: { phase: "read", pos: 1 } } },
    },
    history: { 0: { i: 1, at: 1000 } },
    lexicon: {
      history: [
        { id: 101, word: "天気", kana: "てんき", count: 1 },
        { id: 102, word: "学校", kana: "がっこう", count: 2 },
      ],
      review: { "天気": cardOld },
    },
  }),
);
const phone = decodeProgress(
  JSON.stringify({
    version: 1,
    stars: ["w1", "w9"],
    done: [1, 2],
    points: [2, 5],
    heard: ["k0-1"],
    topics: ["T01", "T02"],
    review: { 10: cardNew, 30: cardNew },
    grammarReview: { 1: cardOld, 2: cardNew },
    skills: { hear: { 5: cardNew }, recall: { 8: cardOld } },
    days: { "2026-04-01": 3, "2026-04-02": 8, "2026-04-03": 4 },
    groups: {
      0: { passed: [1, 2], active: 3, sessions: { 2: { phase: "quiz", pos: 3 }, 3: { phase: "words" } } },
      1: { passed: [0], active: 1, sessions: {} },
    },
    history: { 0: { i: 2, at: 2000 } },
    lexicon: {
      history: [
        { id: 102, word: "学校", kana: "がっこう", count: 5 },
        { id: 103, word: "猫", kana: "ねこ", count: 1 },
      ],
      review: { "天気": cardNew },
    },
  }),
);

assert.ok(pc && phone);
const merged = mergeProgress(pc, phone);
assert.deepEqual(merged.stars, ["w1", "g2", "w9"]);
assert.deepEqual(merged.done, [0, 1, 2]);
assert.deepEqual(merged.points, [0, 2, 5]);
assert.deepEqual(merged.heard, ["k0-0", "k0-1"]);
assert.deepEqual(merged.topics, ["T01", "T02"]);
assert.equal(merged.review[10].card.reps, 2);
assert.equal(merged.review[20].card.reps, 1);
assert.equal(merged.review[30].card.reps, 2);
assert.equal(merged.grammarReview[1].card.reps, 2);
assert.equal(merged.grammarReview[2].card.reps, 2);
assert.equal(merged.skills.hear[5].card.reps, 2);
assert.equal(merged.skills.recall[8].card.reps, 1);
assert.deepEqual(merged.days, { "2026-04-01": 5, "2026-04-02": 8, "2026-04-03": 4 });
assert.deepEqual(merged.groups[0].passed, [0, 1, 2]);
assert.equal(merged.groups[0].active, 3);
assert.deepEqual(merged.groups[1].passed, [0]);
assert.equal(merged.history[0].i, 2);
assert.equal(merged.lexicon.review["天気"].card.reps, 2);
assert.equal(merged.lexicon.history.length, 3);
assert.deepEqual(
  new Set(merged.lexicon.history.map((e) => e.word)),
  new Set(["天気", "学校", "猫"]),
);
assert.equal(
  merged.lexicon.history.find((e) => e.id === 102)?.count,
  5,
  "lexicon history merge must preserve higher lookup count",
);

// Regression (P2-6): legacy pure-string lexicon.history items are safely filtered out without locking readOnly.
const withLegacyStrings = decodeProgress(
  JSON.stringify({
    version: 1,
    lexicon: {
      history: ["古い単語", { id: 201, word: "雨", kana: "あめ", count: 1 }, "空白行候補"],
    },
  }),
);
assert.ok(withLegacyStrings, "legacy pure-string lexicon.history must not fail decode or lock readOnly");
assert.deepEqual(withLegacyStrings.lexicon.history, [
  { id: 201, word: "雨", kana: "あめ", count: 1 },
]);

// Regression: fresh phone on Lesson 1 (no timestamps on history/daily/sessions) must never
// overwrite PC's further lesson pointer, active section, quiz session, or completed daily challenge.
const pcAdvanced = decodeProgress(
  JSON.stringify({
    version: 1,
    done: [0],
    days: { "2026-12-17": true },
    groups: {
      0: { passed: [0, 1, 2, 3, 4, 5], active: 5, sessions: {} },
      1: {
        passed: [0, 1],
        active: 2,
        sessions: { 2: { pos: 0, flip: false, quiz: { qs: [{}], idx: 2, answers: [0, 1] } } },
      },
    },
    history: { 0: { i: 1, step: 0 } },
    daily: { "2026-12-17": { completed: true } },
    sessions: { q1: { idx: 4, answers: [0, 1, 2, 3] } },
  }),
);
const phoneFresh = decodeProgress(
  JSON.stringify({
    version: 1,
    done: [],
    days: {},
    groups: {
      0: { passed: [], active: 0, sessions: { 0: { pos: 0, flip: false } } },
      1: { passed: [0, 1], active: 0, sessions: { 2: { pos: 1, flip: false } } },
    },
    history: { 0: { i: 0, step: 0 } },
    daily: { "2026-12-17": { completed: false } },
    sessions: { q0: { idx: 0, answers: [] }, q1: { idx: 1, answers: [0] } },
  }),
);
for (const m of [mergeProgress(pcAdvanced, phoneFresh), mergeProgress(phoneFresh, pcAdvanced)]) {
  assert.equal(m.history[0].i, 1, "history must stay on Lesson 2, not jump back to Lesson 1");
  assert.deepEqual(m.done, [0]);
  assert.deepEqual(m.groups[0].passed, [0, 1, 2, 3, 4, 5]);
  assert.equal(m.groups[1].active, 2, "active section must not regress to already-passed 0");
  assert.equal(m.groups[1].sessions[2].quiz.idx, 2, "in-progress quiz must not be overwritten by pos:1");
  assert.equal(m.daily["2026-12-17"].completed, true, "completed daily must not be overwritten");
  assert.equal(m.sessions.q0, undefined, "stale quiz session for finished Lesson 1 must be dropped");
  assert.equal(m.sessions.q1.idx, 4, "further quiz session must win");
  assert.equal(m.days["2026-12-17"], true, "boolean days entry preserved");
}

// Encode/decode roundtrip preserves merged FSRS cards cleanly.
const encoded = encodeProgress(merged);
const roundtrip = decodeProgress(encoded);
assert.ok(roundtrip);
assert.equal(roundtrip.review[10].card.reps, 2);
assert.deepEqual(roundtrip.done, [0, 1, 2]);

// Study times merge per-day max.
assert.deepEqual(
  mergeStudyTimes({ "2026-04-01": 120, "2026-04-02": 40 }, { "2026-04-02": 180, "2026-04-03": 60 }),
  { "2026-04-01": 120, "2026-04-02": 180, "2026-04-03": 60 },
);

// openProgress.importMerged validates, merges, keeps previous snapshot, and rejects bad payloads.
const disk = new Map();
const store = () => ({
  getItem: (k) => disk.get(k) ?? null,
  setItem: (k, v) => disk.set(k, v),
});
const local = openProgress(store, "sync-test");
local.state.stars.push("w1");
local.state.done.push(0);
assert.equal(local.save(), true);

const incomingRaw = encodeProgress(phone);
assert.equal(local.importMerged("{"), null);
const mergedRaw = local.importMerged(incomingRaw);
assert.ok(typeof mergedRaw === "string");
assert.equal(local.conflict, true);
const reloaded = openProgress(store, "sync-test");
assert.deepEqual(reloaded.state.done, [0, 1, 2]);
assert.ok(reloaded.state.stars.includes("w1") && reloaded.state.stars.includes("w9"));
assert.ok(reloaded.backupTime("previous") > 0);

// Regression M-P0-49: mergeLexicon must merge object-array history ({id, word, kana, count}) AND preserve lexicon.cards.
const lexPc = decodeProgress(
  JSON.stringify({
    version: 1,
    lexicon: {
      history: [
        { id: 1358280, word: "食べる", kana: "たべる", count: 3 },
        { id: 1441230, word: "天気", kana: "てんき", count: 1 },
      ],
      cards: {
        1358280: ["食べる", "たべる", "吃"],
      },
      review: { 1358280: cardOld },
    },
    weak: {
      g1: { misses: 1, correct: 0 },
    },
  }),
);
const lexPhone = decodeProgress(
  JSON.stringify({
    version: 1,
    lexicon: {
      history: [
        { id: 1358280, word: "食べる", kana: "たべる", count: 5 },
        { id: 1207600, word: "学校", kana: "がっこう", count: 2 },
      ],
      cards: {
        1207600: ["学校", "がっこう", "学校"],
      },
      review: { 1358280: cardNew },
    },
    weak: {
      g1: { misses: 3, correct: 2 },
    },
  }),
);
assert.ok(lexPc && lexPhone);
const lexMerged = mergeProgress(lexPc, lexPhone);
assert.ok(Array.isArray(lexMerged.lexicon?.history), "merged lexicon.history must be an array");
const byId = new Map(lexMerged.lexicon.history.map((h) => [h.id, h]));
assert.equal(byId.get(1358280)?.count, 5, "merged lexicon history must take max count for duplicate id");
assert.equal(byId.get(1441230)?.word, "天気", "PC lexicon history entry must not be dropped");
assert.equal(byId.get(1207600)?.word, "学校", "Phone lexicon history entry must not be dropped");
assert.deepEqual(lexMerged.lexicon.cards?.["1358280"], ["食べる", "たべる", "吃"], "PC lexicon.cards must survive merge");
assert.deepEqual(lexMerged.lexicon.cards?.["1207600"], ["学校", "がっこう", "学校"], "Phone lexicon.cards must survive merge");
assert.equal(lexMerged.weak?.g1?.misses, 3, "mergeWeak must compare misses/correct fields");
assert.equal(lexMerged.weak?.g1?.correct, 2, "mergeWeak must preserve higher misses/correct record");

// Roundtrip encode/decode preserves object lexicon.history and lexicon.cards.
const lexRt = decodeProgress(encodeProgress(lexMerged));
assert.ok(lexRt && lexRt.lexicon?.cards?.["1358280"] && lexRt.lexicon?.cards?.["1207600"]);

// Stored-XSS guard on decodeProgress: malicious count/type in lexicon.history must be rejected or sanitized to a finite integer.
const xssRaw = JSON.stringify({
  version: 1,
  lexicon: {
    history: [
      { id: 1358280, word: "食べる", kana: "たべる", count: "<img src=x onerror=alert(1)>" },
    ],
  },
});
const xssDecoded = decodeProgress(xssRaw);
if (xssDecoded !== null) {
  for (const item of xssDecoded.lexicon?.history || []) {
    assert.ok(
      typeof item.count === "number" && Number.isFinite(item.count) && item.count >= 0,
      `lexicon.history.count must be sanitized to finite non-negative number, got ${JSON.stringify(item.count)}`,
    );
  }
}

// Regression SEC-P0-03: server.cjs must guard /api/sync/lan against cross-origin CSRF / DNS rebinding.
const serverSrc = fs.readFileSync(path.join(__dirname, "../server.cjs"), "utf8");
const syncBlock = serverSrc.slice(serverSrc.indexOf('"/api/sync/lan"'), serverSrc.indexOf('"/api/lexicon"'));
assert.match(
  syncBlock,
  /origin|host/i,
  "server.cjs /api/sync/lan must validate Origin/Host against CSRF and DNS rebinding",
);

console.log("Progress bidirectional merge engine & lexicon/XSS guards OK");

// 2. End-to-end LAN HTTP bidirectional sync (PIN protection + merge + desktop polling).
(async () => {
  const { createLanSync } = require("../scripts/lan-sync.cjs");
  const lan = createLanSync();
  try {
    const pcRaw = encodeProgress(pc);
    const phoneRaw = encodeProgress(phone);
    const started = await lan.start({
      progressRaw: pcRaw,
      studyTimes: { "2026-04-01": 120, "2026-04-02": 40 },
      port: 0,
      host: "127.0.0.1",
    });
    assert.equal(started.active, true);
    assert.match(started.pin, /^\d{8}$/);
    assert.equal(started.revision, 1);

    // Wrong PIN must be rejected with 404.
    const badRes = await fetch(
      `http://127.0.0.1:${started.port}/00000000/api/sync`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ progressRaw: phoneRaw, studyTimes: {} }),
      },
    );
    assert.equal(badRes.status, 404);

    // Valid PIN merges phone + PC and returns merged snapshot to phone.
    const okRes = await fetch(
      `http://127.0.0.1:${started.port}/${started.pin}/api/sync`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          progressRaw: phoneRaw,
          studyTimes: { "2026-04-02": 180, "2026-04-03": 60 },
        }),
      },
    );
    assert.equal(okRes.status, 200);
    const phoneReply = await okRes.json();
    const phoneMerged = decodeProgress(phoneReply.progressRaw);
    assert.ok(phoneMerged);
    assert.deepEqual(phoneMerged.done, [0, 1, 2]);
    assert.deepEqual(phoneMerged.stars, ["w1", "g2", "w9"]);
    assert.equal(phoneMerged.review[10].card.reps, 2);
    assert.deepEqual(phoneReply.studyTimes, {
      "2026-04-01": 120,
      "2026-04-02": 180,
      "2026-04-03": 60,
    });

    // Desktop polling since revision 1 immediately gets the merged snapshot.
    const polled = lan.status(started.revision);
    assert.equal(polled.revision, 2);
    assert.equal(polled.syncedCount, 1);
    assert.ok(polled.snapshot);
    const desktopMerged = decodeProgress(polled.snapshot.progressRaw);
    assert.deepEqual(desktopMerged.done, [0, 1, 2]);
    assert.deepEqual(polled.snapshot.studyTimes, phoneReply.studyTimes);

    // Polling with latest revision omits snapshot payload.
    assert.equal(lan.status(polled.revision).snapshot, undefined);

    // CORS preflight (OPTIONS -> 204) and wrong HTTP method (GET -> 405).
    const optRes = await fetch(`http://127.0.0.1:${started.port}/${started.pin}/api/sync`, {
      method: "OPTIONS",
    });
    assert.equal(optRes.status, 204);
    const getRes = await fetch(`http://127.0.0.1:${started.port}/${started.pin}/api/sync`, {
      method: "GET",
    });
    assert.equal(getRes.status, 405);

    // Malformed JSON and invalid progressRaw must return 400.
    const badJsonRes = await fetch(`http://127.0.0.1:${started.port}/${started.pin}/api/sync`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{not-json",
    });
    assert.equal(badJsonRes.status, 400);
    const badProgRes = await fetch(`http://127.0.0.1:${started.port}/${started.pin}/api/sync`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ progressRaw: "{" }),
    });
    assert.equal(badProgRes.status, 400);

    // Oversized body (> 4 MB) must be rejected with 413 (or closed connection).
    let bigStatus = null;
    try {
      const bigRes = await fetch(`http://127.0.0.1:${started.port}/${started.pin}/api/sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ progressRaw: "x".repeat(4 * 1024 * 1024 + 4096) }),
      });
      bigStatus = bigRes.status;
    } catch {
      bigStatus = 413;
    }
    assert.equal(bigStatus, 413);

    // Re-calling start() while active merges updated local progress and increments revision.
    const pc2 = decodeProgress(pcRaw);
    pc2.stars.push("w77");
    const restarted = await lan.start({
      progressRaw: encodeProgress(pc2),
      studyTimes: { "2026-04-04": 90 },
      port: 0,
      host: "127.0.0.1",
    });
    assert.equal(restarted.pin, started.pin, "Active session restart keeps same PIN");
    assert.ok(restarted.revision > polled.revision, "Active session restart with new progress must increment revision");

    console.log("LAN bidirectional HTTP sync OK");
  } finally {
    await lan.stop();
  }

  // 3. LAN PIN brute-force rate limit / lockout test in an isolated session.
  const lanLock = createLanSync();
  try {
    const started = await lanLock.start({
      progressRaw: encodeProgress(pc),
      studyTimes: {},
      port: 0,
      host: "127.0.0.1",
    });
    let sawThrottleOrLock = false;
    for (let attempt = 0; attempt < 25; attempt++) {
      const r = await fetch(`http://127.0.0.1:${started.port}/00000000/api/sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (r.status === 429 || r.status === 403) sawThrottleOrLock = true;
    }
    const afterLock = await fetch(`http://127.0.0.1:${started.port}/${started.pin}/api/sync`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ progressRaw: encodeProgress(phone), studyTimes: {} }),
    });
    assert.ok(
      sawThrottleOrLock || afterLock.status !== 200,
      `Expected PIN brute-force lockout after 25 wrong attempts, got status ${afterLock.status}`,
    );
    console.log("LAN PIN brute-force lockout OK");
  } finally {
    await lanLock.stop();
  }

  // 4. P0 Tombstone deletion semantics (no zombie resurrection for stars & lexicon.contexts)
  //    and companion stats/preferences synchronization.
  {
    // 4a. Star deleted on phone (legacy PC has no starAdded timestamp) must stay deleted after merge.
    const pcLegacyStar = decodeProgress(
      JSON.stringify({ version: 1, stars: ["w1", "w2", "g3"] }),
    );
    const phoneDeletedStar = decodeProgress(
      JSON.stringify({
        version: 1,
        stars: ["w2"],
        tombstones: { stars: { w1: 1700000005000, g3: 1700000005000 } },
      }),
    );
    assert.ok(pcLegacyStar && phoneDeletedStar);
    const afterDelete = mergeProgress(pcLegacyStar, phoneDeletedStar);
    assert.deepEqual(afterDelete.stars, ["w2"], "Deleted stars must NOT resurrect during bidirectional merge");
    assert.equal(afterDelete.tombstones?.stars?.w1, 1700000005000, "Star tombstone must survive merge to propagate deletion");
    const afterDeleteRev = mergeProgress(phoneDeletedStar, pcLegacyStar);
    assert.deepEqual(afterDeleteRev.stars, ["w2"], "Star tombstone merge must be commutative");

    // 4b. Re-starring at a newer timestamp overrides an older tombstone cleanly.
    const pcReStarred = decodeProgress(
      JSON.stringify({
        version: 1,
        stars: ["w1", "w2"],
        starAdded: { w1: 1700000099000 },
      }),
    );
    const afterReStar = mergeProgress(pcReStarred, afterDelete);
    assert.ok(afterReStar.stars.includes("w1"), "Re-starring after tombstone must revive the star");
    assert.equal(afterReStar.tombstones?.stars?.w1, undefined, "Superseded star tombstone must be cleared");
    assert.equal(afterReStar.starAdded?.w1, 1700000099000);

    // 4c. Context tombstone prevents zombie resurrection; newer context update overrides tombstone.
    const pcCtx = decodeProgress(
      JSON.stringify({
        version: 1,
        lexicon: {
          history: [],
          contexts: {
            w10: { jp: "古い例文です。", zh: "旧例句", updatedAt: 1700000001000 },
            w11: { jp: "残る例文です。", updatedAt: 1700000001000 },
          },
        },
      }),
    );
    const phoneCtxDel = decodeProgress(
      JSON.stringify({
        version: 1,
        tombstones: { contexts: { w10: 1700000008000 } },
        lexicon: {
          history: [],
          contexts: {
            w11: { jp: "残る例文です。", updatedAt: 1700000001000 },
          },
        },
      }),
    );
    const mergedCtxDel = mergeProgress(pcCtx, phoneCtxDel);
    assert.equal(mergedCtxDel.lexicon?.contexts?.w10, undefined, "Deleted context must NOT resurrect on merge");
    assert.equal(mergedCtxDel.lexicon?.contexts?.w11?.jp, "残る例文です。");
    assert.equal(mergedCtxDel.tombstones?.contexts?.w10, 1700000008000);

    const pcCtxReAdded = decodeProgress(
      JSON.stringify({
        version: 1,
        lexicon: {
          history: [],
          contexts: {
            w10: { jp: "新しく採集した文。", updatedAt: 1700000020000 },
          },
        },
      }),
    );
    const mergedCtxRevive = mergeProgress(pcCtxReAdded, mergedCtxDel);
    assert.equal(mergedCtxRevive.lexicon?.contexts?.w10?.jp, "新しく採集した文。");
    assert.equal(mergedCtxRevive.tombstones?.contexts?.w10, undefined);

    // 4d. Companion stats & prefs (Dojo, KanaLab, reviewDone, dailyGoal, vocabBatch, shadowGap, reading, voices, autoRead, level)
    const pcComp = decodeProgress(
      JSON.stringify({
        version: 1,
        companion: {
          dojoStats: { te: { ok: 8, total: 10 }, nai: { ok: 3, total: 5 } },
          kanaLabStats: {
            confusable: { ok: 12, total: 15 },
            "minimal-pair": { ok: 5, total: 6 },
            pitch: { ok: 7, total: 10 },
            "cross-script": { ok: 9, total: 10 },
          },
          reviewDone: { date: "2026-12-31", count: 20, stages: { "0": 15, "1": 5 } },
          prefsUpdatedAt: 1700000010000,
          dailyGoal: 30,
          vocabBatch: 25,
          shadowGap: 1.5,
          reading: { mode: 1, translation: true },
          voices: { reader: 2, a: 8, b: 10, speed: 1, volume: 90 },
          autoRead: "on",
          level: "N4",
        },
      }),
    );
    const phoneComp = decodeProgress(
      JSON.stringify({
        version: 1,
        companion: {
          dojoStats: { te: { ok: 12, total: 14 }, ta: { ok: 4, total: 4 } },
          kanaLabStats: {
            confusable: { ok: 6, total: 8 },
            "minimal-pair": { ok: 10, total: 12 },
            pitch: { ok: 7, total: 10 },
            "cross-script": { ok: 9, total: 10 },
          },
          reviewDone: { date: "2026-12-31", count: 12, stages: { "0": 10, "1": 8 } },
          prefsUpdatedAt: 1700000020000,
          dailyGoal: 50,
          shadowGap: 1.2,
          reading: { mode: 0, translation: false },
        },
      }),
    );
    assert.ok(pcComp && phoneComp);
    const mergedComp = mergeProgress(pcComp, phoneComp);
    const rtComp = decodeProgress(encodeProgress(mergedComp));
    assert.ok(rtComp?.companion, "Companion stats & prefs must survive encode/decode round-trip");
    assert.deepEqual(rtComp.companion.dojoStats?.te, { ok: 12, total: 14 });
    assert.deepEqual(rtComp.companion.dojoStats?.nai, { ok: 3, total: 5 });
    assert.deepEqual(rtComp.companion.dojoStats?.ta, { ok: 4, total: 4 });
    assert.deepEqual(rtComp.companion.kanaLabStats?.confusable, { ok: 12, total: 15 });
    assert.deepEqual(rtComp.companion.kanaLabStats?.["minimal-pair"], { ok: 10, total: 12 });
    assert.deepEqual(rtComp.companion.reviewDone, {
      date: "2026-12-31",
      count: 23,
      stages: { "0": 15, "1": 8 },
    });
    assert.equal(rtComp.companion.dailyGoal, 50, "Newer prefsUpdatedAt wins for dailyGoal");
    assert.equal(rtComp.companion.shadowGap, 1.2, "Newer prefsUpdatedAt wins for shadowGap");
    assert.equal(rtComp.companion.level, "N4", "Unset pref on newer side preserves older side value");
    console.log("Tombstones & companion sync merge OK");
  }

  // 5. P1-B: BackupDialog must NOT use native confirm(); mobile/offline.js must NOT hardcode "Mac";
  //    WebDAV domain validation & end-to-end bidirectional WebDAV sync with tombstones.
  {
    const backupSrc = fs.readFileSync(
      path.join(__dirname, "../src/components/BackupDialog.vue"),
      "utf8",
    );
    assert.ok(
      !/\bconfirm\s*\(/.test(backupSrc),
      "BackupDialog.vue must replace all native confirm() calls with in-app ConfirmDialog",
    );
    const offlineSrc = fs.readFileSync(
      path.join(__dirname, "../mobile/offline.js"),
      "utf8",
    );
    assert.ok(
      !/Mac\s*(?:局域网|终端|未息屏)/.test(offlineSrc),
      'mobile/offline.js must not hardcode "Mac" platform copy',
    );
    const mobileBuildSrc = fs.readFileSync(
      path.join(__dirname, "../scripts/mobile-build.cjs"),
      "utf8",
    );
    assert.ok(
      /if\s*\(\s*!android\s*\)/.test(mobileBuildSrc),
      "scripts/mobile-build.cjs must skip browser sql-wasm/lookup-worker when --android is set",
    );

    const webdavDomain = require("../src/domain/webdavSync.ts");
    const webdavClient = require("../src/services/webdavClient.ts");
    assert.equal(webdavDomain.validateWebDavServerUrl("http://example.com/dav/").ok, false, "Public HTTP WebDAV must be rejected");
    assert.equal(webdavDomain.validateWebDavServerUrl("https://dav.jianguoyun.com/dav/").ok, true);
    assert.equal(webdavDomain.validateWebDavServerUrl("http://127.0.0.1:8080/dav/").ok, true);

    // Local mock WebDAV server to verify MKCOL + GET 404 -> PUT -> Device B tombstone merge -> PUT
    const http = require("node:http");
    const files = new Map();
    const dirs = new Set(["/dav"]);
    const mockDav = http.createServer((req, res) => {
      const auth = req.headers.authorization || "";
      if (auth !== webdavDomain.buildBasicAuthHeader("user@example.com", "secret-pass")) {
        res.writeHead(401).end("Unauthorized");
        return;
      }
      const p = new URL(req.url, "http://127.0.0.1").pathname.replace(/\/+$/, "");
      if (req.method === "PROPFIND" || req.method === "OPTIONS") {
        res.writeHead(207).end("<multistatus/>");
        return;
      }
      if (req.method === "MKCOL") {
        if (dirs.has(p)) res.writeHead(405).end();
        else {
          dirs.add(p);
          res.writeHead(201).end();
        }
        return;
      }
      if (req.method === "GET") {
        if (!files.has(p)) res.writeHead(404).end();
        else res.writeHead(200, { "Content-Type": "application/json" }).end(files.get(p));
        return;
      }
      if (req.method === "PUT") {
        const chunks = [];
        req.on("data", (c) => chunks.push(c));
        req.on("end", () => {
          files.set(p, Buffer.concat(chunks).toString("utf8"));
          res.writeHead(201).end();
        });
        return;
      }
      res.writeHead(405).end();
    });
    await new Promise((resolve) => mockDav.listen(0, "127.0.0.1", resolve));
    try {
      const davPort = mockDav.address().port;
      const cfg = webdavDomain.sanitizeWebDavConfig({
        preset: "custom",
        serverUrl: `http://127.0.0.1:${davPort}/dav/`,
        username: "user@example.com",
        password: "secret-pass",
        remoteDir: "Hiyori",
      });
      const testRes = await webdavClient.testWebDavConnection(cfg, { directOnly: true });
      assert.equal(testRes.ok, true, "testWebDavConnection should succeed with valid credentials");

      // Device A first upload (remote 404 -> PUT latest.json + daily snapshot)
      const devA = decodeProgress(JSON.stringify({ version: 1, stars: ["w1", "w2"], done: [0] }));
      const mergeBundles = (localB, remoteB) => {
        const la = decodeProgress(localB.progressRaw);
        const rb = decodeProgress(remoteB.progressRaw);
        return {
          progressRaw: encodeProgress(mergeProgress(la, rb)),
          studyTimes: mergeStudyTimes(localB.studyTimes, remoteB.studyTimes),
        };
      };
      const syncA = await webdavClient.syncWithWebDav(
        cfg,
        { progressRaw: encodeProgress(devA), studyTimes: { "2026-12-31": 120 } },
        mergeBundles,
        { directOnly: true, today: "2026-12-31" },
      );
      assert.equal(syncA.createdRemote, true);
      assert.ok(files.has("/dav/Hiyori/latest.json"), "latest.json must be uploaded");
      assert.ok(files.has("/dav/Hiyori/snapshots/2026-12-31.json"), "Daily safety snapshot must be uploaded");

      // Device B deleted w1 with tombstone, added w9 -> bidirectional sync merges & propagates deletion
      const devB = decodeProgress(
        JSON.stringify({
          version: 1,
          stars: ["w2", "w9"],
          tombstones: { stars: { w1: 1700000005000 } },
        }),
      );
      const syncB = await webdavClient.syncWithWebDav(
        cfg,
        { progressRaw: encodeProgress(devB), studyTimes: { "2026-12-31": 300 } },
        mergeBundles,
        { directOnly: true, today: "2026-12-31" },
      );
      const mergedB = decodeProgress(syncB.progressRaw);
      assert.deepEqual(mergedB.stars, ["w2", "w9"], "WebDAV sync must honor star tombstone without resurrection");
      assert.deepEqual(mergedB.done, [0], "WebDAV sync must merge Device A's completed lessons");
      assert.equal(syncB.studyTimes["2026-12-31"], 300);

      // Verify Tauri desktopWebDav & Android mobileSync.webdav native transport dispatch
      const origWindow = globalThis.window;
      try {
        const calls = [];
        globalThis.window = {
          desktopWebDav: {
            async request(req) {
              calls.push(["desktop", req.method, req.url, req.depth]);
              return { status: 207, text: "" };
            },
          },
        };
        const tauriRes = await webdavClient.testWebDavConnection(cfg);
        assert.equal(tauriRes.ok, true, "desktopWebDav bridge must handle PROPFIND");
        assert.equal(calls[0]?.[0], "desktop");
        assert.equal(calls[0]?.[1], "PROPFIND");

        globalThis.window = {
          mobileSync: {
            async webdav(req) {
              calls.push(["android", req.method, req.url, req.depth]);
              return { status: 207, text: "" };
            },
          },
        };
        const androidRes = await webdavClient.testWebDavConnection(cfg);
        assert.equal(androidRes.ok, true, "mobileSync.webdav bridge must handle PROPFIND");
        assert.equal(calls[1]?.[0], "android");
        assert.equal(calls[1]?.[1], "PROPFIND");
      } finally {
        if (origWindow === undefined) delete globalThis.window;
        else globalThis.window = origWindow;
      }

      console.log("WebDAV bidirectional sync & P1-B guards OK");

      // 6. Phase 3: AndroidKeyStore AES-GCM credential storage, mergeLive, and debounced auto-sync
      {
        const javaSrc = fs.readFileSync(
          path.join(__dirname, "../android/app/src/main/java/app/hiyori/study/StudyProgress.java"),
          "utf8",
        );
        assert.match(javaSrc, /AndroidKeyStore/, "StudyProgress.java must use AndroidKeyStore for WebDAV credentials");
        assert.match(javaSrc, /AES\/GCM\/NoPadding/, "StudyProgress.java must encrypt WebDAV credentials with AES/GCM/NoPadding");
        assert.match(javaSrc, /saveWebDavCredentials/, "StudyProgress.java must expose saveWebDavCredentials");
        assert.match(javaSrc, /loadWebDavCredentials/, "StudyProgress.java must expose loadWebDavCredentials");
        assert.match(javaSrc, /clearWebDavCredentials/, "StudyProgress.java must expose clearWebDavCredentials");
        assert.match(javaSrc, /useStoredCredentials/, "StudyProgress.java webdavRequest must support useStoredCredentials");

        const mobileMainSrc = fs.readFileSync(
          path.join(__dirname, "../mobile/main.js"),
          "utf8",
        );
        assert.match(mobileMainSrc, /saveWebDavCredentials/, "mobile/main.js must bridge saveWebDavCredentials");
        assert.match(mobileMainSrc, /loadWebDavCredentials/, "mobile/main.js must bridge loadWebDavCredentials");
        assert.match(mobileMainSrc, /clearWebDavCredentials/, "mobile/main.js must bridge clearWebDavCredentials");

        // mergeLive() updates progress in-place without marking conflict=true
        const liveDisk = new Map();
        const liveStore = () => ({
          getItem: (k) => liveDisk.get(k) ?? null,
          setItem: (k, v) => liveDisk.set(k, v),
        });
        const liveHandle = openProgress(liveStore, "live-sync-test");
        liveHandle.state.stars.push("w1");
        assert.equal(liveHandle.save(), true);
        assert.equal(typeof liveHandle.mergeLive, "function", "openProgress must expose mergeLive()");
        const liveMerged = liveHandle.mergeLive(encodeProgress(phone));
        assert.ok(typeof liveMerged === "string", "mergeLive() must return merged JSON");
        assert.equal(liveHandle.conflict, false, "mergeLive() must keep handle writable without conflict");
        assert.ok(liveHandle.state.stars.includes("w9"), "mergeLive() must update state in-place");
        liveHandle.state.stars.push("w42");
        assert.equal(liveHandle.save(), true, "Subsequent save() after mergeLive() must succeed");

        // Android Keystore migration: moves plaintext password out of localStorage and uses useStoredCredentials
        const origWin = globalThis.window;
        const origLs = globalThis.localStorage;
        try {
          const lsMap = new Map();
          globalThis.localStorage = {
            getItem: (k) => (lsMap.has(k) ? lsMap.get(k) : null),
            setItem: (k, v) => lsMap.set(k, String(v)),
            removeItem: (k) => lsMap.delete(k),
          };
          const keystoreState = { saved: null, requests: [] };
          globalThis.window = {
            mobileSync: {
              async saveWebDavCredentials(username, password) {
                keystoreState.saved = { username, password };
                return { saved: true };
              },
              async loadWebDavCredentials() {
                return {
                  hasCredentials: Boolean(keystoreState.saved),
                  username: keystoreState.saved?.username || "",
                };
              },
              async clearWebDavCredentials() {
                keystoreState.saved = null;
                return { cleared: true };
              },
              async webdav(req) {
                keystoreState.requests.push(req);
                return { status: 207, text: "" };
              },
            },
          };

          // Seed legacy plaintext password in localStorage
          lsMap.set(
            webdavDomain.WEBDAV_CONFIG_KEY,
            JSON.stringify({
              preset: "jianguoyun",
              serverUrl: webdavDomain.JIANGUOYUN_DAV_URL,
              username: "legacy@example.com",
              password: "legacy-plaintext-password",
              remoteDir: "Hiyori",
            }),
          );
          const migrated = await webdavClient.migrateLegacyAndroidWebDavCredentials();
          assert.equal(migrated.password, "", "Migrated config must clear plaintext password from JS memory");
          assert.equal(migrated.hasStoredPassword, true, "Migrated config must mark hasStoredPassword=true");
          assert.deepEqual(keystoreState.saved, {
            username: "legacy@example.com",
            password: "legacy-plaintext-password",
          });
          const persisted = JSON.parse(lsMap.get(webdavDomain.WEBDAV_CONFIG_KEY));
          assert.equal(persisted.password, "", "localStorage must NOT store plaintext password on Android");
          assert.equal(persisted.hasStoredPassword, true);

          const ksTest = await webdavClient.testWebDavConnection(migrated);
          assert.equal(ksTest.ok, true, "Keystore-backed WebDAV connection test must succeed");
          assert.equal(keystoreState.requests[0]?.useStoredCredentials, true);
          assert.equal(keystoreState.requests[0]?.username, "legacy@example.com");
          assert.equal(keystoreState.requests[0]?.authHeader, "", "Must not send plaintext authHeader when using stored credentials");

          // Debounced auto-sync coalesces rapid triggers and enforces mutex
          delete globalThis.window;
          webdavClient.resetAutoWebDavSyncStateForTest();
          lsMap.set(
            webdavDomain.WEBDAV_CONFIG_KEY,
            JSON.stringify({
              preset: "custom",
              serverUrl: `http://127.0.0.1:${davPort}/dav/`,
              username: "user@example.com",
              password: "secret-pass",
              remoteDir: "Hiyori",
              autoSync: true,
            }),
          );
          let autoAppliedCount = 0;
          webdavClient.registerAutoWebDavSyncHandlers({
            getLocalBundle: () => ({
              progressRaw: encodeProgress(devA),
              studyTimes: { "2026-12-31": 400 },
            }),
            mergeBundles,
            applyMergedSilent: async () => {
              autoAppliedCount++;
            },
            transportOptions: { directOnly: true, today: "2026-12-31" },
          });
          webdavClient.scheduleAutoWebDavSync({ delayMs: 25 });
          webdavClient.scheduleAutoWebDavSync({ delayMs: 25 });
          webdavClient.scheduleAutoWebDavSync({ delayMs: 25 });
          await new Promise((r) => setTimeout(r, 180));
          assert.equal(autoAppliedCount, 1, "Rapid scheduleAutoWebDavSync calls must coalesce into 1 sync");

          // Disabled autoSync must skip background scheduling
          const disabledCfg = JSON.parse(lsMap.get(webdavDomain.WEBDAV_CONFIG_KEY));
          disabledCfg.autoSync = false;
          lsMap.set(webdavDomain.WEBDAV_CONFIG_KEY, JSON.stringify(disabledCfg));
          webdavClient.scheduleAutoWebDavSync({ delayMs: 15 });
          await new Promise((r) => setTimeout(r, 80));
          assert.equal(autoAppliedCount, 1, "autoSync=false must not fire background sync");
        } finally {
          webdavClient.resetAutoWebDavSyncStateForTest?.();
          if (origWin === undefined) delete globalThis.window;
          else globalThis.window = origWin;
          if (origLs === undefined) delete globalThis.localStorage;
          else globalThis.localStorage = origLs;
        }

        console.log("AndroidKeyStore AES-GCM, mergeLive & debounced WebDAV auto-sync OK");
      }
    } finally {
      await new Promise((resolve) => mockDav.close(resolve));
    }
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
