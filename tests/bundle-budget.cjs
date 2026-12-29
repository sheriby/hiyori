// Enforce cold-start JS bundle size budget (< 1.8 MB main entry) and mandatory async code-splitting chunks
// (level-n4, level-n3, level-n2, pitch-data) whenever dist-web/ or dist/ build outputs exist.
// Pass --require in post-build CI to fail if neither build directory is present.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const requireBuild = process.argv.includes("--require");
const MAX_ENTRY_BYTES = 1.8 * 1024 * 1024; // 1.8 MB uncompressed budget
const REQUIRED_CHUNKS = ["level-n4", "level-n3", "level-n2", "pitch-data"];

const targets = [
  { label: "dist-web", dir: path.join(root, "dist-web", "app") },
  { label: "dist", dir: path.join(root, "dist", "app") },
].filter((t) => fs.existsSync(t.dir));

if (targets.length === 0) {
  if (requireBuild) {
    assert.fail("bundle-budget --require: neither dist-web/app nor dist/app exists");
  }
  console.log("Bundle budget skipped (no dist-web/app or dist/app built yet; pass --require after build)");
  process.exit(0);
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

assert.equal(issues.length, 0, "Bundle budget check failed:\n" + issues.join("\n"));
console.log("Bundle budget OK:", summary.join(" | "));
