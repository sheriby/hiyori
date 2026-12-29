// Unit tests for Wave 4 M6 sentence-mining persistence/sync (core/progress.ts `lexicon.contexts`),
// core/navigation.ts Wave 4 routes, and Wave 4 M7 studyCelebration.ts 6-character OOC guardrails.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  openProgress,
  encodeProgress,
  decodeProgress,
  mergeProgress,
} = require("../core/progress.ts");

const root = path.resolve(__dirname, "..");

// ── Part 1: core/progress.ts `lexicon.contexts` encode / decode / sanitize / sync ──

// 1a. Lossless round-trip for dictionary entry IDs ("12345") and course word keys ("w42")
const rawContexts = {
  "12345": {
    jp: "{図書室|としょしつ}の{窓|まど}から{海|うみ}が{見|み}えます。",
    zh: "从图书室的窗户可以看到大海。",
    clip: "s0-2",
    source: "N5 第 1 课",
  },
  w42: {
    jp: "{明日|あした}の{朝|あさ}は{早|はや}く{起|お}きます。",
    zh: "明天早上要早起。",
    clip: "s12-4",
    source: "N5 第 3 课",
  },
};

const samplePayload = decodeProgress(
  JSON.stringify({
    version: 1,
    stars: ["w42"],
    lexicon: {
      history: [{ id: 12345, word: "図書室", kana: "としょしつ", count: 2 }],
      contexts: rawContexts,
    },
  }),
);
assert.ok(samplePayload, "Progress with valid lexicon.contexts must decode");
assert.deepEqual(
  samplePayload.lexicon.contexts,
  rawContexts,
  "Valid lexicon.contexts must survive decodeProgress intact",
);

const reencoded = encodeProgress(samplePayload);
const redecoded = decodeProgress(reencoded);
assert.ok(redecoded, "Re-encoded progress with lexicon.contexts must decode cleanly");
assert.deepEqual(
  redecoded.lexicon.contexts,
  rawContexts,
  "lexicon.contexts must survive encodeProgress -> decodeProgress round-trip",
);

// 1b. Backward compatibility: legacy saves without `lexicon.contexts` decode cleanly & stay writable
const disk = new Map();
disk.set(
  "legacy-slot",
  JSON.stringify({
    version: 1,
    stars: ["w0"],
    lexicon: { history: [{ id: 10, word: "天気", kana: "てんき", count: 1 }] },
  }),
);
const openedLegacy = openProgress(
  () => ({
    getItem: (k) => disk.get(k) ?? null,
    setItem: (k, v) => disk.set(k, v),
  }),
  "legacy-slot",
);
assert.equal(openedLegacy.readOnly, false, "Legacy save without lexicon.contexts must not lock readOnly");
assert.equal(openedLegacy.save(), true, "Legacy save without lexicon.contexts must save cleanly");

// 1c. Capacity cap (<= 200 entries) and field length caps (jp <= 240, zh <= 240, source <= 80)
const hugeContexts = {};
for (let i = 1; i <= 240; i++) {
  hugeContexts[String(i)] = {
    jp: "あ".repeat(300),
    zh: "中".repeat(300),
    source: "源".repeat(120),
    clip: `s${i}-0`,
  };
}
const capped = decodeProgress(
  JSON.stringify({
    version: 1,
    lexicon: { history: [], contexts: hugeContexts },
  }),
);
assert.ok(capped, "Oversized lexicon.contexts should be clamped/sanitized rather than crashing");
const cappedEntries = Object.entries(capped.lexicon.contexts || {});
assert.ok(
  cappedEntries.length > 0 && cappedEntries.length <= 200,
  `lexicon.contexts must be capped at <= 200 entries, got ${cappedEntries.length}`,
);
for (const [k, entry] of cappedEntries) {
  assert.ok(entry.jp.length <= 240, `contexts[${k}].jp length ${entry.jp.length} exceeds 240`);
  if (entry.zh != null) {
    assert.ok(entry.zh.length <= 240, `contexts[${k}].zh length ${entry.zh.length} exceeds 240`);
  }
  if (entry.source != null) {
    assert.ok(entry.source.length <= 80, `contexts[${k}].source length ${entry.source.length} exceeds 80`);
  }
}

// 1d. Security: prototype pollution keys, bad keys, empty jp, and malicious/illegal clip IDs rejected or stripped
const maliciousJson =
  '{"version":1,"lexicon":{"history":[],"contexts":{' +
  '"__proto__":{"jp":"polluted"},' +
  '"constructor":{"jp":"polluted"},' +
  '"prototype":{"jp":"polluted"},' +
  '"../etc/passwd":{"jp":"bad key"},' +
  '"<script>":{"jp":"xss key"},' +
  '"w12345678901":{"jp":"too long key"},' +
  '"500":{"jp":"   "},' +
  '"501":{"jp":"有効な文です。","clip":"javascript:alert(1)","source":"N5"},' +
  '"502":{"jp":"別の有効な文。","clip":"../../secret.mp3"},' +
  '"503":{"jp":"正常なクリップ。","clip":"n4-s0-1","zh":"正常译文"}' +
  "}}}";
const sanitized = decodeProgress(maliciousJson);
assert.equal(({}).polluted, undefined, "Object.prototype must never be polluted");
if (sanitized) {
  const ctxMap = sanitized.lexicon?.contexts || {};
  assert.equal(Object.prototype.hasOwnProperty.call(ctxMap, "__proto__"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(ctxMap, "constructor"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(ctxMap, "prototype"), false);
  assert.equal(ctxMap["../etc/passwd"], undefined, "Path-traversal context key must be dropped");
  assert.equal(ctxMap["<script>"], undefined, "XSS context key must be dropped");
  assert.equal(ctxMap["w12345678901"], undefined, "Overlong key (>9 digits) must be dropped");
  assert.equal(ctxMap["500"], undefined, "Whitespace-only jp context must be dropped");
  if (ctxMap["501"]) {
    assert.ok(
      !ctxMap["501"].clip || /^[a-z0-9_-]{1,32}$/i.test(ctxMap["501"].clip),
      `Illegal javascript: clip leaked: ${ctxMap["501"].clip}`,
    );
  }
  if (ctxMap["502"]) {
    assert.ok(
      !ctxMap["502"].clip || /^[a-z0-9_-]{1,32}$/i.test(ctxMap["502"].clip),
      `Illegal traversal clip leaked: ${ctxMap["502"].clip}`,
    );
  }
  assert.equal(ctxMap["503"]?.clip, "n4-s0-1", "Valid clip ID must be preserved");
}

// 1e. Bidirectional sync merge preserves contexts from both sides, prefers richer entry, and stays <= 200
const pc = decodeProgress(
  JSON.stringify({
    version: 1,
    lexicon: {
      history: [],
      contexts: {
        "101": { jp: "雨の日。", zh: "下雨天。", clip: "s0-1", source: "N5 第 1 课" },
        "102": { jp: "古い文です。" },
      },
    },
  }),
);
const phone = decodeProgress(
  JSON.stringify({
    version: 1,
    lexicon: {
      history: [],
      contexts: {
        "102": { jp: "古い文です。", zh: "更完整的译文。", clip: "s1-2", source: "N5 第 2 课" },
        "103": { jp: "新しい文です。", zh: "新句子。", clip: "s2-0" },
      },
    },
  }),
);
const merged = mergeProgress(pc, phone);
assert.ok(merged.lexicon?.contexts, "mergeProgress must preserve lexicon.contexts");
assert.equal(merged.lexicon.contexts["101"]?.jp, "雨の日。");
assert.equal(merged.lexicon.contexts["103"]?.jp, "新しい文です。");
assert.equal(
  merged.lexicon.contexts["102"]?.zh,
  "更完整的译文。",
  "mergeProgress must prefer the more complete context entry on conflict",
);
assert.equal(merged.lexicon.contexts["102"]?.clip, "s1-2");

// Merge cap check: 150 PC + 150 distinct Phone contexts must still respect <= 200 cap
const pcMany = {};
const phoneMany = {};
for (let i = 1; i <= 150; i++) pcMany[String(i)] = { jp: `文${i}` };
for (let i = 151; i <= 300; i++) phoneMany[String(i)] = { jp: `文${i}` };
const mergedMany = mergeProgress(
  decodeProgress(JSON.stringify({ version: 1, lexicon: { history: [], contexts: pcMany } })),
  decodeProgress(JSON.stringify({ version: 1, lexicon: { history: [], contexts: phoneMany } })),
);
assert.ok(
  Object.keys(mergedMany.lexicon?.contexts || {}).length <= 200,
  "Merged lexicon.contexts must remain capped at <= 200 entries",
);

// ── Part 2: core/navigation.ts registers Wave 4 routes ("dojo" & "kana-lab") ──
const navSrc = fs.readFileSync(path.join(root, "core/navigation.ts"), "utf8");
assert.ok(navSrc.includes("dojo"), "core/navigation.ts must register dojo route");
assert.ok(navSrc.includes("kana-lab"), "core/navigation.ts must register kana-lab route");

// ── Part 3: src/domain/studyCelebration.ts 6-character Hoshikawa closure notes (0 OOC / 0 empty) ──
const celebration = require("../src/domain/studyCelebration.ts");
const { pickCompletionNote } = celebration;
assert.equal(typeof pickCompletionNote, "function", "studyCelebration.ts must export pickCompletionNote");

const VALID_SPEAKERS = new Set([
  "心羽",
  "柚叶",
  "柚葉",
  "美织",
  "美織",
  "七濑",
  "七瀬",
  "七濑学姐",
  "七瀬学姐",
  "七瀬先輩",
  "星野",
  "星野老师",
  "星野先生",
  "木下",
  "木下老板",
  "木下さん",
  "木下先生",
]);
const BANNED_OOC_RE =
  /动漫社|アニメ部|漫画店|漫画专门店|广播部|放送部|放送室|ぽてねこ|高木老师|高木先生|三分钟动画|VOICEVOX|美織ちゃん|TRY!|\bTRY\b/;

const seenSpeakers = new Set();
const kinds = ["quiz", "flash", "drill", "dojo", "kana-lab", "lesson", "review"];
let checkedNotes = 0;

for (const kind of kinds) {
  for (let stage = 0; stage <= 3; stage++) {
    for (const [score, total] of [
      [0, 10],
      [6, 10],
      [10, 10],
    ]) {
      for (const daySeed of [0, 1, 2, 3, 4, 5, 7, 13]) {
        const note = pickCompletionNote({ kind, stage, score, total, streak: daySeed, daySeed });
        assert.ok(note && typeof note === "object", `pickCompletionNote returned invalid object for ${kind}`);
        for (const field of ["speaker", "avatar", "jp", "zh"]) {
          assert.ok(
            typeof note[field] === "string" && note[field].trim().length > 0,
            `pickCompletionNote missing non-empty "${field}": ${JSON.stringify(note)}`,
          );
        }
        assert.ok(
          VALID_SPEAKERS.has(note.speaker),
          `Unknown/OOC speaker "${note.speaker}" in studyCelebration.ts`,
        );
        seenSpeakers.add(note.speaker);

        // Avatar file must exist on disk
        const avatarRel = note.avatar.replace(/^\.?\//, "");
        assert.ok(
          fs.existsSync(path.join(root, avatarRel)),
          `Celebration avatar missing on disk: ${note.avatar}`,
        );

        // JP must contain Japanese chars and zero OOC / 木下先生 in Japanese dialogue
        assert.match(note.jp, /[ぁ-んァ-ヴー一-龯]/, `Celebration jp missing Japanese: "${note.jp}"`);
        assert.ok(!BANNED_OOC_RE.test(note.jp), `OOC legacy word in jp: "${note.jp}"`);
        assert.ok(!BANNED_OOC_RE.test(note.zh), `OOC legacy word in zh: "${note.zh}"`);
        assert.ok(!note.jp.includes("木下先生"), `OOC "木下先生" in Japanese note: "${note.jp}"`);
        checkedNotes++;
      }
    }
  }
}

assert.ok(
  seenSpeakers.size >= 4,
  `studyCelebration.ts should rotate across Hoshikawa cast (>= 4 speakers), only saw: ${[...seenSpeakers].join(", ")}`,
);

console.log(
  `Sentence Mining & Celebration OK: lexicon.contexts round-trip/cap/XSS/sync verified; ${checkedNotes} celebration notes across ${seenSpeakers.size} Hoshikawa characters (0 OOC)`,
);
