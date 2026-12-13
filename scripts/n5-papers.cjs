// Read authored papers. Do not infer questions, answers or distractors from vocabulary.
const assert = require("node:assert/strict");

function promptFor(lesson, prompt) {
  const [ask, askZh, ...extra] = prompt.split("／").map(t=>t.trim());
  assert(ask && !extra.length, lesson+" 题干分隔");
  if(+lesson>=7 && +lesson<=9) assert(askZh, lesson+" 缺按需译文");
  else assert.equal(askZh, undefined, lesson+" 题干不应带译文");
  return {ask, askZh};
}

// Lessons 01 and 20 keep questions and teacher keys on separate pages.
// Normalize their rows before running the same arity and audio checks.
function samplePaper(id, sections, exam) {
  const [body, notes] = sections.split("## 教师页");
  const [test, key] = exam.split("## 教师页");
  const rows = text => text.split("\n").filter(line=>/^\| (S\d|\d\d) \|/.test(line))
    .map(line=>line.split("|").slice(1,-1).map(x=>x.trim()));
  const answers = new Map(rows(key).map(([n,correct,why])=>[n,[correct[0],why]]));
  const scripts = new Map([...key.matchAll(/^(?:- )?(S7|1[3-6])　(.+)$/gm)].map(([,n,line])=>[n,line]));
  if (id==="20") scripts.set("16",[...key.matchAll(/^\| ([甲乙]) \| (.+) \|$/gm)].map(([,role,jp])=>role+"「"+jp+"」").join(""));
  const parts = body.split(/^## /m).slice(1);
  const offset = id==="01"?1:0;
  if(offset) parts.unshift(test.split("## 01.1")[1].split("## 整课测验")[0]);
  parts.push(test);
  const columns = rows(notes);
  const sectionAudio = [...notes.matchAll(/^(?:- |\| )\d\d\.\d (?:\| )?(.+」)/gm)].map(m=>m[1]);
  return parts.map((part,i)=>{
    const final=i===4, special=final || i<offset;
    const lines=["## "+(final?"整课测验":id+"."+(i+1))];
    if(final) lines.push(...test.split("\n").filter(x=>x.startsWith("> ")));
    for(const [n,...fields] of rows(part)) {
      if(final && n.startsWith("S")) continue;
      const no=n.replace(/^S/,"0");
      const answer=special ? answers.get(n) : columns[Number(n)-1][i-offset+1];
      const [letter,why]=special ? answer : [answer[0],answer.slice(1).replace(/^[。 ]+/,"")];
      lines.push("| "+[no,...fields,letter,why].join(" | ")+" |");
      const script=special ? scripts.get(n) : no==="07" ? sectionAudio[i-offset] : null;
      if(script) lines.push("代读 "+no+"　"+script);
    }
    return lines.join("\n");
  }).join("\n");
}

function papers(lesson, source, exam) {
  if(exam) source=samplePaper(lesson,source,exam);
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
      const readingOrAudio = review ? +no>=7 && +no<=10 : final ? +no>=10 && +no<=16 : no==="07";
      const prompt = readingOrAudio ? promptFor(review?3*Number(lesson[1]):lesson,ask) : {ask};
      return {...prompt, options:rest, answer, why, turns:audio.get(no)};
    });
    assert(review ? questions.length === 12 : final ? questions.length === 20 : questions.length >= 8 && questions.length <= 12, label);
    assert.deepEqual([...audio.keys()], review ? ["09","10"] : final ? ["13","14","15","16"] : ["07"], label);
    return {reading, questions};
  });
}
module.exports = {papers,promptFor};
