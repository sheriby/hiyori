// Helper for Node unit tests to execute src/stores/courseStore.ts inside a VM sandbox.
const fs = require("node:fs");
const path = require("node:path");
const esbuild = require("esbuild");

const root = path.resolve(__dirname, "../..");

function loadStagePackMeta() {
  const metaPath = path.join(root, "src/domain/levels/stageMeta.ts");
  if (!fs.existsSync(metaPath)) return {};
  const mod = require(metaPath);
  return mod?.STAGE_PACK_META || {};
}

function courseStoreCode({ withStageMeta = false } = {}) {
  const src = fs.readFileSync(
    path.join(root, "src/stores/courseStore.ts"),
    "utf8",
  );
  const stageMetaJson = withStageMeta ? JSON.stringify(loadStagePackMeta()) : "{}";
  const stripped = esbuild.transformSync(
    src
      .replace(/^import\s+(?:type\s+)?[\s\S]*?\s+from\s+["'][^"']+["'];?\s*$/gm, "")
      .replace(/^export\s*\{[^}]*\};?\s*$/gm, "")
      .replace(/\bexport\s+(type|interface)\b/g, "$1")
      .replace(/\bexport\s+(async\s+function|const|let|var|function)\b/g, "$1"),
    { loader: "ts", target: "es2022" },
  ).code;
  // Inline lightweight equivalents for module imports so courseStore.ts runs cleanly in vm.runInNewContext
  return (
    `const pad = (n) => String(n).padStart(2, "0");\n` +
    `const range = (n) => Array.from({ length: n }, (_, i) => i);\n` +
    `const bindVocabLookup = () => {};\n` +
    `const STAGE_PACK_META = ${stageMetaJson};\n` +
    `const registerStageGuideLoader = () => {};\n` +
    stripped
  );
}

module.exports = { courseStoreCode };
