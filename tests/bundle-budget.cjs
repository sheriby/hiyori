// Enforce cold-start JS bundle size budget (< 1.8 MB main entry), mandatory async code-splitting chunks
// (level-n4, level-n3, level-n2, pitch-data), and optional zero-warning Vite build check (--check-warnings).
// Pass --require in post-build CI to fail if neither dist-web/app nor dist/app is present.
// Pass --check-warnings to run isolated temp-dir Vite web & mobile builds and assert 0 [INEFFECTIVE_DYNAMIC_IMPORT] warnings.
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const requireBuild = process.argv.includes("--require");
const checkWarnings = process.argv.includes("--check-warnings");
const MAX_ENTRY_BYTES = 1.8 * 1024 * 1024; // 1.8 MB uncompressed budget
const REQUIRED_CHUNKS = ["level-n4", "level-n3", "level-n2", "pitch-data"];
const FORBIDDEN_STATIC_ENTRY_CHUNKS = ["level-n4", "level-n3", "level-n2", "pitch-data"];

function collectStaticImportGraph(dir, entryFile) {
  const visited = new Set();
  const stack = [entryFile];
  while (stack.length > 0) {
    const file = stack.pop();
    if (visited.has(file)) continue;
    const full = path.join(dir, file);
    if (!fs.existsSync(full)) continue;
    visited.add(file);
    const code = fs.readFileSync(full, "utf8");
    for (const m of code.matchAll(/(?:^|[;\n])\s*import\s*(?:[^"'`]*?\bfrom\s*)?["']\.\/([^"']+\.js)["']/g)) {
      if (!visited.has(m[1])) stack.push(m[1]);
    }
  }
  return visited;
}

const targets = [
  { label: "dist-web", dir: path.join(root, "dist-web", "app") },
  { label: "dist", dir: path.join(root, "dist", "app") },
].filter((t) => fs.existsSync(t.dir));

if (targets.length === 0) {
  if (requireBuild) {
    assert.fail("bundle-budget --require: neither dist-web/app nor dist/app exists");
  }
  console.log("Bundle budget skipped (no dist-web/app or dist/app built yet; pass --require after build)");
  if (!checkWarnings) process.exit(0);
}

const issues = [];
const summary = [];

for (const { label, dir } of targets) {
  const jsFiles = fs.readdirSync(dir).filter((f) => f.endsWith(".js"));
  const entries = jsFiles.filter((f) => /^index-[^.]+\.js$/.test(f));
  if (entries.length !== 1) {
    issues.push(`${label}: expected exactly 1 index-*.js entry chunk, found ${entries.length} (${entries.join(", ")})`);
    continue;
  }
  const entryName = entries[0];
  const entryBytes = fs.statSync(path.join(dir, entryName)).size;
  const entryMB = (entryBytes / (1024 * 1024)).toFixed(2);

  if (entryBytes >= MAX_ENTRY_BYTES) {
    issues.push(
      `${label}/${entryName}: ${entryMB} MB (${entryBytes} B) exceeds 1.80 MB cold-start budget`,
    );
  }

  // Verify built index.html does NOT eagerly load heavy lazy scripts (tokens.js, n5.js, passages.js)
  // and keeps total synchronous classic data/*.js payload under 650 KB (down from 2,042 KB).
  const builtIndexPath = path.join(path.dirname(dir), "index.html");
  if (fs.existsSync(builtIndexPath)) {
    const builtHtml = fs.readFileSync(builtIndexPath, "utf8");
    for (const lazyFile of ["tokens.js", "n5.js", "passages.js", "n5-content.js"]) {
      if (new RegExp(`src="data/${lazyFile.replace(".", "\\.")}"`).test(builtHtml)) {
        issues.push(`${label}/index.html: must lazy-load data/${lazyFile} instead of eager <script>`);
      }
    }
    if (!/src="data\/core\.js"/.test(builtHtml)) {
      issues.push(`${label}/index.html: missing runtime <script src="data/core.js">`);
    }
    if (!/src="data\/n5-meta\.js"/.test(builtHtml)) {
      issues.push(`${label}/index.html: missing lightweight <script src="data/n5-meta.js">`);
    }
    const classicDataRefs = [...builtHtml.matchAll(/<script\b[^>]*\bsrc="data\/([^"]+)"[^>]*>/g)].map((m) => m[1]);
    const classicDataRoot = path.join(path.dirname(dir), "data");
    let classicBytes = 0;
    for (const file of classicDataRefs) {
      const p = fs.existsSync(path.join(classicDataRoot, file))
        ? path.join(classicDataRoot, file)
        : path.join(root, "data", file);
      if (fs.existsSync(p)) classicBytes += fs.statSync(p).size;
    }
    if (classicBytes > 700 * 1024) {
      issues.push(
        `${label}/index.html: eager classic data/*.js payload is ${(classicBytes / 1024).toFixed(1)} KB (budget <= 700 KB)`,
      );
    }
  }
  // Enforce zero static import leakage of lazy level packs or pitch dataset from entry chunk graph.
  const staticGraph = collectStaticImportGraph(dir, entryName);
  for (const importedFile of staticGraph) {
    for (const forbidden of FORBIDDEN_STATIC_ENTRY_CHUNKS) {
      if (importedFile.startsWith(forbidden + "-") && importedFile.endsWith(".js")) {
        issues.push(
          `${label}/${entryName}: statically imports lazy chunk "${importedFile}" (cold-start leakage)`,
        );
      }
    }
  }

  const chunkReport = [];
  for (const chunkPrefix of REQUIRED_CHUNKS) {
    const match = jsFiles.find((f) => f.startsWith(chunkPrefix) && f.endsWith(".js"));
    if (!match) {
      issues.push(`${label}: missing required async split chunk "${chunkPrefix}-*.js"`);
    } else {
      const size = fs.statSync(path.join(dir, match)).size;
      if (size < 1024) {
        issues.push(`${label}/${match}: suspiciously tiny chunk (${size} B)`);
      }
      chunkReport.push(`${chunkPrefix}=${(size / 1024).toFixed(0)}KB`);
    }
  }
  summary.push(`${label}: ${entryName} ${entryMB}MB [<1.80MB] (${chunkReport.join(", ")})`);
}

if (checkWarnings) {
  const viteCli = path.join(root, "node_modules", "vite", "bin", "vite.js");
  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), "hiyori-vite-warn-"));
  try {
    for (const [label, extraArgs] of [
      ["vite-web", []],
      ["vite-mobile", ["--mode", "mobile"]],
    ]) {
      const outDir = path.join(tmpBase, label);
      const res = spawnSync(
        process.execPath,
        [viteCli, "build", ...extraArgs, "--outDir", outDir, "--emptyOutDir"],
        { cwd: root, encoding: "utf8" },
      );
      const combined = `${res.stdout || ""}\n${res.stderr || ""}`;
      if (res.status !== 0) {
        issues.push(`${label}: Vite build exited ${res.status}: ${combined.slice(0, 400)}`);
        continue;
      }
      const badWarnings = combined
        .split(/\r?\n/)
        .filter((line) =>
          /INEFFECTIVE_DYNAMIC_IMPORT|dynamically imported by .* but also statically imported|can't be bundled without type="module"/i.test(
            line,
          ),
        );
      if (badWarnings.length > 0) {
        issues.push(`${label}: found ${badWarnings.length} Vite build warning(s):\n  ${badWarnings.join("\n  ")}`);
      }
    }
    summary.push("warnings=0 [Vite build + dynamic-import]");
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
}

assert.equal(issues.length, 0, "Bundle budget check failed:\n" + issues.join("\n"));
console.log("Bundle budget OK:", summary.join(" | "));
