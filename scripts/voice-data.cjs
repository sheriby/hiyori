// Both the player and the synthesizer use the stable clip IDs in the course files.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
function load(files, expression) {
  const code = files
    .map((name) =>
      fs.readFileSync(path.join(__dirname, "../data", name + ".js"), "utf8"),
    )
    .join("\n");
  return vm.runInNewContext(code + "\n" + expression);
}
const styles = new Map(
  load(["voices"], "VOICE_STYLES").map((v) => [String(v.id), v.pack]),
);
styles.set("0", 0);
styles.set("14", 1);
styles.set("11", 4);
styles.set("13", 15);
styles.set("20", 15);
styles.set("46", 15);
let clips;
const revised = new Set();
// Japanese textbook questions often use 。. Only mark direct questions
// for Open JTalk, leaving quotations, exclamations and そうか。 alone.
function speechText(text) {
  return text.replace(
    /(です|ます|ません|ました|でした|でしょう|ましょう|帰ろう|待とう|変えよう|撮ろう|試そう)か(?:。|$)/gu,
    "$1か？",
  );
}
function cacheClip(clip) {
  if (/^x\d{7}$/.test(clip)) return clip + "_level1";
  if (!/^[wsgpld]/.test(clip)) return clip;
  clips ??= courseClips();
  if (clip.startsWith("w") && clips.get(clip)?.[1].length <= 4)
    return clip + "_level1";
  return revised.has(clip) ? clip + "_rise1" : clip;
}
const forceKanaRe = /[０-９0-9一二三四五六七八九十百千万日月時分人本枚冊杯歳席票番円階]|^(?:何|行|空|開|降|熱|辛|弾|着|方|暇|角|描|働|出)$|心羽|柚葉|美織|七瀬|明日|今朝|昨日|星野|木下|山本|木村|鈴木|森|人気|大勢|上手|下手|風呂|東口|西口|南口|北口|案内|図書委員長|売り場|落とし物/;

function annotatedPair(jp) {
  const mixed = jp
    .replace(/\{([^|{}]+)\|([^{}]+)\}/g, (_, word, kana) =>
      forceKanaRe.test(word) ? kana : word,
    )
    .replace(/[「」]/g, "");
  const kana = jp.replace(/\{[^|{}]+\|([^{}]+)\}/g, "$1").replace(/[「」]/g, "");
  const spoken = speechText(mixed);
  const spokenKana = speechText(kana);
  return { pair: [spoken, spokenKana], revised: spoken !== mixed };
}

function courseClips() {
  const course = load(
    [
      "words",
      "grammar",
      "lessons",
      "n4",
      "advanced",
      "context",
    ],
    "({N5_WORDS,N5_GRAMMAR,N4_WORDS,N4_GRAMMAR,N3_WORDS,N3_GRAMMAR,N2_WORDS,N2_GRAMMAR,KANA_GROUPS,ADDITIONS,N5_DAILY})",
  );
  const result = new Map();
  function sentence(key, jp) {
    const raw = jp.replace(/\{([^|{}]+)\|[^{}]+\}/g, "$1").replace(/[「」]/g, "");
    const kana = jp.replace(/\{[^|{}]+\|([^{}]+)\}/g, "$1").replace(/[「」]/g, "");
    const spoken = speechText(raw);
    const spokenKana = speechText(kana);
    if (spoken !== raw) revised.add(key);
    result.set(key, [spoken, spokenKana]);
  }
  function annotatedSentence(key, jp) {
    const { pair, revised: isRev } = annotatedPair(jp);
    if (isRev) revised.add(key);
    result.set(key, pair);
  }
  annotatedSentence("demo", "こんにちは！{今日|きょう}は{一緒|いっしょ}に、{図書館|としょかん}で{勉強|べんきょう}しませんか？");
  const meta = require("../data/course-meta.js");
  const { n5WordOverrides } = meta;
  for (const [level, offset] of Object.entries({
    N5: 0,
    N4: 1000,
    N3: 2000,
    N2: 5000,
  })) {
    course[level + "_WORDS"].forEach(([word, kana], i) => {
      const ov = level === "N5" && n5WordOverrides[i];
      result.set("w" + (offset + i), ov ? [ov[0], ov[1]] : [word, kana]);
    });
    course[level + "_GRAMMAR"].forEach((row, i) =>
      sentence("g" + (offset + i), row[3]),
    );
  }
  course.ADDITIONS.forEach(([level, word, kana], i) => {
    if (level >= 0) result.set("w" + (8000 + i), [word, kana]);
  });
  course.KANA_GROUPS.forEach(([, hs], i) =>
    (i === 2 ? hs.split(" ") : [...hs.replaceAll(" ", "")]).forEach((h, j) =>
      sentence("k" + i + "-" + j, h),
    ),
  );
  // Only N4–N2 legacy passages use p-files. Authored level packs use hash-keyed s-clips.
  const passages=vm.runInNewContext("const STORIES=[];"+fs.readFileSync(
    path.join(__dirname,"../data/passages.js"),"utf8")+"\nPASSAGES");
  passages.forEach((rows, i) =>
    rows.forEach(([jp], j) => sentence("p" + (72+i) + "-" + j, jp)),
  );
  const { compileLevel, loadManifest } = require("./course-compiler.cjs");
  const { createAnnotator } = require("./ruby-annotator.cjs");
  const { recordingsForLevel } = require("./level-recordings.cjs");
  const sources = meta.levelSources || { N5: "docs/n5/v4" };
  for (const [lvl, relDir] of Object.entries(sources)) {
    const absDir = path.resolve(__dirname, "..", relDir);
    const manifest = loadManifest(absDir);
    if (!manifest) continue;
    const pkg = compileLevel({ dir: absDir, manifest });
    const { annotate } = createAnnotator({
      level: manifest.level,
      extraWords: pkg.extra,
      overrides: manifest.rubyOverrides || {},
    });
    const recs = recordingsForLevel(pkg, { prefix: manifest.prefix || "", annotate });
    for (const [key, jp] of recs.clips) annotatedSentence(key, jp);
    if (manifest.stage === 0) {
      // Map N5 extra words by their stable X-ID slot to match scripts/level-runtime.cjs and app.js.
      pkg.extra.forEach(({ id, jp, kana }) =>
        result.set("w" + (8000 + course.ADDITIONS.length + Number(id.slice(1)) - 1), [jp, kana]),
      );
    } else {
      const extraBase = 10000 + manifest.stage * 1000;
      pkg.extra.forEach(({ id, jp, kana }) =>
        result.set("w" + (extraBase + Number(id.slice(1)) - 1), [jp, kana]),
      );
    }
  }
  course.N5_DAILY.forEach(([jp], i) => sentence("d" + i, jp));
  for (let ch = 1; ch <= 7; ch++) {
    const mod = require(`../src/domain/levels/n5/grammar/ch${ch}.ts`);
    const entries = mod[`CH${ch}_ENTRIES`] || [];
    for (const entry of entries) {
      entry.examples.forEach((ex, j) => {
        annotatedSentence(`g${entry.id}-${j}`, ex.jp);
      });
      if (entry.contrast?.pair?.length) {
        entry.contrast.pair.forEach((line, j) => {
          annotatedSentence(`g${entry.id}-${4 + j}`, line);
        });
      }
    }
  }
  return result;
}
function resetCache() {
  clips = undefined;
  revised.clear();
}

// Compute exact incremental recording delta for a level directory against its manifest
// (used in Wave 3B W3B-02 to target only changed clips such as 思い出しました and rewritten Q04).
function diffLevelRecordings(
  relDir = "docs/n5/v4",
  manifestRel = "assets/n5-audio.json",
) {
  const root = path.resolve(__dirname, "..");
  const absDir = path.isAbsolute(relDir) ? relDir : path.join(root, relDir);
  const manifestAbs = path.isAbsolute(manifestRel)
    ? manifestRel
    : path.join(root, manifestRel);
  const meta = require("../data/course-meta.js");
  const { compileLevel, loadManifest } = require("./course-compiler.cjs");
  const { createAnnotator } = require("./ruby-annotator.cjs");
  const { recordingsForLevel } = require("./level-recordings.cjs");
  const manifest = loadManifest(absDir);
  if (!manifest) throw new Error(`Missing manifest.json in ${absDir}`);
  const pkg = compileLevel({ dir: absDir, manifest });
  const { annotate } = createAnnotator({
    level: manifest.level,
    extraWords: pkg.extra,
    overrides: manifest.rubyOverrides || {},
  });
  const { map, clips: clipTexts } = recordingsForLevel(pkg, {
    prefix: manifest.prefix || "",
    annotate,
  });
  const existingManifest = fs.existsSync(manifestAbs)
    ? new Set(JSON.parse(fs.readFileSync(manifestAbs, "utf8")))
    : new Set();

  const expectedHashPaths = new Set();
  const missing = [];
  const byClipId = new Map();
  for (const [logicalKey, [clipId, voice]] of Object.entries(map)) {
    const actor = String(meta.voiceDefaults[voice] ?? voice);
    const rel = `assets/voices/${actor}/${clipId}.mp3`;
    const annotated = clipTexts.get(clipId) || "";
    const entry = {
      key: logicalKey,
      clip: clipId,
      actor,
      rel,
      annotated,
      kind: logicalKey.startsWith("t")
        ? "quiz"
        : logicalKey.startsWith("e")
          ? "example"
          : "dialogue",
    };
    expectedHashPaths.add(rel);
    if (!byClipId.has(clipId)) byClipId.set(clipId, []);
    byClipId.get(clipId).push(entry);
    if (!existingManifest.has(rel) || !fs.existsSync(path.join(root, rel))) {
      missing.push(entry);
    }
  }
  const obsolete = [...existingManifest].filter(
    (rel) => /\/s\d+-\d+\.mp3$/.test(rel) && !expectedHashPaths.has(rel),
  );
  return {
    totalLogical: Object.keys(map).length,
    totalUnique: expectedHashPaths.size,
    missing,
    obsolete,
    byClipId,
  };
}

module.exports = {
  styles,
  speechText,
  annotatedPair,
  cacheClip,
  resetCache,
  diffLevelRecordings,
  lookup(clip) {
    if (/^x[0-9]{7}$/.test(clip))
      return require("./lexicon.cjs").voice(+clip.slice(1));
    return (clips ??= courseClips()).get(clip);
  },
};
