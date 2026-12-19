"""Rebuild the offline reading index with fugashi and ipadic. Run at the project root."""
import json
import os
import re
import subprocess
import fugashi
from pathlib import Path
try:
    import ipadic
    mecab_args = ipadic.MECAB_ARGS
except ImportError:
    dic_env = os.environ.get("OPEN_JTALK_DIC")
    if dic_env:
        dic_dir = Path(dic_env)
    else:
        try:
            import pyopenjtalk
            raw_dic = pyopenjtalk.OPEN_JTALK_DICT_DIR
            dic_dir = Path(raw_dic.decode() if isinstance(raw_dic, bytes) else raw_dic)
        except ImportError:
            dic_dir = (
                Path(__file__).resolve().parents[2]
                / "sbv2-sabbat/.venv/lib/python3.11/site-packages/pyopenjtalk/open_jtalk_dic_utf_8-1.11"
            )
    mecab_args = f'-d "{dic_dir}" -r /dev/null'

tagger = fugashi.GenericTagger(mecab_args)
stories = json.loads(subprocess.check_output(["node", "-e", """
const fs=require("fs"),vm=require("vm");
const meta=require("./data/course-meta.js");
const files=["words","grammar","context","plan","n5"];
for (const lv of Object.keys(meta.levelSources||{})) {
  const k=lv.toLowerCase();
  if (k!=="n5" && fs.existsSync("data/"+k+"-pack.js")) files.push(k+"-pack");
}
console.log(JSON.stringify(vm.runInNewContext(files.map(x=>fs.readFileSync("data/"+x+".js","utf8")).join("\\n")+"\\n[...STORIES,...(typeof COURSE_PACKS!=='undefined'?Object.values(COURSE_PACKS).filter(p=>p&&p.level!=='N5').flatMap(p=>p.stories||[]):[])]")));
"""]))
# Keep functional endings and high-frequency phrases together.
chunks = """おはようございます ありがとうございます ありがとうございました こんにちは こんばんは お願いします どういたしまして すみません いただきます ごちそうさま よろしく はじめまして さようなら ごめんなさい もしもし ううん うん えっ ねえ あれ ほら えっと ふふっ にゃあ ごうごう うがい いつ そうですね もう一度 いっしょ お兄さん お姉さん お父さん お母さん お祖父さん おばあさん お風呂 みなさん 皆さん わたし 日本語 星川 図書館 映画館 放送室 放送 録音 一番星 一人 二人 三人 一つ 二つ 二十日 二十歳 毎朝 毎日 家族 お酒 お茶 お皿 お祭り 電話 名前 何時 何か 誰か どこか どちら どっち どれ どの どこ ここ そこ あそこ どなた どのくらい という ている でいる ていません てくれる てもいい てもらう てください ないでください てはいけません ではありません なければなりません なくてもいい たことがある だことがある てから た後で 前に ましょうか ましょう ませんか ませんでした ません ました です でした でしょう んだって んだ んです だって じゃん ちゃった じゃった てる でる じゃない てない でない てた でた てみよう ながら たり ぐらい くらい ごろ のに より ずつ ちゃん さん""".split()
chunks += "録って ていました ています でたんだって でいます てみて ていい".split()
chunks += ["録った","録り","録っ","録る","録れ","一日目","一日","一枚目","二枚目","三枚目","お手洗い","晩御飯","どうぞ","あいさつ","お弁当","お金","お菓子","お店","おかあさん"]
# N5 v3 + N4 v2 cast, anime-club vocabulary and frequent counters.
names = set("心羽 柚葉 七瀬 美織 ミル コハネ ユズハ ナナセ ミオリ 星川 星野 木下 ぽてねこ".split())
chunks += list(names)
chunks += "アニメ部 部室 先輩 見学 入部 本屋 映写機 上映会 交換会 原画展 読書会 写生会 美術部 星川高校 文化祭 原画 部誌 印刷所 色見本 色番号 試し刷り 時計台 魔法使い 八時半 新入部員 来賓 館長 東口 西口 南口 北口 案内 舞台 印刷 到着 公民館 広場 施設 音響 主人公 子ども用 案内用 記録用 練習用 本番用 時刻表 男の子 女の子 大学生 四人 六十人 八十人 一歳 八歳 十歳 十二歳 十八歳 一票 四票 六票 八票 十票 三本 六本 八本 十本 何本 一冊 八冊 十冊 三十六冊 何冊 一枚 二十枚 五十枚 三十席 三杯 四杯 六杯 八杯 十杯 何杯 二千円 三千円 八千円 一万円 三百メートル 三日間 二十年 何番 一番 二番 三番 五番 八番".split()
forms={"録って":"録る","録った":"録る","録り":"録る","録っ":"録る","録れ":"録る","わたし":"私","あいさつ":"挨拶","いっしょ":"一緒","みなさん":"皆さん","お店":"店"}
parts={"助動詞":"助动","助詞":"助词","動詞":"动词","名詞":"名词","形容詞":"形容","副詞":"副词","接頭詞":"前缀","連体詞":"连体","接続詞":"连接","感動詞":"感叹","フィラー":"语气","記号":"标点"}
def split(jp):
    text=re.sub(r"{([^|]+)\|[^}]+}",r"\1",jp)
    tokens=list(tagger(text))
    result=[]
    i=0
    while i<len(tokens):
        t=tokens[i]
        s=t.surface
        f=t.feature
        base=(f[6] if f[6]!="*" else s).replace(":","")
        tag=parts.get(f[0],f[0])
        for end in range(min(i+9,len(tokens)),i,-1):
            group="".join(x.surface for x in tokens[i:end])
            if group in chunks and (end>i+1 or group in forms):
                s=group
                base=forms.get(s,s)
                tag="名词" if s in names else ("动词" if s.startswith("録") else "表达")
                i=end-1
                break
        if tag=="动词" and f[5]=="未然ウ接続":
            tag="意向"
        # Spoken stammers (e.g. す、すみません / ちょ、ちょっと) should not be tagged as classical verbs.
        if len(s)<=2 and re.fullmatch(r"[ぁ-ん]+",s) and i+2<len(tokens) and tokens[i+1].surface=="、" and tokens[i+2].surface.startswith(s):
            base=s
            tag="语气"
        # Standalone emphatic glottal stop before punctuation (e.g. すみませんっ！)
        elif s=="っ" and (i+1>=len(tokens) or tokens[i+1].surface in "！。、？…・「」『』"):
            base="っ"
            tag="语气"
        result.append([s,base,tag])
        i+=1
    assert "".join(t[0] for t in result)==text.replace(" ",""),text
    return result
lex={}
def encode(line):
    return [lex.setdefault(tuple(t),len(lex)) for t in split(line)]
rows=[ [encode(line[0]) for line in scene["lines"]] for scene in stories]
# Index the other teaching surfaces with the same morphology as the N5 reader.
# Store token IDs only. Sentence keys are reconstructed from their surfaces.
course = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", r"""
import fs from "node:fs";
import vm from "node:vm";
import { Drills } from "./src/domain/drills.ts";
const meta=JSON.parse(fs.readFileSync("./data/course-meta.js","utf8").match(/levelSources\s*=\s*(\{[^}]*\})/)?.[1]?.replace(/(\w+):/g,'"$1":')||'{}');
const files=["words","grammar","n4","advanced","context","plan","n5","passages"];
for (const lv of Object.keys(meta)) {
  const k=lv.toLowerCase();
  if (k!=="n5" && fs.existsSync("data/"+k+"-pack.js")) files.push(k+"-pack");
}
const code=files.map(x=>fs.readFileSync("data/"+x+".js","utf8")).join("\n");
const rows=vm.runInNewContext(code+`
;(()=>{
 const extraPacks=(typeof COURSE_PACKS!=="undefined"?Object.values(COURSE_PACKS).filter(p=>p&&p.level!=="N5"):[]);
 const allStories=[...STORIES,...extraPacks.flatMap(p=>p.stories||[])];
 const allThemes=[...(typeof N5_THEMES!=="undefined"?N5_THEMES:[]),...extraPacks.flatMap(p=>p.themes||[])];
 const allPapers=[...N5_PAPERS,...N5_REVIEWS,...extraPacks.flatMap(p=>[...(p.papers||[]),...(p.reviews||[])])];
 const out=[...allStories.map(s=>s.title),...N5_SPOKEN.map(a=>a[2]),
   ...PASSAGES.flatMap(rows=>rows.map(a=>a[0])),...PAIRS.flatMap(a=>a?a.slice(1,3):[]),
   ...Drills.frames.map(a=>a[0].replaceAll("|",""))];
 for(const [grammar,lessons,cloze] of [
   [N5_GRAMMAR,N5_LESSONS,N5_CLOZE],
   [N4_GRAMMAR,[],[]],[N3_GRAMMAR,[],[]],[N2_GRAMMAR,[],[]]
 ]){
   for(const g of grammar)out.push(g[0],g[3]);
   for(const l of lessons)out.push(l[1],...l[3].map(a=>a[0]));
   for(const c of cloze)out.push(c[0],...c[1]);
 }
 for(const section of allStories){
   for(const rule of section.rules||[])for(const [jp] of rule.examples)out.push(jp);
   for(const t of section.tasks||[]){
     if(t.options)out.push(...t.options);
     if(t.drillAnswer)out.push(t.drillAnswer);
   }
 }
 for(const theme of allThemes){
   for(const p of theme.pages||[])for(const c of p.clips||[])out.push(c.jp);
   for(const q of theme.quiz||[])out.push(q.ask,...q.options);
 }
 for(const paper of [...allPapers,...allStories.filter(s=>s.rules).map(s=>({questions:s.tasks}))]){
   for(const q of paper.questions||[])out.push(q.ask,...(q.options||[]),...(q.turns||[]).map(t=>t.jp));
   for(const block of paper.blocks||[])out.push(...block.lines);
 }
 return out.filter(t=>typeof t==="string");
})()`, { Drills });
console.log(JSON.stringify(rows));
"""]))
chunks += ["わかんない", "何してんの", "すげえ", "やべえ", "マジで", "おばさん", "コーヒー"]
def surface(s):
    return re.sub(r"{([^|]+)\|[^}]+}",r"\1",s)
seen={surface(line[0]) for scene in stories for line in scene["lines"]}
extra=[]
for line in course + chunks:
    text=surface(line)
    for part in [text,*re.findall(r"[ぁ-ヿ一-鿿々]+",text)]:
        if not part or part in seen or re.search(r"\s",part): continue
        seen.add(part)
        extra.append(encode(part))
with open("data/tokens.js","w") as out:
    out.write("// Generated by scripts/build-tokens.py\nconst TOKEN_INDEX = {tokens:[\n")
    for t in lex:
        out.write(json.dumps(t,ensure_ascii=False)+",\n")
    out.write("],lines:[\n")
    for r in rows:
        out.write(json.dumps(r)+",\n")
    out.write("],extra:[\n")
    for r in extra:
        out.write(json.dumps(r)+",\n")
    out.write("]};\n")
