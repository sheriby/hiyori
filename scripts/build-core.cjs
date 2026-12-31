const fs = require("node:fs");
const path = require("node:path");
const { emitLevelRuntime, emitN5Split } = require("./level-runtime.cjs");
const meta = require("../data/course-meta.js");

require("esbuild").buildSync({
  absWorkingDir: path.resolve(__dirname, ".."),
  entryPoints: ["core/index.ts"],
  outfile: "data/core.js",
  bundle: true,
  globalName: "HiyoriCore",
  target: "chrome105",
});
fs.writeFileSync(
  path.resolve(__dirname, "../data/levels.js"),
  require("./level-data.cjs")(),
);

const sources = meta.levelSources || { N5: "docs/n5/v4" };
for (const [level, dir] of Object.entries(sources)) {
  const key = level.toLowerCase();
  const outName = key === "n5" ? "data/n5.js" : `data/${key}-pack.js`;
  fs.writeFileSync(
    path.resolve(__dirname, "..", outName),
    emitLevelRuntime(dir),
  );
  if (key === "n5") {
    const split = emitN5Split(dir);
    fs.writeFileSync(path.resolve(__dirname, "../data/n5-meta.js"), split.meta);
    fs.writeFileSync(path.resolve(__dirname, "../data/n5-content.js"), split.content);
  }
}
