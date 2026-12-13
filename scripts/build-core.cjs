const path = require("node:path");
require("esbuild").buildSync({
  absWorkingDir: path.resolve(__dirname, ".."),
  entryPoints: ["core/index.ts"],
  outfile: "data/core.js",
  bundle: true,
  globalName: "HiyoriCore",
  target: "chrome105",
});
require("node:fs").writeFileSync(
  path.resolve(__dirname, "../data/levels.js"),
  require("./level-data.cjs")(),
);
require("node:fs").writeFileSync(
  path.resolve(__dirname, "../data/n5.js"),
  require("./n5-runtime.cjs")(),
);
