const assert = require("node:assert/strict");
const { compile } = require("../scripts/n5-manuscripts.cjs");

assert.equal(typeof compile, "function", "正式课程需要从备课稿生成数据");
const { themes, lessons, reviews, extra } = compile();

// 7 unit pre-topics (T01..T07)
assert.equal(themes.length, 7);
for (const [i, theme] of themes.entries()) {
  assert.equal(theme.id, "T0" + (i + 1));
  assert.equal(theme.unit, i);
  assert.ok(theme.title && theme.pages.length >= 1);
  assert.equal(theme.quiz.length, 6);
  assert.ok(theme.quiz.every((q) => q.ask && q.options.length === 3 && q.options[q.answer] && q.why));
  assert.ok(theme.pages.some((p) => p.clips.length > 0), `${theme.id} 应包含可听音示例`);
}

// 152 stable X-ID entries (X001..X152)
assert.equal(extra.length, 152);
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
    assert.equal(section.questions.length, 8);
    assert.ok(section.grammar.length && section.goal);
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

  assert.equal(lesson.exam.questions.length, 20);
}

const allTests = [
  ...lessons.flatMap((l) => [l.exam, ...l.dialogues]),
  ...reviews,
].flatMap((p) => p.questions);
assert.equal(allTests.length, 1350);
assert.equal(allTests.filter((q) => q.turns).length, 208);
console.log("n5-manuscripts v3 OK: 7 themes, 24 lessons, 8 reviews, 152 X words, 1350 quiz items");
