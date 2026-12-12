const fs = require("node:fs"),
  path = require("node:path"),
  zlib = require("node:zlib");
const root = path.resolve(__dirname, "../lexicon");
let db;
function open() {
  if (db) return db;
  const gz = path.join(root, "ja-zh.sqlite.gz");
  const filename = path.join(
    root,
    "cache-" + fs.statSync(gz).mtimeMs + ".sqlite",
  );
  if (!fs.existsSync(filename)) {
    const temp = filename + "." + process.pid;
    fs.writeFileSync(temp, zlib.gunzipSync(fs.readFileSync(gz)));
    fs.renameSync(temp, filename);
  }
  db = new (require("node:sqlite").DatabaseSync)(filename, { readOnly: true });
  return db;
}
// Prefer the grammatical reading for standalone kana. Keep homophones selectable.
const priority = new Map(
  Object.entries({
    は: 2028920,
    が: 2028930,
    へ: 2029000,
    を: 2029010,
    に: 2028990,
    で: 2028980,
    の: 1469800,
    も: 2028940,
    と: 1008490,
    か: 2028970,
    ね: 2029080,
    よ: 2029090,
    から: 1002980,
    まで: 1525680,
    た: 2654250,
    て: 2654270,
    です: 1628500,
    だ: 2089020,
    ます: 2210290,
    いる: 1577980,
  }),
);
const teaching = {
  2028920: [
    "は",
    "わ",
    "读 wa，提出话题或作对比。「私は学生です」中，「私」是接下来要谈的人。",
  ],
  2029000: ["へ", "え", "读 e，表示移动的方向。「学校へ行く」是去学校。"],
  2029010: ["を", "お", "读 o，标出动作对象。「本を読む」是读书。"],
  1469800: [
    "の",
    "の",
    "连接名词，常相当于「的」。「私の本」是我的书，「日本語の本」是日语书。",
  ],
  2210290: [
    "ます",
    "ます",
    "接在动词后，表示礼貌。「食べる」变成「食べます」。",
  ],
  2029090: [
    "よ",
    "よ",
    "句末的「よ」常用来告诉对方新信息，或提醒对方。「もう時間ですよ」是提醒对方已经到时间了。",
  ],
  1259290: [
    "見る",
    "みる",
    "日常泛指「看」用見る。强调欣赏电影、动漫或演出时也写作観る。医生给患者看病用診る。",
  ],
};
function adapt(row) {
  if (!row) return row;
  const note = teaching[row.id];
  if (note) {
    const [word, kana, tip] = note;
    row.word = word;
    row.kana = kana;
    row.tip = tip;
    if (row.id === 2029090)
      row.senses.unshift(["句末表示告知或提醒", "终助词"]);
  }
  if (row.id === 1050590) row.variants.push("コピーする");
  if (row.id === 1013050) row.variants.push("ゆっくりと");
  return row;
}
function detail(id) {
  const row = open().prepare("select * from words where id=?").get(id);
  if (!row) return null;
  for (const k of ["senses", "variants"]) row[k] = JSON.parse(row[k]);
  adapt(row);
  row.notes = JSON.parse(
    db.prepare("select info from notes where id=?").get(id)?.info || "null",
  );
  row.kanji = [...new Set(row.word)].flatMap((c) => {
    const info = db
      .prepare("select info from kanji where literal=?")
      .get(c)?.info;
    return info ? [[c, ...JSON.parse(info)]] : [];
  });
  return row;
}
function voice(id) {
  const row = open().prepare("select word,kana from words where id=?").get(id);
  if (teaching[id]) return [teaching[id][1], teaching[id][1]];
  return row && [row.word, row.kana];
}
module.exports = { open, detail, voice, priority, adapt };
