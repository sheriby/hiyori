// Explicit allow list: never bundle the Mac synthesis engine or personal caches.
const fs = require("node:fs");
const esbuild = require("esbuild");
const meta = require("../data/course-meta.js");
require("./build-core.cjs");
const out = "dist";
const android = process.argv.includes("--android");
const activeStageIndices = meta.activeStages.map((lv) => ["N5", "N4", "N3", "N2"].indexOf(lv)).filter((i) => i >= 0);
const coverSheets = android
  ? []
  : activeStageIndices.flatMap((s) => (meta.coversByStage?.[s]?.sheets || []).map((f) => "assets/" + f));
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out + "/assets", { recursive: true });
for (const file of [
  "app.js",
  "style.css",
  "data",
  "assets/avatar-kohane.jpg",
  "assets/avatar-yuzuha.jpg",
  "assets/avatar-nanase.jpg",
  "assets/avatar-miori.jpg",
  "assets/avatar-hoshino.jpg",
  "assets/avatar-kinoshita.jpg",
  "assets/mark-cat.svg",
  "assets/hiyori.svg",
  "assets/coast.jpg",
  "assets/study.jpg",
  "assets/checklist.svg",
  "assets/saved-book.svg",
  ...coverSheets,
  "assets/illustrations.md",
  "assets/n5-v3-art.md",
  "assets/n4-v2-art.md",
])
  fs.cpSync(file, out + "/" + file, {
    recursive: true,
    filter: name => !["data/advanced.js", "data/n4.js", "data/lessons.js"].includes(name),
  });
esbuild.buildSync({
  entryPoints: ["mobile/main.js"],
  define: { ANDROID_ART: String(android) },
  outfile: out + "/mobile.js",
  bundle: true,
  platform: "browser",
  target: "chrome105",
});
let html = fs
  .readFileSync("index.html", "utf8")
  .replace('<script defer src="data/touch.js"></script>', "")
  .replace(
    '<script defer src="app.js">',
    '<script defer src="mobile.js">',
  );
// The packaged dictionary is one gzip member, smaller than 4 GiB.
// Read ISIZE once at build time to allocate a single output buffer on device.
const dictionary = fs.readFileSync("lexicon/ja-zh.sqlite.gz");
fs.writeFileSync(out + "/lookup.json", JSON.stringify({
  version: require("node:crypto").createHash("sha256").update(dictionary).digest("hex"),
  size: dictionary.readUInt32LE(dictionary.length - 4),
  statements: require("./lookup.cjs").statements,
}));
esbuild.buildSync({
  entryPoints: ["mobile/lookup-worker.js"],
  define: { DICTIONARY_BYTES: String(dictionary.readUInt32LE(dictionary.length - 4)) },
  outfile: out + "/lookup-worker.js",
  bundle: true,
  platform: "browser",
});
fs.writeFileSync(out + "/dictionary.bin", dictionary);
for (const ext of ["js", "wasm"]) {
  const file = "sql-wasm-browser." + ext;
  fs.copyFileSync("node_modules/sql.js/dist/" + file, out + "/" + file);
}
fs.copyFileSync("node_modules/sql.js/LICENSE", out + "/sql-js-license.txt");

// Keep local synthesis caches out of distributable builds.
const { speechBytes } = require("./audio-bytes.cjs");
const bundled = [
  ...new Set(
    meta.activeStages.flatMap((lv) => {
      const p = `assets/${lv.toLowerCase()}-audio.json`;
      return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : [];
    }),
  ),
];
for (const path of bundled) {
  fs.mkdirSync(out + "/" + path.slice(0, path.lastIndexOf("/")), { recursive: true });
  fs.writeFileSync(out + "/" + path, speechBytes(fs.readFileSync(path)));
}
fs.writeFileSync(
  out + "/bundled.js",
  "window.bundledAudio=" + JSON.stringify(bundled) + ";",
);
fs.writeFileSync(
  out + "/index.html",
  html.replace(
    '<script defer src="mobile.js">',
    '<script defer src="bundled.js"></script><script defer src="mobile.js">',
  ),
);
fs.appendFileSync(out + "/data/mobile.css", fs.readFileSync("mobile/app.css"));
fs.appendFileSync(
  out + "/data/mobile.css",
  fs.readFileSync("mobile/shell.css"),
);
fs.appendFileSync(
  out + "/data/mobile.css",
  fs.readFileSync("mobile/collections.css"),
);
fs.appendFileSync(
  out + "/data/mobile.css",
  fs.readFileSync("mobile/study.css"),
);
fs.appendFileSync(out + "/data/mobile.css", fs.readFileSync("mobile/practice.css"));
if (android) {
  require("node:child_process").execFileSync("java", [
    "-Djava.awt.headless=true", "scripts/AndroidArt.java",
  ]);
  fs.appendFileSync(out + "/data/mobile.css", `
@media (max-width: 432px) {
  #app .dashboard .hero {
    background-image: linear-gradient(20deg, #071930ed, #10254666 40%, transparent 66%), url("../assets/coast-phone.jpg");
  }
}
#app .album.n5-cover { background-size: cover; }
` + Array.from({ length: 27 }, (_, i) =>
    `#app .album[data-cover="${i}"] { background-image: url("../assets/cover-${i}.jpg"); }`
  ).join("\n") + "\n" + Array.from({ length: 27 }, (_, i) =>
    `#app .album[data-cover="s1-${i}"] { background-image: url("../assets/cover-s1-${i}.jpg"); }`
  ).join("\n"));
}
