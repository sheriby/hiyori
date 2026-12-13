const assert = require("node:assert/strict");
const {compile} = require("../scripts/n5-manuscripts.cjs");
assert.equal(typeof compile,"function","正式课程需要从备课稿生成数据");
const {lessons,reviews}=compile();
assert.equal(lessons.length,24);
assert.equal(reviews.length,8);
for(const [i,lesson] of lessons.entries()){
  assert.equal(lesson.dialogues.length,4);
  for(const section of lesson.dialogues){
    assert.ok(section.words.length);
    assert.ok(section.rules.length && section.rules.every(rule=>rule.examples.length>=2));
    assert.ok(section.lines.length>=6 && section.lines.every(([speaker,jp,zh])=>speaker && jp && zh));
    assert.equal(section.questions.length,8);
  }
  assert.ok(lesson.reading.blocks.length);
  assert.equal(lesson.reading.questions.length,3);
  assert.equal(lesson.speaking.turns.length,3);
  assert.ok(lesson.speaking.turns.every(t=>t.ask && t.task && t.answer && t.zh));
  assert.equal(lesson.exam.questions.length,20);
  assert.ok(lesson.reading.questions.every(q=>q.options[q.answer] && q.why));
}
assert.equal(lessons[0].reading.blocks.length,2);
assert.equal(lessons[23].reading.blocks.length,3);
assert.match(lessons[6].reading.questions[0].askZh,/照片/);
assert.equal(lessons[0].warmup.length,5);
assert.ok(lessons[1].dialogues[0].topics.some(t=>t.includes("三階")));
assert.ok(lessons[3].dialogues.flatMap(s=>s.rules).some(r=>r.table.length>4));
assert.ok(lessons.every(l=>l.dialogues.every(s=>s.grammar.length && s.goal)));
const allTests=[...lessons.flatMap(l=>[l.exam,...l.dialogues]),...reviews].flatMap(p=>p.questions);
assert.equal(allTests.length,1344);
assert.equal(allTests.filter(q=>q.turns).length,208);
