const assert = require("node:assert/strict");
const path = require("node:path");
const { compileLevel } = require("../scripts/course-compiler.cjs");
const compile = () => compileLevel({ dir: path.join(__dirname, "../docs/n5/v4") });

assert.equal(typeof compile, "function", "正式课程需要从备课稿生成数据");
const { themes, lessons, reviews, extra } = compile();

// 7 unit pre-topics (T01..T07)
assert.equal(themes.length, 7);
for (const [i, theme] of themes.entries()) {
  assert.equal(theme.id, "T0" + (i + 1));
  assert.ok(theme.unit >= 0 && theme.unit < 8);
  assert.ok(theme.title && theme.pages.length >= 1);
  assert.equal(theme.quiz.length, 6);
  assert.ok(theme.quiz.every((q) => q.ask && q.options.length === 3 && q.options[q.answer] && q.why));
  for (const [pi, page] of theme.pages.entries()) {
    for (const [jp] of page.clips) {
      assert.doesNotMatch(jp, /[（(]$/, `${theme.id} P${pi + 1} 示范音频被截断: ${jp}`);
    }
    for (const [key] of page.audioItems || []) {
      assert.doesNotMatch(key, /[／/]/, `${theme.id} P${pi + 1} 词格音频不应合并两词: ${key}`);
    }
  }
}

// Stable X-ID entries (X001..XNNN)
assert.ok(extra.length >= 100);
extra.forEach((row, i) => {
  assert.equal(row.id, "X" + String(i + 1).padStart(3, "0"));
  assert.ok(row.jp && row.kana && row.zh);
});

// 24 lessons & 8 unit reviews
assert.equal(lessons.length, 24);
assert.equal(reviews.length, 8);
for (const [i, lesson] of lessons.entries()) {
  assert.equal(lesson.dialogues.length, 4);
  for (const section of lesson.dialogues) {
    assert.ok(section.words.length >= 1, `L${i + 1} 缺少词卡`);
    assert.ok(section.rules.length && section.rules.every((r) => r.tab && r.examples.length >= 1));
    assert.ok(
      section.lines.length >= 4 && section.lines.every(([speaker, jp, zh]) => speaker && jp && zh),
    );
    assert.equal(section.questions.length, 5);
    assert.ok(section.goal);
    for (const r of section.rules) {
      for (const [jp] of r.examples) {
        assert.doesNotMatch(jp, /[（(]$/, `L${i + 1} 精讲例句被截断: ${jp}`);
        assert.notEqual(jp, "足で行きます", `L${i + 1} 不应把反例提取为示范音`);
      }
    }
  }
  assert.ok(lesson.reading.blocks.length >= 1);
  assert.equal(lesson.reading.questions.length, 3);
  assert.ok(lesson.reading.translation.length > 10, `L${i + 1}.5 缺少解锁译文`);
  assert.ok(lesson.reading.questions.every((q) => q.options[q.answer] && q.why && q.breakdown));

  assert.equal(lesson.speaking.turns.length, 3);
  assert.ok(
    lesson.speaking.turns.every(
      (t) =>
        t.role &&
        t.ask &&
        t.task &&
        t.options.length === 3 &&
        t.options[t.answer] === t.answerText &&
        t.tip &&
        t.drill &&
        t.drillAnswer,
    ),
    `L${i + 1}.6 三步接话字段不完整`,
  );

  assert.equal(lesson.exam.questions.length, 15);
}

const allTests = [
  ...lessons.flatMap((l) => [l.exam, ...l.dialogues]),
  ...reviews,
].flatMap((p) => p.questions);
for (const [i, paper] of [...lessons.map((l) => l.exam), ...reviews].entries()) {
  for (const b of paper.blocks) {
    for (const line of b.lines) {
      assert.doesNotMatch(
        line,
        /^(?:共[\s　]*20[\s　]*题|说明[：:]|范围[：:]|标题中的|你是|周六你要|周末同好)/,
        `阅读材料混入中文审稿说明 (#${i}): ${line}`,
      );
    }
  }
}
assert.equal(allTests.length, 936);
assert.equal(allTests.filter((q) => q.turns).length, 224);

// Wave 13B permanent N5 explanation-depth redline: ALL 1,050 compiled `why` fields
// (7 themes + 24 lessons dialogues/reading/exam + 8 unit reviews) must have >= 22 visible chars
// after stripping `{漢字|かな}` ruby annotations (`shortWhy(<22) === 0`).
const stripRuby = (s) => String(s || "").replace(/\{([^|{}]+)\|[^{}]+\}/g, "$1");
let totalWhyCount = 0;
let minWhyLen = Infinity;
const shortWhyList = [];
function scanWhyFields(node, loc) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) scanWhyFields(node[i], `${loc}[${i}]`);
    return;
  }
  for (const [k, v] of Object.entries(node)) {
    if (k === "why" && typeof v === "string") {
      totalWhyCount++;
      const clean = stripRuby(v).trim();
      if (clean.length < minWhyLen) minWhyLen = clean.length;
      if (clean.length < 22) {
        shortWhyList.push(`${loc}.why (${clean.length} < 22): ${clean}`);
      }
    } else {
      scanWhyFields(v, `${loc}.${k}`);
    }
  }
}
scanWhyFields({ themes, lessons, reviews }, "n5");
assert.equal(totalWhyCount, 1050, `Expected 1,050 N5 compiled why fields, got ${totalWhyCount}`);
assert.equal(
  shortWhyList.length,
  0,
  `N5 shortWhy(<22) redline violated (${shortWhyList.length}/${totalWhyCount}):\n${shortWhyList.slice(0, 20).join("\n")}`,
);

console.log(
  `n5-manuscripts v4 OK: 7 themes, 24 lessons, 8 reviews, ${extra.length} X words, ${allTests.length} quiz items, ${totalWhyCount} why fields (shortWhy<22=0, minLen=${minWhyLen})`,
);
