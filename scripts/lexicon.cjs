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
function detail(id) {
  const row = open().prepare("select * from words where id=?").get(id);
  if (!row) return null;
  for (const k of ["senses", "variants"]) row[k] = JSON.parse(row[k]);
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
  return row && [row.word, row.kana];
}
module.exports = { open, detail, voice };
