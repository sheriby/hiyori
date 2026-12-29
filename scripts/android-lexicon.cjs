// Builds a compact JLPT + frequent-Japanese offline SQLite dictionary for Android APK builds.
// Keeps 100% of JLPT N5-N1 entries, all ranked common words, all usage notes & CN contrasts,
// all Hiyori course vocabulary terms (N5-N2 + ADDITIONS + overrides), all lexicon priority &
// teaching IDs, and all kanji appearing in those entries.
// Full 217k-entry lexicon remains untouched for desktop.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const zlib = require("node:zlib");
const { createHash } = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");

const CACHE_VERSION = "core-jlpt-ranked-v2";

function toHiragana(str) {
  return String(str || "")
    .normalize("NFKC")
    .trim()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 96));
}

function addTerm(terms, raw) {
  if (typeof raw !== "string") return;
  const s = raw.normalize("NFKC").trim();
  if (!s) return;
  terms.add(s);
  const hira = toHiragana(s);
  if (hira) terms.add(hira);
}

function collectCourseTerms(root) {
  const terms = new Set();
  const tryLoad = (rel, extract) => {
    const full = path.join(root, rel);
    if (!fs.existsSync(full)) return;
    try {
      extract(fs.readFileSync(full, "utf8"));
    } catch {}
  };
  // 1. N5 words array: ["word", "reading", ...] (tolerates arbitrary whitespace)
  tryLoad("data/words.js", (src) => {
    for (const m of src.matchAll(/\["([^"\\]+)"\s*,\s*"([^"\\]+)"/g)) {
      addTerm(terms, m[1]);
      addTerm(terms, m[2]);
    }
  });
  // 2. N4-N2 spellings and word tuples from data/levels.js
  tryLoad("data/levels.js", (src) => {
    for (const m of src.matchAll(/"spellings"\s*:\s*\[([^\]]+)\]/g)) {
      for (const w of m[1].matchAll(/"([^"\\]+)"/g)) addTerm(terms, w[1]);
    }
    for (const m of src.matchAll(/\["([^"\\]+)"\s*,\s*"([^"\\]+)"/g)) {
      addTerm(terms, m[1]);
      addTerm(terms, m[2]);
    }
  });
  // 3. ADDITIONS extra vocabulary from data/context.js
  tryLoad("data/context.js", (src) => {
    const out = vm.runInNewContext(
      src + "\n(typeof ADDITIONS !== 'undefined' ? ADDITIONS : [])",
    );
    for (const row of out || []) {
      if (Array.isArray(row)) {
        addTerm(terms, row[1]);
        addTerm(terms, row[2]);
      }
    }
  });
  // 4. N5 word overrides from data/course-meta.js
  tryLoad("data/course-meta.js", () => {
    const meta = require(path.join(root, "data/course-meta.js"));
    for (const row of Object.values(meta?.n5WordOverrides || {})) {
      if (Array.isArray(row)) {
        addTerm(terms, row[0]);
        addTerm(terms, row[1]);
      }
    }
  });
  // 5. N5 compiled extra words (ADDITIONS.push) & word overrides from data/n5.js
  tryLoad("data/n5.js", (src) => {
    for (const m of src.matchAll(
      /N5_WORDS(?:\[\d+\]\s*=\s*|\.push\()\s*\[([^\]]+)\]/g,
    )) {
      const items = [...m[1].matchAll(/"([^"\\]+)"/g)].map((x) => x[1]);
      if (items[0]) addTerm(terms, items[0]);
      if (items[1]) addTerm(terms, items[1]);
    }
    for (const m of src.matchAll(
      /ADDITIONS\.push\(\.\.\.(\[[\s\S]*?\])\s*\)/g,
    )) {
      try {
        const rows = JSON.parse(m[1]);
        for (const row of rows) {
          if (Array.isArray(row)) {
            addTerm(terms, row[1]);
            addTerm(terms, row[2]);
          }
        }
      } catch {
        for (const t of m[1].matchAll(/\[\s*\d+\s*,\s*"([^"\\]+)"\s*,\s*"([^"\\]+)"/g)) {
          addTerm(terms, t[1]);
          addTerm(terms, t[2]);
        }
      }
    }
    for (const m of src.matchAll(/"jp"\s*:\s*"([^"\\]+)"\s*,\s*"kana"\s*:\s*"([^"\\]+)"/g)) {
      addTerm(terms, m[1]);
      addTerm(terms, m[2]);
    }
  });
  return terms;
}

function collectPriorityIds(root) {
  const ids = new Set();
  const lexPath = path.join(root, "scripts", "lexicon.cjs");
  if (!fs.existsSync(lexPath)) return ids;
  try {
    const { priority } = require(lexPath);
    if (priority && typeof priority.values === "function") {
      for (const id of priority.values()) {
        if (Number.isInteger(id)) ids.add(id);
      }
    }
  } catch {}
  try {
    const src = fs.readFileSync(lexPath, "utf8");
    const teachingBlock = src.match(/const\s+teaching\s*=\s*\{([\s\S]*?)\n\};/);
    if (teachingBlock) {
      for (const m of teachingBlock[1].matchAll(/^\s*(\d+)\s*:/gm)) {
        ids.add(Number(m[1]));
      }
    }
  } catch {}
  return ids;
}

function computeSourceHash(root, srcGz) {
  const hash = createHash("sha256");
  hash.update(srcGz);
  for (const rel of [
    "data/words.js",
    "data/levels.js",
    "data/context.js",
    "data/n5.js",
    "data/course-meta.js",
    "scripts/lexicon.cjs",
    "scripts/android-lexicon.cjs",
  ]) {
    const full = path.join(root, rel);
    if (fs.existsSync(full)) {
      hash.update("\0" + rel + "\0");
      hash.update(fs.readFileSync(full));
    }
  }
  return hash.digest("hex").slice(0, 16);
}

function buildAndroidLexicon(root) {
  const srcGzPath = path.join(root, "lexicon", "ja-zh.sqlite.gz");
  const srcGz = fs.readFileSync(srcGzPath);
  const srcHash = computeSourceHash(root, srcGz);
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
    // 2. All words with usage notes, contrast groups, or priority/teaching overrides
    for (const r of db.prepare("SELECT id FROM full.notes").all()) keepIds.add(r.id);
    for (const r of db.prepare("SELECT ids FROM full.contrast").all()) {
      for (const id of JSON.parse(r.ids || "[]")) keepIds.add(id);
    }
    for (const id of collectPriorityIds(root)) keepIds.add(id);
    // 3. All Hiyori course vocabulary terms (ensure 100% lookup coverage across N5-N2 + ADDITIONS)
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

module.exports = {
  buildAndroidLexicon,
  collectCourseTerms,
  collectPriorityIds,
  CACHE_VERSION,
};
