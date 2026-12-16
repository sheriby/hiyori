// Builds a compact JLPT + frequent-Japanese offline SQLite dictionary for Android APK builds.
// Keeps 100% of JLPT N5-N1 entries, all ranked common words, all usage notes & CN contrasts,
// all Hiyori course vocabulary terms, and all kanji appearing in those entries.
// Full 217k-entry lexicon remains untouched for desktop.
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const { createHash } = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");

const CACHE_VERSION = "core-jlpt-ranked-v1";

function collectCourseTerms(root) {
  const terms = new Set();
  const tryLoad = (rel, extract) => {
    const full = path.join(root, rel);
    if (!fs.existsSync(full)) return;
    try {
      extract(fs.readFileSync(full, "utf8"));
    } catch {}
  };
  // N5 words array: ["word","reading",...]
  tryLoad("data/words.js", (src) => {
    for (const m of src.matchAll(/\["([^"\\]+)","([^"\\]+)"/g)) {
      terms.add(m[1]);
      terms.add(m[2]);
    }
  });
  // N4-N2 spellings from data/levels.js
  tryLoad("data/levels.js", (src) => {
    for (const m of src.matchAll(/"spellings":\[([^\]]+)\]/g)) {
      for (const w of m[1].matchAll(/"([^"\\]+)"/g)) terms.add(w[1]);
    }
  });
  return terms;
}

function buildAndroidLexicon(root) {
  const srcGzPath = path.join(root, "lexicon", "ja-zh.sqlite.gz");
  const srcGz = fs.readFileSync(srcGzPath);
  const srcHash = createHash("sha256").update(srcGz).digest("hex").slice(0, 16);
  const cacheDir = path.join(root, ".cache", "android-lexicon");
  const cachePath = path.join(cacheDir, `${CACHE_VERSION}-${srcHash}.sqlite.gz`);
  if (fs.existsSync(cachePath) && fs.statSync(cachePath).size > 1024 * 1024) {
    const cached = fs.readFileSync(cachePath);
    console.log(
      `[android-lexicon] Using cached core dictionary (${(cached.length / 1024 / 1024).toFixed(2)} MB)`,
    );
    return cached;
  }

  fs.mkdirSync(cacheDir, { recursive: true });
  const tmpFull = path.join(cacheDir, `full-${process.pid}.sqlite`);
  const tmpCore = path.join(cacheDir, `core-${process.pid}.sqlite`);
  try {
    fs.writeFileSync(tmpFull, zlib.gunzipSync(srcGz));
    try { fs.rmSync(tmpCore, { force: true }); } catch {}

    const db = new DatabaseSync(tmpCore);
    db.exec(`ATTACH DATABASE '${tmpFull.replace(/'/g, "''")}' AS full`);
    db.exec(`
      CREATE TABLE words(id integer primary key,word text,kana text,level text,rank integer,senses text,variants text);
      CREATE TABLE terms(term text,id integer,kind integer,primary key(term,id,kind)) without rowid;
      CREATE TABLE notes(id integer primary key,info text);
      CREATE TABLE contrast(cn text primary key,summary text,ids text) without rowid;
      CREATE TABLE kanji(literal text primary key,info text) without rowid;
    `);

    const keepIds = new Set();
    // 1. All JLPT N5-N1 + all ranked frequent words
    for (const r of db.prepare("SELECT id FROM full.words WHERE level IS NOT NULL OR rank < 999999").all()) {
      keepIds.add(r.id);
    }
    // 2. All words with usage notes or contrast groups
    for (const r of db.prepare("SELECT id FROM full.notes").all()) keepIds.add(r.id);
    for (const r of db.prepare("SELECT ids FROM full.contrast").all()) {
      for (const id of JSON.parse(r.ids || "[]")) keepIds.add(id);
    }
    // 3. All Hiyori course vocabulary terms (ensure 100% lookup coverage across N5-N2)
    const courseTerms = collectCourseTerms(root);
    const lookupTerm = db.prepare("SELECT id FROM full.terms WHERE term = ?");
    for (const term of courseTerms) {
      for (const r of lookupTerm.all(term)) keepIds.add(r.id);
    }

    db.exec("CREATE TEMP TABLE keep_ids(id integer primary key)");
    const insId = db.prepare("INSERT OR IGNORE INTO keep_ids(id) VALUES(?)");
    db.exec("BEGIN");
    for (const id of keepIds) insId.run(id);
    db.exec("COMMIT");

    db.exec(`
      INSERT INTO words SELECT w.* FROM full.words w JOIN keep_ids k USING(id);
      INSERT INTO terms SELECT t.* FROM full.terms t JOIN keep_ids k USING(id);
      INSERT INTO notes SELECT * FROM full.notes;
      INSERT INTO contrast SELECT * FROM full.contrast;
    `);

    // 4. Keep all kanji appearing in kept words/variants or course terms
    const keepKanji = new Set();
    const scanKanji = (str) => {
      if (!str) return;
      for (const ch of str) {
        const cp = ch.codePointAt(0);
        if ((cp >= 0x4e00 && cp <= 0x9fff) || (cp >= 0x3400 && cp <= 0x4dbf)) {
          keepKanji.add(ch);
        }
      }
    };
    for (const r of db.prepare("SELECT word, variants FROM words").all()) {
      scanKanji(r.word);
      scanKanji(r.variants);
    }
    for (const t of courseTerms) scanKanji(t);

    db.exec("CREATE TEMP TABLE keep_kanji(literal text primary key)");
    const insK = db.prepare("INSERT OR IGNORE INTO keep_kanji(literal) VALUES(?)");
    db.exec("BEGIN");
    for (const ch of keepKanji) insK.run(ch);
    db.exec("COMMIT");
    db.exec("INSERT INTO kanji SELECT k.* FROM full.kanji k JOIN keep_kanji kk USING(literal)");

    db.exec("DETACH DATABASE full");
    db.exec("VACUUM");

    const wordCount = db.prepare("SELECT COUNT(*) AS c FROM words").get().c;
    const kanjiCount = db.prepare("SELECT COUNT(*) AS c FROM kanji").get().c;
    db.close();

    const gz = zlib.gzipSync(fs.readFileSync(tmpCore), { level: 9 });
    const tmpCache = cachePath + "." + process.pid + ".tmp";
    fs.writeFileSync(tmpCache, gz);
    fs.renameSync(tmpCache, cachePath);
    console.log(
      `[android-lexicon] Built core dictionary: ${wordCount} words, ${kanjiCount} kanji -> ${(gz.length / 1024 / 1024).toFixed(2)} MB`,
    );
    return gz;
  } finally {
    try { fs.rmSync(tmpFull, { force: true }); } catch {}
    try { fs.rmSync(tmpCore, { force: true }); } catch {}
  }
}

module.exports = { buildAndroidLexicon };
