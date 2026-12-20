// Build shared core bundles + Vite Vue 3 desktop web bundle (dist-web/).
const { execFileSync } = require("node:child_process");
const path = require("node:path");

require("./build-core.cjs");

const root = path.resolve(__dirname, "..");
const viteCli = path.join(root, "node_modules", "vite", "bin", "vite.js");
execFileSync(process.execPath, [viteCli, "build"], {
  cwd: root,
  stdio: "inherit",
});
