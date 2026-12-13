const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const {compile,annotate} = require("./n5-manuscripts.cjs");
const data = id=>fs.readFileSync(path.join(__dirname,"../data",id+".js"),"utf8");
const titles = [
  "第一次校园广播","去广播室","两个人的声音","放学后","从早到晚","下次是什么时候",
  "家人的照片","我家的猫","喜欢的事","在食堂","去面包店","下雨的周六",
  "准备录音","店里的早晨","一天的工作","感冒这天","在车站碰面","公交时刻",
  "河水声","秋天的计划","选择会场","采购清单","前一天的确认","文化祭当天"
];
const units=["初次播音","安排节目","家人与爱好","食堂与面包店","采访与录音","休息与出行","夏日回声","文化祭直播"];

function buildRuntime() {
  const {lessons,reviews,extra}=compile();
  const [words, additions, base]=vm.runInNewContext(data("words")+data("context")+require("./level-data.cjs")()+
    ";[N5_WORDS,ADDITIONS,N5_WORDS.length+levelData.reduce((n,l)=>n+l.spellings.length,0)]");
  const start=base+additions.filter(row=>row[0]>=0).length;
  const idx=id=>id.startsWith("W") ? Number(id.slice(1)) : start+Number(id.slice(1))-1;
  const lexicon=Object.fromEntries(words.map((w,i)=>[i,w]));
  const extras=[];
  for(const {id,jp,kana,zh} of extra){
    const row=[jp,kana,zh];
    lexicon[idx(id)]=row;
    extras[idx(id)-start]=[0,...row];
  }
  const recordings=require("./n5-recordings.cjs").recordings({lessons,reviews}).map;
  const supplements=[];
  const topics=fs.readFileSync(path.join(__dirname,"../docs/n5/v2/grammar.md"),"utf8");
  const labels=new Map([...topics.matchAll(/^\| A(\d+) \| (.+?) \| \d+\./gm)].map(m=>[+m[1],m[2]]));
  // A syllabus lists targets in order of introduction. The page order may
  // instead group related forms or start with a contrast.
  const pages={
    "1.2":[null,"G16"],"4.4":["G02","G36"],"9.3":["G77","G77",null],
    "11.3":["A1","A1"],"12.3":["G63","G63","G36"],
    "14.4":[null,null,"G48"],"17.1":["A25","G39"],"18.1":["A4","G10"],
    "20.1":["A20","A20","G27"],"20.4":["A27","A8"]
  };
  const grammarId=g=>g==null?null:Number(g.slice(1))+(g.startsWith("A")?80:0);
  const introduced=new Set();
  const stories=[],plan=[],catalog=[],cues=[],listen=[];
  const first=q=>[q.ask,[q.options[q.answer],...q.options.filter((_,j)=>j!==q.answer)],q.why];
  for(const [i,l] of lessons.entries()){
    const groups=[];
    for(const s of l.dialogues){
      const items=s.words.map(idx);
      const grammar=s.grammar.map(grammarId);
      const targets=pages[(i+1)+"."+(groups.length+1)]||s.grammar;
      groups.push([items,grammar]);
      const candidates=new Set([...items,...s.prior.map(idx),...s.gloss.map(idx),
        ...[...introduced].filter(w=>lexicon[w][0].length>=2)]);
      items.forEach(w=>introduced.add(w));
      const lines=s.lines.map(([,jp,zh])=>{
        const hits={};
        for(const id of candidates){
          const term=lexicon[id][0];
          if(jp.includes(term)) hits[id]=term;
        }
        return [annotate(jp),zh,hits];
      });
      const roles=s.lines.map(([role])=>role.replace("读稿",""));
      const rules=s.rules.map((rule,k)=>{
        const g=grammarId(targets[k]??(k>=targets.length?targets.at(-1):null));
        const examples=rule.examples.map(([jp,zh])=>[annotate(jp),zh]);
        if(g>=81) recordings["g"+g]??=recordings["e"+stories.length+"-"+k+"-0"];
        if(g>=81) supplements[g-81]??=[labels.get(g-80),rule.notes[0],examples[0][1],examples[0][0]];
        const phrases=Array.from(rule.notes.join(" ").matchAll(/「([^」]+)」/g),m=>m[1].replace(/[。？！]$/,""));
        const fallback={"という":"という店","て形の作り方":"貸して","持续的状态":"開いています",
          "降りた後で":"降りた後で","でいい":"でいい","と言いました":"と言いました"};
        const phrase=[fallback[rule.tab],...phrases].find(t=>t?.length>1 && s.lines.some(([,jp])=>jp.includes(t)));
        const source=phrase?s.lines.findIndex(([,jp])=>jp.includes(phrase)):-1;
        return {...rule,g,examples,source,phrase};
      });
      stories.push({title:annotate(s.title),label:s.title,lines,roles,turns:roles.map(name=>name===roles[0]?0:1),
        focus:[...new Set(rules.map(r=>r.phrase).filter(Boolean))],
        tip:s.goal,rules,topics:s.topics,goal:s.goal,grammar,tasks:s.questions});
    }
    const lines=[],sources=[];
    for(const block of l.reading.blocks){
      sources.push({start:lines.length,headings:block.headings});
      for(const sentence of block.lines) lines.push([annotate(sentence),"",{}]);
    }
    stories.push({title:annotate(l.reading.title),label:l.reading.title,reading:true,taskTitle:"阅读理解",
      lines,sources,focus:[],tasks:l.reading.questions});
    const prompts=l.speaking.turns.flatMap(t=>[[annotate(t.ask),"",{}],[annotate(t.answer),t.zh,{}]]);
    stories.push({title:annotate(l.speaking.title),label:l.speaking.title,taskTitle:"口语接话",focus:[],
      lines:prompts,roles:l.speaking.turns.flatMap(t=>[t.role,t.role==="凛"?"美绪":"凛"]),tasks:l.speaking.turns});
    const opening=stories[6*i];
    plan.push(groups);
    catalog.push([titles[i],l.title,groups.flatMap(row=>row[1])[0],opening.lines.map(([jp,zh])=>[jp,zh]),...first(l.reading.questions[0])]);
    cues.push([0,opening.rules[0].tab,opening.rules[0].notes[0]]);
    listen.push(first(l.exam.questions[12]));
  }
  for(const paper of [...reviews,...lessons.map(l=>l.exam)]) {
    for(const block of paper.blocks) block.lines=block.lines.map(line=>annotate(line));
  }
  const assignments={
    N5_GLOSS_LESSON:Object.fromEntries(lessons.flatMap((l,i)=>l.dialogues.flatMap(d=>d.gloss.map(w=>[idx(w),i])))),
    N5_CONTEXTUAL:extra.map(e=>idx(e.id)).filter(w=>!introduced.has(w)),
    N5_AUDIO:recordings,
    N5_UNITS:units,N5_LESSONS:catalog,STORIES:stories,N5_SPOKEN:[],FIRST_GLOSS:stories.map(()=>[]),STORY_GLOSS:[],
    N5_PAPERS:lessons.map(l=>l.exam),N5_REVIEWS:reviews,N5_WARMUP:lessons[0].warmup
  };
  const common=data("lessons").slice(data("lessons").indexOf("const N5_CLOZE"));
  return [common,...Object.entries(assignments).map(([key,value])=>"const "+key+"="+JSON.stringify(value)+";"),
    "N5_GRAMMAR.push(..."+JSON.stringify(supplements)+");",
    "for (const groups of PLAN.slice(18)) for (const row of groups) row[1]=row[1].map(g=>g+"+supplements.length+");",
    "ADDITIONS.push(..."+JSON.stringify(extras)+");",
    ...Object.entries({PLAN:plan,N5_CUES:cues,N5_LISTEN:listen}).map(([key,rows])=>key+".splice(0,18,..."+JSON.stringify(rows)+");"),
    "for(const rows of [FOCUS,PAIRS,RECALL]) rows.splice(0,18,...Array(24).fill(null));",
    // The N4 bridges are keyed by the target grammar, not the old N5 order.
    "for(const [i,row] of RECALL.entries()) if(row){"+
    "if(row[0]>=18) row[0]+=6; else {"+
    "const g=[57,62,78,3,42,57,42,30,42,32,43,38,15,19,32,39,48,39][i-24]??39;"+
    "row[0]=PLAN.findIndex(groups=>groups.some(([,gs])=>gs.includes(g))); row[2]=0; row[3]=g; }};"
  ].join("\n");
}
module.exports=buildRuntime;
