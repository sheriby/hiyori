// End-to-end runtime, grammar/vocab coverage, preview-stage audio policy, and speaker validation for N3 v1 + N2 v1.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const meta = require("../data/course-meta.js");
const { compileLevel } = require("../scripts/course-compiler.cjs");

// 1. Verify activeStages & releasedStages contract (only N5 is officially released with Style-Bert-VITS2; N4/N3/N2 are preview)
assert.deepEqual(meta.activeStages, ["N5", "N4", "N3", "N2"]);
assert.deepEqual(meta.releasedStages, ["N5"]);
assert.equal(meta.levelSources.N3, "docs/n3/v1");
assert.equal(meta.levelSources.N2, "docs/n2/v1");

// 2. Verify all speakers in N3 & N2 resolve via HIYORI_META.voiceKeyFor
for (const dir of ["docs/n3/v1", "docs/n2/v1"]) {
  const pkg = compileLevel({ dir: path.join(root, dir) });
  for (const l of pkg.lessons) {
    for (const d of l.dialogues) {
      for (const [role] of d.lines) {
        assert.notEqual(meta.voiceKeyFor(role), null, `${dir} unresolved dialogue speaker: ${role}`);
      }
    }
    for (const t of l.speaking.turns) {
      assert.notEqual(meta.voiceKeyFor(t.role), null, `${dir} unresolved speaking speaker: ${t.role}`);
    }
  }
}

// 3. Mount all 4 packs (N5 + N4 + N3 + N2) into courseStore + StudyPack
const readData = (name) => fs.readFileSync(path.join(root, "data", name + ".js"), "utf8");
const { courseStoreCode } = require("./helpers/load-course-store.cjs");
const sandbox = {
  route: "point",
  part: 0,
  stage: 2,
  showRuby: true,
  db: { topics: [] },
  location: { hash: "#lessons" },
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

for (const name of ["words", "grammar", "levels", "context", "plan", "n5", "n4-pack", "n3-pack", "n2-pack"]) {
  vm.runInContext(readData(name), sandbox, { filename: `data/${name}.js` });
}
vm.runInContext(
  courseStoreCode() +
    "\n;globalThis.__out = { COURSE_PACKS, WORDS, GRAMMAR, LESSONS, PLAN, offsets, owners, packMounted, isPreviewStage, loadLevel };",
  sandbox,
);

const { COURSE_PACKS, WORDS, GRAMMAR, LESSONS, PLAN, offsets, owners, packMounted, isPreviewStage, loadLevel } =
  sandbox.__out;

assert.ok(packMounted.has(1) && packMounted.has(2) && packMounted.has(3), "N4, N3, N2 packs must all mount");
assert.equal(isPreviewStage(0), false, "N5 is officially released");
assert.equal(isPreviewStage(1), true, "N4 is preview");
assert.equal(isPreviewStage(2), true, "N3 is preview");
assert.equal(isPreviewStage(3), true, "N2 is preview");
assert.equal(LESSONS.length, 84, "24 N5 + 24 N4 + 18 N3 + 18 N2 = 84 lessons");
assert.equal(PLAN.length, 84);
assert.equal(offsets[2].l, 48);
assert.equal(offsets[3].l, 66);

for (const [stage, level, startLesson, count, gCount, wBaseCount, extraCount] of [
  [2, "N3", 48, 18, 101, 1659, 10],
  [3, "N2", 66, 18, 123, 1778, 10],
]) {
  loadLevel(stage);
  const pack = COURSE_PACKS[stage];
  assert.equal(pack.level, level);
  assert.equal(pack.lessonCount, count);
  assert.equal(pack.stories.length, count * 6);
  assert.equal(pack.papers.length, count);
  assert.equal(pack.reviews.length, 6);
  assert.equal(pack.themes.length, 6);

  const seenW = new Set();
  const seenG = new Set();
  for (let i = startLesson; i < startLesson + count; i++) {
    assert.equal(owners.l[i], stage);
    assert.equal(PLAN[i].length, 4);
    for (const [ws, gs] of PLAN[i]) {
      for (const w of ws) {
        assert.equal(owners.w[w], stage, `${level} word ${w} owner mismatch`);
        assert.ok(WORDS[w]?.[0], `${level} word ${w} must exist`);
        seenW.add(w);
      }
      for (const g of gs) {
        assert.equal(owners.g[g], stage, `${level} grammar ${g} owner mismatch`);
        assert.ok(GRAMMAR[g]?.[0], `${level} grammar ${g} must exist`);
        seenG.add(g);
      }
    }
  }
  assert.equal(seenW.size, 360 + extraCount, `${level} must cover 360 core + ${extraCount} X words`);
  assert.equal(seenG.size, gCount, `${level} must cover 100% of ${gCount} grammar points`);
}

// 4. Verify NO bundled Style-Bert-VITS2 audio manifests exist for preview stages N4/N3/N2
assert.ok(!fs.existsSync(path.join(root, "assets/n3-audio.json")), "N3 preview must NOT synthesize SBV2 audio");
assert.ok(!fs.existsSync(path.join(root, "assets/n2-audio.json")), "N2 preview must NOT synthesize SBV2 audio");

// 5. P0-1 regression: verify N4, N3, and N2 compiled furigana contain zero corrupted single-kanji stem misreadings or split compounds
for (const [label, file] of [
  ["N4", "data/n4-pack.js"],
  ["N3", "data/n3-pack.js"],
  ["N2", "data/n2-pack.js"],
]) {
  const raw = fs.readFileSync(path.join(root, file), "utf8");
  for (const [name, badRe] of [
    ["年生+なま", /年\}\{生\|なま\}|年生\|[^}]+なま/],
    ["食|くべ", /\{食\|く\}べ/],
    ["言|ゆ", /\{言\|ゆ\}/],
    ["大|たいき", /\{大\|たい\}き/],
    ["小|しょうさ", /\{小\|しょう\}さ/],
    ["新|あら部長/拠点/年度", /\{新\|あら\}\{(?:部長|拠点|年度)/],
    ["打|ぶち", /\{打\|ぶ\}ち/],
    ["上|うわに", /\{上\|うわ\}に/],
    ["上|あに/が", /の\{上\|あ\}[にが]/],
    ["上|のぼで", /\{上\|のぼ\}で/],
    ["反|そして", /\{反\|そ\}して/],
    ["皆|みな様|よう", /\{皆\|みな\}\{様\|よう\}/],
    ["要|ようる", /\{要\|よう\}る/],
    ["覚|さえ", /\{覚\|さ\}え/],
    ["却下|くだ", /却\{下\|くだ\}|\{却\|かえ\}\{下\|くだ\}/],
    ["斜|はすめ", /\{斜\|はす\}め/],
    ["生|はき", /\{生\|は\}き/],
    ["担|かつ", /\{担\|かつ\}/],
    ["出|だよう/そう", /\{出\|だ\}よう|が出\{出\|だ\}|が\{出\|だ\}そう/],
    ["午前/作業/今日+中|なか", /\{(?:午前|作業|今日)\|[a-zぁ-ん]+\}\{中\|なか\}/],
    ["透+明|あか", /透\{明\|あか\}/],
    ["配+色|いろ", /配\{色\|いろ\}/],
    ["不+足|あし", /不\{足\|あし\}/],
    ["高|たか+三|みっ", /\{高\|たか\}\{三\|みっ\}/],
    ["高|こう+校", /\{高\|こう\}校/],
    ["済|すみませ", /\{済\|すみ\}ませ/],
    ["進+行|い", /進\{行\|い\}/],
    ["弱|よわ+音|おと", /\{弱\|よわ\}\{音\|おと\}/],
    ["表|ひょうし", /\{表\|ひょう\}し/],
    ["温|ぬるか", /\{温\|ぬる\}か/],
    ["目|め+覚|おぼまし", /\{目\|め\}\{覚\|おぼ\}まし/],
    ["点|てん+数|かず", /\{点\|てん\}\{数\|かず\}/],
    ["細|ほそかさ", /\{細\|ほそ\}かさ/],
    ["同|おな+人|ひと", /\{同\|おな\}\{人\|ひと\}/],
    ["一|ひと+行|い", /\{一\|ひと\}\{行\|い\}/],
    ["新|あたら+作|つく", /\{新\|あたら\}\{作\|つく\}/],
    ["演出+家|いえ", /\{演出\|えんしゅつ\}\{家\|いえ\}/],
    ["音|おと+声|こえ", /\{音\|おと\}\{声\|こえ\}/],
    ["五|いつカット", /\{五\|いつ\}カット/],
    ["重|おもね", /\{重\|おも\}ね/],
    ["半|はん+日|ひ", /\{半\|はん\}\{日\|ひ\}/],
    ["一|ひと+歩|ある", /\{一\|ひと\}\{歩\|ある\}/],
    ["踏み出|ふみで", /\{踏み出\|ふみで\}/],
    ["経|たて", /\{経\|た\}て/],
    ["焦|こげる", /\{焦\|こげ\}る/],
    ["お預|おあづけ", /\{お預\|おあづ\}け/],
    ["末|まつだ/の", /\{末\|まつ\}[だの]/],
    ["週末+すえ", /今週\{末\|すえ\}|先週\{末\|すえ\}/],
    ["書|か+店|みせ", /\{書\|か\}\{店\|みせ\}/],
    ["開|あ+会|かい", /\{開\|あ\}\{会\|かい\}/],
    ["本|ほん+日|ひ", /\{本\|ほん\}\{日\|ひ\}/],
    ["出|だ+展|てん", /\{出\|だ\}\{展\|てん\}/],
    ["火|かを使う", /\{火\|か\}を/],
    ["の光|ひかって", /の\{光\|ひか\}って/],
    ["気味|きみ", /(?:遅れ|疲れ|風邪)\{気味\|きみ\}/],
    ["並|なべて", /\{並\|な\}べて/],
    ["止|どめ", /\{止\|ど\}め/],
    ["数字+月|つき", /[0-9０-９]\{月\|つき\}/],
    ["数字+名|な", /[0-9０-９]\{名\|な\}/],
    ["括弧曜日+月|つき", /[（(]\{月\|つき\}/],
    ["出|しゅったん", /\{出\|しゅっ\}たん/],
    ["眠|ねむらそ", /\{眠\|ねむら\}そ/],
    ["長|たけれ", /\{長\|た\}けれ/],
    ["空|うつけ", /\{空\|うつ\}け/],
    ["張|ばり", /\{張\|ば\}り/],
    ["撮|どり", /\{撮\|ど\}り/],
    ["超|ごえ", /\{超\|ご\}え/],
    ["越|ごえ/し", /\{越\|ご\}[えし]/],
    ["尽|づくし", /\{尽\|づ\}くし/],
    ["窓等+開|ひらけ", /(?:窓|雨戸|引き出し|袋|箱|ドア|玄関)[をは]\{開\|ひら\}け/],
    ["を+開|あく/いた", /を\{開\|あ\}[くきい]/],
    ["開催+開|あいた", /（\{月\|げつ\}）に\{開\|あ\}いた/],
    ["入|いりたい/ます", /\{入\|い\}り(?:たい|ます)/],
    ["描|えがきかけ", /\{描\|えが\}き(?:かけ|足し|込め)/],
  ]) {
    assert.ok(!badRe.test(raw), `${label} compiled pack contains corrupted furigana (${name})`);
  }
}

// 6. P0-5 regression: verify audioStore short-circuits preview clips before audio.src / network fetch
const audioStoreSrc = fs.readFileSync(path.join(root, "src/stores/useAudioStore.ts"), "utf8");
const previewCheckIdx = audioStoreSrc.indexOf("if (isPreviewClip(id))");
const audioSrcIdx = audioStoreSrc.indexOf("audio.src = src;");
assert.ok(previewCheckIdx > 0 && previewCheckIdx < audioSrcIdx, "audioStore must short-circuit isPreviewClip before audio.src");

// 8. P0-4 & P0-A real runtime assertions: directly execute packQuestions (all 36 N3+N2 lessons) and applicationExplanation
(async () => {
  const { pathToFileURL } = require("node:url");
  const noopStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  const fakeEl = () => ({ dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, style: {}, setAttribute() {}, querySelector: () => null, querySelectorAll: () => [] });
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
  globalThis.Audio = class { addEventListener() {} pause() {} };
  // Load course globals onto globalThis so real ESM modules execute cleanly
  for (const name of ["core", "course-meta", "words", "grammar", "levels", "context", "plan", "n5", "n4-pack", "n3-pack", "n2-pack", "passages", "voices", "n5-tokens"]) {
    const p = path.join(root, "data", name + ".js");
    if (fs.existsSync(p)) vm.runInThisContext(fs.readFileSync(p, "utf8"), { filename: p });
  }
  const { resolvePackTheme, buildTopicsListModel, shortTopicTab, renderTopicBlocks } = await import(
    pathToFileURL(path.join(root, "src/utils/studyPackFormat.ts")).href,
  );
  const fmt = {
    esc: sandbox.esc,
    mixedText: sandbox.mixedText,
    passageText: sandbox.passageText,
    ruby: sandbox.ruby,
    aud: sandbox.aud,
    icon: sandbox.icon,
  };
  // Verify topic rendering, grammar backlinks, and P1-2 topic tab labels for N3 & N2
  for (const [stage, level] of [
    [2, "N3"],
    [3, "N2"],
  ]) {
    const th = resolvePackTheme(COURSE_PACKS[stage], 0);
    assert.ok(th && th.href === `#topic/${level}/0`, `${level} L01 must link to #topic/${level}/0`);
    const list = buildTopicsListModel(COURSE_PACKS[stage]);
    assert.equal(list.items.length, 6, `${level} topics list must have 6 themes`);
    for (let idx = 0; idx < 6; idx++) {
      assert.equal(list.items[idx].href, `#topic/${level}/${idx}`, `${level} topics list must link T0${idx + 1}`);
    }
    for (let ti = 0; ti < COURSE_PACKS[stage].themes.length; ti++) {
      for (let pi = 0; pi < COURSE_PACKS[stage].themes[ti].pages.length; pi++) {
        const page = COURSE_PACKS[stage].themes[ti].pages[pi];
        const tab = shortTopicTab(page.title, pi);
        assert.ok(!/第[12]节/.test(tab), `${level} T0${ti + 1} P${pi + 1} topic tab must not fall back to 第1节/第2节: ${tab}`);
        const html = renderTopicBlocks(page, fmt);
        assert.ok(html.length > 0, `${level} T0${ti + 1} P${pi + 1} rendered HTML must be non-empty`);
        assert.ok(!/第[12]节/.test(html), `${level} T0${ti + 1} P${pi + 1} topic HTML must not contain 第1节/第2节`);
      }
    }
  }
  const studyFlow = await import(pathToFileURL(path.join(root, "src/services/studyFlow.js")).href);
  // Assert ALL 36 N3 (48..65) & N2 (66..83) exams have oral === false on Q17..Q20 and valid kinds
  let checkedExams = 0;
  let checkedQuizzes = 0;
  let checkedReviews = 0;
  for (let lessonIdx = 48; lessonIdx < 84; lessonIdx++) {
    const examQs = studyFlow.packQuestions(lessonIdx, 4);
    assert.equal(examQs.length, 20, `Lesson ${lessonIdx} exam must have 20 questions`);
    for (let k = 16; k < 20; k++) {
      assert.equal(examQs[k].oral, false, `Lesson ${lessonIdx} exam Q${k + 1} must NOT be classified as oral`);
      assert.notEqual(examQs[k].kind, "口语接话", `Lesson ${lessonIdx} exam Q${k + 1} kind must not be 口语接话`);
    }
    checkedExams++;
    for (let sec = 0; sec < 4; sec++) {
      const sq = studyFlow.packQuestions(lessonIdx, sec);
      assert.equal(sq.length, 8, `Lesson ${lessonIdx} sec ${sec} quiz must have 8 questions`);
      checkedQuizzes++;
    }
    if ((lessonIdx - 48) % 3 === 2) {
      const rq = studyFlow.packQuestions(lessonIdx, 5);
      assert.equal(rq.length, 12, `Lesson ${lessonIdx} unit review must have 12 questions`);
      checkedReviews++;
    }
  }
  // Assert applicationExplanation executes cleanly without ReferenceError (P0-A regression)
  const sampleScene = {
    reading: true,
    label: "阅读精讲",
    split: [0, "今日/アニメ/見る"],
    explanation: "测试精讲",
    lines: [["{今日|きょう}アニメを{見|み}る。", "今天看动画。"]],
  };
  for (const lessonIdx of [0, 24, 48, 66]) {
    const html = studyFlow.applicationExplanation(lessonIdx * 6 + 5, sampleScene, { tabs: "", actions: "" });
    assert.ok(html.includes("阅读精讲") || html.includes("长句拆解"), `applicationExplanation failed for lesson ${lessonIdx}`);
  }
  console.log(`n3-n2-runtime v1 OK: N3 (18L/6T/6R/101G/370W) + N2 (18L/6T/6R/123G/370W) mounted, ruby/tabs/preview-safe + ${checkedExams} exams/${checkedQuizzes} quizzes/${checkedReviews} reviews + applicationExplanation verified, 0 SBV2 synthesized`);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
