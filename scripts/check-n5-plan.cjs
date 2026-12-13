// Structural checks for the 24-lesson outline, independent of the legacy manuscript.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const root = path.join(__dirname, "..");
const dir = path.join(root, "docs/n5/v2");
const load = file => fs.readFileSync(file, "utf8");
const get = file => load(path.join(dir, file + ".md"));
const pad = n => String(n).padStart(2,"0");
const count = n => Array.from({length:n},(_,i)=>i+1);
const rows = file => get(file).split("\n").filter(x=>x.startsWith("| ")).map(x=>x.split("|").slice(1,-1).map(y=>y.trim()));
const [words,grammar] = vm.runInNewContext(load(path.join(root,"data/words.js"))+"\n"+load(path.join(root,"data/grammar.js"))+"\n;[N5_WORDS,N5_GRAMMAR]");
const lessons = count(24).map(pad);
const keys = lessons.flatMap(l=>count(4).map(j=>l+"."+j));
const sections = file => rows(file).filter(r=>/^\d\d\./.test(r[0]));
const used = new Map(), assigned = new Map(), required = new Map();
const totals = [0,0,0,0,0,0];
const extras = rows("extra").filter(r=>/^X/.test(r[0]));
const extraKeys = new Map(extras.map(([id,key])=>[id,key]));
assert.deepEqual([...extraKeys.keys()].sort(),count(extras.length).map(i=>"X"+String(i).padStart(3,"0")));
const lexicon = new Map(words.map(([jp],i)=>["W"+String(i).padStart(3,"0"),jp]));
for (const [i,[id,key,jp,kana,meaning]] of extras.entries()) {
  assert(!i || extras[i-1][1]<=key,id);
  assert(keys.includes(key) && kana && meaning && jp && ![...lexicon.values()].includes(jp),id+" "+jp);
  lexicon.set(id,jp);
}
for (const file of ["lessons","words","sources"]) {
  assert.deepEqual(sections(file).map(r=>r[0].split(" ")[0]),keys,file);
}
const terms = cell => cell==="—" ? [] : cell.split("、");
const sources = new Map(sections("sources"));
const scenes = new Map(sections("lessons").map(row=>[row[0].slice(0,4),row]));
const units = new Map();
for (const [unit,key,kana,example] of rows("topics").filter(r=>r.length===4 && keys.includes(r[1]))) {
  assert(!units.has(unit) && /^[ぁ-ん／]+$/.test(kana) && example.includes(unit) &&
    kana.split("／").some(sound=>example.includes(sound)),unit+" 单位例读");
  units.set(unit,key);
}
for (const [key,...row] of sections("lessons")) {
  for(const [,unit] of row.join(" ").matchAll(/[0-9０-９一二三四五六七八九十]+(組|時|分|月|回|週間|か月|歳|票|杯|円|番|本)/g)) {
    assert(units.get(unit)<=key.slice(0,4),key+" 未教单位 "+unit);
  }
}
const aliases = new Map(rows("sources").filter(([word])=>!keys.includes(word) && word!=="课节" && word!=="原形"));
for (const word of aliases.keys()) assert([...lexicon.values()].includes(word),word);
// Grammar fragments are available from their teaching scene, independent of lemma variants.
const fragments = {
  "01.1":"は か さん です ございます リン ミオ", "01.2":"の", "01.3":"よ ね", "01.4":"から",
  "02.2":"が", "02.4":"でした じゃありません", "03.2":"も", "03.4":"と",
  "04.1":"ます ません", "04.2":"に", "04.3":"で まで", "04.4":"を ましょう",
  "05.1":"ごろ", "05.2":"ました", "06.3":"ぐらい", "06.4":"だけ", "08.4":"や",
  "09.2":"な", "09.3":"ない", "11.1":"田中 山田", "11.2":"へ という こむぎ", "12.1":"でしょう",
  "13.1":"て", "14.2":"いけません", "14.3":"ています", "15.1":"とき", "15.2":"た 読んだ 飲んだ",
  "15.4":"ながら", "16.1":"なかった こない", "16.3":"なく なくても なくて", "16.4":"なければ なければなりません なくてはいけません",
  "17.1":"たい こと", "17.4":"つもり", "19.1":"かった", "19.3":"たり だり 泳いだ",
  "20.1":"だ 山崎", "20.3":"ので", "20.4":"けど", "21.1":"より", "21.3":"ほう",
  "22.1":"さんぼん さんまい", "22.3":"すぎ すぎる", "23.1":"やまさき やまざき", "23.3":"ていません", "24.2":"じゅっぷんご"
};
const compounds = extras.filter(([, ,word])=>/^[ぁ-ん]{4,}$/.test(word));
function segment(label,text,tokens) {
  for(const chunk of text.match(/[一-龯ぁ-ヿー０-９]+/gu) || []) {
    const ends=new Set([0]);
    for(const start of ends) {
      for(const token of tokens) if(chunk.startsWith(token,start)) ends.add(start+token.length);
    }
    assert(ends.has(chunk.length),label+" 未识别 "+chunk.slice(Math.max(...ends))+" in "+chunk);
  }
}
function checkSpelling(key,text,ids) {
  const tokens = [];
  for(const [start,group] of Object.entries(fragments)) if(start<=key) tokens.push(...group.split(" "));
  for(const [unit,start] of units) if(start<=key) tokens.push(unit);
  for(const [id,,word] of compounds) {
    if(text.includes(word)) assert(ids.includes(id),key+" 缺少完整词条 "+word);
  }
  for(const id of ids) {
    const word=lexicon.get(id);
    const surfaces=[word,...(aliases.get(word)?.split(" ") || [])];
    assert(surfaces.some(w=>text.includes(w)),key+" 多余来源 "+id+" "+word);
    tokens.push(...surfaces);
  }
  segment(key,text,tokens);
}
for (const [key,...cells] of sections("words")) {
  assert(cells.length===7 && cells.every(Boolean),key);
  const newCards = terms(cells[0]).length + terms(cells[3]).length + terms(cells[4]).length;
  assert(newCards<=9,key+" core "+newCards);
  for (const [i,cell] of cells.slice(0,6).entries()) {
    for(const term of terms(cell)) {
      const [,id,jp] = term.match(/^([WX]\d{3}) (.+)$/) || [];
      assert.equal(lexicon.get(id),jp,key+" "+term);
      assert(id && !assigned.has(id) && id.startsWith(i>=4?"X":"W"),term);
      if(i>=4) assert.equal(extraKeys.get(id),key,id);
      assigned.set(id,key);
      if([0,3,4].includes(i)) required.set(id,key);
      totals[i]++;
    }
  }
  const ids = sources.get(key).split(" ");
  assert.equal(new Set(ids).size,ids.length,key);
  for(const id of ids) assert(required.get(id)<=key,key+" 未教或选学 "+id);
  assert.deepEqual(terms(cells[6]),ids.filter(id=>required.get(id)<key).map(id=>id+" "+lexicon.get(id)),key);
  const row = scenes.get(key);
  assert(row.length===5 && row.every(Boolean) && /[ぁ-ヿ]/u.test(row[3]),key);
  checkSpelling(key,row[3],ids);
  const targets=row[2].match(/G\d\d|A\d+/g);
  assert(targets?.length,key+" 缺语法目标");
  for(const tag of targets) {
    if(!used.has(tag)) used.set(tag,[]);
    used.get(tag).push([key,row[3]]);
  }
}
assert.equal(assigned.size,lexicon.size);
for(const [word,key] of units) {
  const match=extras.find(r=>r[2]===word);
  if(match) assert.equal(required.get(match[0]),key,word+" 单位教学位置");
}
const tags = [...grammar.map((_,i)=>"G"+pad(i)),...count(27).map(i=>"A"+i)].sort();
assert.deepEqual([...used.keys()].sort(),tags);
const matrix=rows("grammar").filter(r=>r.length===6 && /^[AG]\d+$/.test(r[0]));
assert.deepEqual(matrix.map(r=>r[0]).sort(),tags);
for(const [tag,form,key,jp,later] of matrix) {
  const [first,...rest]=used.get(tag);
  assert.deepEqual(first,[key,jp],tag);
  assert.equal(later,rest.map(r=>r[0]).join("、")||"—",tag);
  if(tag.startsWith("G")) assert.equal(form,grammar[+tag.slice(1)][0]);
}
const reuse = rows("grammar").filter(r=>r.length===3 && /^[AG]\d/.test(r[0]));
assert.deepEqual(reuse.flatMap(([group])=>group.split(" ")).sort(),tags,"跨课复用");
for(const [group,first,second] of reuse) {
  const initial = Math.max(...group.split(" ").map(tag=>Number(used.get(tag)[0][0].slice(0,2))));
  const later = Number(first.slice(0,2));
  const final = second.startsWith("D ") ? 25 : Number(second.slice(0,2));
  assert(initial<later && later<final && final<=25,group+" 复用顺序");
}
// Surface checks only. A matching form cannot establish the intended meaning.
const forms = {
  G00:/は/, G01:/が/, G02:/を/, G03:/[時分日]に/, G04:/に(?:行|来|帰)/,
  G05:/に.+が(?:あり|いま)/, G06:/(?:さん|部|長|先生|友達)に/, G07:/[月週年日]に.+回/,
  G08:/へ/, G09:/[室院校店家園]で/, G10:/(?:バス|電車|車|自転車|飛行機|地下鉄)で/,
  G11:/と.+です/, G12:/と一緒/, G13:/や.+が/, G14:/か[^。]+か。/, G15:/も/, G16:/の/,
  G17:/から/, G18:/まで/, G19:/か。/, G20:/ね。/, G21:/よ。/, G22:/より/,
  G23:/の(?:ほう|方)が.+より/, G24:/と.+と、?どちら/, G25:/の中で.+(?:一番|いちばん)/,
  G26:/です/, G27:/だ[よね。]/, G28:/(じゃ|では)(ありません|ない)/, G29:/でした/,
  G30:/ます/, G31:/ません/, G32:/ました/, G33:/ませんでした/, G34:/ない。/, G35:/[ただ]。/,
  G36:/ましょう。/, G37:/ましょうか/, G38:/ませんか/, G39:/たい/, G40:/が.*(欲しい|ほしい)/,
  G41:/を.*ください/, G42:/[てで]ください/, G43:/ないでください/, G44:/[てで]もいい/,
  G45:/[てで]はいけ/, G46:/なければなり|なくてはいけ/, G47:/なくてもいい/, G48:/[てで]い(る|ます)/,
  G49:/[てで]、/, G50:/[てで]から/, G51:/[ただ]り.+[ただ]り/, G52:/[ただ]ことがあ/,
  G53:/[うくぐすつぬぶむる]前に/, G54:/[ただ]後で/, G55:/ながら/, G56:/に行/,
  G57:/が好き|が嫌い/, G58:/が上手|が下手/, G59:/が(あり|いま)/, G60:/(です|ます)から/,
  G61:/(です|ます|でした)が、/, G62:/でしょう/, G63:/[くに]な[るりっ]/, G64:/にし/,
  G65:/まだ.+[てで]い(ない|ません)/, G66:/もう.+[ただ]。/, G67:/あまり.*(ない|ません)/,
  G68:/全然.*(ない|ません)/, G69:/だけ/, G70:/[ぐく]らい/, G71:/ごろ/,
  G72:/(何|誰|だれ|なに)も.*(ない|ません)/, G73:/(何|誰|だれ|なに|どこ)か/,
  G74:/[こそあど]れ/, G75:/[こそあど]の/, G76:/[こそど]こ|あそこ/,
  G77:/くない|かった/, G78:/な[一-龯ァ-ヺ]/, G79:/くて|で、/, G80:/という/,
  A1:/(?=.*あげ)(?=.*もら)/, A2:/くれ/, A3:/つもり/, A4:/ことができ/, A5:/までに/,
  A6:/と思/, A7:/ので/, A8:/けど|けれど/, A9:/すぎ/, A10:/[ただ]ほうがいい/,
  A11:/の(右|左|上|下|前|後ろ|隣|中)/, A12:/何歳/, A13:/(じゃ|では)ありません/,
  A14:/全部でいくら/, A15:/[ただる][一-龯ァ-ヺ]/, A16:/なかった/, A17:/を(出|降り|離れ)/,
  A18:/を(渡|歩|通|走)/, A19:/でした。.*(じゃ|では)ありませんでした/, A20:/だ[よね。]|だった|じゃな/,
  A21:/なので/, A22:/に勤め/, A23:/かった。/, A24:/[うくぐすつぬぶむる]とき/,
  A25:/のが好き/, A26:/(ナイフ|はし|箸|ペン|カメラ|鉛筆|語)で/, A27:/と言/
};
assert.deepEqual(Object.keys(forms).sort(),tags);
for(const [tag,re] of Object.entries(forms)) {
  for(const [key,jp] of used.get(tag)) assert.match(jp,re,key+" "+tag);
}
const tests=rows("tests").filter(r=>/^\d\d$/.test(r[0]));
assert.deepEqual(tests.map(r=>r[0]),lessons);
for(const row of tests) assert(row.length===5 && row.every(Boolean) && row[3].split("、").length===4,row[0]);
assert(tests[0][1].includes("晨练") && get("sample").includes("朝の練習"));
for(const [key,forms] of [
  ["04.2","一分いっぷん 三分さんぷん 四分よんぷん 六分ろっぷん 八分はっぷん 十分じゅっぷん"],
  ["06.1","ついたち とおか はつか にじゅうよっか"],
  ["10.4","三百さんびゃく 六百ろっぴゃく 八百はっぴゃく 三千さんぜん 八千はっせん"]
]) {
  const line=get("topics").split("\n").find(x=>x.startsWith("- "+key));
  for(const form of forms.split(" ")) assert(line?.includes(form),key+" "+form);
}
assert.deepEqual([...get("README").matchAll(/lessons.md#l(\d\d)/g)].map(m=>m[1]),lessons);
assert.equal(rows("README").filter(r=>r.length===7).length,9);
assert.equal(get("lessons").match(/\*\*05 阅读/g).length,24);
assert.equal(get("lessons").match(/\*\*06 接话/g).length,24);
const ids=[...count(8).map(n=>"S"+n),...count(20).map(pad)];
const sample=rows("sample").filter(r=>ids.includes(r[0]));
const questions=sample.filter(r=>r.length===5),answers=sample.filter(r=>r.length===3);
for(const set of [questions,answers]) assert.deepEqual(set.map(r=>r[0]),ids);
for(const [i,row] of questions.entries()){
  assert(new Set(row.slice(2)).size===3 && row.every(Boolean),row[0]);
  const [letter,...content]=answers[i][1].split(" ");
  assert(/^[ABC]$/.test(letter) && row[2+"ABC".indexOf(letter)]===content.join(" ") && content.length,row[0]);
}
const scripts=[...get("sample").matchAll(/^- (S?\d+)　(.+)$/gm)];
assert.deepEqual(scripts.map(m=>m[1]),["S7","13","14","15","16"]);
assert.equal(new Set(questions.map(r=>r[1])).size,questions.length);
const reading=get("sample").split("\n").filter(l=>l.startsWith(">")).join("");
assert(reading.includes("１年２組"));
// Only the explicitly authored pronunciation distractors may fall outside taught readings.
const distractors = {S4:["きょしつ","きょうしゅつ"],"01":["がこう","がっこ"],"20":["きゅうじはん"]};
function sampleWords(id,jp) {
  const key=id.startsWith("S")?"01.1":"01.4";
  const ids=[...required.keys()].filter(k=>required.get(k)<=key);
  const vocabulary = ids.flatMap(k=>[lexicon.get(k),k.startsWith("X")
    ? extras.find(r=>r[0]===k)[3] : words[+k.slice(1)][1]]);
  vocabulary.push("１","２","リン","ミオ","ナナ","ユウ","年","組","ねん","くみ","は","か","です","おはようございます");
  if(key==="01.4") vocabulary.push("ユキ","ケン","さん","時","ね","よ","の","から","くじ","はん");
  vocabulary.push(...(distractors[id] || []));
  segment(id,jp,vocabulary);
}
sampleWords("10",reading);
for(const [,id,line] of scripts) {
  assert(line.includes("「") && line.includes("」"),id);
  sampleWords(id,line.replace(/[甲乙]/g,""));
}
for(const [i,[id,stem,...choices]] of questions.entries()) {
  const phrases=[...stem.matchAll(/「([^」]+)」/g)].map(m=>m[1]);
  if(id==="08") sampleWords(id,stem.slice(stem.indexOf("①")));
  sampleWords(id,[...phrases,...choices.filter(x=>/[ぁ-ヿ]/u.test(x) || id==="02")].join(" "));
  for(const phrase of phrases.filter(x=>x.includes("（　）"))) {
    const target=phrase.replace("（　）",answers[i][1].slice(2)).replace(/。$/,"");
    const other=questions.filter(r=>r[0]!==id && r[0].startsWith("S")===id.startsWith("S"));
    assert(!other.some(r=>r.join(" ").includes(target)) && (id.startsWith("S") || !reading.includes(target)),id+" 答案外泄 "+target);
  }
}
// The manuscripts are separate from the outline and the app's released lessons.
const limits=rows("README").filter(row=>row.length===7).slice(1).map(row=>
  row.slice(4).map(range=>range.split("–").map(Number)));
function checkSize(lesson,kind,size,label) {
  const [min,max]=limits[Math.floor((+lesson-1)/3)][kind];
  assert(size>=min && size<=max,lesson+" "+label+" "+size+" 应为 "+min+"–"+max);
}
const passage = file => get(file).split("\n").filter(line=>line.startsWith(">"))
  .map(line=>line.slice(1).replace(/\\$/,"").replace(/\*\*.*?\*\*/g,"")).join("").replace(/\s/g,"");
for(const [file,min,max] of [["01",35,65],["sample",35,65],["20",145,210],["20-test",145,210]]) {
  const size=passage(file).length;
  assert(size>=min && size<=max,file+" 阅读字数 "+size);
}
const wrongReadings={
  "23.1/03":["ざ","き","さ"], "23.5/20":["やました","やまだ"],
  "22.5/20":["さんほん","さんぽん"],
  "19.2/05":["静かくて"], "19.5/06":["静かくて"],
  "16.1/06":["きない","くない"], "16.5/20":["きない","すない"],
  "15.2/05":["行いた"], "15.5/20":["起きった"],
  "14.3/04":["切て"],
  "13.1/04":["書って"], "13.1/05":["行いて"], "13.2/04":["撮いて"], "13.2/05":["取て"], "13.5/05":["来りて"],
  "12.3/04":["弱に"], "12.3/05":["く"],
  "10.4/06":["ろくひゃく","はちひゃく"], "10.5/20":["さんせん","はちひゃく"],
  "10.3/05":["さんはい","さんぱい"],
  "09.1/02":["えいか","えが"], "09.1/03":["泳ります"],
  "09.3/04":["楽しいくない"], "09.3/05":["いいくない"], "09.5/07":["大きない"],
  "07.5/03":["撮つ","撮りる"], "07.5/07":["持りました"],
  "05.1/05":["洗ます"], "05.2/01":["ぎゅにゅう","ぎゅうにゅ"],
  "05.2/04":["飲りました"], "05.5/02":["め","て"], "05.5/06":["洗ました"],
  "04.1/01":["じゅうぎょう","じゅきょう"], "04.1/04":["終わます"],
  "04.2/01":["くます","こます"], "04.2/06":["行りません"],
  "04.3/03":["ばじょ","はしょ"], "04.4/01":["しつも","しっもん"],
  "04.4/05":["見りる"], "04.5/02":["こうご"],
  "03.1/01":["なめ","なまい"], "03.2/02":["さいこ"], "03.3/01":["じょうす"],
  "03.4/01":["ばんくみ","ばんぐむ"], "03.5/02":["ほうそぶ","ほうそうぷ"],
  "02.1/02":["かいたん","かだん"], "02.2/01":["けんこう","げんこ"],
  "02.4/01":["ろくいん","ろっおん"], "02.5/01":["おんかくしつ","おんがくしゅつ"],
  "01.2/03":["ほうそ","ほそお"], "01.3/03":["はる","はり"], "01.4/03":["ほうそうしゅつ","ほそうしつ"],
  "20.1/01":["ぶんがさい","ぶんかざい"], "20.2/01":["おもい","おもる"],
  "20.3/01":["かいしょう","かいじょ"], "20.4/01":["そだん","そうたん"]
};
const chineseChoices=new Set("老师 美绪 听者 她自己 明天 今天 昨天 今天晴，明天雨 今天雨，明天晴 今天雨，明天阴 提前 不变或相同 推迟 练习 播出 问早 八点 八点半 九点".split(" "));
const {papers,promptFor}=require("./n5-papers.cjs");
// A kana-to-spelling item can have entirely kanji options, including distractors.
const japaneseOption = (ask, option) => /[ぁ-ヿ]/.test(option) || /はどれですか。$/.test(ask);
const manuscripts=lessons.filter(id=>fs.existsSync(path.join(dir,id+".md")));
assert.deepEqual(manuscripts,rows("README").filter(([title])=>/^\d{2}　/.test(title)).map(([title])=>title.slice(0,2)));
for(const lesson of manuscripts) {
  const blocks=get(lesson).split(new RegExp("^## "+lesson+"\\.\\d","gm")).slice(1);
  assert.equal(blocks.length,6,lesson);
  for(const [index,block] of blocks.slice(0,4).entries()) {
    const key=lesson+"."+(index+1);
    const lines=block.split("\n").filter(r=>/^\| (凛|美绪|老师|学姐|店员|店长|姐姐|医生|播音员)/.test(r)).map(r=>r.split("|")[2].trim());
    assert(lines.length>=6 && lines.length<=8,key);
    const pages=block.split("\n### ").slice(1);
    assert(pages.length,key);
    for(const page of pages) assert(page.match(/^- .+／.+/gm)?.length>=2,key+" 缺对照例句");
    for(const line of lines) checkDraft(key,"课文",line);
    for(const [,line] of pages.join("\n").matchAll(/^- (.+?)／/gm)) checkDraft(key,"精讲",line);
  }
  if(lesson==="01") assert(/学生/.test(blocks[1].split("场记")[1]),"01.2 缺学生的使用语境");
  if(+lesson>=4 && lesson!=="20") {
    const questions=blocks[4].split("### 阅读理解")[1].split("### 阅读精讲")[0];
    for(const line of questions.trim().split(/\n+/)) {
      const [prompt,...options]=line.split(/　[ABCD] /);
      if(+lesson>=7) checkDraft(lesson+".4","阅读题干",promptFor(lesson,prompt.slice(3)).ask);
      assert.equal(options.length,+lesson>=13?4:3,lesson+" 阅读选项");
      for(const opt of options) checkDraft(lesson+".4","阅读选项",opt);
    }
  }
  if(lesson==="20") checkDraft("20.4","阅读理解",blocks[4].split("### 阅读理解")[1].split("### 阅读精讲")[0]);
  for(const [,prompt] of blocks[5].matchAll(/^\| [^|]+ \| [^|]+ \| (.+) \|$/gm))
    if(prompt!=="对方原话") checkDraft(lesson+".4","接话",prompt);
  for(const [,reply] of blocks[5].matchAll(/^\d\. (.+?)／/gm))
    checkDraft(lesson+".4","接话示例",reply);
  assert.equal(blocks[4].split("### 阅读精讲")[0].match(/^\d\. /gm)?.length,3);
  assert.equal(blocks[5].match(/^\d\. /gm)?.length,3);
  assert.equal(blocks[5].match(/^\| [^|]+ \| .+ \| .+ \|$/gm)?.length,4);
  const file=lesson+"-quiz";
  if(!["01","20"].includes(lesson)) {
    const sets=papers(lesson,get(file));
    const last=lesson+".4";
    for(const text of [passage(lesson),sets[4].reading.join(" ")]) {
      checkSize(lesson,0,text.replace(/\s/g,"").length,"阅读字数");
      checkDraft(last,"阅读",text);
    }
    for(const [i,set] of sets.entries()) {
      const key=i===4?last:lesson+"."+(i+1);
      for(const [j,q] of set.questions.entries()) {
        const label=file+" "+(i+1)+"/"+pad(j+1);
        if(+lesson>=4 && q.turns && (i<4 || j===15)) {
          const sentences=q.turns.flatMap(({jp})=>jp.split(/[。！？]/).filter(s=>s.trim()));
          checkSize(lesson,i===4?2:1,sentences.length,label+" 代读句数");
        }
        for(const {jp} of q.turns || []) checkDraft(key,label+" 代读",jp);
        for(const [,jp] of q.ask.matchAll(/「([^」]+)」/g)) checkDraft(key,label,jp);
        const targetChoices=+lesson>=4 && (q.turns || (i===4 && j>=9 && j<=11));
        if(+lesson>=7 && targetChoices) checkDraft(key,label+" 题干",q.ask);
        for(const option of q.options) if(targetChoices || japaneseOption(q.ask,option)) checkDraft(key,label,option,wrongReadings[lesson+"."+(i+1)+"/"+pad(j+1)]);
      }
    }
    continue;
  }
  const [student,teacher]=get(file).split("## 教师页");
  const sets=student.split(/^## \d\d\.\d/gm).slice(1);
  assert.equal(sets.length,lesson==="01"?3:4);
  const keyRows=teacher.split("\n").filter(r=>/^\| \d\d /.test(r));
  assert.equal(keyRows.length,8);
  for(const [i,set] of sets.entries()) {
    const key=lesson+"."+(i+(lesson==="01"?2:1));
    assert(student.includes("## "+key+"　"),key);
    const items=set.split("\n").filter(r=>/^\| \d\d /.test(r)).map(r=>r.split("|").slice(1,-1).map(x=>x.trim()));
    assert.deepEqual(items.map(r=>r[0]),count(8).map(pad));
    for(const [j,row] of items.entries()) {
      assert(row.length===5 && new Set(row.slice(2)).size===3 && row.every(Boolean),file+" "+row[0]);
      const [no,stem,...choices]=row;
      const prompt=lesson==="01" ? [...stem.matchAll(/「([^」]+)」/g)].map(m=>m[1]).join(" ") : stem;
      const jp=choices.filter(x=>lesson!=="01" || !chineseChoices.has(x));
      checkDraft(key,file+" "+no,[prompt,...jp].join(" "),wrongReadings[key+"/"+no]);
      const answer=keyRows[j].split("|")[i+2].trim();
      assert(answer.match(/^[ABC][ 。]/),file+" "+answer);
    }
  }
  checkDraft(lesson+".4","阅读",passage(lesson));
  for(const [,key,line] of teacher.matchAll(/^(?:- |\| )(\d\d\.\d) (.+)$/gm))
    checkDraft(key,file+" 代读",line.replace(/[甲乙凛美绪]/g,""));
  assert.equal(teacher.match(new RegExp("^.*?"+lesson+"\\.\\d.*「","gm"))?.length,sets.length);
}
assert(!/場所|天気/.test(passage("01")));
assert(!get("01").split("## 01.6")[1].includes("じゃありません"));
const finalRows=rows("20-test").filter(r=>/^\d\d$/.test(r[0]));
const exam=finalRows.filter(r=>r.length>3),keyRows=finalRows.filter(r=>r.length===3);
for(const group of [exam,keyRows]) assert.deepEqual(group.map(r=>r[0]),count(20).map(pad));
for(const [i,[no,stem,...opts]] of exam.entries()) {
  assert.equal(opts.length,i>=12 && i<19?3:4,no);
  assert.equal(new Set(opts).size,opts.length,no);
  const answer=keyRows[i][1];
  assert.equal(answer.slice(2),opts["ABCD".indexOf(answer[0])],no);
}
assert.equal(exam[7][1].match(/＿＿|★/g)?.length,4);
assert.deepEqual([...get("20-test").matchAll(/^(1[3-6])　/gm)].map(m=>m[1]),["13","14","15","16"]);
const turns=rows("20-test").filter(r=>/^[甲乙]$/.test(r[0]));
assert(turns.length>=8 && turns.length<=12);
// Only taught lemmas supply variants. Do not make every kana reading a token:
// it would let unrelated words pass as sequences of one-mora fragments.
function checkDraft(key,label,text,local=[]) {
  const tokens=["１","２",...local];
  if(key>="07.2") tokens.push("にじゅういっさい");
  if(label.startsWith("11-quiz 2/07")) tokens.push("ひかり");
  if(label.startsWith("11-quiz 5/14")) tokens.push("さくら");
  if(label==="11-quiz 2/04") tokens.push("え");
  if(key==="12.1" && label==="课文") tokens.push("天気予報");
  if(key==="11.4" && label==="课文") tokens.push("取材");
  if(label.startsWith("11-quiz 5/")) tokens.push("ユキ");
  if(key==="10.1" && label==="课文") tokens.push("メニュー");
  if(key>="10.2") tokens.push("よん");
  if(key>="10.3") tokens.push("さんばい");
  if(key>="10.4") tokens.push("さんびゃく","ろっぴゃく","はっぴゃく","さんぜん","はっせん","えん");
  if(key==="09.4" && label==="课文") tokens.push("アンケート");
  if(label.startsWith("09-quiz 5/")) tokens.push("ユキ","ケン");
  if(/^(08|10|12)-quiz 5\//.test(label)) tokens.push("ケン");
  if(label.startsWith("07-quiz 5/")) tokens.push("ユキ");
  if(key>="06.1") tokens.push("ごがつ","しちがつ","くがつ");
  if(key>="06.2") tokens.push("週");
  if(key>="06.3") tokens.push("分間","じゅうよっか","にじゅうよっか");
  if(key==="06.4" && label==="课文") tokens.push("お知らせ","変更");
  if(key>="04.2") tokens.push("五","六","きます");
  if(key>="04.1" && label==="课文") tokens.push("放課後");
  if(key==="04.3" && label==="课文") tokens.push("予約");
  if(key>="13.1" && ["课文","精讲"].includes(label)) tokens.push("カード");
  if(key==="17.4" && label==="阅读") tokens.push("工事中");
  if(key>="14.4") tokens.push("ありがとうございました");
  if(key==="13.3" && label==="课文") tokens.push("ちは");
  if(key>="02.1") tokens.push("一階","二階","三階");
  if(key==="02.2" && label==="课文") tokens.push("練習用");
  if(key==="02.3" && label==="课文") tokens.push("本番");
  if(key==="02.4") tokens.push("ではありません");
  if(label==="课文" && key>="01.2") tokens.push("どうぞ");
  if(key>="01.3") tokens.push("どうですか");
  if(label==="阅读" && key==="01.4") tokens.push("じゃありません");
  if(key>="03.1") tokens.push("あ");
  if(["03.3","03.4"].includes(key) && label==="课文") tokens.push("担当");
  if(key>="20.1") tokens.push("あ","うん","ううん","だった","そうだね");
  if(key>="20.2") tokens.push("わたしたち");
  if(label.startsWith("整课") || label==="阅读" && key==="03.4") tokens.push("ユキ","ケン");
  for(const [start,group] of Object.entries(fragments)) if(start<=key) tokens.push(...group.split(" "));
  for(const [unit,start] of units) if(start<=key) tokens.push(unit);
  for(const [id,start] of required) if(start<=key) {
    const lemma=lexicon.get(id);
    const kana=id.startsWith("X") ? extras.find(row=>row[0]===id)[3] : words[+id.slice(1)][1];
    if(kana?.length>=3 || ["晴れ","白","下手","声","人","午後","顔","今朝","夜","箱","部屋","下","窓","外","肉","川","飴","塩","空","風","夏","傘","雪","服","押す","切る","音","喉","駅","鳥","海","冬","席","数"].includes(lemma)) tokens.push(kana);
    tokens.push(lemma,...(aliases.get(lemma)?.split(" ") || []));
  }
  for(const [id,lemma] of lexicon) {
    if(required.get(id)<=key || !/^[ぁ-ん]{3,}$/.test(lemma)) continue;
    assert(!text.includes(lemma) || tokens.some(t=>t.includes(lemma) && text.includes(t)),
      key+" "+label+" 未教词 "+lemma);
  }
  // 歌 + いたい (痛い) is a valid tokenization but not the intended verb.
  if(!required.has("W079") || required.get("W079")>key)
    assert(!/歌(?:う|い|わ|え|お|っ)/u.test(text),key+" "+label+" 未教动词 歌う");
  segment(key+" "+label,text.replaceAll("・"," "),tokens);
}
for(const [no,...cells] of exam) checkDraft("20.4","整课 "+no,cells.join(" "),no==="01"?["りゅがくせい","りゅうかくせい","りゅうがくせ"]:[]);
checkDraft("20.4","整课阅读",passage("20-test"));
for(const [,line] of get("20-test").matchAll(/^1[3-5]　(.+)$/gm))
  checkDraft("20.4","整课听力",line.replace(/[甲乙店员]/g,""));
for(const [,line] of turns) checkDraft("20.4","整课听力",line);

const reviews=fs.readdirSync(dir).filter(f=>/^R[1-8]\.md$/.test(f)).sort();
assert.deepEqual(reviews,[...get("README").matchAll(/\]\((R[1-8]\.md)\)/g)].map(m=>m[1]));
for(const file of reviews) {
  const id=file.slice(0,2), lesson=pad(3*Number(id[1])), key=lesson+".4";
  const [paper]=papers(id,get(id));
  const passage=paper.reading.join(" ");
  checkSize(lesson,0,passage.replace(/\s/g,"").length,id+" 阅读字数");
  checkDraft(key,id+" 阅读",passage);
  for(const [i,q] of paper.questions.entries()) {
    const label=id+" "+pad(i+1);
    const readings=id==="R1" && i===11 ? ["いちねん","にくみ","いちくみ","くじ","しちじ","はん"]
      : id==="R2" && i===11 ? ["じゅうよんぷん","よんぷん","じゅうよんにち","じゅうよんふん"]
      : id==="R3" && i===11 ? ["じゅうはっさい","はちさい","はっさい","じゅっさい"] : [];
    if(+lesson>=7 && i>=6 && i<=9) checkDraft(key,label+" 题干",q.ask);
    for(const {jp} of q.turns || []) checkDraft(key,label+" 代读",jp);
    for(const [,jp] of q.ask.matchAll(/「([^」]+)」/g)) checkDraft(key,label,jp);
    for(const option of q.options) if((id!=="R1" && i>=6 && i<=9) || japaneseOption(q.ask,option))
      checkDraft(key,label,option,readings);
  }
}
for(const f of fs.readdirSync(dir).filter(f=>f.endsWith(".md"))){
  for(const [,dest] of load(path.join(dir,f)).matchAll(/\]\((?!https?:)([^)]+)\)/g)){
    const [name,id]=dest.split("#");
    const text=load(path.resolve(dir,name));
    if(id) assert(text.includes('id="'+id+'"'),dest);
  }
}
console.log("24 lesson plans, 96 scenes, 8 review plans,",reviews.length,"authored reviews, 81+27 grammar items,",manuscripts.length,"manuscripts. Vocabulary (core / companion / recognition / grouped / extra / gloss):",totals);
