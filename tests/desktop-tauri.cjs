const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { statements } = require("../scripts/lookup.cjs");

const root = path.resolve(__dirname, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const tauriConf = JSON.parse(
  fs.readFileSync(path.join(root, "src-tauri", "tauri.conf.json"), "utf8"),
);
const cargoToml = fs.readFileSync(
  path.join(root, "src-tauri", "Cargo.toml"),
  "utf8",
);

// 1. Version parity across package.json, tauri.conf.json and Cargo.toml
assert.equal(tauriConf.version, pkg.version, "tauri.conf.json version must match package.json");
assert.match(
  cargoToml,
  new RegExp(`^version = "${pkg.version.replaceAll(".", "\\.")}"$`, "m"),
  "Cargo.toml version must match package.json",
);
assert.match(cargoToml, /^\[profile\.release\]/m, "Cargo.toml must configure [profile.release]");
assert.match(cargoToml, /^lto = true$/m, "Cargo.toml release profile must enable lto");
assert.match(cargoToml, /^strip = true$/m, "Cargo.toml release profile must enable strip");

// 1a. Tauri v2 auto-injects a nonce into style-src for inline <style> tags;
// without style-src-attr 'unsafe-inline', WebKit drops inline style="" attrs
// (including cover sprites and display:contents helpers). #vue-root must also
// be styled in CSS rather than relying on an inline style attribute.
const csp = String(tauriConf?.app?.security?.csp || "");
assert.ok(
  csp.includes("style-src-attr 'unsafe-inline'"),
  "tauri.conf.json CSP must include style-src-attr 'unsafe-inline' alongside Tauri auto-nonced style-src",
);
const resetScss = fs.readFileSync(
  path.join(root, "src", "styles", "base", "_reset.scss"),
  "utf8",
);
assert.match(
  resetScss,
  /#vue-root\s*\{[^}]*display:\s*contents\b/,
  "src/styles/base/_reset.scss must style #vue-root { display: contents }",
);
const indexHtml = fs.readFileSync(path.join(root, "index.html"), "utf8");
assert.doesNotMatch(
  indexHtml,
  /<div\s+id=["']vue-root["'][^>]*\bstyle=/i,
  "index.html #vue-root must not rely on an inline style attribute",
);

// 1b. Cross-platform GitHub Actions workflows
const desktopTargets = [
  "aarch64-apple-darwin",
  "x86_64-apple-darwin",
  "x86_64-pc-windows-msvc",
  "x86_64-unknown-linux-gnu",
];
const ciYml = fs.readFileSync(path.join(root, ".github", "workflows", "ci.yml"), "utf8");
assert.match(ciYml, /branches:\s*\[main,\s*dev\]/, "ci.yml must run on pushes to both main and dev");
assert.match(ciYml, /^  desktop:/m, "ci.yml must include desktop job");
assert.match(ciYml, /desktop-tauri\.cjs --require-bundle/, "ci.yml desktop job must verify staged desktop bundle with --require-bundle");
assert.match(ciYml, /cargo test --lib/, "ci.yml desktop job must run Rust unit tests");
assert.match(ciYml, /cargo clippy .*-- -D warnings/, "ci.yml desktop job must enforce clippy -D warnings");
assert.match(ciYml, /tauri build --no-bundle/, "ci.yml desktop job must verify release compilation");

const desktopAppYml = fs.readFileSync(
  path.join(root, ".github", "workflows", "desktop-app.yml"),
  "utf8",
);
assert.match(desktopAppYml, /^  workflow_dispatch:/m, "desktop-app.yml must use workflow_dispatch");
assert.match(
  desktopAppYml,
  /github\.ref == 'refs\/heads\/main'/,
  "desktop-app.yml must restrict manual builds to main",
);
assert.doesNotMatch(
  desktopAppYml,
  /contents: write|gh release|git tag|^  push:/m,
  "desktop-app.yml must stay read-only",
);
for (const target of desktopTargets) {
  assert.ok(desktopAppYml.includes(target), `desktop-app.yml must include target ${target}`);
}
for (const match of desktopAppYml.matchAll(/uses:\s*([^\s]+)/g)) {
  assert.match(
    match[1],
    /@[a-f0-9]{40}$/,
    `desktop-app.yml action must be pinned to 40-char SHA: ${match[1]}`,
  );
}

const releaseYml = fs.readFileSync(
  path.join(root, ".github", "workflows", "release.yml"),
  "utf8",
);
assert.match(releaseYml, /^  build-desktop:/m, "release.yml must include build-desktop job");
assert.match(
  releaseYml,
  /needs:\s*\[verify,\s*build-android,\s*build-desktop\]/,
  "release.yml publish must wait for verify, build-android, and build-desktop",
);
for (const target of desktopTargets) {
  assert.ok(releaseYml.includes(target), `release.yml must include target ${target}`);
}

// 2. Exact SQL allowlist parity between scripts/lookup.cjs and src-tauri/src/lexicon.rs
const lexiconRs = fs.readFileSync(
  path.join(root, "src-tauri", "src", "lexicon.rs"),
  "utf8",
);
for (const [key, sql] of Object.entries(statements)) {
  const constName = `STATEMENT_${key.toUpperCase()}`;
  const expected = `pub const ${constName}: &str = "${sql}";`;
  assert.ok(
    lexiconRs.includes(expected),
    `src-tauri/src/lexicon.rs must define exact SQL for ${key}: ${expected}`,
  );
}

// 3. Validate staged desktop bundle (hard-fail when --require-bundle is passed in CI / release builds)
const requireBundle = process.argv.includes("--require-bundle");
const desktopOut = path.join(root, "dist-desktop");
const resourcesOut = path.join(root, "src-tauri", "resources");
if (requireBundle) {
  assert.ok(fs.existsSync(desktopOut), "dist-desktop/ missing (--require-bundle)");
  assert.ok(fs.existsSync(resourcesOut), "src-tauri/resources/ missing (--require-bundle)");
}
if (fs.existsSync(desktopOut)) {
  assert.ok(fs.existsSync(path.join(desktopOut, "index.html")), "dist-desktop/index.html missing");
  assert.ok(fs.existsSync(path.join(desktopOut, "app")), "dist-desktop/app missing");
  assert.ok(fs.existsSync(path.join(desktopOut, "data", "core.js")), "dist-desktop/data/core.js missing");
  assert.equal(
    fs.existsSync(path.join(desktopOut, "data", "advanced.js")),
    false,
    "dist-desktop must exclude uncompiled data/advanced.js",
  );
  assert.equal(
    fs.existsSync(path.join(desktopOut, "data", "n4.js")),
    false,
    "dist-desktop must exclude uncompiled data/n4.js",
  );
  assert.equal(
    fs.existsSync(path.join(desktopOut, "assets", "voices")),
    false,
    "dist-desktop/assets must not duplicate voices (they belong in src-tauri/resources/voices/)",
  );
}
if (fs.existsSync(resourcesOut)) {
  assert.ok(
    fs.existsSync(path.join(resourcesOut, "lexicon", "ja-zh.sqlite.gz")),
    "src-tauri/resources/lexicon/ja-zh.sqlite.gz missing",
  );
  assert.ok(
    fs.existsSync(path.join(resourcesOut, "lexicon", "lookup.json")),
    "src-tauri/resources/lexicon/lookup.json missing",
  );
  assert.ok(
    fs.existsSync(path.join(resourcesOut, "voices", "0", "k0-0.mp3")),
    "src-tauri/resources/voices/0/k0-0.mp3 missing",
  );
  assert.equal(
    fs.existsSync(path.join(resourcesOut, ".sbv2")),
    false,
    "src-tauri/resources must never include .sbv2 caches",
  );
}

console.log("Tauri desktop configuration and SQL allowlist OK");
