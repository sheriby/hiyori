const assert = require("node:assert/strict");
const {compile,annotate}=require("../scripts/n5-manuscripts.cjs");
assert.equal(typeof annotate,"function");
const {lessons}=compile();
const sample=annotate("何ですか。何を着て、何時に着きますか。");
assert.equal(sample,"{何|なん}ですか。{何|なに}を{着|き}て、{何時|なんじ}に{着|つ}きますか。");
assert.equal(annotate("山崎さんは七時半に来ます。"),"{山崎|やまさき}さんは{七時|しちじ}{半|はん}に{来|き}ます。");
for(const l of lessons){
  const all=[l.title,...l.dialogues.flatMap(s=>[s.title,...s.lines.map(a=>a[1]),...s.rules.flatMap(r=>r.examples.map(e=>e[0]))]),l.reading.title,...l.reading.blocks.flatMap(b=>b.lines),l.speaking.title,...l.speaking.turns.flatMap(t=>[t.ask,t.answerText,...t.options])];
  for(const jp of all){
    const marked=annotate(jp);
    assert.equal(marked.replace(/\{([^|]+)\|[^}]+\}/g,"$1"),jp);
    assert.doesNotMatch(marked.replace(/\{[^|]+\|[ぁ-んー]+\}/g,""),/[一-龯々]/,jp);
  }
}
assert.equal(annotate("曲が好き。右に曲がります。"),"{曲|きょく}が{好|す}き。{右|みぎ}に{曲|ま}がります。");
assert.equal(annotate("姉とお姉さん"),"{姉|あね}とお{姉|ねえ}さん");
