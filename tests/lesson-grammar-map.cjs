const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { getGrammarGuideMap } = require("../src/domain/grammarGuide/index.ts");
const N5_GRAMMAR_GUIDE = getGrammarGuideMap(0);
const {
  getLessonGrammarTable,
  resolveHighlightRange,
  resolveMappingSpans,
  extractDialogueHighlights,
} = require("../src/domain/lessonGrammarMap.ts");
const N5_LESSON_GRAMMAR_MAP = getLessonGrammarTable(0);
const extractN5DialogueHighlights = (l, sec, line, t) =>
  extractDialogueHighlights(l, sec, line, t, 0);

const ctx = { console };
for (const f of [
  "data/course-meta.js",
  "data/words.js",
  "data/grammar.js",
  "data/levels.js",
  "data/context.js",
  "data/plan.js",
  "data/n5.js",
  "data/passages.js",
]) {
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, "..", f), "utf8"),
    ctx,
  );
}
vm.runInNewContext("globalThis.__ST = STORIES;", ctx);
const stories = ctx.__ST;
const plain = (s) => String(s || "").replace(/\{([^|{}]+)\|[^{}]+\}/g, "$1");

const seenKeys = new Set();
let ruleCount = 0;
let mappedCount = 0;

for (const [li, st] of stories.entries()) {
  if (!st?.rules) continue;
  const lessonIdx = Math.floor(li / 6);
  const sectionIdx = li % 6;
  for (const [ruleIdx] of st.rules.entries()) {
    const key = `${lessonIdx}-${sectionIdx}-${ruleIdx}`;
    seenKeys.add(key);
    ruleCount++;
    assert.ok(
      Object.hasOwn(N5_LESSON_GRAMMAR_MAP, key),
      `Missing N5_LESSON_GRAMMAR_MAP entry for ${key}`,
    );
    const entry = N5_LESSON_GRAMMAR_MAP[key];
    if (entry.g === null) {
      if (entry.line != null) {
        assert.ok(
          Number.isInteger(entry.line) && entry.line >= 0 && entry.line < st.lines.length,
          `${key} has invalid fallback line index ${entry.line}`,
        );
        const lineText = plain(st.lines[entry.line][0]);
        if (entry.highlights?.length || entry.highlight) {
          const spans = resolveMappingSpans(lineText, entry);
          assert.ok(spans.length >= 1, `${key} fallback highlight(s) not found in "${lineText}"`);
        }
      }
      continue;
    }
    mappedCount++;
    assert.ok(
      N5_GRAMMAR_GUIDE[entry.g],
      `${key} references missing N5_GRAMMAR_GUIDE id ${entry.g}`,
    );
    assert.ok(
      Number.isInteger(entry.line) && entry.line >= 0 && entry.line < st.lines.length,
      `${key} has invalid line index ${entry.line}`,
    );
    const lineText = plain(st.lines[entry.line][0]);
    const spans = resolveMappingSpans(lineText, entry);
    assert.ok(spans.length >= 1, `${key} mapped highlight(s) not found in "${lineText}"`);
    if (!entry.highlights?.length) {
      assert.ok(
        typeof entry.highlight === "string" && entry.highlight.length > 0,
        `${key} missing highlight string`,
      );
      assert.equal(lineText.slice(spans[0].at, spans[0].at + spans[0].len), entry.highlight);
    }
  }
}

const extraKeys = Object.keys(N5_LESSON_GRAMMAR_MAP).filter(
  (k) => !seenKeys.has(k),
);
assert.deepEqual(extraKeys, [], `Stale keys in N5_LESSON_GRAMMAR_MAP: ${extraKeys}`);

// Strict context failure must return [] (never fall back to global indexOf).
assert.deepEqual(resolveHighlightRange("おはよう！わたしは心羽です", "は", "存在しない文脈"), []);

// Verify dialogue highlights across all 96 N5 dialogue scenes.
const getTexts = (lessonIdx, sectionIdx) => {
  const st = stories[lessonIdx * 6 + sectionIdx];
  return st.lines.map(([jp], lineIdx) => {
    const t = plain(jp);
    return extractN5DialogueHighlights(lessonIdx, sectionIdx, lineIdx, t).map((sp) =>
      t.slice(sp.at, sp.at + sp.len),
    );
  });
};
for (let l = 0; l < 24; l++) {
  for (let sec = 0; sec < 4; sec++) {
    const st = stories[l * 6 + sec];
    for (let j = 0; j < st.lines.length; j++) {
      const t = plain(st.lines[j][0]);
      const spans = extractN5DialogueHighlights(l, sec, j, t);
      let prevEnd = -1;
      for (const sp of spans) {
        assert.ok(sp.at >= prevEnd && sp.len > 0 && sp.at + sp.len <= t.length,
          `Invalid/overlapping span in L${l + 1}S${sec + 1} line ${j}: ${JSON.stringify(sp)}`);
        assert.ok(sp.len <= 16,
          `Overlong span (${sp.len}) in L${l + 1}S${sec + 1} line ${j}: "${t.slice(sp.at, sp.at + sp.len)}"`);
        prevEnd = sp.at + sp.len;
      }
    }
  }
}
const l5s1 = getTexts(4, 0).flat();
assert.ok(l5s1.includes("へ"), `L05S1 should highlight へ, got ${JSON.stringify(l5s1)}`);
assert.ok(!l5s1.includes("行きます"), `L05S1 must not highlight 行きます, got ${JSON.stringify(l5s1)}`);
const l4s4 = getTexts(3, 3).flat();
assert.ok(l4s4.includes("と"), `L04S4 should highlight と, got ${JSON.stringify(l4s4)}`);
assert.ok(!l4s4.includes("七瀬先輩"), `L04S4 must not highlight 七瀬先輩, got ${JSON.stringify(l4s4)}`);
const l1s4 = getTexts(0, 3).flat();
assert.ok(l1s4.includes("だれですか"), `L01S4 should highlight だれですか, got ${JSON.stringify(l1s4)}`);
assert.ok(!getTexts(13, 0).flat().includes("みんな"), "L14S1 must not highlight みんな");
assert.ok(!getTexts(19, 0).flat().includes("わあ"), "L20S1 must not highlight わあ");

console.log(
  `N5 lesson grammar map OK: ${ruleCount} rules checked (${mappedCount} mapped, ${ruleCount - mappedCount} fallback) + 96 dialogue highlight scenes`,
);
