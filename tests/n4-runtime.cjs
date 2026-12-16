// Real N4 v2 end-to-end runtime, cover, speaker, audio, and progress validation.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const meta = require("../data/course-meta.js");
const { requiredBundledFiles } = require("../scripts/build-audio.cjs");
const { lookup, styles } = require("../scripts/voice-data.cjs");

// 1. Verify N4 v2 assets (3 seamless cover sheets + Miori avatar)
assert.ok(fs.existsSync(path.join(root, "assets/avatar-miori.jpg")), "Missing assets/avatar-miori.jpg");
for (const sheet of meta.n4Covers.sheets) {
  const filePath = path.join(root, "assets", sheet);
  assert.ok(fs.existsSync(filePath), "Missing cover sheet " + sheet);
  const buf = fs.readFileSync(filePath);
  assert.equal(buf[0], 0xff, sheet + " must be JPEG");
  assert.equal(buf[1], 0xd8, sheet + " must be JPEG");
  assert.ok(buf.length > 50000, sheet + " unexpectedly small");
}

// 2. Verify all N4 v2 audio manifest entries resolve to valid voice styles + text/kana
const { files, localClips } = requiredBundledFiles(path.join(root, "docs/n4/v2"));
assert.ok(files.length > 2000, `Expected >2000 N4 clips, got ${files.length}`);
const serverWhitelistRe = /^assets\/voices\/(\d{1,3})\/(?:demo|sample|[wdgx]\d+|[lkps]\d+-\d+)\.mp3$/;
const usedActors = new Set();
for (const rel of files) {
  const m = serverWhitelistRe.exec(rel);
  assert.ok(m, `N4 audio path ${rel} must satisfy server.cjs whitelist`);
  assert.ok(styles.has(m[1]), `N4 voice actor ${m[1]} must exist in voice-data styles`);
  usedActors.add(Number(m[1]));
  const clip = path.basename(rel, ".mp3");
  const pair = localClips.get(clip) || lookup(clip);
  assert.ok(pair && pair[0] && pair[1], `N4 clip ${clip} (${rel}) must resolve text + kana`);
}
assert.ok(usedActors.has(46), "N4 audio must include Miori voice ID 46");

// 3. Mount real N5 + N4 packs into courseStore + StudyPack
const readData = (name) => fs.readFileSync(path.join(root, "data", name + ".js"), "utf8");
const { courseStoreCode } = require("./helpers/load-course-store.cjs");
const initCode = courseStoreCode();

const sandbox = {
  route: "point",
  part: 0,
  stage: 1,
  showRuby: true,
  db: { topics: [] },
  location: { hash: "#point/108/24/0/0" },
  HIYORI_META: meta,
  console,
  esc: (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;"),
  pad: (n) => String(n).padStart(2, "0"),
  link: (t, h, c) => `<a href="#${h}" class="${c || ""}">${t}</a>`,
  btn: (t, a, c) => `<button data-do="${a}" class="${c || ""}">${t}</button>`,
  icon: (k) => `<i class="ico-${k}"></i>`,
  aud: (id, l) => `<button data-do="audio:${id}">${l}</button>`,
  mixedText: (s) => String(s || ""),
  passageText: (s) => String(s || "").replace(/\{([^|{}]+)\|[^{}]+\}/g, "$1"),
  ruby: (s) => String(s || "").replace(/\{([^|{}]+)\|[^{}]+\}/g, "$1"),
  star: () => "",
  coverStyle: () => "",
  stepUrl: (i, step) => `step/${i}/${step}`,
  stopSound: () => {},
  render: () => {},
  toast: () => {},
  activity: () => {},
  save: () => {},
};
vm.createContext(sandbox);

for (const name of ["words", "grammar", "levels", "context", "plan", "n5", "n4-pack"]) {
  vm.runInContext(readData(name), sandbox, { filename: `data/${name}.js` });
}
vm.runInContext(
  initCode +
    "\n;globalThis.__out = { COURSE_PACKS, WORDS, GRAMMAR, LESSONS, PLAN, offsets, owners, extraVoices, packMounted };",
  sandbox,
);

const { COURSE_PACKS, WORDS, GRAMMAR, LESSONS, PLAN, offsets, owners, extraVoices, packMounted } =
  sandbox.__out;

assert.ok(packMounted.has(1), "Stage 1 (N4) must be mounted");
assert.equal(COURSE_PACKS[1].level, "N4");
assert.equal(COURSE_PACKS[1].lessonCount, 24);
assert.equal(COURSE_PACKS[1].stories.length, 144);
assert.equal(COURSE_PACKS[1].papers.length, 24);
assert.equal(COURSE_PACKS[1].reviews.length, 8);
assert.equal(COURSE_PACKS[1].themes.length, 7);
assert.ok(COURSE_PACKS[1].contextual.length >= 0, "Contextual words array present");
assert.equal(LESSONS.length, 84, "24 N5 + 24 N4 + 18 N3 + 18 N2 = 84 lessons");
assert.equal(PLAN.length, 84);
assert.equal(offsets[1].l, 24);
assert.equal(offsets[2].l, 48);
assert.equal(owners.l[24], 1);
assert.equal(owners.l[47], 1);
assert.equal(owners.l[48], 2);

// Verify all 14 N4 X words mounted with voice slots 11000..11013
const n4ExtraSlots = [...extraVoices.values()].filter((v) => v >= 11000 && v < 12000).sort((a, b) => a - b);
assert.deepEqual(
  n4ExtraSlots,
  Array.from({ length: 14 }, (_, i) => 11000 + i),
);

// Verify every N4 PLAN entry references valid stage-1 global word & grammar IDs
const seenN4Words = new Set();
const seenN4Grammar = new Set();
for (let i = 24; i < 48; i++) {
  assert.equal(PLAN[i].length, 4, `Lesson ${i} should have 4 sections`);
  for (const [ws, gs] of PLAN[i]) {
    for (const w of ws) {
      assert.equal(owners.w[w], 1, `Word ${w} in lesson ${i} must belong to N4`);
      assert.ok(WORDS[w]?.[0], `Word ${w} must exist`);
      seenN4Words.add(w);
    }
    for (const g of gs) {
      assert.equal(owners.g[g], 1, `Grammar ${g} in lesson ${i} must belong to N4`);
      assert.ok(GRAMMAR[g]?.[0], `Grammar ${g} must exist`);
      seenN4Grammar.add(g);
    }
  }
}
assert.equal(
  seenN4Words.size + COURSE_PACKS[1].contextual.length,
  644,
  "All 630 N4_WORDS + 14 X words = 644 covered across flashcards + contextual",
);
for (const w of COURSE_PACKS[1].contextual) {
  assert.equal(owners.w[w], 1, `Contextual word ${w} must belong to N4`);
  assert.ok(!seenN4Words.has(w), `Contextual word ${w} must not overlap with flashcards`);
}
assert.equal(seenN4Grammar.size, 98, "All 98 N4_GRAMMAR covered");

// Verify theme backlinks handle sparse themeUnits [0, 1, 3, 4, 5, 6, 7] (Unit 3 has no theme)
globalThis.HIYORI_META = meta;
for (const name of ["words", "grammar", "levels", "context", "plan", "n5", "n4-pack"]) {
  vm.runInThisContext(readData(name), { filename: `data/${name}.js` });
}
const { resolvePackTheme } = require("../src/utils/studyPackFormat.ts");

const u1 = resolvePackTheme(COURSE_PACKS[1], 0); // L01 -> Unit 1 -> Theme 01 (idx 0)
assert.ok(u1, "N4 Unit 1 must resolve a theme");
assert.equal(u1.href, "#topic/N4/0", "N4 Unit 1 must link to #topic/N4/0");
assert.ok(u1.label.startsWith("回看专题 01 · "), "N4 Unit 1 backlink label");

const u3 = resolvePackTheme(COURSE_PACKS[1], 6); // L07 -> Unit 3 -> NO theme
assert.equal(u3, null, "N4 Unit 3 has no theme and must return null");

const u4 = resolvePackTheme(COURSE_PACKS[1], 9); // L10 -> Unit 4 -> Theme 03 (idx 2)
assert.ok(u4, "N4 Unit 4 must resolve a theme");
assert.equal(u4.href, "#topic/N4/2", "N4 Unit 4 must link to #topic/N4/2 (not /3)");
assert.ok(u4.label.startsWith("回看专题 03 · "), "N4 Unit 4 backlink label should be 专题 03");

// Verify core/progress.ts validates N4 prefixed sentence stars
const { openProgress } = require("../core/progress.ts");
const mem = new Map();
const store = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, v) };
const limits = {
  w: WORDS.length,
  g: GRAMMAR.length,
  l: LESSONS.length,
  sections: PLAN.map(() => 6),
  lines: {
    s: COURSE_PACKS[0].stories.map((st) => st.lines.length),
    "n4-s": COURSE_PACKS[1].stories.map((st) => st.lines.length),
    p: [],
    l: LESSONS.map((r) => r[3].length),
  },
};
const p1 = openProgress(() => store, "test-n4", limits);
p1.state.stars.push("n4-s0-0", "s0-0");
assert.equal(p1.save(), true);
const p2 = openProgress(() => store, "test-n4", limits);
assert.equal(p2.readOnly, false, "Reloading progress with n4-s0-0 star must succeed");
assert.deepEqual(p2.state.stars, ["n4-s0-0", "s0-0"]);

console.log(
  `n4-runtime v2 OK: 24 lessons, 7 themes, 8 reviews, 644 words, 98 grammar, ${files.length} audio clips, sparse theme routing & stars verified`,
);
