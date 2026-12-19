// Explicit allow list: never bundle the Mac synthesis engine or personal caches.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const esbuild = require("esbuild");
const meta = require("../data/course-meta.js");

require("./build-core.cjs");

const root = path.resolve(__dirname, "..");
const out = path.join(root, "dist");
const viteOut = path.join(root, "dist-mobile-vite");
const android = process.argv.includes("--android");

// 1. Build Vue 3 + Vite mobile bundle into dist-mobile-vite/
const viteBin = path.join(root, "node_modules", ".bin", "vite");
execFileSync(viteBin, ["build", "--mode", "mobile"], {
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
  "assets/mark-cat.svg",
  "assets/hiyori.svg",
  "assets/checklist.svg",
  "assets/saved-book.svg",
  ...coverSheets,
  "assets/illustrations.md",
  "assets/n5-v3-art.md",
  "assets/n4-v2-art.md",
]) {
  const src = path.join(root, file);
  if (!fs.existsSync(src)) continue;
  fs.cpSync(src, path.join(out, file), {
    recursive: true,
    filter: (name) =>
      !["data/advanced.js", "data/n4.js", "data/lessons.js"].some((skip) =>
        name.endsWith(skip),
      ),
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
esbuild.buildSync({
  entryPoints: [path.join(root, "mobile/lookup-worker.js")],
  define: {
    DICTIONARY_BYTES: String(dictionary.readUInt32LE(dictionary.length - 4)),
  },
  outfile: path.join(out, "lookup-worker.js"),
  bundle: true,
  platform: "browser",
});
fs.writeFileSync(path.join(out, "dictionary.bin"), dictionary);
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

// 4. Bundle only released stages' offline Style-Bert-VITS2 audio clips
const { speechBytes } = require("./audio-bytes.cjs");
const { copyAndroidAudio } = require("./android-audio.cjs");
const releasedStages = meta.releasedStages || ["N5"];
const bundled = [
  ...new Set(
    releasedStages.flatMap((lv) => {
      const p = path.join(root, `assets/${lv.toLowerCase()}-audio.json`);
      return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : [];
    }),
  ),
];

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
    execFileSync("java", ["-Djava.awt.headless=true", "scripts/AndroidArt.java"], {
      cwd: root,
      stdio: "inherit",
    });
    const androidCss =
      `
@media (max-width: 432px) {
  #app .dashboard .hero {
    background-image: linear-gradient(20deg, #071930ed, #10254666 40%, transparent 66%), url("../assets/coast-phone.jpg");
  }
}
#app .album.n5-cover { background-size: cover; }
` +
      Array.from(
        { length: 27 },
        (_, i) =>
          `#app .album[data-cover="${i}"] { background-image: url("../assets/cover-${i}.jpg"); }`,
      ).join("\n") +
      "\n" +
      Array.from(
        { length: 27 },
        (_, i) =>
          `#app .album[data-cover="s1-${i}"] { background-image: url("../assets/cover-s1-${i}.jpg"); }`,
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
