// Cross-level semantic invariants & regression gate covering N5 v4, N4, N3, and N2.
// Zero skips: checks compiled contracts, rendered packQuestions across all 4 levels (63 lessons, 1,560 questions),
// answerExplanation Latin-token preservation, dirty ruby/Chinese gloss parens, TTS double-read patterns, and N5 katakana whitelist.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { pathToFileURL } = require("node:url");
const { compileLevel, loadManifest } = require("../scripts/course-compiler.cjs");
const { createAnnotator } = require("../scripts/ruby-annotator.cjs");
const { recordingsForLevel } = require("../scripts/level-recordings.cjs");
const { annotatedPair } = require("../scripts/voice-data.cjs");

const root = path.resolve(__dirname, "..");

const VALID_KINDS = new Set([
  "词汇",
  "语法",
  "词汇与语法",
  "句序排序",
  "阅读理解",
  "听力",
  "口语接话",
  "情景应答",
  "综合运用",
  "专题",
]);

const BAD_KANA_PAREN_RE = /[（(][ぁ-んー]+[）)]/;
const BAD_CN_PAREN_RE =
  /[（(](?:酒店|留言板|公寓|服务台|展区|大厅|拖鞋|海报|拉杆|\{酒\|さけ\}\{店\|みせ\})[）)]|[（(][^）)]*[们这那为对欢进关开闭长说听读买卖问请谢馆车书电门习场实动时气间][^）)]*[）)]/;
const BAD_SYNTAX_RE = /\*\*|\{[^|{}]+$/;
const TTS_DUP_RE = /([ぁ-んァ-ヴー]{2,})（\1）/;

// Known historical N4 v2 etymology / kanji-reading notes kept intentionally in reading passages.
const N4_ALLOWED_KANA_PARENS = new Set([
  "明日（あす）",
  "家内（かない）",
  "御主人（ごしゅじん）",
]);

function checkCleanText(level, where, text) {
  if (!text) return;
  const s = String(text);
  assert.ok(!BAD_SYNTAX_RE.test(s), `[${level}] ${where} contains raw markdown or broken ruby: ${s}`);
  assert.ok(!BAD_CN_PAREN_RE.test(s), `[${level}] ${where} contains Chinese gloss paren: ${s}`);
  if (BAD_KANA_PAREN_RE.test(s)) {
    const plain = s.replace(/\{([^|{}]+)\|[^{}]+\}/g, "$1");
    const matches = [...plain.matchAll(/[一-龯々]+[（(][ぁ-んー]+[）)]/g)].map((m) => m[0]);
    const disallowed =
      level === "N4"
        ? matches.filter((m) => !N4_ALLOWED_KANA_PARENS.has(m))
        : matches.length
          ? matches
          : [plain.match(BAD_KANA_PAREN_RE)[0]];
    assert.equal(
      disallowed.length,
      0,
      `[${level}] ${where} contains inline kana paren ${disallowed.join(", ")}: ${s}`,
    );
  }
}

(async () => {
  // 1. Setup minimal browser globals so real ESM studyFlow.js executes cleanly
  const noopStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  const fakeEl = () => ({
    dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    style: {},
    setAttribute() {},
    querySelector: () => null,
    querySelectorAll: () => [],
  });
  globalThis.localStorage = noopStorage;
  globalThis.window = globalThis;
  globalThis.dispatchEvent = () => true;
  globalThis.addEventListener = () => {};
  globalThis.removeEventListener = () => {};
  globalThis.location = { hash: "", pathname: "/", search: "" };
  globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
  globalThis.document = {
    documentElement: fakeEl(),
    body: fakeEl(),
    querySelector: () => null,
    querySelectorAll: () => [],
    getElementById: () => null,
    createElement: () => fakeEl(),
  };
  globalThis.Audio = class {
    addEventListener() {}
    pause() {}
  };

  for (const name of [
    "core",
    "course-meta",
    "words",
    "grammar",
    "levels",
    "context",
    "plan",
    "n5",
    "passages",
    "voices",
    "tokens",
  ]) {
    const p = path.join(root, "data", name + ".js");
    assert.ok(fs.existsSync(p), `Missing runtime file: data/${name}.js`);
    vm.runInThisContext(fs.readFileSync(p, "utf8"), { filename: p });
  }

  const studyFlow = await import(pathToFileURL(path.join(root, "src/services/studyFlow.ts")).href);
  const courseStore = await import(pathToFileURL(path.join(root, "src/stores/useCourseStore.ts")).href);
  const dictApi = await import(pathToFileURL(path.join(root, "src/features/dictionary/dictionaryApi.ts")).href);

  // 1b. Permanent P0 guard (G6-05 4,109-word dictionary crash):
  // PLAN.length MUST equal owners.l.length (63) and EVERY word's wordSection / courseLocation / unitName
  // must stay strictly in bounds with 0 crashes & 0 undefined offsets BOTH on N5 cold start AND after all 4 stages load.
  function assertPlanAndWordLocations(phase) {
    assert.equal(
      courseStore.PLAN.length,
      courseStore.owners.l.length,
      `[${phase}] PLAN.length (${courseStore.PLAN.length}) must equal owners.l.length (${courseStore.owners.l.length})`,
    );
    assert.equal(
      courseStore.owners.l.length,
      63,
      `[${phase}] Expected 63 total lessons in owners.l, got ${courseStore.owners.l.length}`,
    );
    let checkedLocations = 0;
    for (let w = 0; w < courseStore.spellings.length; w++) {
      const loc = courseStore.wordSection(w);
      if (loc) {
        const [lessonIdx, groupIdx] = loc;
        assert.ok(
          Number.isInteger(lessonIdx) && lessonIdx >= 0 && lessonIdx < courseStore.owners.l.length,
          `[${phase}] wordSection(${w} ${courseStore.spellings[w]}) returned out-of-bounds lessonIdx=${lessonIdx} (owners.l.length=${courseStore.owners.l.length})`,
        );
        assert.ok(
          courseStore.owners.l[lessonIdx] != null,
          `[${phase}] owners.l[${lessonIdx}] is null/undefined for w=${w} (${courseStore.spellings[w]})`,
        );
        assert.ok(
          Number.isInteger(groupIdx) && groupIdx >= 0,
          `[${phase}] invalid groupIdx=${groupIdx} for w=${w} (${courseStore.spellings[w]})`,
        );
        const title = courseStore.unitName(lessonIdx);
        assert.ok(
          typeof title === "string" && title.length > 0 && !title.includes("undefined") && !title.includes("NaN"),
          `[${phase}] unitName(${lessonIdx}) invalid: ${title}`,
        );
        checkedLocations++;
      }
      const cl = dictApi.courseLocation(w);
      if (cl) {
        assert.ok(
          courseStore.owners.l[cl.lessonIndex] != null,
          `[${phase}] courseLocation(${w} ${courseStore.spellings[w]}) points to invalid lessonIndex=${cl.lessonIndex}`,
        );
        assert.ok(
          typeof cl.label === "string" && cl.label.length > 0 && !cl.label.includes("undefined") && !cl.label.includes("NaN"),
          `[${phase}] courseLocation(${w}) invalid label: ${cl.label}`,
        );
      }
    }
    return checkedLocations;
  }

  // Check Phase A: N5 cold-start placeholder state (before N4/N3/N2 lazy chunks load)
  const coldLocCount = assertPlanAndWordLocations("cold-start-N5");
  assert.ok(coldLocCount >= 500, `[cold-start-N5] Expected >=500 N5 wordSection entries, got ${coldLocCount}`);

  // Ensure all 4 levels (N5, N4, N3, N2) are mounted into coursePacks / LESSONS / PLAN
  for (const stage of [1, 2, 3]) {
    courseStore.loadLevel(stage);
    await courseStore.ensureStageLoaded(stage);
  }

  // Check Phase B: All 4 stages loaded — verify full 4-level wordSection/courseLocation/unitName and sentinel "約束"
  const fullLocCount = assertPlanAndWordLocations("all-stages-loaded");
  assert.ok(fullLocCount >= 2000 && fullLocCount > coldLocCount, `[all-stages-loaded] Expected >=2000 wordSection entries after loading N4-N2 (${fullLocCount} vs ${coldLocCount})`);
  const yakIds = courseStore.spellings
    .map((sp, idx) => (sp === "約束" ? idx : -1))
    .filter((idx) => idx >= 0);
  assert.ok(yakIds.length >= 1, "Expected 約束 in courseStore.spellings");
  for (const wid of yakIds) {
    const cl = dictApi.courseLocation(wid);
    if (cl) {
      assert.ok(courseStore.owners.l[cl.lessonIndex] != null, `約束 (w=${wid}) courseLocation out of bounds`);
      assert.ok(!cl.label.includes("undefined"), `約束 (w=${wid}) invalid label: ${cl.label}`);
    }
  }

  // 2. Verify packQuestions invariants across ALL 4 active levels (63 lessons: N5=24, N4=12, N3=12, N2=15)
  const ranges = [
    ["N5", 0, 24, [0, 1, 2, 3, 4]],
    ["N4", courseStore.offsets[1].l, 12, [4]],
    ["N3", courseStore.offsets[2].l, 12, [4]],
    ["N2", courseStore.offsets[3].l, 15, [4]],
  ];
  let totalLessons = 0;
  let totalQuestions = 0;
  let totalExams = 0;
  let totalReviews = 0;

  for (const [level, start, count, baseSections] of ranges) {
    for (let offset = 0; offset < count; offset++) {
      totalLessons++;
      const lessonIdx = start + offset;
      const isUnitEnd = offset % 3 === 2;
      const sections = isUnitEnd ? [...baseSections, 5] : baseSections;
      for (const sec of sections) {
        const qs = studyFlow.packQuestions(lessonIdx, sec);
        assert.ok(qs.length >= 1, `[${level}] L${offset + 1} sec ${sec} returned empty questions`);
        let readCount = 0;
        let audioCount = 0;
        let orderCount = 0;
        for (const [qi, q] of qs.entries()) {
          totalQuestions++;
          const tag = `[${level}] L${offset + 1} sec${sec} Q${qi + 1}`;
          assert.ok(VALID_KINDS.has(q.kind), `${tag} invalid kind: ${q.kind}`);
          if (q.kind === "阅读理解") {
            readCount++;
            assert.ok(Array.isArray(q.blocks) && q.blocks.length >= 1, `${tag} reading missing blocks`);
            assert.equal(q.clip, null, `${tag} reading must not have audio clip`);
          } else {
            assert.equal(q.blocks, null, `${tag} (${q.kind}) must not attach reading blocks`);
          }
          if (q.kind === "听力") {
            audioCount++;
            assert.ok(Boolean(q.clip), `${tag} listening missing audio clip`);
          }
          if (q.kind === "句序排序") orderCount++;
          assert.ok(Array.isArray(q.opts) && q.opts.length >= 3, `${tag} must have >=3 options`);
          assert.ok(q.opts.every((o) => typeof o === "string" && o.trim()), `${tag} has blank option`);
          assert.equal(new Set(q.opts).size, q.opts.length, `${tag} has duplicate options`);
          assert.ok(q.opts.includes(q.ans), `${tag} answer not in options`);
          assert.ok(typeof q.why === "string" && q.why.trim().length > 0, `${tag} missing explanation`);
        }
        if (sec === 4) {
          totalExams++;
          assert.ok(audioCount >= 1, `[${level}] L${offset + 1} exam must have >=1 listening question`);
          if (level === "N5") {
            assert.ok(readCount >= 1, `[${level}] L${offset + 1} exam must have >=1 reading question`);
          } else {
            assert.equal(qs.length, 12, `[${level}] L${offset + 1} exam must have 12 questions`);
            assert.equal(orderCount, 2, `[${level}] L${offset + 1} exam must have 2 ordering questions`);
          }
        }
        if (sec === 5) {
          totalReviews++;
          assert.ok(readCount >= 1, `[${level}] L${offset + 1} review must have >=1 reading question`);
          assert.ok(audioCount >= 1, `[${level}] L${offset + 1} review must have >=1 listening question`);
        }
      }
    }
  }
  assert.equal(totalLessons, 63, `Expected 63 lessons across N5-N2, got ${totalLessons}`);
  assert.equal(totalExams, 63, `Expected 63 exams across N5-N2, got ${totalExams}`);
  assert.equal(totalReviews, 21, `Expected 21 unit reviews across N5-N2, got ${totalReviews}`);
  assert.equal(totalQuestions, 1560, `Expected 1560 packQuestions across N5-N2, got ${totalQuestions}`);

  // 2b. answerExplanation must remap standalone option letters A-D without corrupting ATM/4MB/LED/B案
  const remapped = studyFlow.answerExplanation({
    original: ["opt0", "opt1", "opt2", "opt3"],
    opts: ["opt3", "opt2", "opt1", "opt0"],
    why: "在 ATM 取款、上传 4MB 文件或更换 LED 灯时，选 A（排 B 方案与 B案 混淆，选 D 也不符）。",
  });
  assert.ok(remapped.includes("ATM"), `answerExplanation corrupted ATM: ${remapped}`);
  assert.ok(remapped.includes("4MB"), `answerExplanation corrupted 4MB: ${remapped}`);
  assert.ok(remapped.includes("LED"), `answerExplanation corrupted LED: ${remapped}`);
  assert.ok(remapped.includes("B案"), `answerExplanation corrupted B案: ${remapped}`);
  assert.ok(remapped.includes("选 D"), `answerExplanation failed to remap A->D: ${remapped}`);

  // 3. Scan compiled text hygiene across ALL 4 active packs (N5, N4, N3, N2)
  const mountedPacks = courseStore.coursePacks();
  const packs = [
    ["N5", { stories: globalThis.STORIES, papers: globalThis.N5_PAPERS, reviews: globalThis.N5_REVIEWS }],
    ["N4", mountedPacks[1]],
    ["N3", mountedPacks[2]],
    ["N2", mountedPacks[3]],
  ];
  for (const [level, pack] of packs) {
    assert.ok(pack, `Missing pack for ${level}`);
    for (const [si, st] of (pack.stories || []).entries()) {
      if (!st) continue;
      (st.lines || []).forEach(([jp], li) => checkCleanText(level, `stories[${si}].lines[${li}]`, jp));
      (st.sources || []).forEach((src, bi) =>
        (src.headings || []).forEach((h, hi) => checkCleanText(level, `stories[${si}].sources[${bi}].h${hi}`, h)),
      );
      (st.passages || []).forEach((p, pi) =>
        (p.lines || []).forEach(([jp], li) => checkCleanText(level, `stories[${si}].passages[${pi}].lines[${li}]`, jp)),
      );
      (st.tasks || []).forEach((q, qi) =>
        (q.turns || []).forEach((t, ti) => checkCleanText(level, `stories[${si}].tasks[${qi}].t${ti}`, t.jp)),
      );
    }
    for (const [pi, p] of (pack.papers || []).entries()) {
      (p.blocks || []).forEach((b, bi) => {
        (b.headings || []).forEach((h, hi) => checkCleanText(level, `papers[${pi}].b${bi}.h${hi}`, h));
        (b.lines || []).forEach((l, li) => checkCleanText(level, `papers[${pi}].b${bi}.l${li}`, l));
      });
      (p.questions || []).forEach((q, qi) =>
        (q.turns || []).forEach((t, ti) => checkCleanText(level, `papers[${pi}].q${qi}.t${ti}`, t.jp)),
      );
    }
    for (const [ri, r] of (pack.reviews || []).entries()) {
      (r.blocks || []).forEach((b, bi) => {
        (b.headings || []).forEach((h, hi) => checkCleanText(level, `reviews[${ri}].b${bi}.h${hi}`, h));
        (b.lines || []).forEach((l, li) => checkCleanText(level, `reviews[${ri}].b${bi}.l${li}`, l));
      });
      (r.questions || []).forEach((q, qi) =>
        (q.turns || []).forEach((t, ti) => checkCleanText(level, `reviews[${ri}].q${qi}.t${ti}`, t.jp)),
      );
    }
  }

  // 4. N5 v4 TTS double-read guard & extra-katakana whitelist gate
  const n5Dir = path.join(root, "docs/n5/v4");
  const n5Manifest = loadManifest(n5Dir);
  const n5Pkg = compileLevel({ dir: n5Dir, manifest: n5Manifest });
  const { annotate } = createAnnotator({
    level: n5Manifest.level,
    extraWords: n5Pkg.extra,
    overrides: n5Manifest.rubyOverrides || {},
  });
  const { clips } = recordingsForLevel(n5Pkg, { prefix: "", annotate });
  for (const [clip, annotated] of clips) {
    // Exclude legitimate Japanese weekday paren e.g. ２５{日|にち}（{日|にち}）
    const { pair } = annotatedPair(annotated.replace(/（\{[日月火水木金土]\|[^}]+\}）/g, ""));
    assert.ok(!TTS_DUP_RE.test(pair[0]), `TTS duplicate ruby in ${clip}: ${pair[0]}`);
    assert.ok(!TTS_DUP_RE.test(pair[1]), `TTS duplicate kana in ${clip}: ${pair[1]}`);
  }

  const baseN5Words = vm.runInNewContext(
    fs.readFileSync(path.join(root, "data/words.js"), "utf8") + "\nN5_WORDS",
  );
  const n5BaseSet = new Set(baseN5Words.flatMap((w) => [w[0], w[1]]));
  const extraMap = new Map(n5Pkg.extra.map((e) => [e.id, e]));
  const cardSet = new Set();
  for (const l of n5Pkg.lessons) {
    const addId = (id) => {
      if (id.startsWith("W")) {
        const w = baseN5Words[Number(id.slice(1))];
        if (w) {
          cardSet.add(w[0]);
          cardSet.add(w[1]);
        }
      } else if (extraMap.has(id)) {
        const e = extraMap.get(id);
        cardSet.add(e.jp);
        cardSet.add(e.kana);
      }
    };
    l.dialogues.forEach((d) => d.words.forEach(addId));
    (l.reading.words || []).forEach(addId);
  }
  const allowedExtra = new Set(n5Manifest.allowedExtraKatakana || []);
  const unapproved = [];
  n5Pkg.lessons.forEach((l, li) => {
    l.dialogues.forEach((d, di) => {
      d.lines.forEach(([, jp], ji) => {
        const plain = String(jp || "").replace(/\{([^|{}]+)\|[^{}]+\}/g, "$1");
        for (const m of plain.matchAll(/[ァ-ヴー]{2,}/g)) {
          const w = m[0];
          if (!n5BaseSet.has(w) && !cardSet.has(w) && !allowedExtra.has(w)) {
            unapproved.push(`${String(li + 1).padStart(2, "0")}.${di + 1}#${ji + 1}: ${w}`);
          }
        }
      });
    });
  });
  assert.equal(
    unapproved.length,
    0,
    `Unapproved extra katakana in N5 v4 dialogues (replace or register in manifest.allowedExtraKatakana): ${unapproved.join("; ")}`,
  );

  console.log(
    `course-invariants OK: 4 levels (${totalLessons} lessons), ${totalExams} exams, ${totalReviews} reviews, ${totalQuestions} questions, ${clips.size} TTS pairs, ${allowedExtra.size} approved extra katakana`,
  );
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
