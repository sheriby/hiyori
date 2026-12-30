// Comprehensive end-to-end validator for Hiyori N2 (stage 3: 15 lessons, 5 units, 5 reviews, 123 grammar, 1778 words).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { buildN2CoursePack } = require("../src/domain/levels/n2/pack.ts");
const { N2_LEVEL_GUIDE } = require("../src/domain/levels/n2/grammar/index.ts");
const grammarGuide = require("../src/domain/grammarGuide/index.ts");
const { getGrammarEntry, hasGrammarGuide } = grammarGuide;
const { extractGrammarHighlights } = require("../src/domain/grammarHighlight.ts");
const {
  validateTryPack,
  assertOptionLengthBalance,
  assertWhyDepthAndOrderBalance,
} = require("./helpers/try-pack-validator.cjs");

if (typeof grammarGuide.registerLevelGuide === "function") {
  grammarGuide.registerLevelGuide(3, N2_LEVEL_GUIDE);
}
const { N2_U01 } = require("../src/domain/levels/n2/units/u01.ts");
const { N2_U02 } = require("../src/domain/levels/n2/units/u02.ts");
const { N2_U03 } = require("../src/domain/levels/n2/units/u03.ts");
const { N2_U04 } = require("../src/domain/levels/n2/units/u04.ts");
const { N2_U05 } = require("../src/domain/levels/n2/units/u05.ts");
const { N2_U06 } = require("../src/domain/levels/n2/units/u06.ts");
const { N2_U07 } = require("../src/domain/levels/n2/units/u07.ts");
const { N2_U08 } = require("../src/domain/levels/n2/units/u08.ts");
const { N2_U09 } = require("../src/domain/levels/n2/units/u09.ts");
const { N2_U10 } = require("../src/domain/levels/n2/units/u10.ts");
const { N2_U11 } = require("../src/domain/levels/n2/units/u11.ts");
const { N2_U12 } = require("../src/domain/levels/n2/units/u12.ts");
const { N2_U13 } = require("../src/domain/levels/n2/units/u13.ts");
const { N2_U14 } = require("../src/domain/levels/n2/units/u14.ts");
const { N2_U15 } = require("../src/domain/levels/n2/units/u15.ts");

const LESSONS = [
  N2_U01, N2_U02, N2_U03, N2_U04, N2_U05,
  N2_U06, N2_U07, N2_U08, N2_U09, N2_U10,
  N2_U11, N2_U12, N2_U13, N2_U14, N2_U15,
];
const stripRuby = (s) => String(s || "").replace(/\{([^|{}]+)\|([^{}]+)\}/g, "$1");

const ctx = {};
vm.runInNewContext(fs.readFileSync("data/advanced.js", "utf8") + "\nthis.W=N2_WORDS; this.G=N2_GRAMMAR;", ctx);

const pack = buildN2CoursePack();
assert.equal(pack.level, "N2");
assert.equal(pack.stage, 3);
assert.equal(pack.noAudio, undefined);
assert.equal(pack.lessonCount, 15);
assert.equal(pack.units.length, 5);
assert.equal(pack.reviews.length, 5);
assert.equal(pack.plan.length, 15);
assert.equal(pack.stories.length, 90);
assert.equal(pack.papers.length, 15);
for (const uTitle of pack.units) {
  assert.ok(!/篇|[（(]/.test(uTitle), "Bad unit name: " + uTitle);
}

// 1. Word closure: exact 1778/1778 unique words (675 lesson + 1103 contextual)
const seenWords = new Set();
for (const unit of LESSONS) {
  let lessonWordCount = 0;
  for (const sc of unit.scenes) {
    lessonWordCount += sc.words.length;
    for (const w of sc.words) {
      const idx = Number(w.id.replace(/^W/, ""));
      assert.ok(!seenWords.has(idx), "Dup lesson word " + w.id);
      seenWords.add(idx);
      const base = ctx.W[idx];
      assert.ok(base, "OOB word " + w.id);
      assert.equal(w.jp, base[0], w.id + " jp mismatch");
      assert.equal(w.kana, base[1], w.id + " kana mismatch");
      assert.equal(w.zh, base[2], w.id + " zh mismatch");
      assert.equal(typeof w.inDialogue, "boolean");
    }
  }
  assert.equal(lessonWordCount, 45, unit.code + " expected 45 words");
}
assert.equal(seenWords.size, 675);
for (const idx of pack.contextual) {
  assert.ok(idx >= 0 && idx < 1778, "OOB contextual " + idx);
  assert.ok(!seenWords.has(idx), "Overlap lesson/contextual W" + idx);
  seenWords.add(idx);
}
assert.equal(seenWords.size, 1778, "Full N2 must close exact 1778/1778 words");

// 2. Grammar closure & guide entries (123/123)
assert.equal(hasGrammarGuide(3), true);
assert.equal(N2_LEVEL_GUIDE.entries.length, 123);
const seenG = new Set();
for (const entry of N2_LEVEL_GUIDE.entries) {
  assert.ok(!seenG.has(entry.id), "Dup grammar G" + entry.id);
  seenG.add(entry.id);
  assert.ok(getGrammarEntry(entry.id, 3), "Lookup failed G" + entry.id);
  assert.ok(entry.nuance.length >= 3, "G" + entry.id + " nuance < 3");
  assert.ok(entry.examples.length >= 4, "G" + entry.id + " examples < 4");
  assert.equal(entry.checks.length, 3, "G" + entry.id + " checks != 3");
}
assert.equal(seenG.size, 123);

const BANNED_USER_TEXT = /TRY!|\bTRY\b|方案\s*B|まとめの問題|无音频|动漫社|漫画店|广播部|高木老师/;
const VALID_VOICES = new Set(["a", "b", 2, 11, 13, 14, 20, 46]);
const LETTERS = ["A", "B", "C", "D"];

const issues = [];
function checkRuby(where, text) {
  const s = String(text || "");
  const openCount = (s.match(/\{/g) || []).length;
  const closeCount = (s.match(/\}/g) || []).length;
  if (openCount !== closeCount) issues.push("UNBALANCED_BRACE " + where + ": " + s.slice(0, 60));
  for (const m of s.matchAll(/\{([^|{}]+)\|([^{}]+)\}/g)) {
    const [, surface, reading] = m;
    if (surface === reading) issues.push("SAME_RUBY " + where + ": {" + surface + "|" + reading + "}");
    if (/^[ァ-ヴー]+$/.test(surface) && /^[ぁ-んァ-ヴー]+$/.test(reading)) issues.push("KATA_RUBY " + where + ": {" + surface + "|" + reading + "}");
    if (/^(お|ご)[一-龯々]/.test(surface) && !reading.startsWith(surface[0] === "お" ? "お" : "ご")) {
      issues.push("PREFIX_RUBY " + where + ": {" + surface + "|" + reading + "}");
    }
  }
  const plain = stripRuby(s);
  if (/[一-龯々]+[（(][ぁ-んァ-ヴー]+[）)]/.test(plain)) {
    issues.push("INLINE_KANA_PAREN " + where + ": " + plain.slice(0, 80));
  }
}

function checkWhy(where, ans, why) {
  const ansLetter = LETTERS[ans];
  if (!ansLetter) return;
  const re = /排(?:除)?\s*[「『]?([A-D](?:\s*[/／、,・]\s*[A-D])*)/g;
  for (const m of String(why || "").matchAll(re)) {
    const excluded = m[1].match(/[A-D]/g) || [];
    if (excluded.includes(ansLetter)) {
      issues.push("WHY_CONFLICT " + where + " ans=" + ansLetter + " excluded=" + m[0]);
    }
  }
}

let totalLines = 0, totalChunks = 0, totalRules = 0;
const hlMisses = [];
const tagMisses = [];
const overlaps = [];

for (let li = 0; li < LESSONS.length; li++) {
  const unit = LESSONS[li];
  const baseSlot = li * 6;
  assert.equal(pack.stories[baseSlot + 5], null);

  const jsonData = JSON.parse(fs.readFileSync("docs/n2/breakdowns/" + unit.code + ".json", "utf8"));
  const expectedMap = Object.fromEntries(unit.scenes.map((sc) => [sc.code, sc.breakdowns]));
  assert.deepEqual(jsonData, expectedMap, "Breakdown JSON mismatch " + unit.code);

  for (let si = 0; si < 3; si++) {
    const sc = unit.scenes[si];
    const st = pack.stories[baseSlot + si];
    assert.equal(st.lines.length, 12);
    assert.equal(st.chunks.length, 12);
    totalLines += 12;
    totalChunks += 12;
    totalRules += st.rules.length;
    for (let di = 0; di < 12; di++) {
      const line = sc.dialogue[di];
      const plain = stripRuby(line.jp);
      checkRuby(sc.code + "[" + di + "]", line.jp);
      if (!VALID_VOICES.has(line.voiceId)) issues.push("BAD_VOICE " + sc.code + "[" + di + "]: " + line.voiceId);
      const joined = sc.breakdowns[di].map((c) => c[0]).join("");
      assert.equal(joined, plain, "Breakdown mismatch " + sc.code + "[" + di + "]");
      for (const tag of line.tags || []) {
        const sp = extractGrammarHighlights(tag.grammarId, plain, 3);
        if (!sp.length) tagMisses.push(sc.code + "[" + di + "] G" + tag.grammarId + ": " + plain);
      }
      const active = sc.grammarIds.map((gId) => ({ gId, spans: extractGrammarHighlights(gId, plain, 3) })).filter((x) => x.spans.length);
      for (let a = 0; a < active.length; a++) {
        for (let b = a + 1; b < active.length; b++) {
          for (const sa of active[a].spans) {
            for (const sb of active[b].spans) {
              if (sa.at < sb.at + sb.len && sb.at < sa.at + sa.len) {
                overlaps.push(sc.code + "[" + di + "] G" + active[a].gId + " vs G" + active[b].gId + ": " + plain);
              }
            }
          }
        }
      }
    }
    for (const r of st.rules) {
      if (r.source < 0 || !r.phrase) hlMisses.push("SCENE_MISS " + sc.code + " G" + r.g);
    }
  }

  const rs = pack.stories[baseSlot + 3];
  assert.equal(rs.cloze.blanks.length, 5);
  for (const b of rs.cloze.blanks) {
    assert.ok(b.ans >= 0 && b.ans < b.opts.length);
    assert.equal(new Set(b.opts).size, b.opts.length);
    for (const o of b.opts) {
      if (/\{.*\|.*\}/.test(o)) issues.push("CLOZE_RAW_RUBY " + unit.code + " b" + b.num + ": " + o);
    }
    checkWhy(unit.code + " cloze b" + b.num, b.ans, b.why);
  }
  for (const p of rs.passages) {
    for (const [qi, q] of (p.tasks || []).entries()) {
      checkWhy(unit.code + " " + p.id + " q" + qi, q.answer, q.why);
    }
  }

  for (const q of unit.summaryQuiz.mcq) {
    checkRuby(unit.code + " " + q.id, q.stem);
    checkWhy(unit.code + " " + q.id, q.ans, q.why);
  }
  for (const q of unit.summaryQuiz.order) {
    assert.deepEqual([...q.order].sort((a, b) => a - b), [0, 1, 2, 3], "Bad order in " + unit.code + " " + q.id);
    assert.ok(q.starIndex >= 0 && q.starIndex < 4);
  }
  for (const q of unit.summaryQuiz.listen) {
    assert.ok(q.script.length >= 4 && q.script.length <= 6, unit.code + " " + q.id + " listen turns=" + q.script.length);
    for (const t of q.script) {
      if (!VALID_VOICES.has(t.voiceId)) issues.push("BAD_LISTEN_VOICE " + unit.code + " " + q.id + ": " + t.voiceId);
      checkRuby(unit.code + " " + q.id, t.text);
    }
    checkWhy(unit.code + " " + q.id, q.ans, q.why);
  }
  for (const q of unit.summaryQuiz.speak) {
    checkWhy(unit.code + " " + q.id, q.ans, q.why);
  }
}

for (let ri = 0; ri < pack.reviews.length; ri++) {
  const rv = pack.reviews[ri];
  assert.equal(rv.questions.length, 12, "Review " + ri + " len != 12");
  for (const [qi, q] of rv.questions.entries()) {
    checkRuby("review" + (ri + 1) + " Q" + (qi + 1), q.ask);
    checkWhy("review" + (ri + 1) + " Q" + (qi + 1), q.answer, q.why);
    if (q.oral) {
      assert.ok(q.turns && q.turns.length >= 4 && q.turns.length <= 6, "Review " + ri + " Q" + (qi + 1) + " turns");
      for (const t of q.turns) {
        if (!VALID_VOICES.has(t.voice)) issues.push("BAD_REV_VOICE r" + (ri + 1) + " Q" + (qi + 1) + ": " + t.voice);
        checkRuby("review" + (ri + 1) + " Q" + (qi + 1), t.jp);
      }
    }
  }
}

let exTotal = 0, exHit = 0;
for (const entry of N2_LEVEL_GUIDE.entries) {
  for (let ei = 0; ei < entry.examples.length; ei++) {
    exTotal++;
    const ex = entry.examples[ei];
    checkRuby("G" + entry.id + " ex" + ei, ex.jp);
    const spans = extractGrammarHighlights(entry.id, stripRuby(ex.jp), 3);
    if (spans.length) exHit++;
    else hlMisses.push("EX_MISS G" + entry.id + " ex" + ei + ": " + stripRuby(ex.jp));
  }
  for (let ci = 0; ci < entry.checks.length; ci++) {
    checkWhy("G" + entry.id + " c" + ci, entry.checks[ci].ans, entry.checks[ci].why);
  }
}

for (const st of pack.stories) {
  if (st && st.title) checkRuby("storyTitle", st.title);
}

const packJson = JSON.stringify(pack);
if (BANNED_USER_TEXT.test(packJson)) {
  const m = packJson.match(BANNED_USER_TEXT);
  issues.push("BANNED_TEXT_IN_PACK: " + m[0]);
}

console.log("N2 SUMMARY:", {
  lessons: LESSONS.length,
  words: seenWords.size,
  grammar: seenG.size,
  lines: totalLines,
  chunks: totalChunks,
  rules: totalRules,
  exHit: exHit + "/" + exTotal,
  hlMissCount: hlMisses.length,
  tagMisses: tagMisses.length,
  overlaps: overlaps.length,
  issueCount: issues.length,
});
if (issues.length) console.log("ISSUES (first 40):\n" + issues.slice(0, 40).join("\n"));
if (hlMisses.length) console.log("HL MISSES (first 40):\n" + hlMisses.slice(0, 40).join("\n"));
if (tagMisses.length) console.log("TAG MISSES (first 40):\n" + tagMisses.slice(0, 40).join("\n"));
if (overlaps.length) console.log("OVERLAPS (first 40):\n" + overlaps.slice(0, 40).join("\n"));
assert.equal(issues.length, 0, "N2 issues: " + issues.length);
assert.equal(hlMisses.length, 0, "N2 hlMisses: " + hlMisses.length);
assert.equal(tagMisses.length, 0, "N2 tagMisses: " + tagMisses.length);
assert.equal(overlaps.length, 0, "N2 overlaps: " + overlaps.length);

// Negative regression matrix (per Track N2-D)
const NEG_CASES = [
  [6, '本当にそうですね。'],
  [6, '先生にそうして確認した。'],
  [14, 'かねてからお願いしていました。'],
  [18, 'そういうものか。'],
  [24, '明日行くことになる。'],
  [24, '毎日読むことにする。'],
  [24, '書かないことには進まない。'],
  [29, '早いに越したことはないけど、無理はしないで。'],
  [34, '予想以上に多かった。'],
  [34, 'それ以上だね。'],
  [34, '10人以上参加した。'],
  [42, '次第に寒くなってきた。'],
  [45, '今、受話器を置いたところです。'],
  [49, '駅に着いたばかりだろう。'],
  [49, '短い作品ばかりだった。'],
  [49, '緊張してばかりでした。'],
  [55, '広がりつつあります。'],
  [55, 'リンゴをいつつ買った。'],
  [59, '読者の納得を得る。'],
  [62, '一緒に頑張ろうではないか。'],
  [71, '載せないに限りますね。'],
  [72, '資源には限りがある。'],
  [77, 'なにしろ時間が足りない。'],
  [78, '口にすれば分かる。'],
  [87, '駅につきました。'],
  [90, '少し息抜きに散歩しよう。'],
  [96, '記事を書こうとした。'],
  [101, '先生のおかげです。'],
  [101, 'なにげない一言だった。'],
  [109, 'なぜかというと、時間がないからだ。'],
  [110, 'それは成長にほかならない。'],
  [111, 'この料理はうまい。'],
  [111, 'うまい！'],
  [111, 'あいまい。'],
  [111, 'めまい。'],
  [111, 'おしまい。'],
  [111, '意味があいまいだ。'],
  [114, '屋上に登った。'],
  [114, '今月の売上は好調だ。'],
  [114, '並べる以上は責任を持つ。'],
];
const negFails = [];
for (const [gId, sent] of NEG_CASES) {
  const sp = extractGrammarHighlights(gId, sent, 3);
  if (sp.length) negFails.push('FP G' + gId + ' on "' + sent + '" => ' + sp.map(x => sent.slice(x.at, x.at + x.len)).join(','));
}
assert.equal(negFails.length, 0, 'NEG_FAILS:\n' + negFails.join('\n'));
// Ensure G99 highlights '置くか置かないかのうちに' without swallowing 'かばん'
const g99sp = extractGrammarHighlights(99, 'かばんを置くか置かないかのうちに電話が鳴った。', 3);
assert.equal(g99sp.length, 1);
assert.equal('かばんを置くか置かないかのうちに電話が鳴った。'.slice(g99sp[0].at, g99sp[0].at + g99sp[0].len), 'か置かないかのうちに');

// 7. Every dialogue/listening/speaking/review speaker must resolve to a non-null avatar in HIYORI_META.
const metaCtx = {};
vm.runInNewContext(fs.readFileSync("data/course-meta.js", "utf8") + "\nthis.M = HIYORI_META;", metaCtx);
const missingAvatars = new Set();
const ALIAS = { kohane:"心羽", yuzuha:"柚葉", nanase:"七瀬", miori:"美織", teacher_f:"星野老师", shopkeeper:"木下先生" };
for (const unit of LESSONS) {
  for (const sc of unit.scenes) {
    for (const d of sc.dialogue) {
      const sp = ALIAS[d.speaker] || d.speaker;
      if (sp && !metaCtx.M.avatarFor(sp)) missingAvatars.add(d.speaker);
    }
  }
  for (const q of unit.summaryQuiz.listen) {
    for (const t of q.script) {
      const sp = ALIAS[t.speaker] || t.speaker;
      if (sp && !metaCtx.M.avatarFor(sp)) missingAvatars.add(t.speaker);
    }
  }
  for (const q of unit.summaryQuiz.speak) {
    for (const raw of [q.partner, q.responder]) {
      const sp = ALIAS[raw] || raw;
      if (sp && !metaCtx.M.avatarFor(sp)) missingAvatars.add(raw);
    }
  }
}
for (const rv of pack.reviews) {
  for (const q of rv.questions) {
    for (const t of q.turns || []) {
      const raw = t.speaker || t.role;
      const sp = ALIAS[raw] || raw;
      if (sp && !metaCtx.M.avatarFor(sp)) missingAvatars.add(raw);
    }
  }
}
assert.equal(missingAvatars.size, 0, "N2 missing avatars: " + [...missingAvatars].join(", "));

// 8. Unified 10-gate zero-defect validator (including 47 compareTables)
validateTryPack({
  level: "N2",
  lessons: LESSONS,
  pack,
  levelGuide: N2_LEVEL_GUIDE,
  storyDocRel: "docs/n2/story.md",
});

// 9. N2 bare-kanji redline gate (guards U14/U15/U02/U05 + order chips against unannotated kanji regressions)
const bareKanjiViolations = [];
const STRICT_BARE_UNITS = new Set(["u02", "u05", "u14", "u15"]);
for (const unit of LESSONS) {
  const texts = [];
  for (const sc of unit.scenes) {
    for (const d of sc.dialogue) texts.push(d.jp);
  }
  for (const seg of unit.reading?.cloze?.segments || []) {
    if (seg.text) texts.push(seg.text);
  }
  for (const p of unit.reading?.passages || []) {
    for (const blk of p.materials || []) {
      for (const l of blk.lines || []) texts.push(l);
    }
  }
  for (const q of unit.summaryQuiz?.order || []) {
    for (const chip of q.chips || []) texts.push(chip);
  }
  let bareRuns = 0;
  for (const t of texts) {
    const withoutRuby = String(t || "").replace(/\{[^|{}]+\|[^{}]+\}/g, "");
    const m = withoutRuby.match(/[一-龯々]+/g);
    if (m) bareRuns += m.length;
  }
  const limit = STRICT_BARE_UNITS.has(unit.code) ? 5 : 12;
  if (bareRuns > limit) {
    bareKanjiViolations.push(`${unit.code}: ${bareRuns} bare kanji runs (limit <= ${limit})`);
  }
}
assert.equal(
  bareKanjiViolations.length,
  0,
  "N2 bare-kanji redline exceeded:\n" + bareKanjiViolations.join("\n"),
);

// 10. Wave 8A permanent longest-option bias redline gate (speak <= 42%, read <= 40%, listen <= 40%)
const n2LenStats = assertOptionLengthBalance("N2", LESSONS);
console.log(
  `N2 length balance OK: speak ${n2LenStats.speak.strictLongest}/${n2LenStats.speak.total} (${n2LenStats.speak.pct}%), read ${n2LenStats.read.strictLongest}/${n2LenStats.read.total} (${n2LenStats.read.pct}%), listen ${n2LenStats.listen.strictLongest}/${n2LenStats.listen.total} (${n2LenStats.listen.pct}%)`,
);

// 11. Wave 10A permanent N2 unit-review longest-option redline gate (5 reviews, strictly longest <= 40%)
{
  let revStrictLongest = 0;
  let revTotal = 0;
  for (const rv of pack.reviews) {
    for (const q of rv.questions || []) {
      const opts = q.options || [];
      const ans = q.answer;
      const lens = opts.map((o) => [...stripRuby(o).trim()].length);
      const ansLen = lens[ans];
      const maxOther = Math.max(...lens.filter((_, i) => i !== ans));
      if (ansLen > maxOther) revStrictLongest++;
      revTotal++;
    }
  }
  const revRatio = revTotal > 0 ? revStrictLongest / revTotal : 0;
  const revPct = Number((revRatio * 100).toFixed(1));
  assert.ok(revTotal >= 60, `Expected >=60 N2 review questions, got ${revTotal}`);
  assert.ok(
    revRatio <= 0.4,
    `N2 review longest-option bias ${revStrictLongest}/${revTotal} (${revPct}%) exceeds 40% redline`,
  );
  console.log(`N2 review length balance OK: ${revStrictLongest}/${revTotal} (${revPct}%)`);
}

// 12. Wave 12B permanent N2 explanation-depth (shortWhy<26 === 0), 30 ★ ordering slot balance (6..9) & 90 MCQ balance (18..27)
{
  const n2Quality = assertWhyDepthAndOrderBalance("N2", LESSONS, pack, N2_LEVEL_GUIDE, {
    minWhyLen: 26,
    expectedOrderCount: 30,
    minSlot: 6,
    maxSlot: 9,
  });
  const mcqCounts = [0, 0, 0, 0];
  let mcqTotal = 0;
  for (const unit of LESSONS) {
    for (const q of unit.summaryQuiz?.mcq || []) {
      assert.ok(
        Number.isInteger(q.ans) && q.ans >= 0 && q.ans < 4,
        `N2 ${unit.code}.${q.id}: invalid MCQ ans ${q.ans}`,
      );
      mcqCounts[q.ans]++;
      mcqTotal++;
    }
  }
  assert.equal(mcqTotal, 90, `N2 expected 90 unit MCQs, got ${mcqTotal}`);
  for (let opt = 0; opt < 4; opt++) {
    assert.ok(
      mcqCounts[opt] >= 18 && mcqCounts[opt] <= 27,
      `N2 MCQ answer slot ${opt} count=${mcqCounts[opt]} outside [18, 27] (dist=${JSON.stringify(mcqCounts)})`,
    );
  }
  console.log(
    `N2 Wave 12B quality OK: shortWhy(<26)=${n2Quality.shortWhyCount}, ★ order slots=${JSON.stringify(n2Quality.slotCounts)} (${n2Quality.orderTotal} Qs), MCQ slots=${JSON.stringify(mcqCounts)} (${mcqTotal} Qs)`,
  );
}

console.log("N2 NEG_CASES OK:", NEG_CASES.length);
console.log("N2 COURSE_PACKS[3] OK!");
if (typeof grammarGuide.ensureLevelGuide === "function") {
  Promise.resolve(grammarGuide.ensureLevelGuide(3)).then(() => {
    assert.equal(hasGrammarGuide(3), true, "ensureLevelGuide(3) must hydrate N2 guide");
  });
}
