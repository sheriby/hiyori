// Explicit allow list: never bundle the Mac synthesis engine or personal caches.
const fs = require("node:fs");
const esbuild = require("esbuild");
const out = "dist";
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out + "/assets", { recursive: true });
for (const file of [
  "app.js",
  "style.css",
  "data",
  "assets/mark-cat.svg",
  "assets/hiyori.svg",
  "assets/coast.jpg",
  "assets/study.jpg",
  "assets/illustrations.md",
])
  fs.cpSync(file, out + "/" + file, { recursive: true });
esbuild.buildSync({
  entryPoints: ["mobile/main.js"],
  outfile: out + "/mobile.js",
  bundle: true,
  platform: "browser",
  target: "chrome105",
});
const html = fs
  .readFileSync("index.html", "utf8")
  .replace(
    '<script defer src="app.js">',
    '<script defer src="mobile.js"></script>\n    <script defer src="app.js">',
  );
fs.writeFileSync(out + "/index.html", html);
