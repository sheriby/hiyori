// Comprehensive end-to-end validator for Hiyori N3 (stage 2: 12 lessons, 4 units, 4 reviews, 101 grammar, 1659 words).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { buildN3CoursePack } = require("../src/domain/levels/n3/pack.ts");
const { N3_LEVEL_GUIDE } = require("../src/domain/levels/n3/grammar/index.ts");
const grammarGuide = require("../src/domain/grammarGuide/index.ts");
const { getGrammarEntry, hasGrammarGuide } = grammarGuide;
const { extractGrammarHighlights } = require("../src/domain/grammarHighlight.ts");
const { validateTryPack, assertOptionLengthBalance, assertWhyDepthAndOrderBalance } = require("./helpers/try-pack-validator.cjs");

if (typeof grammarGuide.registerLevelGuide === "function") {
  grammarGuide.registerLevelGuide(2, N3_LEVEL_GUIDE);
}
const { N3_U01 } = require("../src/domain/levels/n3/units/u01.ts");
const { N3_U02 } = require("../src/domain/levels/n3/units/u02.ts");
const { N3_U03 } = require("../src/domain/levels/n3/units/u03.ts");
const { N3_U04 } = require("../src/domain/levels/n3/units/u04.ts");
const { N3_U05 } = require("../src/domain/levels/n3/units/u05.ts");
const { N3_U06 } = require("../src/domain/levels/n3/units/u06.ts");
const { N3_U07 } = require("../src/domain/levels/n3/units/u07.ts");
const { N3_U08 } = require("../src/domain/levels/n3/units/u08.ts");
const { N3_U09 } = require("../src/domain/levels/n3/units/u09.ts");
const { N3_U10 } = require("../src/domain/levels/n3/units/u10.ts");
const { N3_U11 } = require("../src/domain/levels/n3/units/u11.ts");
const { N3_U12 } = require("../src/domain/levels/n3/units/u12.ts");

const LESSONS = [N3_U01, N3_U02, N3_U03, N3_U04, N3_U05, N3_U06, N3_U07, N3_U08, N3_U09, N3_U10, N3_U11, N3_U12];
const stripRuby = (s) => String(s || "").replace(/\{([^|{}]+)\|([^{}]+)\}/g, "$1");

const ctx = {};
vm.runInNewContext(fs.readFileSync("data/advanced.js", "utf8") + "\nthis.W=N3_WORDS; this.G=N3_GRAMMAR;", ctx);

const pack = buildN3CoursePack();
assert.equal(pack.level, "N3");
assert.equal(pack.stage, 2);
assert.equal(pack.noAudio, undefined);
assert.equal(pack.lessonCount, 12);
assert.equal(pack.units.length, 4);
assert.equal(pack.reviews.length, 4);
assert.equal(pack.plan.length, 12);
assert.equal(pack.stories.length, 72);
assert.equal(pack.papers.length, 12);
for (const uTitle of pack.units) {
  assert.ok(!/篇|[（(]/.test(uTitle), "Bad unit name: " + uTitle);
}

// 1. Word closure: exact 1659/1659 unique words (540 lesson + 1119 contextual)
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
assert.equal(seenWords.size, 540);
for (const idx of pack.contextual) {
  assert.ok(idx >= 0 && idx < 1659, "OOB contextual " + idx);
  assert.ok(!seenWords.has(idx), "Overlap lesson/contextual W" + idx);
  seenWords.add(idx);
}
assert.equal(seenWords.size, 1659, "Full N3 must close exact 1659/1659 words");

// 2. Grammar closure & guide entries (101/101)
assert.equal(hasGrammarGuide(2), true);
assert.equal(N3_LEVEL_GUIDE.entries.length, 101);
const seenG = new Set();
for (const entry of N3_LEVEL_GUIDE.entries) {
  assert.ok(!seenG.has(entry.id), "Dup grammar G" + entry.id);
  seenG.add(entry.id);
  assert.ok(getGrammarEntry(entry.id, 2), "Lookup failed G" + entry.id);
  assert.ok(entry.nuance.length >= 3, "G" + entry.id + " nuance < 3");
  assert.ok(entry.examples.length >= 4, "G" + entry.id + " examples < 4");
  assert.equal(entry.checks.length, 3, "G" + entry.id + " checks != 3");
}
assert.equal(seenG.size, 101);

// 3. Helper checks: ruby hygiene, banned words, why-letter consistency
const BANNED_USER_TEXT = /TRY!|\bTRY\b|方案\s*B|まとめ|无音频|动漫社|漫画店|广播部|高木老师/;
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
let hlMisses = [];
for (let li = 0; li < LESSONS.length; li++) {
  const unit = LESSONS[li];
  const baseSlot = li * 6;
  assert.equal(pack.stories[baseSlot + 5], null);

  const jsonData = JSON.parse(fs.readFileSync("docs/n3/breakdowns/" + unit.code + ".json", "utf8"));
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
      checkRuby(sc.code + "[" + di + "]", line.jp);
      if (!VALID_VOICES.has(line.voiceId)) issues.push("BAD_VOICE " + sc.code + "[" + di + "]: " + line.voiceId);
      const joined = sc.breakdowns[di].map((c) => c[0]).join("");
      assert.equal(joined, stripRuby(line.jp), "Breakdown mismatch " + sc.code + "[" + di + "]");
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
for (const entry of N3_LEVEL_GUIDE.entries) {
  for (let ei = 0; ei < entry.examples.length; ei++) {
    exTotal++;
    const ex = entry.examples[ei];
    checkRuby("G" + entry.id + " ex" + ei, ex.jp);
    const spans = extractGrammarHighlights(entry.id, stripRuby(ex.jp), 2);
    if (spans.length) exHit++;
    else hlMisses.push("EX_MISS G" + entry.id + " ex" + ei + ": " + stripRuby(ex.jp));
  }
  for (let ci = 0; ci < entry.checks.length; ci++) {
    checkWhy("G" + entry.id + " c" + ci, entry.checks[ci].ans, entry.checks[ci].why);
  }
}

const packJson = JSON.stringify(pack);
if (BANNED_USER_TEXT.test(packJson)) {
  const m = packJson.match(BANNED_USER_TEXT);
  issues.push("BANNED_TEXT_IN_PACK: " + m[0]);
}

console.log("N3 SUMMARY:", {
  lessons: LESSONS.length,
  words: seenWords.size,
  grammar: seenG.size,
  lines: totalLines,
  chunks: totalChunks,
  rules: totalRules,
  exHit: exHit + "/" + exTotal,
  hlMissCount: hlMisses.length,
  issueCount: issues.length,
});
if (issues.length) {
  console.log("ISSUES (first 40):\n" + issues.slice(0, 40).join("\n"));
}
if (hlMisses.length) {
  console.log("HL MISSES (first 40):\n" + hlMisses.slice(0, 40).join("\n"));
}
assert.equal(issues.length, 0, "N3 issues found: " + issues.length);
assert.equal(hlMisses.length, 0, "N3 highlight misses found: " + hlMisses.length);

// 4. Strict tagged-line hit check + cross-grammar zero-overlap check within each scene
const tagMisses = [];
const overlaps = [];
for (const unit of LESSONS) {
  for (const sc of unit.scenes) {
    for (let di = 0; di < sc.dialogue.length; di++) {
      const line = sc.dialogue[di];
      const plain = stripRuby(line.jp);
      for (const tag of line.tags || []) {
        const sp = extractGrammarHighlights(tag.grammarId, plain, 2);
        if (!sp.length) tagMisses.push(sc.code + '[' + di + '] G' + tag.grammarId + ': ' + plain);
      }
      // Check pairwise overlap among grammarIds in this scene
      const active = sc.grammarIds.map(gId => ({ gId, spans: extractGrammarHighlights(gId, plain, 2) })).filter(x => x.spans.length);
      for (let a = 0; a < active.length; a++) {
        for (let b = a + 1; b < active.length; b++) {
          for (const sa of active[a].spans) {
            for (const sb of active[b].spans) {
              if (!(active[a].gId === 28 && active[b].gId === 29) && sa.at < sb.at + sb.len && sb.at < sa.at + sa.len) {
                overlaps.push(sc.code + '[' + di + '] G' + active[a].gId + ' vs G' + active[b].gId + ': ' + plain);
              }
            }
          }
        }
      }
    }
  }
}

// 5. Negative false-positive regression matrix
const NEG_CASES = [
  [27, '今日の目的は選書です。'],
  [34, '彼女は少しわがままだ。'],
  [36, 'ところで、明日の予定はどう？'],
  [36, 'もう少しで遅れるところだった。'],
  [38, 'なるほど、よく分かりました。'],
  [46, 'それにしても寒いですね。'],
  [54, '一度に全部運ぶのは無理だよ。'],
  [56, '最中をお茶と一緒に出す。'],
  [61, '机の上は紙だらけになった。'],
  [62, 'だって、急いでいたんだもん。'],
  [62, '本が売れているんだって。'],
  [72, '何とか間に合いました。'],
  [73, 'ちょっと待ってください。'],
  [73, '頑張ってね！'],
  [73, 'したがって、中止します。'],
  [77, '代わりに私が片付けます。'],
  [77, '終わりの挨拶をお願いします。'],
  [84, '前向きに考えましょう。'],
  [88, 'それはもうできます。'],
  [88, 'この問題は裏切る話だ。'],
  [89, 'みんなに呼びかける。'],
  [89, '温かい声をかけてもらった。'],
  [90, '机の上に本があった。'],
  [90, 'あいにく雨だった。'],
  [91, '間違えた所を直す。'],
  [92, '今日は少し辛い日だった。'],
  [96, '五時までに提出してください。'],
  [96, '五冊まで借りられます。'],
  [99, '古い通りの雰囲気がいい。'],
  [73, 'だって、寒いんだもん。'],
  [73, '十一月の終わりになって、寒くなった。'],
  [73, '高いからといって、いいとは限らない。'],
  [96, 'いつまでも忘れない。'],
  [96, '夜まで勉強した。'],
  [96, '朝まで寝た。'],
  [17, '人口は増える一方でした。'],
  [24, 'もし予定が合わなければ、担当を交換しても構いません。'],
];
const negFails = [];
for (const [gId, sent] of NEG_CASES) {
  const sp = extractGrammarHighlights(gId, sent, 2);
  if (sp.length) negFails.push('FP G' + gId + ' on "' + sent + '" => ' + sp.map(x => sent.slice(x.at, x.at + x.len)).join(','));
}

// N3 G24 cross-comma regression (u03.ts:582): must not capture across comma (`も、見出し`)
{
  const g24Sent = "先輩、ありがとうございます。……心羽も、見出しの字もきれいなら、並べ方もすごく見やすいよ。";
  const g24Texts = extractGrammarHighlights(24, g24Sent, 2).map((x) => g24Sent.slice(x.at, x.at + x.len));
  assert.ok(
    g24Texts.length > 0 && g24Texts.every((t) => !t.includes("も、見出し")),
    "G24 cross-comma regression: must not capture `も、見出し`, got " + JSON.stringify(g24Texts),
  );
}

// 6. Full Ruby scan for pack story titles & meta
for (const st of pack.stories) {
  if (st && st.title) checkRuby('storyTitle', st.title);
}

console.log('STRICT CHECKS:', { tagMisses: tagMisses.length, overlaps: overlaps.length, negFails: negFails.length, issues: issues.length });
if (tagMisses.length) console.log('TAG MISSES:\n' + tagMisses.slice(0, 30).join('\n'));
if (overlaps.length) console.log('OVERLAPS:\n' + overlaps.slice(0, 30).join('\n'));
if (negFails.length) console.log('NEG FAILS:\n' + negFails.join('\n'));
assert.equal(tagMisses.length, 0, 'tagMisses');
assert.equal(overlaps.length, 0, 'overlaps');
assert.equal(negFails.length, 0, 'negFails');
assert.equal(issues.length, 0, 'post-title issues');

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
assert.equal(missingAvatars.size, 0, "N3 missing avatars: " + [...missingAvatars].join(", "));

// 8. Unified 10-gate zero-defect validator
validateTryPack({
  level: "N3",
  lessons: LESSONS,
  pack,
  levelGuide: N3_LEVEL_GUIDE,
  storyDocRel: "docs/n3/story.md",
});

// 9. Wave 8A permanent longest-option bias redline gate (speak <= 42%, read <= 40%, listen <= 40%)
const n3LenStats = assertOptionLengthBalance("N3", LESSONS);
console.log(
  `N3 length balance OK: speak ${n3LenStats.speak.strictLongest}/${n3LenStats.speak.total} (${n3LenStats.speak.pct}%), read ${n3LenStats.read.strictLongest}/${n3LenStats.read.total} (${n3LenStats.read.pct}%), listen ${n3LenStats.listen.strictLongest}/${n3LenStats.listen.total} (${n3LenStats.listen.pct}%)`,
);

// 10. Wave 11B permanent explanation-depth (shortWhy<26 === 0) & 24 ★ ordering slot balance (4..8 per slot)
const n3Quality = assertWhyDepthAndOrderBalance("N3", LESSONS, pack, N3_LEVEL_GUIDE);
console.log(
  `N3 Wave 11B quality OK: shortWhy(<26)=${n3Quality.shortWhyCount}, ★ order slots=${JSON.stringify(n3Quality.slotCounts)} (${n3Quality.orderTotal} Qs)`,
);

console.log("N3 COURSE_PACKS[2] OK!");
if (typeof grammarGuide.ensureLevelGuide === "function") {
  Promise.resolve(grammarGuide.ensureLevelGuide(2)).then(() => {
    assert.equal(hasGrammarGuide(2), true, "ensureLevelGuide(2) must hydrate N3 guide");
  });
}
