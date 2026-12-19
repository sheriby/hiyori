// Generic incremental VOICEVOX synthesizer and audio manifest builder for any authored level.
// Run: node scripts/build-audio.cjs --dir docs/n5/v3 [--force-words=w573,w576]
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { spawn } = require("node:child_process");
const meta = require("../data/course-meta.js");
const { lookup, styles, cacheClip, annotatedPair } = require("./voice-data.cjs");
const { compileLevel, loadManifest } = require("./course-compiler.cjs");
const { createAnnotator } = require("./ruby-annotator.cjs");
const { recordingsForLevel } = require("./level-recordings.cjs");
const { speechBytes } = require("./audio-bytes.cjs");

const root = path.resolve(__dirname, "..");
const python = path.join(root, ".voicevox/bin/python");
const workerScript = path.join(root, "scripts/word-voice.py");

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

  if (manifest.stage === 0 && fs.existsSync(audioManifestPath)) {
    const old = JSON.parse(fs.readFileSync(audioManifestPath, "utf8"));
    for (const f of old) {
      if (/\/(?:demo|k\d+-\d+|d\d+|g\d+)\.mp3$/.test(f)) files.add(f);
    }
  }

  const reader = meta.voiceDefaults.reader;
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

  const localClips = new Map();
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
  }
  for (const [key, voice] of Object.values(map)) {
    const actor = meta.voiceDefaults[voice] ?? voice;
    files.add(`assets/voices/${actor}/${key}.mp3`);
  }
  return { files: [...files].sort(), audioManifestPath, stage: manifest.stage, localClips };
}

function runWorker(jobs, workerId, onProgress) {
  return new Promise((resolve, reject) => {
    const child = spawn(python, [workerScript], {
      cwd: root,
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stderr = "";
    let buf = "";
    child.stderr.on("data", (d) => {
      stderr += d;
    });
    let idx = 0;
    const sendNext = () => {
      if (idx >= jobs.length) {
        child.stdin.end();
        return;
      }
      const { actor, target, word, kana, pack } = jobs[idx++];
      child.stdin.write(JSON.stringify([Number(actor), target, word, kana, pack]) + "\n");
    };
    child.stdout.on("data", (chunk) => {
      buf += chunk;
      let nl;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (line) onProgress(line, workerId);
        sendNext();
      }
    });
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Worker ${workerId} exited ${code}: ${stderr}`));
    });
    sendNext();
  });
}

async function main() {
  const { dir, forceSet } = parseArgs(process.argv.slice(2));
  const { files: required, audioManifestPath, stage, localClips } = requiredBundledFiles(dir);
  const requiredSet = new Set(required);
  const jobs = [];

  for (const rel of required) {
    const abs = path.join(root, rel);
    const [, , actor, filename] = rel.split("/");
    const clip = filename.replace(/\.mp3$/, "");
    const forced = forceSet.has(clip);
    if (!forced && fs.existsSync(abs)) continue;
    const pair = localClips.get(clip) || lookup(clip);
    if (!pair) throw new Error("Missing lookup for " + rel);
    const pack = styles.get(actor);
    if (pack == null) throw new Error("Unknown voice actor " + actor);
    const target = cacheClip(clip);
    if (forced) {
      const cached = path.join(root, ".voicevox/cache", actor, target + ".mp3");
      if (fs.existsSync(cached)) fs.unlinkSync(cached);
    }
    jobs.push({ rel, abs, actor, clip, target, word: pair[0], kana: pair[1], pack });
  }

  console.log(`Required bundled clips: ${required.length}, to synthesize: ${jobs.length}`);

  if (jobs.length) {
    if (!fs.existsSync(python)) throw new Error("Missing .voicevox/bin/python — run npm run voicevox:setup first");
    const maxWorkers = Math.max(1, Number(process.env.VOICEVOX_WORKERS) || 2);
    const workers = Math.min(maxWorkers, jobs.length);
    const buckets = Array.from({ length: workers }, () => []);
    jobs.forEach((j, i) => buckets[i % workers].push(j));
    let done = 0;
    const start = Date.now();
    await Promise.all(
      buckets.map((bucket, w) =>
        runWorker(bucket, w, () => {
          done++;
          if (done % 100 === 0 || done === jobs.length) {
            const sec = ((Date.now() - start) / 1000).toFixed(1);
            console.log(`  synthesized ${done}/${jobs.length} (${sec}s)`);
          }
        }),
      ),
    );
    for (const { rel, abs, actor, target } of jobs) {
      const cached = path.join(root, ".voicevox/cache", actor, target + ".mp3");
      if (!fs.existsSync(cached)) throw new Error("Synthesis produced no file for " + rel);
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
  for (const packName of ["n4-pack.js", "n3-pack.js", "n2-pack.js"]) {
    const packPath = path.join(root, "data", packName);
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
