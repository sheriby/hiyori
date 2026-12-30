// Verify Android compact offline SQLite dictionary retains 100% of course words
// (N5-N2 + ADDITIONS) present in the full lexicon plus all priority/teaching grammar entries.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const zlib = require("node:zlib");
const { DatabaseSync } = require("node:sqlite");
const { buildAndroidLexicon } = require("../scripts/android-lexicon.cjs");
const { plan } = require("../scripts/search.cjs");
const { statements, runAsync } = require("../scripts/lookup.cjs");

const root = path.resolve(__dirname, "..");

// 1. Guard: CACHE_VERSION must be upgraded past broken v1 (which missed spaced words.js entries & た/て/ます).
const builderSrc = fs.readFileSync(
  path.join(root, "scripts/android-lexicon.cjs"),
  "utf8",
);
assert.doesNotMatch(
  builderSrc,
  /CACHE_VERSION\s*=\s*["']core-jlpt-ranked-v1["']/,
  "scripts/android-lexicon.cjs must bump CACHE_VERSION past broken v1",
);

// 2. Build (or load v2 cached) compact Android lexicon and inspect both full & pruned SQLite DBs in tmpdir.
const coreGz = buildAndroidLexicon(root);
assert.ok(
  Buffer.isBuffer(coreGz) && coreGz.length > 2 * 1024 * 1024 && coreGz.length < 14 * 1024 * 1024,
  `Unexpected Android core dictionary size: ${(coreGz?.length / 1024 / 1024).toFixed(2)} MB`,
);

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "hiyori-android-lex-"));
const fullDbPath = path.join(tmpDir, "full.sqlite");
const coreDbPath = path.join(tmpDir, "core.sqlite");

(async () => {
  try {
    fs.writeFileSync(
      fullDbPath,
      zlib.gunzipSync(fs.readFileSync(path.join(root, "lexicon/ja-zh.sqlite.gz"))),
    );
    fs.writeFileSync(coreDbPath, zlib.gunzipSync(coreGz));

    const fullDb = new DatabaseSync(fullDbPath, { readOnly: true });
    const coreDb = new DatabaseSync(coreDbPath, { readOnly: true });
    try {
      // 3. All priority + teaching grammar/auxiliary entries (especially た / て / ます) MUST be retained.
      const requiredCoreIds = [
        [2654250, "た"],
        [2654270, "て"],
        [2210290, "ます"],
        [2028920, "は"],
        [2028930, "が"],
        [2029000, "へ"],
        [2029010, "を"],
        [2028990, "に"],
        [2028980, "で"],
        [1469800, "の"],
        [2028940, "も"],
        [1008490, "と"],
        [2028970, "か"],
        [2029080, "ね"],
        [2029090, "よ"],
        [1002980, "から"],
        [1525680, "まで"],
        [1628500, "です"],
        [2089020, "だ"],
        [1577980, "いる"],
        [1259290, "見る"],
      ];
      const hasCoreWordId = coreDb.prepare("SELECT 1 FROM words WHERE id = ? LIMIT 1");
      const missingPriority = [];
      for (const [id, label] of requiredCoreIds) {
        if (!hasCoreWordId.get(id)) missingPriority.push(`${label}(${id})`);
      }
      assert.equal(
        missingPriority.length,
        0,
        `Android core lexicon dropped required priority/teaching entries: ${missingPriority.join(", ")}`,
      );

      // 4. 100% of N5-N2 + ADDITIONS course words present in full lexicon MUST survive into Android core lexicon.
      const ctx = {};
      const code = ["words", "n4", "advanced", "context"]
        .map((f) => fs.readFileSync(path.join(root, "data", f + ".js"), "utf8"))
        .join("\n");
      vm.runInNewContext(
        code + "\nthis.N5=N5_WORDS;this.N4=N4_WORDS;this.N3=N3_WORDS;this.N2=N2_WORDS;this.ADD=ADDITIONS;",
        ctx,
      );

      const hasFullTerm = fullDb.prepare("SELECT 1 FROM terms WHERE term = ? LIMIT 1");
      const hasCoreTerm = coreDb.prepare("SELECT 1 FROM terms WHERE term = ? LIMIT 1");

      const dropped = [];
      let checkedPresent = 0;
      const checkTerm = (level, term) => {
        if (!term) return;
        if (!hasFullTerm.get(term)) return; // Not in upstream JMdict full lexicon
        checkedPresent++;
        if (!hasCoreTerm.get(term)) dropped.push(`${level}:${term}`);
      };

      for (const [lvl, rows] of [
        ["N5", ctx.N5],
        ["N4", ctx.N4],
        ["N3", ctx.N3],
        ["N2", ctx.N2],
      ]) {
        for (const [word, reading] of rows) {
          checkTerm(lvl, word);
          checkTerm(lvl, reading);
        }
      }
      for (const [level, word, reading] of ctx.ADD) {
        if (level < 0) continue;
        checkTerm("ADD", word);
        checkTerm("ADD", reading);
      }

      assert.equal(
        dropped.length,
        0,
        `Android core lexicon dropped ${dropped.length} course terms present in full lexicon: ${dropped.slice(0, 20).join(", ")}`,
      );

      // 5. Wave 14 permanent desktop (217k) <-> Android compact (39k) core query #1 parity gate.
      const runQueryOn = async (dbHandle, q) => {
        const read = async (batch) =>
          batch.map(([key, ...args]) =>
            dbHandle.prepare(statements[key]).all(...args.map(String)),
          );
        return runAsync(
          plan(new URL("https://localhost/?q=" + encodeURIComponent(q))),
          read,
        );
      };

      const parityQueries = [
        "nomaserareta",
        "のませられた",
        "yomaserareta",
        "saserareta",
        "shitewaikenai",
        "shitewaikemasen",
        "tabetewaikenai",
        "nondewaikenai",
        "ikanakutewaikenai",
        "tabenakutewaikemasen",
        "mattemasu",
        "まってます",
        "ohayo",
        "arigato",
        "honto",
        "冷ませる",
        "食べましたら",
        "食べざるを得ない",
        "話させられた",
        "おしまい",
        "食",
        "学",
        "新",
        "電",
        "吃",
        "看",
        "喝",
        "猫",
        "図書館",
        "食べる",
        "見る",
        "天気",
      ];
      assert.ok(parityQueries.length >= 25, "Expected >= 25 core desktop/Android parity queries");
      const parityMismatches = [];
      for (const q of parityQueries) {
        const fullTop = (await runQueryOn(fullDb, q)).items[0];
        const coreTop = (await runQueryOn(coreDb, q)).items[0];
        if (!fullTop || !coreTop || fullTop.word !== coreTop.word || fullTop.id !== coreTop.id) {
          parityMismatches.push(
            `${q}: full=${fullTop ? `${fullTop.word}(${fullTop.id})` : "NONE"} vs core=${coreTop ? `${coreTop.word}(${coreTop.id})` : "NONE"}`,
          );
        }
      }
      assert.equal(
        parityMismatches.length,
        0,
        `Desktop vs Android lexicon #1 parity failed (${parityMismatches.length}/${parityQueries.length}):\n${parityMismatches.join("\n")}`,
      );

      // Single-kanji "飲": archaic JMdict 飲(2799140) is intentionally pruned from compact Android DB,
      // while learner compound/verb top hits (飲み物 1600430, 飲む 1169870) MUST stay aligned in top 3 on both DBs.
      const inFullTop3 = (await runQueryOn(fullDb, "飲")).items.slice(0, 3).map((x) => `${x.word}(${x.id})`);
      const inCoreTop3 = (await runQueryOn(coreDb, "飲")).items.slice(0, 3).map((x) => `${x.word}(${x.id})`);
      for (const target of ["飲み物(1600430)", "飲む(1169870)"]) {
        assert.ok(inFullTop3.includes(target), `Full DB search("飲") top 3 missing ${target}: ${inFullTop3.join(", ")}`);
        assert.ok(inCoreTop3.includes(target), `Android core DB search("飲") top 3 missing ${target}: ${inCoreTop3.join(", ")}`);
      }

      const coreWordCount = coreDb.prepare("SELECT COUNT(*) AS c FROM words").get().c;
      const coreKanjiCount = coreDb.prepare("SELECT COUNT(*) AS c FROM kanji").get().c;
      console.log(
        `Android core lexicon OK: ${coreWordCount} words, ${coreKanjiCount} kanji, ${checkedPresent} course terms + ${requiredCoreIds.length} priority/teaching IDs retained, ${parityQueries.length}/${parityQueries.length} desktop<->Android #1 query parity (+ 飲 top-3 alignment) OK`,
      );
    } finally {
      fullDb.close();
      coreDb.close();
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
