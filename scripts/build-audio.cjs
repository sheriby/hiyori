// Incremental audio synthesizer and manifest builder for any authored level.
// Words (w*.mp3) use VOICEVOX Shikoku Metan (speaker_id=2); dialogues/examples use SBV2.
// Run: node scripts/build-audio.cjs --dir docs/n5/v4 [--force-words=all|w573,w576]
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
const voicevoxScript = path.join(root, "scripts/synth-words-voicevox.py");

function resolveVoicevoxPython() {
  const candidates = [];
  if (process.env.VOICEVOX_DIR) candidates.push(process.env.VOICEVOX_DIR);
  candidates.push(path.join(root, ".voicevox"));
  candidates.push(path.resolve(root, "../shiori/.voicevox"));
  for (const dir of candidates) {
    const py = path.join(dir, "bin/python");
    if (fs.existsSync(py) && fs.existsSync(path.join(dir, "0.vvm"))) {
      return { dir, python: py };
    }
  }
  return { dir: candidates[0], python: "" };
}

function stripRuby(s) {
  return String(s || "").replace(/\{([^|{}]+)\|([^|{}]+)\}/g, "$1");
}

function activeDemoActors() {
  const code = fs.readFileSync(path.join(root, "data/voices.js"), "utf8");
  const list = vm.runInNewContext(code + "\nVOICE_STYLES");
  return new Set(list.map((v) => String(v.id)));
}

function parseArgs(argv) {
  let dir = "docs/n5/v4";
  let force = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--dir") dir = argv[++i];
    else if (argv[i] === "--level") {
      const lv = String(argv[++i] || "n5").toLowerCase();
      dir = meta.levelSources?.[lv.toUpperCase()] || (lv === "n5" ? "docs/n5/v4" : `docs/${lv}/v1`);
    } else if (argv[i].startsWith("--force-words=")) {
      force = argv[i].slice(14).split(",").filter(Boolean);
    }
  }
  return { dir, forceSet: new Set(force) };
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

function runVoicevoxBatch(voicevoxPython, jobsFile) {
  return new Promise((resolve, reject) => {
    const child = spawn(voicevoxPython, [voicevoxScript, jobsFile], {
      cwd: root,
      stdio: "inherit",
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`VOICEVOX synth-words-voicevox.py exited ${code}`));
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
  const { dir, forceSet } = parseArgs(process.argv.slice(2));
  const { files: required, audioManifestPath, localClips, clipMeta } = requiredBundledFiles(dir);
  const requiredSet = new Set(required);
  const jobs = [];

  const forceAllWords = forceSet.has("all");
  for (const rel of required) {
    const abs = path.join(root, rel);
    const [, , actor, filename] = rel.split("/");
    const clip = filename.replace(/\.mp3$/, "");
    const forced = forceSet.has(clip) || (forceAllWords && clip.startsWith("w"));
    if (!forced && fs.existsSync(abs)) continue;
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

  const wordJobs = jobs.filter((j) => j.kind === "word");
  const sbv2Jobs = jobs.filter((j) => j.kind !== "word");
  console.log(
    `Required bundled clips: ${required.length}, to synthesize: ${jobs.length} ` +
      `(words via VOICEVOX: ${wordJobs.length}, others via SBV2: ${sbv2Jobs.length})`,
  );

  if (wordJobs.length) {
    const { python: voicevoxPython } = resolveVoicevoxPython();
    if (!voicevoxPython) {
      throw new Error(
        "Missing VOICEVOX runtime (0.vvm + bin/python) in .voicevox or ../shiori/.voicevox (set VOICEVOX_DIR to override)",
      );
    }
    const jobsFile = path.join(os.tmpdir(), `hiyori-voicevox-jobs-${Date.now()}.json`);
    fs.writeFileSync(jobsFile, JSON.stringify(wordJobs, null, 2) + "\n", "utf8");
    try {
      await runVoicevoxBatch(voicevoxPython, jobsFile);
    } finally {
      if (fs.existsSync(jobsFile)) fs.unlinkSync(jobsFile);
    }
  }

  if (sbv2Jobs.length) {
    if (!fs.existsSync(sbv2Python)) {
      throw new Error(`Missing SBV2 Python at ${sbv2Python} (set SBV2_PYTHON to override)`);
    }
    if (!fs.existsSync(sbv2Script)) {
      throw new Error(`Missing SBV2 runner at ${sbv2Script}`);
    }
    const jobsFile = path.join(os.tmpdir(), `hiyori-sbv2-jobs-${Date.now()}.json`);
    fs.writeFileSync(jobsFile, JSON.stringify(sbv2Jobs, null, 2) + "\n", "utf8");
    try {
      await runSbv2Batch(jobsFile, forceSet.size > 0);
    } finally {
      if (fs.existsSync(jobsFile)) fs.unlinkSync(jobsFile);
    }
    for (const { rel, abs, actor, clip } of sbv2Jobs) {
      const cached = path.join(sbv2Cache, actor, clip + ".mp3");
      if (!fs.existsSync(cached)) throw new Error("SBV2 produced no file for " + rel);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, speechBytes(fs.readFileSync(cached)));
    }
  }

  let pruned = 0;
  const prevFiles = fs.existsSync(audioManifestPath)
    ? JSON.parse(fs.readFileSync(audioManifestPath, "utf8"))
    : [];
  const protectedClips = new Set();
  const assetsDir = path.join(root, "assets");
  if (fs.existsSync(assetsDir)) {
    for (const file of fs.readdirSync(assetsDir)) {
      if (!/^n\d+-audio\.json$/.test(file)) continue;
      const full = path.join(assetsDir, file);
      if (path.resolve(full) === path.resolve(audioManifestPath)) continue;
      for (const rel of JSON.parse(fs.readFileSync(full, "utf8"))) {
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
    if (requiredSet.has(rel)) continue;
    const m = rel.match(/\/(s\d+-\d+)\.mp3$/);
    if (!m || protectedClips.has(m[1])) continue;
    const abs = path.join(root, rel);
    if (fs.existsSync(abs)) {
      fs.unlinkSync(abs);
      pruned++;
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

module.exports = { requiredBundledFiles };
