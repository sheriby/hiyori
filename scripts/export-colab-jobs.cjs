// Export deterministic Colab A100 synthesis job JSONs for Hiyori N4/N3/N2 cloud audio packs.
// Usage: node scripts/export-colab-jobs.cjs [--levels=n4,n3,n2] [--out=.cache/colab-jobs]
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const CourseAudioValidRe =
  /^assets\/voices\/[0-9]{1,3}\/(?:demo|sample|[wdg][0-9]+|[lkpsg][0-9]+-[0-9]+)\.mp3$/;

function parseArgs(argv) {
  let levels = ["n4", "n3", "n2"];
  let outDir = path.join(root, ".cache", "colab-jobs");
  for (const arg of argv) {
    if (arg.startsWith("--levels=")) {
      levels = arg
        .slice(9)
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter((s) => ["n4", "n3", "n2"].includes(s));
    } else if (arg.startsWith("--out=")) {
      outDir = path.resolve(root, arg.slice(6));
    }
  }
  return { levels, outDir };
}

function loadLegacyTables() {
  const ctx = {};
  const files = ["words", "grammar", "n4", "advanced"];
  const code = files
    .map((name) =>
      fs.readFileSync(path.join(root, "data", name + ".js"), "utf8"),
    )
    .join("\n");
  vm.runInNewContext(
    code +
      "\nthis.data = { N4_WORDS, N4_GRAMMAR, N3_WORDS, N3_GRAMMAR, N2_WORDS, N2_GRAMMAR };",
    ctx,
  );
  return ctx.data;
}

function stripRuby(s) {
  return String(s || "")
    .replace(/\{([^|{}]+)\|([^{}]+)\}/g, "$1")
    .replace(/[「」]/g, "")
    .trim();
}

function stripToKana(s) {
  return String(s || "")
    .replace(/\{[^|{}]+\|([^{}]+)\}/g, "$1")
    .replace(/[「」]/g, "")
    .trim();
}

function contentHash8(kind, actor, rawJp, annotated = "", kana = "") {
  return crypto
    .createHash("sha1")
    .update(`${kind}|${actor}|${rawJp.trim()}|${annotated.trim()}|${kana.trim()}`)
    .digest("hex")
    .slice(0, 8);
}

function loadLevelBundle(level) {
  const { buildN4CoursePack } = require("../src/domain/levels/n4/pack.ts");
  const { buildN3CoursePack } = require("../src/domain/levels/n3/pack.ts");
  const { buildN2CoursePack } = require("../src/domain/levels/n2/pack.ts");
  const { N4_LEVEL_GUIDE } = require("../src/domain/levels/n4/grammar/index.ts");
  const { N3_LEVEL_GUIDE } = require("../src/domain/levels/n3/grammar/index.ts");
  const { N2_LEVEL_GUIDE } = require("../src/domain/levels/n2/grammar/index.ts");

  if (level === "n4") {
    return {
      pack: buildN4CoursePack(),
      guide: N4_LEVEL_GUIDE,
      stage: 1,
      wordOffset: 1000,
      grammarOffset: 1000,
      wordsKey: "N4_WORDS",
      grammarKey: "N4_GRAMMAR",
    };
  }
  if (level === "n3") {
    return {
      pack: buildN3CoursePack(),
      guide: N3_LEVEL_GUIDE,
      stage: 2,
      wordOffset: 2000,
      grammarOffset: 2000,
      wordsKey: "N3_WORDS",
      grammarKey: "N3_GRAMMAR",
    };
  }
  return {
    pack: buildN2CoursePack(),
    guide: N2_LEVEL_GUIDE,
    stage: 3,
    wordOffset: 5000,
    grammarOffset: 5000,
    wordsKey: "N2_WORDS",
    grammarKey: "N2_GRAMMAR",
  };
}

function buildJobsForLevel(level, legacy) {
  const meta = require("../data/course-meta.js");
  const { buildLevelAudioMap } = require("../src/domain/levels/shared/levelAudioMap.ts");
  const readerActor = Number(meta.voiceDefaults.reader ?? 2);
  const {
    pack,
    guide,
    stage,
    wordOffset,
    grammarOffset,
    wordsKey,
    grammarKey,
  } = loadLevelBundle(level);

  const byClipKey = new Map();
  function addJob({ actor, clip, kind, rawJp, annotated = "", kana = "" }) {
    const cleanRaw = String(rawJp ?? "").trim();
    if (!cleanRaw) return;
    const clipKey = `assets/voices/${actor}/${clip}.mp3`;
    if (!CourseAudioValidRe.test(clipKey)) {
      throw new Error(`Invalid CourseAudio clipKey: ${clipKey}`);
    }
    if (byClipKey.has(clipKey)) return;
    byClipKey.set(clipKey, {
      level,
      stage,
      actor: String(actor),
      clip,
      clipKey,
      kind,
      raw_jp: cleanRaw,
      annotated: String(annotated || ""),
      kana: String(kana || ""),
      contentHash: contentHash8(kind, actor, cleanRaw, annotated, kana),
    });
  }

  // 1. Stage vocabulary headwords (w1000.., w2000.., w5000..)
  const words = legacy[wordsKey] || [];
  words.forEach((row, i) => {
    const [word, kana] = row;
    addJob({
      actor: readerActor,
      clip: `w${wordOffset + i}`,
      kind: "word",
      rawJp: word,
      kana: kana || word,
    });
  });

  // 2. Stage base grammar example sentences (g1000.., g2000.., g5000..)
  const grammarRows = legacy[grammarKey] || [];
  grammarRows.forEach((row, i) => {
    const annotated = String(row[3] || "");
    if (!annotated) return;
    addJob({
      actor: readerActor,
      clip: `g${grammarOffset + i}`,
      kind: "example",
      rawJp: stripRuby(annotated),
      annotated,
      kana: stripToKana(annotated),
    });
  });

  // 3. Stage grammar guide examples & contrast pairs (g<offset+id>-<j>)
  for (const entry of guide?.entries || []) {
    (entry.examples || []).forEach((ex, j) => {
      const annotated = String(ex?.jp || "");
      if (!annotated) return;
      addJob({
        actor: readerActor,
        clip: `g${grammarOffset + entry.id}-${j}`,
        kind: "example",
        rawJp: stripRuby(annotated),
        annotated,
        kana: stripToKana(annotated),
      });
    });
    (entry.contrast?.pair || []).forEach((line, j) => {
      const annotated = String(line || "");
      if (!annotated) return;
      addJob({
        actor: readerActor,
        clip: `g${grammarOffset + entry.id}-${4 + j}`,
        kind: "example",
        rawJp: stripRuby(annotated),
        annotated,
        kana: stripToKana(annotated),
      });
    });
  }

  // 4. Authored course dialogues, reading passages, speaking turns, rule examples, exam/review listening
  const { clips } = buildLevelAudioMap({
    prefix: pack.prefix || `${level}-`,
    stories: pack.stories || [],
    papers: pack.papers || [],
    reviews: pack.reviews || [],
  });
  for (const c of clips) {
    const annotated = String(c.jp || "");
    addJob({
      actor: c.actor,
      clip: c.key,
      kind: c.kind,
      rawJp: stripRuby(annotated),
      annotated,
      kana: stripToKana(annotated),
    });
  }

  const jobs = [...byClipKey.values()].sort((a, b) =>
    a.clipKey.localeCompare(b.clipKey),
  );
  const byActor = {};
  const byKind = {};
  for (const j of jobs) {
    byActor[j.actor] = (byActor[j.actor] || 0) + 1;
    byKind[j.kind] = (byKind[j.kind] || 0) + 1;
  }
  return {
    schemaVersion: 2,
    level: level.toUpperCase(),
    packId: level,
    stage,
    title: pack.title || level.toUpperCase(),
    clipCount: jobs.length,
    byActor,
    byKind,
    jobs,
  };
}

function main() {
  const { levels, outDir } = parseArgs(process.argv.slice(2));
  const legacy = loadLegacyTables();
  fs.mkdirSync(outDir, { recursive: true });

  const summary = [];
  for (const level of levels) {
    const payload = buildJobsForLevel(level, legacy);
    const outFile = path.join(outDir, `hiyori-${level}-jobs.json`);
    fs.writeFileSync(outFile, JSON.stringify(payload, null, 2) + "\n", "utf8");
    summary.push({
      level: payload.level,
      file: path.relative(root, outFile),
      clipCount: payload.clipCount,
      byKind: payload.byKind,
      byActor: payload.byActor,
    });
  }
  console.log("Exported Colab A100 synthesis jobs:");
  for (const row of summary) {
    console.log(
      `  ${row.level}: ${row.clipCount} clips -> ${row.file} | kinds=${JSON.stringify(row.byKind)} | actors=${JSON.stringify(row.byActor)}`,
    );
  }
}

if (require.main === module) {
  main();
}

module.exports = { buildJobsForLevel, loadLegacyTables, CourseAudioValidRe };
