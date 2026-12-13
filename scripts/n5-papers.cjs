// Read authored papers. Do not infer questions, answers or distractors from vocabulary.
const assert = require("node:assert/strict");

function papers(lesson, source) {
  const review = /^R[1-8]$/.test(lesson);
  const blocks = review ? [source] : source.split(/^## /m).slice(1);
  assert.equal(blocks.length, review ? 1 : 5, lesson + " 缺试卷");
  return blocks.map((block, i) => {
    const final = i === 4;
    const label = review ? "# "+lesson+"　" : final ? "整课测验" : lesson + "." + (i + 1);
    assert(block.startsWith(label), label);
    const audio = new Map();
    for (const [, no, script] of block.matchAll(/^代读 (\d\d)　(.+)$/gm)) {
      const turns = [...script.matchAll(/([^「」]+)「([^」]+)」/g)];
      assert(turns.length && turns.map(t => t[0]).join("") === script, label + " 脚本 " + no);
      assert(!audio.has(no), label + " 重复脚本 " + no);
      audio.set(no, turns.map(([, role, jp]) => ({role, jp})));
    }
    const reading = block.split("\n").filter(s => s.startsWith("> ")).map(s => s.slice(2).replace(/\\$/, ""));
    assert.equal(!!reading.length, final || review, label + " 阅读材料");
    const questions = block.split("\n").filter(s => /^\| \d/.test(s)).map((row, j) => {
      const fields = row.split("|").slice(1,-1).map(x => x.trim());
      const [no, ask, ...rest] = fields;
      const why = rest.pop();
      const letter = rest.pop();
      const answer = "ABCD".indexOf(letter);
      const four = review
        ? +lesson.slice(1) >= 5 && (+no <= 8 || +no === 12)
        : final && +lesson >= 13 && (+no <= 12 || +no === 20);
      const arity = four ? 4 : 3;
      assert.equal(no, String(j+1).padStart(2,"0"), label);
      assert(fields.every(Boolean) && rest.length === arity && new Set(rest).size === arity, label+" "+no);
      assert(letter.length === 1 && answer >= 0 && answer < rest.length, label+" 正解 "+no);
      return {ask, options:rest, answer, why, turns:audio.get(no)};
    });
    assert(review ? questions.length === 12 : final ? questions.length === 20 : questions.length >= 8 && questions.length <= 12, label);
    assert.deepEqual([...audio.keys()], review ? ["09","10"] : final ? ["13","14","15","16"] : ["07"], label);
    return {reading, questions};
  });
}
module.exports = {papers};
