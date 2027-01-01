// Expressive Airy Bento & Android WebView 120fps redline compliance gate.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");

function collectFiles(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectFiles(full, acc);
    else if (/\.(?:scss|css|vue)$/.test(entry.name)) acc.push(full);
  }
  return acc;
}

function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|\s)\/\/.*$/gm, "$1");
}

function rel(file) {
  return path.relative(root, file).replace(/\\/g, "/");
}

const files = collectFiles(path.join(root, "src"));
const violations = [];

// 1. Zero live backdrop-filter blur anywhere in src/
for (const file of files) {
  const clean = stripComments(fs.readFileSync(file, "utf8"));
  if (/backdrop-filter\s*:/.test(clean)) {
    violations.push(`[backdrop-filter] ${rel(file)}`);
  }
}

// 2. Zero non-compositor transitions (box-shadow, width, height, top/bottom/left/right, border-radius, padding, all, shorthand bare duration)
const badTransitionRe =
  /transition\s*:[^;]*(?:box-shadow|\bwidth\b|\bheight\b|\bbottom\b|\btop\b|\bleft\b|\bright\b|border-radius|\bpadding\b|\ball\b)/;
const bareTransitionRe = /transition\s*:\s*[\d.]+m?s\b/;
for (const file of files) {
  const clean = stripComments(fs.readFileSync(file, "utf8"));
  if (badTransitionRe.test(clean)) {
    violations.push(`[non-compositor transition] ${rel(file)}`);
  }
  if (bareTransitionRe.test(clean)) {
    violations.push(`[bare transition shorthand] ${rel(file)}`);
  }
}

// 3. Zero persistent will-change
for (const file of files) {
  const clean = stripComments(fs.readFileSync(file, "utf8"));
  if (/\bwill-change\s*:/.test(clean)) {
    violations.push(`[will-change] ${rel(file)}`);
  }
}

// 4. Zero .5px font sizes
for (const file of files) {
  const clean = stripComments(fs.readFileSync(file, "utf8"));
  if (/font-size\s*:\s*\d+\.5px\b/.test(clean)) {
    violations.push(`[half-px font-size] ${rel(file)}`);
  }
}

// 5. Mobile #app.study (root element itself) padding-top must always preserve var(--safe-top)
const mobileDir = path.join(root, "src/styles/mobile");
for (const entry of fs.readdirSync(mobileDir)) {
  if (!entry.endsWith(".scss")) continue;
  const full = path.join(mobileDir, entry);
  const clean = stripComments(fs.readFileSync(full, "utf8"));
  const blockRe = /([^{}]*#app\.study(?:\:[a-z-]+\([^)]*\)|\[[^\]]+\])*\s*)\{([^}]*)\}/g;
  let m;
  while ((m = blockRe.exec(clean))) {
    const [, sel, body] = m;
    if (/#app\.study\s+/.test(sel)) continue;
    const pt = body.match(/padding-top\s*:\s*([^;]+)/);
    if (pt && !pt[1].includes("--safe-top")) {
      violations.push(`[safe-top wipeout] ${rel(full)} (${sel.trim()}): padding-top: ${pt[1].trim()}`);
    }
  }
}

// 6. Sticky headers using --safe-top must declare flex-shrink: 0
for (const file of files) {
  const clean = stripComments(fs.readFileSync(file, "utf8"));
  const blockRe = /([^{}]+)\{([^}]*--safe-top[^}]*)\}/g;
  let m;
  while ((m = blockRe.exec(clean))) {
    const [, sel, body] = m;
    if (!/position\s*:\s*sticky\b/.test(body)) continue;
    if (!/padding(?:-top)?\s*:[^;]*--safe-top/.test(body)) continue;
    if (!/flex-shrink\s*:\s*0|flex\s*:\s*0\s+0/.test(body)) {
      violations.push(`[sticky safe-top missing flex-shrink: 0] ${rel(file)} (${sel.trim()})`);
    }
  }
}

// 7. Segmented control active states must use --control-thumb (never --surface)
const segChecks = [
  "src/components/WordPosBar.vue",
  "src/components/study/grammarGuideBody.scss",
  "src/views/VocabBookView.vue",
  "src/views/kanaLabView.scss",
  "src/views/wordGuideView.scss",
];
for (const relPath of segChecks) {
  const clean = stripComments(fs.readFileSync(path.join(root, relPath), "utf8"));
  const activeRe = /&\.active\s*\{([^}]*)\}/g;
  let m;
  while ((m = activeRe.exec(clean))) {
    if (/background(?:-color)?\s*:\s*var\(--surface\)/.test(m[1])) {
      violations.push(`[dark seg 1.10:1 bug] ${relPath}: &.active uses var(--surface) instead of var(--control-thumb)`);
    }
  }
}

// 8. Global furigana must use native ruby/rt (position: absolute on <rt> drifts left in macOS WKWebView / WebKit)
const studyCore = stripComments(fs.readFileSync(path.join(root, "src/styles/features/_study-core.scss"), "utf8"));
assert.match(studyCore, /ruby-align\s*:\s*center/, "_study-core.scss must use native ruby-align: center");
assert.match(studyCore, /ruby-position\s*:\s*over/, "_study-core.scss must use native ruby-position: over");
assert.doesNotMatch(studyCore, /rt\s*\{[^}]*position\s*:\s*absolute/, "_study-core.scss must not position: absolute <rt> (breaks macOS WebKit)");

// 9. Android & HTML cold-start canvas color sync
const indexHtml = fs.readFileSync(path.join(root, "index.html"), "utf8");
assert.match(indexHtml, /#f7fafe/i, "index.html light theme-color must match --canvas (#f7fafe)");
assert.match(indexHtml, /#0b0b0d/i, "index.html dark cold-start style must match --canvas (#0b0b0d)");

assert.deepEqual(
  violations,
  [],
  `Expressive Airy Bento redline violations:\n${violations.join("\n")}`,
);

console.log(
  `Expressive Airy Bento redlines OK (${files.length} style/vue files: 0 backdrop-filter, 0 layout/shadow transitions, 0 will-change, 0 .5px font-sizes, safe-top & dark seg guards passed)`,
);
