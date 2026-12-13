// Read stems from the course lexicon, with context-specific readings for the manuscript.
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const load=file=>fs.readFileSync(path.join(__dirname,"..",file),"utf8");
const words=vm.runInNewContext(load("data/words.js")+";N5_WORDS");
const forms=new Map();
for(const [jp,kana] of [...words,...load("docs/n5/v2/extra.md").split("\n").filter(r=>r.startsWith("| X")).map(r=>r.split(" | ").slice(2,4))]){
  const m=jp.match(/^([一-龯々]+)([ぁ-ん]*)$/u);
  if(m && kana.endsWith(m[2])) forms.set(m[1],kana.slice(0,kana.length-m[2].length));
}
for(const pair of `
一番:いちばん 日記:にっき 礼:れい １年:いちねん １組:いちくみ ２組:にくみ 山崎:やまさき 山田:やまだ 田中:たなか
一階:いっかい 二階:にかい 三階:さんがい 何階:なんがい
何時:なんじ 何色:なにいろ 何分:なんぷん 何人:なんにん 何回:なんかい 何本:なんぼん 何票:なんびょう 何:なに
一時:いちじ 二時:にじ 三時:さんじ 四時:よじ 五時:ごじ 六時:ろくじ 七時:しちじ 八時:はちじ 九時:くじ 十時:じゅうじ 十一時:じゅういちじ 十二時:じゅうにじ 半:はん
一分:いっぷん 二分:にふん 三分:さんぷん 四分:よんぷん 五分:ごふん 六分:ろっぷん 七分:ななふん 八分:はっぷん 九分:きゅうふん 十分:じゅっぷん 十五分:じゅうごふん 二十分:にじゅっぷん 二十三分:にじゅうさんぷん 二十五分:にじゅうごふん 二十七分:にじゅうななふん 三十五分:さんじゅうごふん 四十分:よんじゅっぷん 五十分:ごじゅっぷん
予約表:よやくひょう 飯:はん 弁当:べんとう 間:あいだ 合:あ 約束:やくそく 五月:ごがつ 六月:ろくがつ 月:つき 週:しゅう 週間:しゅうかん 二週間:にしゅうかん
一回:いっかい 二回:にかい 三回:さんかい 一度:いちど 願:ねが 十六日:じゅうろくにち 二十三日:にじゅうさんにち 十五日:じゅうごにち 一日:いちにち 日:ひ
三人:さんにん 五人:ごにん 十九歳:じゅうきゅうさい 二十八人:にじゅうはちにん 三十二人:さんじゅうににん 三十五人:さんじゅうごにん
五票:ごひょう 三票:さんびょう 二票:にひょう 茶:ちゃ 二杯:にはい 一杯:いっぱい 会計:かいけい 円:えん 金:かね 釣:つ 屋:や 菓子:かし 土産:みやげ
百円:ひゃくえん 二百円:にひゃくえん 三百円:さんびゃくえん 四百円:よんひゃくえん 五百円:ごひゃくえん 六百円:ろっぴゃくえん 七百円:ななひゃくえん 八百円:はっぴゃくえん 九百円:きゅうひゃくえん 千円:せんえん
貸出:かしだし 十二番:じゅうにばん 二十一番:にじゅういちばん 停:てい 換:か 計画:けいかく 客:きゃく 選:えら
一本:いっぽん 二本:にほん 三本:さんぼん 一袋:ひとふくろ 二袋:ふたふくろ 前日:ぜんじつ
話:はなし 来:き 分:わ 後:あと 遅:おそ 閉:し 開:あ 入:はい 着:き 降:ふ 少:すこ 止:と 一:ひと 二:ふた 三:みっ 行:い 辛:から 足:た 方:かた
`.trim().split(/\s+/)) forms.set(...pair.split(":"));
const variants={
  曲:[[/^が[るりっら]/,"ま"]],何:[[/^(です|だ|の)/,"なん"]],来:[[/^る/,"く"],[/^な/,"こ"]],
  着:[[/^[いきくか]/,"つ"]],話:[[/^[すしさせそ]/,"はな"]],
  後:[[/^ろ/,"うし"]],降:[[/^り/,"お"]],入:[[/^れ/,"い"]],
  遅:[[/^れ/,"おく"]],少:[[/^な/,"すく"]],出:[[/^[さしすせそ]/,"だ"]],
  足:[[/^(が|は|を)/,"あし"]],上:[[/^げ/,"あ"]],下:[[/^さ/,"くだ"]],
  楽:[[/^し/,"たの"]],嫌:[[/^い/,"きら"]],鳴:[[/^い|^き|^く/,"な"]]
};
const keys=[...forms.keys()].sort((a,b)=>b.length-a.length);
const matcher=new RegExp(keys.join("|"),"gu");
function annotate(text){
  return text.replace(matcher,(word,pos)=>{
    const tail=text.slice(pos+word.length);
    let kana=variants[word]?.find(([regex])=>regex.test(tail))?.[1]||forms.get(word);
    if(word==="間" && tail.startsWith("に合")) kana="ま";
    if(text[pos-1]==="お" && tail.startsWith("さん")) kana=({父:"とう",母:"かあ",兄:"にい",姉:"ねえ"})[word]||kana;
    if(word==="後" && /(?:分|週間)$/.test(text.slice(0,pos))) kana="ご";
    if(word==="間" && /分$/.test(text.slice(0,pos))) kana="かん";
    return "{"+word+"|"+kana+"}";
  });
}
module.exports={annotate};
