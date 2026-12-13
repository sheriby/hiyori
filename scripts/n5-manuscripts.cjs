// Build once from the reviewed manuscripts. No teacher pages in the client.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const {papers,promptFor} = require("./n5-papers.cjs");
const read = name => fs.readFileSync(path.join(__dirname,"../docs/n5/v2",name+".md"),"utf8");
const rows = text => text.split("\n").filter(s=>s.startsWith("| ")).map(s=>s.split("|").slice(1,-1).map(x=>x.trim()));
const numbered = text => Array.from(text.replace(/\\\n +/g,"　").matchAll(/^\d\. (.+)$/gm),m=>m[1]);
const ids = text=>text.match(/[WX]\d{3}/g)||[];
const clean = text=>text.replaceAll("**","").replace(/\\$/,"").trim();

function materials(text) {
  const blocks=[];
  let headings=[], lines=[];
  function finish(){
    if(!lines.length) return;
    blocks.push({headings,lines});
    headings=[];lines=[];
  }
  for(const line of text.split("\n")){
    if(/^\*\*.+\*\*$/.test(line)){
      finish();headings.push(clean(line));
    } else if(line.startsWith("> ")){
      const body=line.slice(2).replace(/\\$/,"");
      if(body.startsWith("**")){
        finish();
        const [,heading,rest]=body.match(/^\*\*(.+?)\*\*(.*)$/);
        headings.push(heading);
        if(rest.trim()) lines.push(rest.trim());
      } else lines.push(body);
    } else if(line===">") finish();
  }
  finish();
  assert(blocks.length && !headings.length,"阅读分块 "+text.slice(0,60));
  return blocks;
}
function readRule(page){
  const [tab,...lines]=page.trim().split("\n");
  const examples=[], notes=[];
  for(const line of lines){
    if(line.startsWith("|")) continue;
    if(line.startsWith("- ") && line.includes("／")){
      const [jp,...zh]=line.slice(2).split("／");
      examples.push([jp,zh.join("／")]);
    } else if(line.trim()) notes.push(clean(line));
  }
  return {tab:clean(tab),notes,examples,table:rows(page)};
}
function compile(){
  const matrix = new Map(rows(read("words")).map(([key,...cells])=>[key,cells.map(ids)]));
  const plan = new Map(rows(read("lessons")).map(([key,goal,forms])=>[key.split(" ")[0],{goal,grammar:forms.match(/[GA]\d+/g)||[]}]));
  const lessons=Array.from({length:24},(_,i)=>{
    const id=String(i+1).padStart(2,"0");
    const [intro,...parts]=read(id).split(/^## \d\d\.\d　/m);
    const [a,b,c,d,reading,speaking]=parts;
    const title=part=>part.split("\n")[0].trim();
    const test = id==="01"?read("sample"):id==="20"?read("20-test"):null;
    const quiz=read(id+"-quiz");
    const sets=papers(id,quiz,test);
    const dialogues=[a,b,c,d].map((part,n)=>{
      const key=id+"."+(n+1);
      const [body,...pages]=part.split(/^### /m);
      const [core,extra,recognize,grouped,story,gloss,prior]=matrix.get(key);
      const lines=rows(body).filter(([name])=>name!=="人物");
      const words=[...core,...story,...extra,...recognize,...grouped];
      const topics=body.split("\n").filter(t=>/^(专题|词语对照|辨析|搭配|随句听懂|词义对照|用法对照|杯数|日期|方位|听辨)　/.test(t)).map(clean);
      return {topics,title:title(body),...plan.get(key),lines,rules:pages.map(readRule),
        words:words.length ? words : prior,extra,recognize,grouped,gloss,prior,
        questions:sets[n].questions};
    });
    const [,article,qs,keys]=reading.split(/^### 阅读(?:课文|理解|精讲)$/m);
    const answers=numbered(keys);
    const questions=numbered(qs).map((line,n)=>{
      const [prompt,...options]=line.split(/　[ABCD] /);
      const [,letter,why]=answers[n].match(/^\*\*([ABCD])\*\*。?(.+)/);
      return {...promptFor(id,prompt),options,answer:"ABCD".indexOf(letter),why};
    });
    const replies=numbered(speaking.split("### 参考答法")[1]);
    const turns=rows(speaking).slice(1).map(([role,task,ask],j)=>{
      const [answer,...zh]=replies[j].split("／");
      return {role,task,ask,answer,zh:zh.join("／")};
    });
    return {warmup:rows(intro).slice(1),title:title(intro).split("　")[1],dialogues,reading:{title:title(reading),blocks:materials(article),questions},
      speaking:{title:title(speaking),turns},exam:{blocks:materials((test||quiz).split("## 教师页")[0]),questions:sets[4].questions}};
  });
  const reviews=Array.from({length:8},(_,i)=>{
    const id="R"+(i+1), text=read(id);
    return {title:text.split("\n")[0].split("　")[1],blocks:materials(text),questions:papers(id,text)[0].questions};
  });
  const extra=rows(read("extra")).filter(([id])=>/^X/.test(id)).map(([id,,jp,kana,zh])=>({id,jp,kana,zh}));
  return {lessons,reviews,extra};
}
module.exports={compile,annotate:require("./n5-ruby.cjs").annotate};
