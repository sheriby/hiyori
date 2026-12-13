const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {papers} = require("../scripts/n5-papers.cjs");
const read = id => fs.readFileSync(path.join(__dirname,"../docs/n5/v2",id+".md"),"utf8");
for (const id of ["01","20"]) {
  const sets = papers(id,read(id+"-quiz"),read(id==="01"?"sample":"20-test"));
  assert.deepEqual(sets.map(s=>s.questions.length),[8,8,8,8,20]);
  assert.equal(sets.flatMap(s=>s.questions).filter(q=>q.turns).length,8);
  assert.equal(sets[4].questions[15].turns.length,id==="01"?4:8);
  assert.equal(sets[0].questions[0].answer,0);
  assert.equal(sets[4].questions[19].answer,id==="01"?0:3);
  assert.match(sets[4].reading.join(""),id==="01"?/１年２組/:/音楽室/);
  assert.match(sets[1].questions[6].turns[0].jp,id==="01"?/マイク/:/歌/);
}
