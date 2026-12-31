// Explicit allow list: never bundle the Mac synthesis engine or personal caches.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync, spawnSync } = require("node:child_process");
const esbuild = require("esbuild");
const meta = require("../data/course-meta.js");

require("./build-core.cjs");

const root = path.resolve(__dirname, "..");
const out = path.join(root, "dist");
const viteOut = path.join(root, "dist-mobile-vite");
const android = process.argv.includes("--android");

// 1. Build Vue 3 + Vite mobile bundle into dist-mobile-vite/
const viteCli = path.join(root, "node_modules", "vite", "bin", "vite.js");
execFileSync(process.execPath, [viteCli, "build", "--mode", "mobile"], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, HIYORI_ANDROID: android ? "1" : "0" },
});

const activeStageIndices = meta.activeStages
  .map((lv) => ["N5", "N4", "N3", "N2"].indexOf(lv))
  .filter((i) => i >= 0);
const coverSheets = android
  ? []
  : activeStageIndices.flatMap((s) =>
      (meta.coversByStage?.[s]?.sheets || []).map((f) => "assets/" + f),
    );

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, "assets"), { recursive: true });

// 2. Copy Vite-built Vue 3 app chunks & allow-listed runtime assets
const skipDataFiles = new Set([
  path.join("data", "advanced.js"),
  path.join("data", "n4.js"),
  path.join("data", "lessons.js"),
  path.join("data", "n5.js"),
]);
fs.cpSync(path.join(viteOut, "app"), path.join(out, "app"), { recursive: true });
for (const file of [
  "data",
  "assets/avatar-kohane.jpg",
  "assets/avatar-yuzuha.jpg",
  "assets/avatar-nanase.jpg",
  "assets/avatar-miori.jpg",
  "assets/avatar-hoshino.jpg",
  "assets/avatar-kinoshita.jpg",
  "assets/avatar-guest-m.jpg",
  "assets/avatar-guest-f.jpg",
  "assets/saved-book.svg",
  ...coverSheets,
]) {
  const src = path.join(root, file);
  if (!fs.existsSync(src)) continue;
  fs.cpSync(src, path.join(out, file), {
    recursive: true,
    filter: (name) => !skipDataFiles.has(path.relative(root, name)),
  });
}

// 3. Package offline dictionary & SQLite WebWorker
const { buildAndroidLexicon } = require("./android-lexicon.cjs");
const dictionary = android
  ? buildAndroidLexicon(root)
  : fs.readFileSync(path.join(root, "lexicon/ja-zh.sqlite.gz"));
fs.writeFileSync(
  path.join(out, "lookup.json"),
  JSON.stringify({
    version: require("node:crypto")
      .createHash("sha256")
      .update(dictionary)
      .digest("hex"),
    size: dictionary.readUInt32LE(dictionary.length - 4),
    statements: require("./lookup.cjs").statements,
  }),
);
fs.writeFileSync(path.join(out, "dictionary.bin"), dictionary);
// Android native uses OfflineDictionary.java (system SQLiteDatabase) directly on dictionary.bin;
// skip bundling the 805 KB browser sql.js WASM + WebWorker runtime into Android APK assets.
if (!android) {
  esbuild.buildSync({
    entryPoints: [path.join(root, "mobile/lookup-worker.js")],
    define: {
      DICTIONARY_BYTES: String(dictionary.readUInt32LE(dictionary.length - 4)),
    },
    outfile: path.join(out, "lookup-worker.js"),
    bundle: true,
    platform: "browser",
  });
  for (const ext of ["js", "wasm"]) {
    const file = "sql-wasm-browser." + ext;
    fs.copyFileSync(
      path.join(root, "node_modules/sql.js/dist/" + file),
      path.join(out, file),
    );
  }
  fs.copyFileSync(
    path.join(root, "node_modules/sql.js/LICENSE"),
    path.join(out, "sql-js-license.txt"),
  );
}

// 4. Bundle only released stages' offline Style-Bert-VITS2 audio clips
const { speechBytes } = require("./audio-bytes.cjs");
const { copyAndroidAudio, hasFfmpeg } = require("./android-audio.cjs");
const releasedStages = meta.releasedStages || ["N5"];
const bundled = [
  ...new Set(
    releasedStages.flatMap((lv) => {
      const p = path.join(root, `assets/${lv.toLowerCase()}-audio.json`);
      return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : [];
    }),
  ),
];

function generateAndroidArt() {
  if (spawnSync("java", ["-version"], { stdio: "ignore" }).status === 0) {
    execFileSync("java", ["-Djava.awt.headless=true", "scripts/AndroidArt.java"], {
      cwd: root,
      stdio: "inherit",
    });
    return;
  }
  if (!hasFfmpeg()) {
    throw new Error(
      "需要安装 JDK 21 或 ffmpeg 才能生成 Android 单课封面与首页头图（scripts/AndroidArt.java）",
    );
  }
  console.warn(
    "[mobile-build] java runtime not found; using ffmpeg fallback for Android cover & hero art.",
  );
  const assetsOut = path.join(out, "assets");
  fs.mkdirSync(assetsOut, { recursive: true });

  // Mirror scripts/AndroidArt.java geometry: 2:1 focal crop at 84%, maxWidth 1200.
  execFileSync("ffmpeg", [
    "-v", "error", "-y",
    "-i", path.join(root, "assets/coast.jpg"),
    "-vf", "crop=2*ih:ih:round((iw-2*ih)*0.84):0,scale='min(1200,iw)':-2",
    "-frames:v", "1", "-q:v", "5",
    path.join(assetsOut, "coast-phone.jpg"),
  ]);

  const appCoast = path.join(out, "app/coast.jpg");
  if (fs.existsSync(appCoast)) {
    execFileSync("ffmpeg", [
      "-v", "error", "-y",
      "-i", path.join(root, "assets/coast.jpg"),
      "-vf", "scale='min(1280,iw)':-2",
      "-frames:v", "1", "-q:v", "5",
      appCoast,
    ]);
  }
  const appStudy = path.join(out, "app/study.jpg");
  if (fs.existsSync(appStudy)) {
    execFileSync("ffmpeg", [
      "-v", "error", "-y",
      "-i", path.join(root, "assets/study.jpg"),
      "-vf", "scale='min(640,iw)':-2",
      "-frames:v", "1", "-q:v", "5",
      appStudy,
    ]);
  }

  let lesson = 0;
  for (const name of ["n5-v3-01-09", "n5-v3-10-18", "n5-v3-19-27"]) {
    const filters = [
      "[0:v]split=9" + Array.from({ length: 9 }, (_, i) => `[s${i}]`).join(""),
    ];
    const outputs = [];
    for (let i = 0; i < 9; i++) {
      const col = i % 3;
      const row = Math.floor(i / 3);
      filters.push(
        `[s${i}]crop=floor(iw/3):floor(iw/3):${col}*floor(iw/3):${row}*floor(iw/3)[o${i}]`,
      );
      outputs.push(
        "-map", `[o${i}]`,
        "-frames:v", "1", "-q:v", "5",
        path.join(assetsOut, `cover-${lesson++}.jpg`),
      );
    }
    execFileSync("ffmpeg", [
      "-v", "error", "-y",
      "-i", path.join(root, `assets/${name}.jpg`),
      "-filter_complex", filters.join(";"),
      ...outputs,
    ]);
  }
}

async function finalize() {
  if (android) {
    await copyAndroidAudio({ root, out, bundled });
    // Minify static data scripts inside dist/data/ to trim APK size.
    const dataOut = path.join(out, "data");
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
  } else {
    for (const rel of bundled) {
      const srcPath = path.join(root, rel);
      if (!fs.existsSync(srcPath)) continue;
      const dstPath = path.join(out, rel);
      fs.mkdirSync(path.dirname(dstPath), { recursive: true });
      fs.writeFileSync(dstPath, speechBytes(fs.readFileSync(srcPath)));
    }
  }
  fs.writeFileSync(
    path.join(out, "bundled.js"),
    "window.bundledAudio=" + JSON.stringify(bundled) + ";",
  );

  let html = fs
    .readFileSync(path.join(viteOut, "index.html"), "utf8")
    .replace(
      "<script src=\"data/core.js\"></script>",
      "<script src=\"bundled.js\"></script>\n    <script src=\"data/core.js\"></script>",
    );

  if (android) {
    generateAndroidArt();
    const androidCss =
      `
@media (max-width: 432px) {
  #app .dashboard .hero {
    background-image: linear-gradient(20deg, var(--cover-hero-end), var(--cover-hero-mid) 40%, transparent 66%), url("../assets/coast-phone.jpg");
  }
}
#app .album.n5-cover { background-size: cover; }
` +
      Array.from(
        { length: 27 },
        (_, i) =>
          `#app .album[data-cover="${i}"] { background-image: url("../assets/cover-${i}.jpg"); }`,
      ).join("\n");
    fs.writeFileSync(path.join(out, "data/android-art.css"), androidCss);
    html = html.replace(
      "</head>",
      '    <link rel="stylesheet" href="data/android-art.css" />\n  </head>',
    );
  }

  fs.writeFileSync(path.join(out, "index.html"), html);
}

finalize().catch((err) => {
  console.error(err);
  process.exit(1);
});
