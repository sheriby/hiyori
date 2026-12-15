// Helper for Node unit tests to execute src/stores/courseStore.js inside a VM sandbox.
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "../..");

function courseStoreCode() {
  const src = fs.readFileSync(
    path.join(root, "src/stores/courseStore.js"),
    "utf8",
  );
  // Replace the single utils/text.js import with inline equivalents for VM isolation
  return (
    `const pad = (n) => String(n).padStart(2, "0");\n` +
    `const range = (n) => Array.from({ length: n }, (_, i) => i);\n` +
    `const bindVocabLookup = () => {};\n` +
    src
      .replace(/^import[\s\S]*?from\s+["'][^"']+["'];$/gm, "")
      .replace(/^export\s*\{[^}]+\};$/gm, "")
      .replace(/\bexport\s+(const|let|var|function)\b/g, "$1")
  );
}

module.exports = { courseStoreCode };
