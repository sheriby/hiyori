// Assemble compact Tauri v2 desktop bundle (dist-desktop/) and external
// runtime resources (src-tauri/resources/). Uses the core JLPT+ranked SQLite
// dictionary and 32 kbps transcoded speech clips. Never bundles .sbv2/ caches.
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const esbuild = require("esbuild");
const meta = require("../data/course-meta.js");
const { statements } = require("./lookup.cjs");
const { buildAndroidLexicon } = require("./android-lexicon.cjs");
const { copyAndroidAudio } = require("./android-audio.cjs");

const root = path.resolve(__dirname, "..");
const webOut = path.join(root, "dist-web");
const desktopOut = path.join(root, "dist-desktop");
const resourcesOut = path.join(root, "src-tauri", "resources");

async function buildDesktop() {
  // 1. Rebuild shared core bundles + Vite Vue 3 desktop web bundle (dist-web/)
  require("./build-web.cjs");

  // 2. Assemble dist-desktop/
  fs.rmSync(desktopOut, { recursive: true, force: true });
  fs.mkdirSync(desktopOut, { recursive: true });

  fs.copyFileSync(
    path.join(webOut, "index.html"),
    path.join(desktopOut, "index.html"),
  );
  fs.cpSync(path.join(webOut, "app"), path.join(desktopOut, "app"), {
    recursive: true,
  });

  const skipDataFiles = new Set([
    path.join(root, "data", "advanced.js"),
    path.join(root, "data", "n4.js"),
    path.join(root, "data", "lessons.js"),
  ]);
  fs.cpSync(path.join(root, "data"), path.join(desktopOut, "data"), {
    recursive: true,
    filter: (src) => !skipDataFiles.has(src),
  });

  // Minify static curriculum data scripts to trim embedded frontend payload
  const dataOut = path.join(desktopOut, "data");
  for (const file of fs.readdirSync(dataOut)) {
    if (!file.endsWith(".js") || file === "core.js") continue;
    const full = path.join(dataOut, file);
    const src = fs.readFileSync(full, "utf8");
    const min = esbuild.transformSync(src, {
      minify: true,
      charset: "utf8",
      loader: "js",
      target: "chrome105",
    });
    fs.writeFileSync(full, min.code);
  }

  const assetsSrc = path.join(root, "assets");
  const assetsDst = path.join(desktopOut, "assets");
  fs.mkdirSync(assetsDst, { recursive: true });
  for (const entry of fs.readdirSync(assetsSrc, { withFileTypes: true })) {
    if (entry.name === "voices" || entry.name.endsWith("-audio.json")) continue;
    fs.cpSync(
      path.join(assetsSrc, entry.name),
      path.join(assetsDst, entry.name),
      { recursive: true },
    );
  }

  // 3. Stage external runtime resources into src-tauri/resources/
  fs.rmSync(resourcesOut, { recursive: true, force: true });

  // Core offline dictionary (100% JLPT N5-N1 + frequent words + course vocab + notes/contrasts/kanji)
  const lexiconBytes = buildAndroidLexicon(root);
  const lexiconDir = path.join(resourcesOut, "lexicon");
  fs.mkdirSync(lexiconDir, { recursive: true });
  fs.writeFileSync(path.join(lexiconDir, "ja-zh.sqlite.gz"), lexiconBytes);
  fs.writeFileSync(
    path.join(lexiconDir, "lookup.json"),
    JSON.stringify({
      version: crypto.createHash("sha256").update(lexiconBytes).digest("hex"),
      size: lexiconBytes.readUInt32LE(lexiconBytes.length - 4),
      statements,
    }),
  );

  // Released stages' voice clips (32 kbps / 24 kHz mono MP3 with silent padding stripped)
  const releasedStages = meta.releasedStages || ["N5"];
  const bundled = [
    ...new Set(
      releasedStages.flatMap((lv) => {
        const p = path.join(root, `assets/${lv.toLowerCase()}-audio.json`);
        return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : [];
      }),
    ),
  ];

  for (const rel of bundled) {
    if (!/^assets\/voices\/(\d{1,3}\/[\w-]+\.mp3)$/.test(rel)) {
      throw new Error("非法音频清单路径: " + rel);
    }
    const src = path.join(root, rel);
    if (!fs.existsSync(src)) {
      throw new Error("缺少已发布音频文件: " + src);
    }
  }

  await copyAndroidAudio({ root, out: resourcesOut, bundled });
  const stagedAssetsVoices = path.join(resourcesOut, "assets", "voices");
  const finalVoices = path.join(resourcesOut, "voices");
  if (fs.existsSync(stagedAssetsVoices)) {
    fs.renameSync(stagedAssetsVoices, finalVoices);
    fs.rmSync(path.join(resourcesOut, "assets"), {
      recursive: true,
      force: true,
    });
  }

  const lexiconMb = (lexiconBytes.length / 1024 / 1024).toFixed(2);
  console.log(
    `Desktop bundle ready: dist-desktop/ + src-tauri/resources/ (${bundled.length} voices, core lexicon ${lexiconMb} MB)`,
  );
}

buildDesktop().catch((err) => {
  console.error(err);
  process.exit(1);
});
