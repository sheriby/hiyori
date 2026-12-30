// Dynamic end-to-end validator for Hiyori N4 (all wired units, grammar entries, highlight rules, reviews, and breakdown JSON sync).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { buildN4CoursePack } = require("../src/domain/levels/n4/pack.ts");
const { N4_U01 } = require("../src/domain/levels/n4/units/u01.ts");
const { N4_U02 } = require("../src/domain/levels/n4/units/u02.ts");
const { N4_U03 } = require("../src/domain/levels/n4/units/u03.ts");
const { N4_U04 } = require("../src/domain/levels/n4/units/u04.ts");
const { N4_U05 } = require("../src/domain/levels/n4/units/u05.ts");
const { N4_U06 } = require("../src/domain/levels/n4/units/u06.ts");
const { N4_U07 } = require("../src/domain/levels/n4/units/u07.ts");
const { N4_U08 } = require("../src/domain/levels/n4/units/u08.ts");
const { N4_U09 } = require("../src/domain/levels/n4/units/u09.ts");
const { N4_U10 } = require("../src/domain/levels/n4/units/u10.ts");
const { N4_U11 } = require("../src/domain/levels/n4/units/u11.ts");
const { N4_U12 } = require("../src/domain/levels/n4/units/u12.ts");
const { N4_LEVEL_GUIDE } = require("../src/domain/levels/n4/grammar/index.ts");
const grammarGuide = require("../src/domain/grammarGuide/index.ts");
const { getGrammarEntry, hasGrammarGuide } = grammarGuide;
const { extractGrammarHighlights } = require("../src/domain/grammarHighlight.ts");
const { validateTryPack, assertOptionLengthBalance, assertWhyDepthAndOrderBalance } = require("./helpers/try-pack-validator.cjs");

if (typeof grammarGuide.registerLevelGuide === "function") {
  grammarGuide.registerLevelGuide(1, N4_LEVEL_GUIDE);
}

const LESSONS = [N4_U01, N4_U02, N4_U03, N4_U04, N4_U05, N4_U06, N4_U07, N4_U08, N4_U09, N4_U10, N4_U11, N4_U12];
const stripRuby = (s) => String(s || "").replace(/\{([^|{}]+)\|([^{}]+)\}/g, "$1");

const n4Ctx = {};
vm.runInNewContext(fs.readFileSync("data/n4.js", "utf8") + "\nthis.W=N4_WORDS; this.G=N4_GRAMMAR;", n4Ctx);

const pack = buildN4CoursePack();

assert.equal(pack.level, "N4");
assert.equal(pack.stage, 1);
assert.equal(pack.noAudio, undefined);
assert.equal(pack.lessonCount, LESSONS.length);
assert.equal(pack.units.length, Math.ceil(LESSONS.length / 3));
for (const uTitle of pack.units) {
  assert.ok(!/篇|[（(]/.test(uTitle), `Unit name should match concise N5 style: ${uTitle}`);
}
assert.equal(pack.plan.length, LESSONS.length);
assert.equal(pack.stories.length, LESSONS.length * 6);
assert.equal(pack.papers.length, LESSONS.length);
assert.equal(pack.reviews.length, Math.floor(LESSONS.length / 3));

// Exact unique words matching data/n4.js
const seenWords = new Set();
for (const unit of LESSONS) {
  const expectedWordCount = unit.unitNum <= 3 ? 54 : 52;
  let lessonCount = 0;
  for (const sc of unit.scenes) {
    lessonCount += sc.words.length;
    for (const w of sc.words) {
      assert.ok(!seenWords.has(w.id), `Duplicate word ID: ${w.id}`);
      seenWords.add(w.id);
      const idx = Number(w.id.replace(/^W/, ""));
      const base = n4Ctx.W[idx];
      assert.ok(base, `Out-of-bounds word ID: ${w.id}`);
      assert.equal(w.jp, base[0], `${w.id} jp mismatch`);
      assert.equal(w.kana, base[1], `${w.id} kana mismatch`);
      assert.equal(w.zh, base[2], `${w.id} zh mismatch`);
      assert.equal(typeof w.inDialogue, "boolean", `${w.id} inDialogue must be boolean`);
    }
  }
  assert.equal(lessonCount, expectedWordCount, `${unit.code} expected ${expectedWordCount} words, got ${lessonCount}`);
}
assert.equal(seenWords.size, 630, "Full N4 must close exact 630/630 unique words (W000..W629)");

let totalLines = 0;
let totalChunks = 0;
let totalRules = 0;
for (let li = 0; li < LESSONS.length; li++) {
  const unit = LESSONS[li];
  const baseSlot = li * 6;
  assert.equal(pack.plan[li].length, 3, `${unit.code} has 3 dialogue sections`);
  assert.equal(pack.stories[baseSlot + 5], null, `${unit.code} slot 5 must be null`);

  // Check breakdowns JSON sync (accepts both { "uXX.1": [...] } object map and 3x12 array)
  const jsonPath = `docs/n4/breakdowns/${unit.code}.json`;
  const jsonData = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
  const expectedMap = Object.fromEntries(unit.scenes.map((sc) => [sc.code, sc.breakdowns]));
  const actualNormalized = Array.isArray(jsonData)
    ? (jsonData.length === 36
        ? Object.fromEntries(unit.scenes.map((sc, idx) => [sc.code, jsonData.slice(idx * 12, (idx + 1) * 12)]))
        : Object.fromEntries(unit.scenes.map((sc, idx) => [sc.code, jsonData[idx]])))
    : jsonData.scenes
      ? Object.fromEntries(jsonData.scenes.map((s) => [s.code, s.breakdowns]))
      : jsonData;
  assert.deepEqual(actualNormalized, expectedMap, `Breakdown JSON out of sync for ${unit.code}`);

  for (let si = 0; si < 3; si++) {
    const s = pack.stories[baseSlot + si];
    assert.ok(s && !s.reading && !s.speaking);
    assert.ok(!/^(上篇|中篇|下篇|深度阅读|口语接话)$/.test(s.label), `Bad scene label: ${s.label}`);
    assert.equal(s.lines.length, 12);
    assert.equal(s.chunks.length, 12);
    totalLines += s.lines.length;
    totalChunks += s.chunks.length;
    totalRules += s.rules.length;
    for (const r of s.rules) {
      assert.ok(r.g != null && r.notes.length >= 2 && r.examples.length >= 4, `Bad rule ${r.g} in ${unit.code}`);
      assert.ok(r.source >= 0 && r.phrase.length > 0, `Rule G${r.g} in ${unit.code} s${si} missing source/phrase`);
    }
    const sc = unit.scenes[si];
    for (let di = 0; di < sc.dialogue.length; di++) {
      const jpPlain = stripRuby(sc.dialogue[di].jp);
      const joined = sc.breakdowns[di].map((c) => c[0]).join("");
      assert.equal(joined, jpPlain, `Breakdown mismatch at ${sc.code}[${di}]`);
    }
  }

  // Reading section
  const readStory = pack.stories[baseSlot + 3];
  assert.equal(readStory.reading, true);
  assert.equal(readStory.cloze.blanks.length, 5);
  for (const b of readStory.cloze.blanks) {
    assert.ok(b.ans >= 0 && b.ans < b.opts.length, `Bad cloze answer in ${unit.code}`);
    assert.equal(new Set(b.opts).size, b.opts.length, `Duplicate cloze options in ${unit.code}`);
    assert.ok(!b.opts.some((o) => /\{.*\|.*\}/.test(o)), `Cloze option must not contain raw ruby braces in ${unit.code}`);
  }
  assert.equal(readStory.passages.length, 2);
  for (const p of readStory.passages) {
    for (const q of p.tasks || []) {
      const opts = q.opts || q.options || [];
      const ans = typeof q.ans === "number" ? q.ans : q.answer;
      assert.ok(ans >= 0 && ans < opts.length, `Bad passage answer in ${unit.code}: ${q.ask || q.stem || q.id}`);
      assert.equal(new Set(opts).size, opts.length, `Duplicate passage options in ${unit.code}: ${q.ask || q.stem || q.id}`);
    }
  }

  // Speaking section
  const speakStory = pack.stories[baseSlot + 4];
  assert.equal(speakStory.speaking, true);
  assert.equal(speakStory.tasks.length, 3);
  assert.equal(speakStory.roles.length, 6);
  for (const t of speakStory.tasks) {
    assert.ok(t.role && t.task && t.options.length === 3 && t.optionsAnnotated.length === 3);
    assert.ok(typeof t.answer === "number" && t.tip && t.drill && t.drillAnswer);
    assert.equal(new Set(t.options).size, 3, `Duplicate speak options in ${unit.code}`);
  }

  // Lesson exam paper (12 questions)
  const paper = pack.papers[li];
  assert.equal(paper.questions.length, 12, `${unit.code} paper must have 12 questions`);
  assert.equal(
    paper.questions.filter((q) => q.kind === "听力" && Array.isArray(q.turns) && q.turns.length >= 4).length,
    4,
    `${unit.code} must pack 4 listening scripts with >=4 turns`,
  );
  for (const q of paper.questions) {
    assert.ok(q.answer >= 0 && q.answer < q.options.length, `Bad answer index in ${unit.code} paper`);
    assert.equal(new Set(q.options).size, q.options.length, `Duplicate options in ${unit.code} paper: ${q.ask}`);
  }
  for (const o of unit.summaryQuiz.order) {
    assert.equal(new Set(o.order).size, 4, `Bad order permutation in ${unit.code} ${o.id}`);
    assert.ok(o.starIndex >= 0 && o.starIndex < 4);
  }
}

// Specific regressions
assert.equal(pack.stories[4].roles[5], "美織", "U01 turn 3 responder must be 美織");
const g26Rule = pack.stories[0].rules.find((r) => r.g === 26);
assert.ok(g26Rule && g26Rule.source === 4 && g26Rule.phrase === "泳げる");

// Unit review papers
for (let ri = 0; ri < pack.reviews.length; ri++) {
  const rev = pack.reviews[ri];
  assert.equal(rev.questions.length, 12, `Unit ${ri + 1} review must have 12 questions`);
  assert.equal(rev.questions.filter((q) => q.hasBlocks).length, 3, `Unit ${ri + 1} review must have 3 reading questions`);
  assert.equal(rev.questions.filter((q) => Array.isArray(q.turns) && q.turns.length >= 4).length, 3, `Unit ${ri + 1} review must have 3 listening questions with >=4 turns`);
  for (const q of rev.questions) {
    assert.ok(q.answer >= 0 && q.answer < q.options.length, `Bad review answer index in rev[${ri}]: ${q.ask}`);
    assert.equal(new Set(q.options).size, q.options.length, `Duplicate review options in rev[${ri}]: ${q.ask}`);
  }
}

// Grammar guide registry & highlight coverage
assert.equal(hasGrammarGuide(1), true);
assert.equal(N4_LEVEL_GUIDE.chapters.length, LESSONS.length);
assert.equal(N4_LEVEL_GUIDE.entries.length, totalRules);

let checkCount = 0;
let exHighlightMisses = [];
const seenG = new Set();
for (const entry of N4_LEVEL_GUIDE.entries) {
  assert.ok(!seenG.has(entry.id), `Duplicate grammar ID G${entry.id}`);
  seenG.add(entry.id);
  const loaded = getGrammarEntry(entry.id, 1);
  assert.ok(loaded, `Missing N4 grammar entry G${entry.id}`);
  assert.equal(loaded.examples.length, 4, `G${entry.id} must have 4 examples`);
  assert.equal(loaded.checks.length, 3, `G${entry.id} must have 3 checks`);
  assert.ok(loaded.connection.every((line) => /[＋+→]/.test(line)), `G${entry.id} connection formatting`);
  for (const ch of loaded.checks) {
    assert.ok(ch.ans >= 0 && ch.ans < ch.opts.length, `Bad check ans in G${entry.id}`);
    assert.equal(new Set(ch.opts).size, ch.opts.length, `Duplicate check opts in G${entry.id}`);
  }
  if (loaded.contrast) {
    assert.equal(loaded.contrast.pair.length, 2);
    assert.equal(loaded.contrast.pairHighlights?.length, 2);
    for (let pi = 0; pi < 2; pi++) {
      const pText = stripRuby(loaded.contrast.pair[pi]);
      const hStr = loaded.contrast.pairHighlights[pi];
      if (hStr) {
        const targets = Array.isArray(hStr) ? hStr : [hStr];
        for (const t of targets) {
          assert.ok(pText.includes(t), `G${entry.id} contrast[${pi}] missing highlight "${t}" in "${pText}"`);
        }
      }
    }
  }
  for (const ex of loaded.examples) {
    const pText = stripRuby(ex.jp);
    const spans = extractGrammarHighlights(entry.id, pText, 1);
    if (!spans.length) exHighlightMisses.push(`G${entry.id}: ${pText}`);
    for (const sp of spans) {
      assert.ok(sp.at >= 0 && sp.at + sp.len <= pText.length && sp.len > 0, `Out-of-bounds span in G${entry.id}`);
    }
  }
  checkCount += loaded.checks.length;
}
assert.equal(seenG.size, 98, "Full N4 must cover exact 98/98 grammar IDs (G00..G97)");
// Check zero malformed {...} without | across entire serialized pack & grammar guide
const badBraces = [];
function scanBraces(obj, loc) {
  if (typeof obj === "string") {
    for (const m of obj.matchAll(/\{([^{}]+)\}/g)) {
      if (!m[1].includes("|")) {
        badBraces.push(`${loc}: ${m[0]}`);
      } else {
        const [surface, reading] = m[1].split("|");
        if (surface === reading) badBraces.push(`${loc}: redundant ${m[0]}`);
        if (/^[\u30A0-\u30FFー]+$/.test(surface)) badBraces.push(`${loc}: katakana ruby ${m[0]}`);
        if (/^[おご]/.test(surface) && !/^[おご]/.test(reading)) badBraces.push(`${loc}: missing お/ご in reading ${m[0]}`);
      }
    }
  } else if (Array.isArray(obj)) {
    obj.forEach((v, idx) => scanBraces(v, `${loc}[${idx}]`));
  } else if (obj && typeof obj === "object") {
    for (const [k, v] of Object.entries(obj)) {
      if (k === "audio") continue;
      scanBraces(v, `${loc}.${k}`);
    }
  }
}
scanBraces(pack.stories, "stories");
scanBraces(pack.papers, "papers");
scanBraces(pack.reviews, "reviews");
scanBraces(N4_LEVEL_GUIDE.entries, "grammar");
if (badBraces.length) {
  throw new Error(`Malformed ruby braces without | (${badBraces.length}):\n${badBraces.slice(0, 20).join("\n")}`);
}
if (exHighlightMisses.length) {
  throw new Error(`Highlight misses on grammar examples (${exHighlightMisses.length}):\n${exHighlightMisses.join("\n")}`);
}

// Highlight precision regression matrix (U01-U03 locks)
const gTexts = (id, s) => extractGrammarHighlights(id, s, 1).map(({ at, len }) => s.slice(at, at + len));
assert.deepEqual(gTexts(26, "辛い料理はあまり食べられません。"), ["食べられません"]);
assert.deepEqual(gTexts(26, "泳ぐことはできるの？"), []);
assert.deepEqual(gTexts(26, "計画を立てました。"), []);
assert.deepEqual(gTexts(26, "氷を入れたから"), []);
assert.deepEqual(gTexts(31, "七時に家を出ようと思います。"), ["出ようと思います"]);
assert.deepEqual(gTexts(30, "七時に家を出ようと思います。"), []);
assert.deepEqual(gTexts(67, "ちょうど開店の準備が終わるところですよ！"), []);
assert.deepEqual(gTexts(6, "借りることができます。"), []);
assert.deepEqual(gTexts(25, "皆さんいろいろなことができるようになりましたね。"), []);
assert.deepEqual(gTexts(68, "思い出す。"), []);
assert.deepEqual(gTexts(8, "とくに問題をとく。"), []);
assert.deepEqual(gTexts(89, "何でも食べる。"), []);
assert.deepEqual(gTexts(12, "電車に間に合う。"), []);
// Unit 02 highlight precision & non-overlap regressions
assert.deepEqual(gTexts(13, "もう暮れそうだよ"), ["暮れそうだよ"]);
assert.deepEqual(gTexts(13, "雷も鳴りそうですよ"), ["鳴りそうですよ"]);
assert.deepEqual(gTexts(14, "桃かき氷の店ができたそうですよ！"), ["そうですよ"]);
assert.deepEqual(gTexts(38, "強く折ると壊れちゃうかな？"), ["と"]);
assert.deepEqual(gTexts(38, "ニュースによると、"), []);
assert.deepEqual(gTexts(38, "弱くなると思いますよ"), []);
assert.deepEqual(gTexts(38, "みんなが踊るところを見に行こう！"), []);
assert.deepEqual(gTexts(38, "店を開くとき、"), []);
assert.deepEqual(gTexts(38, "釣るとか"), []);
assert.deepEqual(gTexts(15, "とてもすばらしいです！"), []);
assert.deepEqual(gTexts(15, "ほんとうに素晴らしいですね！"), []);
assert.deepEqual(gTexts(43, "夏の服がちょっと恥ずかしくて"), ["恥ずかしくて"]);
assert.deepEqual(gTexts(43, "大丈夫ですよ"), []);
assert.deepEqual(gTexts(43, "安心ですね"), []);
assert.deepEqual(gTexts(55, "最近の雷はずいぶん音が大きいですね"), []);
assert.deepEqual(gTexts(55, "はずかしいです"), []);
assert.deepEqual(gTexts(40, "思い出を残すのに最高だね"), []);
assert.deepEqual(gTexts(41, "思い出を残すのに最高だね"), ["のに"]);
assert.deepEqual(gTexts(40, "新しいのに取り替えてくるよ"), []);
assert.deepEqual(gTexts(35, "行くなら、早く出たほうがいい"), []);
assert.deepEqual(gTexts(35, "例えば"), []);
assert.deepEqual(gTexts(35, "そういえば"), []);
assert.deepEqual(gTexts(39, "でも、大丈夫だよ"), []);
assert.deepEqual(gTexts(39, "手伝ってもらう"), []);
assert.deepEqual(gTexts(39, "どうしても"), []);
assert.deepEqual(gTexts(16, "話せるようになりたいです"), []);
assert.deepEqual(gTexts(17, "入れてみたいです"), []);
assert.deepEqual(gTexts(44, "わたし、行きます"), []);
assert.deepEqual(gTexts(57, "飲んだら"), []);
assert.deepEqual(gTexts(57, "なんだか"), []);
assert.deepEqual(gTexts(36, "周りが人だらけで"), []);
// Unit 03 & Unit 04 highlight precision regressions
assert.deepEqual(gTexts(59, "休んだらどうですか。"), []);
assert.deepEqual(gTexts(59, "どこに行きますか。"), []);
assert.deepEqual(gTexts(59, "これですか。"), []);
assert.deepEqual(gTexts(59, "行くかどうか教えてください。"), []);
assert.deepEqual(gTexts(52, "坂を上がった。"), []);
assert.deepEqual(gTexts(52, "角を曲がる。"), []);
assert.deepEqual(gTexts(79, "こちらをご覧になりますか。"), []);
assert.deepEqual(gTexts(77, "お忙しい中、おいでになりました。"), ["おいでになりました"]);
assert.deepEqual(gTexts(79, "お忙しい中、おいでになりました。"), []);
assert.deepEqual(gTexts(4, "出席してくださって嬉しいです。"), ["てくださって"]);
assert.deepEqual(gTexts(4, "お忙しい中、来てくださり、ありがとうございます。"), ["てくださり"]);
assert.deepEqual(gTexts(78, "ご案内いたします。"), []);
// U10-U12 & cross-series highlight precision regressions
assert.deepEqual(gTexts(62, "今日はすごく楽しかったね"), []);
assert.deepEqual(gTexts(62, "七瀬先輩にしかられそう"), []);
assert.deepEqual(gTexts(72, "棚から日本文学の本も引き出してきたよ。"), []);
assert.deepEqual(gTexts(72, "三人で二時間も頑張りましたからね。学園祭の日も笑顔で。"), ["も"]);
assert.deepEqual(gTexts(90, "写真部の部長さんも見に来たいそうですよ。"), []);
assert.deepEqual(gTexts(81, "本当にありがとうございます。"), []);
assert.deepEqual(gTexts(80, "いいにおいがする。"), []);
assert.deepEqual(gTexts(80, "すごく楽しみにしてるよ。"), []);
assert.deepEqual(gTexts(79, "五時ごろにお帰りになりました。"), ["お帰りになりました"]);
assert.deepEqual(gTexts(79, "こちらのお席にお座りになりますか。"), ["お座りになります"]);
assert.deepEqual(gTexts(79, "受付でお名前をお書きになりました。"), ["お書きになりました"]);
assert.deepEqual(gTexts(20, "学校中が笑顔のまま片付け中ですね。"), ["学校中", "片付け中"]);
assert.deepEqual(gTexts(69, "なるほど、三十分ほどですね。"), []);
assert.deepEqual(gTexts(87, "ちょっとかばんからテープを出しますね。"), []);
assert.deepEqual(gTexts(42, "丁寧に育てられたものです。"), []);
assert.deepEqual(gTexts(19, "並べ方や片付けの仕方も、教えてください。"), ["方", "方"]);
assert.deepEqual(gTexts(77, "ごめんなさい、片付けなさい。"), []);
assert.deepEqual(gTexts(4, "使ってください。"), []);
assert.deepEqual(gTexts(97, "少ないです。"), []);

// Per-line tag hit verification across ALL dialogue lines
const tagMisses = [];
for (const unit of LESSONS) {
  for (const sc of unit.scenes) {
    for (const d of sc.dialogue) {
      const plainLine = stripRuby(d.jp);
      for (const tag of d.tags) {
        if (!extractGrammarHighlights(tag.grammarId, plainLine, 1).length) {
          tagMisses.push(`${sc.code}#${d.num} G${tag.grammarId} (${tag.label}): "${plainLine}"`);
        }
      }
    }
  }
}
if (tagMisses.length) {
  throw new Error(`Dialogue tag highlight misses (${tagMisses.length}):\n${tagMisses.join("\n")}`);
}

// Zero cross-grammar overlap inside any active scene across all wired lines
const overlaps = [];
for (let li = 0; li < LESSONS.length; li++) {
  for (let si = 0; si < 3; si++) {
    const story = pack.stories[li * 6 + si];
    for (let di = 0; di < story.lines.length; di++) {
      const plainLine = stripRuby(story.lines[di][0]);
      const spans = story.grammar.flatMap((gId) =>
        extractGrammarHighlights(gId, plainLine, 1).map((sp) => ({ ...sp, gId })),
      );
      spans.sort((a, b) => a.at - b.at || a.len - b.len);
      for (let k = 1; k < spans.length; k++) {
        const prev = spans[k - 1];
        const curr = spans[k];
        if (prev.at + prev.len > curr.at) {
          overlaps.push(
            `L${li + 1} s${si}[${di}] "${plainLine}": G${prev.gId}("${plainLine.slice(prev.at, prev.at + prev.len)}") vs G${curr.gId}("${plainLine.slice(curr.at, curr.at + curr.len)}")`,
          );
        }
      }
    }
  }
}
if (overlaps.length) {
  throw new Error(`Highlight overlaps (${overlaps.length}):\n${overlaps.join("\n")}`);
}

// Unified 10-gate zero-defect check (options, why, pairHighlights, ruby/polyphones, order, chunk roles, avatars, banned legacy)
validateTryPack({
  level: "N4",
  lessons: LESSONS,
  pack,
  levelGuide: N4_LEVEL_GUIDE,
  storyDocRel: "docs/n4/story.md",
});

// Wave 8A permanent longest-option bias redline gate (speak <= 42%, read <= 40%, listen <= 40%)
const n4LenStats = assertOptionLengthBalance("N4", LESSONS);
console.log(
  `N4 length balance OK: speak ${n4LenStats.speak.strictLongest}/${n4LenStats.speak.total} (${n4LenStats.speak.pct}%), read ${n4LenStats.read.strictLongest}/${n4LenStats.read.total} (${n4LenStats.read.pct}%), listen ${n4LenStats.listen.strictLongest}/${n4LenStats.listen.total} (${n4LenStats.listen.pct}%)`,
);

// Wave 11B permanent explanation-depth (shortWhy<26 === 0) & 24 ★ ordering slot balance (4..8 per slot)
const n4Quality = assertWhyDepthAndOrderBalance("N4", LESSONS, pack, N4_LEVEL_GUIDE);
console.log(
  `N4 Wave 11B quality OK: shortWhy(<26)=${n4Quality.shortWhyCount}, ★ order slots=${JSON.stringify(n4Quality.slotCounts)} (${n4Quality.orderTotal} Qs)`,
);

console.log(
  `N4 COURSE_PACKS[1] OK: ${LESSONS.length} lessons, ${seenWords.size} words, ${totalLines} dialogue/chunks, ${totalRules} grammar rules, ${checkCount} checks, ${LESSONS.length}x12 exam + ${pack.reviews.length}x12 review items`,
);
if (typeof grammarGuide.ensureLevelGuide === "function") {
  Promise.resolve(grammarGuide.ensureLevelGuide(1)).then(() => {
    assert.equal(hasGrammarGuide(1), true, "ensureLevelGuide(1) must hydrate N4 guide");
  });
}
