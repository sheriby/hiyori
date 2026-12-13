const {createHash}=require("node:crypto");
const {compile,annotate}=require("./n5-manuscripts.cjs");
const speakers={
  "凛":"a","美绪":"b","甲":"a","乙":"b",A:"a",B:"b",
  "老师":14,"店员":14,"播音员":14,"姐姐":8,"学姐":8,
  "医生":11,"店长":11,"男老师":11,"访客":11,
  "新同学":8,"同班同学":8,"同学":8
};
// Logical IDs follow the lesson. Physical IDs follow the text, including ruby
// corrections. Identical sentences share files across exercises.
function recordings({lessons,reviews}=compile()){
  const map={},clips=new Map();
  function add(id,text,role){
    const voice=role?speakers[role.replace("读稿","")]:"reader";
    if(voice==null)throw Error(role);
    const jp=annotate(text);
    const hash=createHash("sha256").update(jp).digest("hex");
    const key="s"+parseInt(hash.slice(0,10),16)+"-"+parseInt(hash.slice(10,16),16);
    if(clips.has(key)&&clips.get(key)!==jp)throw Error(key);
    clips.set(key,jp);
    map[id]=[key,voice];
  }
  function questions(i,n,paper){
    paper.questions.forEach((q,k)=>q.turns?.forEach(({jp,role},j)=>add("t"+((6*i+n)*20+k)+"-"+j,jp,role)));
  }
  lessons.forEach((lesson,i)=>{
    lesson.dialogues.forEach((d,n)=>{
      const c=i*6+n;
      d.lines.forEach(([role,jp],j)=>add("s"+c+"-"+j,jp,role));
      d.rules.forEach((r,k)=>r.examples.forEach(([jp],j)=>add("e"+c+"-"+k+"-"+j,jp)));
      questions(i,n,d);
    });
    lesson.reading.blocks.flatMap(b=>b.lines).forEach((jp,j)=>add("s"+(6*i+4)+"-"+j,jp));
    lesson.speaking.turns.forEach((t,j)=>{
      add("s"+(6*i+5)+"-"+(2*j),t.ask,t.role);
      add("s"+(6*i+5)+"-"+(2*j+1),t.answer,t.role==="凛"?"美绪":"凛");
    });
    questions(i,4,lesson.exam);
  });
  reviews.forEach((r,i)=>questions(i,5,r));
  return {map,clips};
}
module.exports={recordings};
