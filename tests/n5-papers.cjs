const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {papers} = require("../scripts/n5-papers.cjs");
const read = file => fs.readFileSync(path.join(__dirname, "../docs/n5/v2", file+".md"),"utf8");
const review = read("R1");
const [unit] = papers("R1",review);
assert.equal(unit.questions.length,12);
assert.equal(unit.questions[8].turns[0].role,"访客");
assert(unit.reading.join("").includes("時間は同じです"));
for(const broken of [review.replace("代读 09","代读 10"),review.replace("| 11 |","| 12 |"),
  review.replace(/^(\| 01 .*?\| )([ABC]) \|/m,"$1D |"),review.replace(/^> .*$/gm,"")]) {
  assert.throws(()=>papers("R1",broken),assert.AssertionError);
}
for(const id of ["02","03","04","05","06","07","08","09","10","11","12","13","14","15","16","17","18","19","21","22","23","24"]) {
  const sets = papers(id,read(id+"-quiz"));
  assert.deepEqual(sets.map(set=>set.questions.length),[8,8,8,8,20]);
  assert.equal(sets.flatMap(set=>set.questions).filter(q=>q.turns).length,8);
}
const [second] = papers("R2",read("R2"));
assert.equal(second.questions.length,12);
assert.deepEqual(second.questions[9].turns.map(t=>t.role),["美绪","老师","凛"]);
assert(second.reading.join("").includes("来週だけ月曜日"));
const seventh = read("07-quiz");
const parts = papers("07",seventh);
assert.equal(parts[0].questions[6].ask,"右の人はだれですか。");
assert.equal(parts[0].questions[6].askZh,"右边的人是谁？");
assert.equal(parts[4].questions.filter(q=>q.askZh).length,7);
assert.throws(()=>papers("07",seventh.replace("／右边的人是谁？","")),assert.AssertionError);
const [third] = papers("R3",read("R3"));
assert.deepEqual(third.questions.filter(q=>q.askZh).map(q=>q.ask),[
  "作文の「わたし」はだれと映画を見ますか。","妹は何が好きですか。",
  "写真はどこにありますか。","来週、いつ、どこで録音しますか。"
]);
const tenth = read("10-quiz");
assert.equal(papers("10",tenth)[4].questions.filter(q=>q.askZh).length,0);
assert.throws(()=>papers("10",tenth.replace("今日は何にしますか。","今日は何にしますか。／今天选什么？")),assert.AssertionError);
const [fourth] = papers("R4",read("R4"));
assert.equal(fourth.questions.filter(q=>q.turns).length,2);
assert(fourth.questions.slice(6,10).every(q=>!q.askZh));
const thirteenth = read("13-quiz");
const exam = papers("13",thirteenth)[4];
assert.deepEqual(exam.questions.map(q=>q.options.length),[
  4,4,4,4,4,4,4,4,4,4,4,4,3,3,3,3,3,3,3,4
]);
assert.throws(()=>papers("13",thirteenth.replace("十三番 | 三十番 | 三番 |","十三番 | 三十番 | 三番 | 一番 |")),assert.AssertionError);
const [fifth] = papers("R5",read("R5"));
assert.deepEqual(fifth.questions.map(q=>q.options.length),[4,4,4,4,4,4,4,4,3,3,3,4]);
const [sixth] = papers("R6",read("R6"));
assert.deepEqual(sixth.questions.map(q=>q.options.length),fifth.questions.map(q=>q.options.length));
const [seventhUnit] = papers("R7",read("R7"));
assert.deepEqual(seventhUnit.questions.map(q=>q.options.length),fifth.questions.map(q=>q.options.length));
const [eighthUnit] = papers("R8",read("R8"));
assert.deepEqual(eighthUnit.questions.map(q=>q.options.length),fifth.questions.map(q=>q.options.length));
