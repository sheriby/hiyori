// End-to-end ruby markup rendering guardrail across mixedText(), passageText(),
// ruby(), renderMaterials(), and all N4/N3/N2 course packs + Vue templates.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
// Forbid ANY stray `{` or `}` in rendered HTML (catches both unrendered `{a|b}` and broken `{a}` without `|`).
const RUBY_RE = /[{}]/;

function loadRuntimeGlobals() {
  const files = [
    "data/course-meta.js",
    "data/words.js",
    "data/grammar.js",
    "data/levels.js",
    "data/context.js",
    "data/plan.js",
    "data/n5.js",
    "data/passages.js",
    "data/voices.js",
    "data/tokens.js",
  ];
  const src =
    files.map((rel) => fs.readFileSync(path.join(root, rel), "utf8")).join("\n") +
    `\n;({
      HIYORI_META: typeof HIYORI_META !== "undefined" ? HIYORI_META : undefined,
      N5_WORDS: typeof N5_WORDS !== "undefined" ? N5_WORDS : undefined,
      N5_GRAMMAR: typeof N5_GRAMMAR !== "undefined" ? N5_GRAMMAR : undefined,
      N5_LESSONS: typeof N5_LESSONS !== "undefined" ? N5_LESSONS : undefined,
      N5_CLOZE: typeof N5_CLOZE !== "undefined" ? N5_CLOZE : undefined,
      N5_CUES: typeof N5_CUES !== "undefined" ? N5_CUES : undefined,
      N5_LISTEN: typeof N5_LISTEN !== "undefined" ? N5_LISTEN : undefined,
      levelData: typeof levelData !== "undefined" ? levelData : undefined,
      N5_AUDIO: typeof N5_AUDIO !== "undefined" ? N5_AUDIO : undefined,
      N5_THEMES: typeof N5_THEMES !== "undefined" ? N5_THEMES : undefined,
      N5_SPOKEN: typeof N5_SPOKEN !== "undefined" ? N5_SPOKEN : undefined,
      N5_GLOSS: typeof N5_GLOSS !== "undefined" ? N5_GLOSS : undefined,
      LEVELS: typeof LEVELS !== "undefined" ? LEVELS : undefined,
      COURSE_PACKS: typeof COURSE_PACKS !== "undefined" ? COURSE_PACKS : undefined,
      OFFSETS: typeof OFFSETS !== "undefined" ? OFFSETS : undefined,
      CONTEXT: typeof CONTEXT !== "undefined" ? CONTEXT : undefined,
      PLAN: typeof PLAN !== "undefined" ? PLAN : undefined,
      MAIN_SCENES: typeof MAIN_SCENES !== "undefined" ? MAIN_SCENES : undefined,
      STORIES: typeof STORIES !== "undefined" ? STORIES : undefined,
      PASSAGES: typeof PASSAGES !== "undefined" ? PASSAGES : undefined,
      PASSAGE_FOCUS: typeof PASSAGE_FOCUS !== "undefined" ? PASSAGE_FOCUS : undefined,
      VOICE_STYLES: typeof VOICE_STYLES !== "undefined" ? VOICE_STYLES : undefined,
      TOKEN_INDEX: typeof TOKEN_INDEX !== "undefined" ? TOKEN_INDEX : undefined,
    })`;
  const exported = vm.runInNewContext(src, {
    matchMedia: () => ({ matches: false, addEventListener() {} }),
  });
  for (const [k, v] of Object.entries(exported)) {
    if (v !== undefined) globalThis[k] = v;
  }
}

(async () => {
  loadRuntimeGlobals();

  const { mixedText, passageText, ruby } = await import(
    path.join(root, "src/utils/text.js")
  );
  const { renderMaterials } = await import(
    path.join(root, "src/utils/studyPackFormat.ts")
  );
  const { buildN4CoursePack } = await import(
    path.join(root, "src/domain/levels/n4/pack.ts")
  );
  const { buildN3CoursePack } = await import(
    path.join(root, "src/domain/levels/n3/pack.ts")
  );
  const { buildN2CoursePack } = await import(
    path.join(root, "src/domain/levels/n2/pack.ts")
  );

  const assertNoRubyLeak = (html, label) => {
    assert.ok(
      !RUBY_RE.test(html),
      `Unrendered ruby markup leaked in ${label}: ${html.slice(0, 160)}`,
    );
  };

  // 1. Unit tests for mixedText() with mixed Chinese + ruby + bold
  const sample1 = mixedText(
    "如「{今日|きょう}こそ{片付|かたづ}ける（今天一定要收拾完）」",
  );
  assert.ok(sample1.includes("<ruby>今日<rt>きょう</rt></ruby>"), sample1);
  assert.ok(sample1.includes("<ruby>片付<rt>かたづ</rt></ruby>"), sample1);
  assert.ok(sample1.includes("今天一定要收拾完"), sample1);
  assertNoRubyLeak(sample1, "mixedText sample1");
  assert.ok(
    !sample1.includes('data-word="今天一定要收拾完"'),
    "Pure Chinese clause must not be wrapped in data-word",
  );

  const sample2 = mixedText(
    "完整句子为「{回答|かいとう}を お {伝|つた}え しかねます。」和**加粗{言葉|ことば}**",
  );
  assert.ok(sample2.includes("<ruby>回答<rt>かいとう</rt></ruby>"), sample2);
  assert.ok(sample2.includes("<ruby>伝<rt>つた</rt></ruby>"), sample2);
  assert.ok(
    sample2.includes("<strong>") &&
      sample2.includes("<ruby>言葉<rt>ことば</rt></ruby>"),
    sample2,
  );
  assertNoRubyLeak(sample2, "mixedText sample2");

  const sample3 = mixedText("日期是{8月7日|はちがつなのか}，{１年|いちねん}後。");
  assert.ok(sample3.includes("<ruby>8月7日<rt>はちがつなのか</rt></ruby>"), sample3);
  assert.ok(sample3.includes("<ruby>１年<rt>いちねん</rt></ruby>"), sample3);
  assertNoRubyLeak(sample3, "mixedText sample3");

  // 2. Full render sweep across N4, N3 and N2 course packs
  let noteChecks = 0;
  let whyChecks = 0;
  let clozeChecks = 0;
  let materialChecks = 0;

  for (const [level, build] of [
    ["N4", buildN4CoursePack],
    ["N3", buildN3CoursePack],
    ["N2", buildN2CoursePack],
  ]) {
    const pack = build();
    for (const [si, story] of (pack.stories || []).entries()) {
      if (!story) continue;
      for (const [ri, rule] of (story.rules || []).entries()) {
        for (const [ni, note] of (rule.notes || []).entries()) {
          noteChecks++;
          assertNoRubyLeak(
            mixedText(note),
            `${level} story[${si}].rules[${ri}].notes[${ni}]`,
          );
        }
      }
      if (story.cloze) {
        clozeChecks++;
        assertNoRubyLeak(
          passageText(story.cloze.title),
          `${level} story[${si}].cloze.title`,
        );
        assertNoRubyLeak(
          ruby(story.cloze.author),
          `${level} story[${si}].cloze.author`,
        );
        for (const [gi, seg] of (story.cloze.segments || []).entries()) {
          if (seg.text) {
            assertNoRubyLeak(
              passageText(seg.text),
              `${level} story[${si}].cloze.segments[${gi}]`,
            );
          }
        }
        for (const [bi, blank] of (story.cloze.blanks || []).entries()) {
          for (const [oi, opt] of (blank.opts || []).entries()) {
            assertNoRubyLeak(
              ruby(opt),
              `${level} story[${si}].cloze.blanks[${bi}].opts[${oi}]`,
            );
          }
          if (blank.why) {
            assertNoRubyLeak(
              mixedText(blank.why),
              `${level} story[${si}].cloze.blanks[${bi}].why`,
            );
          }
        }
      }
      if (story.sources && story.lines) {
        materialChecks++;
        const blocks = story.sources.map(({ start, headings }, j) => ({
          headings,
          lines: story.lines
            .slice(start, story.sources[j + 1]?.start)
            .map((row) => row[0]),
        }));
        assertNoRubyLeak(
          renderMaterials(blocks, true),
          `${level} story[${si}].sources`,
        );
      }
      for (const [pi, p] of (story.passages || []).entries()) {
        if (p.sources && p.lines) {
          materialChecks++;
          const blocks = p.sources.map(({ start, headings }, j) => ({
            headings,
            lines: p.lines
              .slice(start, p.sources[j + 1]?.start)
              .map((row) => row[0]),
          }));
          assertNoRubyLeak(
            renderMaterials(blocks, true),
            `${level} story[${si}].passages[${pi}].sources`,
          );
        }
      }
    }
    for (const [pi, paper] of (pack.papers || []).entries()) {
      if (!paper) continue;
      for (const [qi, q] of (paper.questions || []).entries()) {
        if (q.why) {
          whyChecks++;
          assertNoRubyLeak(
            mixedText(q.why),
            `${level} papers[${pi}].questions[${qi}].why`,
          );
        }
      }
    }
    for (const [ri, review] of (pack.reviews || []).entries()) {
      if (!review) continue;
      if (review.blocks) {
        materialChecks++;
        assertNoRubyLeak(
          renderMaterials(review.blocks, true),
          `${level} reviews[${ri}].blocks`,
        );
      }
    }
  }

  // 3. Static template guardrails
  const clozeSrc = fs.readFileSync(
    path.join(root, "src/components/study/ClozeSheet.vue"),
    "utf8",
  );
  assert.doesNotMatch(clozeSrc, /esc\(cloze\.title\)/);
  assert.doesNotMatch(clozeSrc, /\{\{\s*cloze\.author\s*\}\}/);

  const packExSrc = fs.readFileSync(
    path.join(root, "src/components/study/PackExerciseSheet.vue"),
    "utf8",
  );
  assert.doesNotMatch(
    packExSrc,
    /esc\(q\.options\[/,
    "PackExerciseSheet must use readingOptionHtml() instead of plain esc(q.options[...])",
  );

  const topicSrc = fs.readFileSync(
    path.join(root, "src/views/TopicView.vue"),
    "utf8",
  );
  assert.doesNotMatch(
    topicSrc,
    /\{\{\s*opt\s*\}\}/,
    "TopicView must render quiz options via ruby(opt) instead of raw {{ opt }}",
  );

  // GrammarGuideBody wrong-answer feedback must parse ruby annotations via mixedText()/ruby() instead of raw {{ ... }}
  const guideBodySrc = fs.readFileSync(
    path.join(root, "src/components/study/GrammarGuideBody.vue"),
    "utf8",
  );
  assert.doesNotMatch(
    guideBodySrc,
    /\{\{[^}]*activeCheck\.opts\[activeCheck\.ans\][^}]*\}\}/,
    "GrammarGuideBody must not interpolate raw activeCheck.opts[activeCheck.ans] inside {{ ... }} (leaks {漢字|かな} on 203 Check questions)",
  );
  assert.match(
    guideBodySrc,
    /v-html="[^"]*(?:mixedText|ruby|passageText)\([^"]*activeCheck\.opts\[activeCheck\.ans\]/,
    "GrammarGuideBody wrong-answer feedback must render activeCheck.opts[activeCheck.ans] via v-html=mixedText/ruby/passageText(...)",
  );

  console.log(
    `Ruby rendering OK: ${noteChecks} rule notes, ${whyChecks} exam explanations, ${clozeChecks} cloze sheets, ${materialChecks} material blocks`,
  );
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
