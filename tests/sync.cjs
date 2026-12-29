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
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
