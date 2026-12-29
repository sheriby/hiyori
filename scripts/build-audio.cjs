// Generic incremental Style-Bert-VITS2 (SBV2) synthesizer and audio manifest builder for any authored level.
// Run: node scripts/build-audio.cjs --dir docs/n5/v4 [--force-words=all|w573,w576] [--force-clips=g3-2,w589] [--prune-all-orphans]
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const { spawn } = require("node:child_process");
const meta = require("../data/course-meta.js");
const { lookup, styles, annotatedPair } = require("./voice-data.cjs");
const { compileLevel, loadManifest } = require("./course-compiler.cjs");
const { createAnnotator } = require("./ruby-annotator.cjs");
const { recordingsForLevel } = require("./level-recordings.cjs");
const { speechBytes } = require("./audio-bytes.cjs");

const root = path.resolve(__dirname, "..");
const sbv2Python =
  process.env.SBV2_PYTHON ||
  path.resolve(root, "../sbv2-sabbat/.venv/bin/python");
const sbv2Script = path.join(root, ".sbv2/synth_course.py");
const sbv2Cache = path.join(root, ".sbv2/cache");

function stripRuby(s) {
  return String(s || "").replace(/\{([^|{}]+)\|([^|{}]+)\}/g, "$1");
}

function activeDemoActors() {
  const code = fs.readFileSync(path.join(root, "data/voices.js"), "utf8");
  const list = vm.runInNewContext(code + "\nVOICE_STYLES");
  return new Set(list.map((v) => String(v.id)));
}

function isLegacyVoicevoxFile(absPath) {
  if (!fs.existsSync(absPath)) return false;
  const raw = fs.readFileSync(absPath);
  return speechBytes(raw).length !== raw.length;
}

function parseArgs(argv) {
  let dir = "docs/n5/v4";
  let force = [];
  let forceClips = [];
  let pruneAllOrphans = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--dir") dir = argv[++i];
    else if (argv[i] === "--level") {
      const lv = String(argv[++i] || "n5").toLowerCase();
      dir = meta.levelSources?.[lv.toUpperCase()] || (lv === "n5" ? "docs/n5/v4" : `docs/${lv}/v1`);
    } else if (argv[i].startsWith("--force-words=")) {
      force = argv[i].slice(14).split(",").filter(Boolean);
    } else if (argv[i].startsWith("--force-clips=")) {
      forceClips = argv[i].slice(14).split(",").filter(Boolean);
    } else if (argv[i] === "--prune-all-orphans") {
      pruneAllOrphans = true;
    }
  }
  return {
    dir,
    forceSet: new Set([...force, ...forceClips]),
    forceAllWords: force.includes("all"),
    pruneAllOrphans,
  };
}

function requiredBundledFiles(dir) {
  const absDir = path.isAbsolute(dir) ? dir : path.join(root, dir);
  const manifest = loadManifest(absDir);
  if (!manifest) throw new Error(`Missing manifest.json in ${absDir}`);
  const levelKey = manifest.level.toLowerCase();
  const audioManifestPath = path.join(root, `assets/${levelKey}-audio.json`);
  const files = new Set();
  const localClips = new Map();
  const clipMeta = new Map();
  const reader = meta.voiceDefaults.reader;

  if (manifest.stage === 0) {
    const demos = activeDemoActors();
    if (fs.existsSync(audioManifestPath)) {
      const old = JSON.parse(fs.readFileSync(audioManifestPath, "utf8"));
      for (const f of old) {
        const demoMatch = /^assets\/voices\/(\d+)\/demo\.mp3$/.exec(f);
        if (demoMatch) {
          if (demos.has(demoMatch[1])) files.add(f);
        } else if (/\/(?:k\d+-\d+|d\d+|g\d+|g\d+-\d+)\.mp3$/.test(f)) {
          files.add(f);
        }
      }
    }
    for (let ch = 1; ch <= 7; ch++) {
      const mod = require(`../src/domain/levels/n5/grammar/ch${ch}.ts`);
      for (const entry of mod[`CH${ch}_ENTRIES`] || []) {
        entry.examples.forEach((ex, j) => {
          const clip = `g${entry.id}-${j}`;
          files.add(`assets/voices/${reader}/${clip}.mp3`);
          clipMeta.set(clip, { annotated: ex.jp, kind: "example", zh: ex.zh || "" });
        });
        (entry.contrast?.pair || []).forEach((line, j) => {
          const clip = `g${entry.id}-${4 + j}`;
          files.add(`assets/voices/${reader}/${clip}.mp3`);
          clipMeta.set(clip, { annotated: line, kind: "example", zh: "" });
        });
      }
    }
  }

  const ctx = vm.runInNewContext(
    fs.readFileSync(path.join(root, "data/words.js"), "utf8") +
      "\n" +
      fs.readFileSync(path.join(root, "data/context.js"), "utf8") +
      "\n({N5_WORDS,ADDITIONS})",
  );
  const pkg = compileLevel({ dir: absDir, manifest });
  const { annotate } = createAnnotator({
    level: manifest.level,
    extraWords: pkg.extra,
    overrides: manifest.rubyOverrides || {},
  });

  const levelWordOffsets = { N5: 0, N4: 1000, N3: 2000, N2: 5000 };
  const wordOffset = levelWordOffsets[manifest.level] ?? 0;

  if (manifest.stage === 0) {
    const usedIds = new Set();
    for (const l of pkg.lessons) {
      for (const d of l.dialogues) {
        for (const id of [...d.words, ...d.gloss]) usedIds.add(id);
      }
      for (const id of [...(l.reading.words || []), ...(l.reading.extraGloss || [])]) usedIds.add(id);
    }
    for (const id of usedIds) {
      const slot = id.startsWith("W")
        ? Number(id.slice(1))
        : 8000 + ctx.ADDITIONS.length + Number(id.slice(1)) - 1;
      files.add(`assets/voices/${reader}/w${slot}.mp3`);
    }
  } else {
    const usedIds = new Set();
    for (const l of pkg.lessons) {
      for (const d of l.dialogues) {
        for (const id of [...d.words, ...d.gloss]) usedIds.add(id);
      }
      for (const id of [...(l.reading.words || []), ...(l.reading.extraGloss || [])]) usedIds.add(id);
    }
    const extraById = new Map(pkg.extra.map((e) => [e.id, e]));
    const extraBase = 10000 + manifest.stage * 1000;
    for (const id of usedIds) {
      if (id.startsWith("W")) {
        const slot = wordOffset + Number(id.slice(1));
        files.add(`assets/voices/${reader}/w${slot}.mp3`);
      } else if (extraById.has(id)) {
        const e = extraById.get(id);
        const slot = extraBase + Number(id.slice(1)) - 1;
        localClips.set("w" + slot, [e.jp, e.kana]);
        files.add(`assets/voices/${reader}/w${slot}.mp3`);
      }
    }
  }

  const { map, clips } = recordingsForLevel(pkg, { prefix: manifest.prefix || "", annotate });
  for (const [key, jp] of clips) {
    localClips.set(key, annotatedPair(jp).pair);
    if (!clipMeta.has(key)) clipMeta.set(key, { annotated: jp, kind: "dialogue", zh: "" });
  }
  for (const [key, voice] of Object.values(map)) {
    const actor = meta.voiceDefaults[voice] ?? voice;
    files.add(`assets/voices/${actor}/${key}.mp3`);
  }
  return { files: [...files].sort(), audioManifestPath, stage: manifest.stage, localClips, clipMeta };
}

function runSbv2Batch(jobsFile, force) {
  return new Promise((resolve, reject) => {
    const args = [sbv2Script, jobsFile];
    if (force) args.push("--force");
    const child = spawn(sbv2Python, args, { cwd: root, stdio: "inherit" });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`SBV2 synth_course.py exited ${code}`));
    });
  });
}

function inferKind(clip, metaInfo) {
  if (metaInfo?.kind) return metaInfo.kind;
  if (clip.startsWith("w")) return "word";
  if (clip.startsWith("g") || clip.startsWith("e")) return "example";
  return "dialogue";
}

async function main() {
  const { dir, forceSet, forceAllWords, pruneAllOrphans } = parseArgs(process.argv.slice(2));
  const { files: required, audioManifestPath, localClips, clipMeta } = requiredBundledFiles(dir);
  const requiredSet = new Set(required);
  const jobs = [];
  let legacyReplaced = 0;

  for (const rel of required) {
    const abs = path.join(root, rel);
    const [, , actor, filename] = rel.split("/");
    const clip = filename.replace(/\.mp3$/, "");
    const forced = forceSet.has(clip) || (forceAllWords && clip.startsWith("w"));
    const legacyVoicevox = isLegacyVoicevoxFile(abs);
    if (legacyVoicevox) legacyReplaced++;
    if (!forced && !legacyVoicevox && fs.existsSync(abs)) continue;
    const pair = localClips.get(clip) || lookup(clip);
    if (!pair) throw new Error("Missing lookup for " + rel);
    if (!styles.has(actor)) throw new Error("Unknown voice actor " + actor);
    const info = clipMeta.get(clip);
    const annotated = info?.annotated || "";
    jobs.push({
      rel,
      abs,
      actor,
      clip,
      raw_jp: annotated ? stripRuby(annotated) : pair[0],
      annotated,
      kana: pair[1],
      zh: info?.zh || "",
      kind: inferKind(clip, info),
      speaker: actor,
      scene: "",
    });
  }

  console.log(
    `Required bundled clips: ${required.length}, to synthesize: ${jobs.length}${legacyReplaced ? ` (incl. ${legacyReplaced} legacy VOICEVOX replacements)` : ""}`,
  );

  if (jobs.length) {
    if (!fs.existsSync(sbv2Python)) {
      throw new Error(`Missing SBV2 Python at ${sbv2Python} (set SBV2_PYTHON to override)`);
    }
    if (!fs.existsSync(sbv2Script)) {
      throw new Error(`Missing SBV2 runner at ${sbv2Script}`);
    }
    const jobsFile = path.join(os.tmpdir(), `hiyori-sbv2-jobs-${Date.now()}.json`);
    fs.writeFileSync(jobsFile, JSON.stringify(jobs, null, 2) + "\n", "utf8");
    try {
      await runSbv2Batch(jobsFile, forceSet.size > 0 || legacyReplaced > 0);
    } finally {
      if (fs.existsSync(jobsFile)) fs.unlinkSync(jobsFile);
    }
    for (const { rel, abs, actor, clip } of jobs) {
      const cached = path.join(sbv2Cache, actor, clip + ".mp3");
      if (!fs.existsSync(cached)) throw new Error("SBV2 produced no file for " + rel);
      const rawBytes = fs.readFileSync(cached);
      const cleanBytes = speechBytes(rawBytes);
      if (cleanBytes.length !== rawBytes.length) {
        throw new Error("Refusing legacy VOICEVOX padded audio in SBV2 cache: " + rel);
      }
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, cleanBytes);
    }
  }

  let pruned = 0;
  const prevFiles = fs.existsSync(audioManifestPath)
    ? JSON.parse(fs.readFileSync(audioManifestPath, "utf8"))
    : [];
  const protectedPaths = new Set();
  const protectedClips = new Set();
  const assetsDir = path.join(root, "assets");
  if (fs.existsSync(assetsDir)) {
    for (const file of fs.readdirSync(assetsDir)) {
      if (!/^n\d+-audio\.json$/.test(file)) continue;
      const full = path.join(assetsDir, file);
      if (path.resolve(full) === path.resolve(audioManifestPath)) continue;
      for (const rel of JSON.parse(fs.readFileSync(full, "utf8"))) {
        protectedPaths.add(rel);
        const m = rel.match(/\/(s\d+-\d+)\.mp3$/);
        if (m) protectedClips.add(m[1]);
      }
    }
  }
  for (const [level] of Object.entries(meta.levelSources || {})) {
    const key = level.toLowerCase();
    if (key === "n5") continue;
    const packPath = path.join(root, "data", `${key}-pack.js`);
    if (!fs.existsSync(packPath)) continue;
    const text = fs.readFileSync(packPath, "utf8");
    for (const m of text.matchAll(/s\d+-\d+/g)) protectedClips.add(m[0]);
  }
  for (const rel of prevFiles) {
    if (requiredSet.has(rel) || protectedPaths.has(rel)) continue;
    const m = rel.match(/\/(s\d+-\d+)\.mp3$/);
    if (m && protectedClips.has(m[1])) continue;
    const abs = path.join(root, rel);
    if (fs.existsSync(abs)) {
      fs.unlinkSync(abs);
      pruned++;
    }
  }
  if (pruneAllOrphans) {
    const voicesDir = path.join(root, "assets", "voices");
    if (fs.existsSync(voicesDir)) {
      for (const actor of fs.readdirSync(voicesDir)) {
        const actorDir = path.join(voicesDir, actor);
        if (!fs.statSync(actorDir).isDirectory()) continue;
        for (const fname of fs.readdirSync(actorDir)) {
          if (!fname.endsWith(".mp3")) continue;
          const rel = `assets/voices/${actor}/${fname}`;
          if (requiredSet.has(rel) || protectedPaths.has(rel)) continue;
          const m = rel.match(/\/(s\d+-\d+)\.mp3$/);
          if (m && protectedClips.has(m[1])) continue;
          fs.unlinkSync(path.join(actorDir, fname));
          pruned++;
        }
      }
    }
  }

  fs.writeFileSync(audioManifestPath, JSON.stringify(required, null, 2) + "\n");
  console.log(`Done! Bundled clips: ${required.length}, pruned old clips: ${pruned}`);
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { requiredBundledFiles, isLegacyVoicevoxFile, parseArgs };
