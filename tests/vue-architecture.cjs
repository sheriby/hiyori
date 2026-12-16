// Verify Vue 3 + Vite modular engineering architecture (no monolithic app.js).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");

// 1. Monolithic app.js must be retired
assert.equal(
  fs.existsSync(path.join(root, "app.js")),
  false,
  "Monolithic app.js must be removed after Vue 3 + Vite refactor",
);

// 2. Required Vue 3 + Vite entry, stores, services, components, and views must exist
const requiredFiles = [
  "vite.config.mjs",
  "src/main.ts",
  "src/App.vue",
  "src/bridge.js",
  "src/utils/icons.js",
  "src/utils/text.js",
  "src/utils/dom.ts",
  "src/platform/types.ts",
  "src/platform/adapter.ts",
  "src/router/hashHistory.ts",
  "src/router/index.ts",
  "src/stores/pinia.ts",
  "src/stores/courseStore.js",
  "src/stores/useCourseStore.ts",
  "src/stores/useAppStore.ts",
  "src/stores/useAudioStore.ts",
  "src/stores/useSheetStore.ts",
  "src/composables/useSegmentedSlider.js",
  "src/composables/usePageBook.js",
  "src/services/storyExamples.ts",
  "src/services/pagination.js",
  "src/services/breakdown.js",
  "src/services/studyFlow.js",
  "src/services/readerViews.js",
  "src/services/flashcards.js",
  "src/services/drills.js",
  "src/services/renderer.js",
  "src/services/actions.js",
  "src/components/AppIcon.vue",
  "src/components/AppHeader.vue",
  "src/components/StageDialog.vue",
  "src/components/ThemeDialog.vue",
  "src/components/BackupDialog.vue",
  "src/components/VoiceDialog.vue",
  "src/components/IndexDialog.vue",
  "src/components/StudyDialog.vue",
  "src/components/ActionSheet.vue",
  "src/components/SessionResult.vue",
  "src/components/AppToast.vue",
  "src/components/SentenceBreakdown.vue",
  "src/components/study/FlowHeader.vue",
  "src/components/study/GlossaryPanel.vue",
  "src/components/study/readerHelpers.js",
  "src/components/study/StoryReader.vue",
  "src/components/study/ListeningPlayer.vue",
  "src/components/study/PackGrammarSheet.vue",
  "src/components/study/GrammarDesk.vue",
  "src/components/study/PackExerciseSheet.vue",
  "src/views/HomeView.vue",
  "src/views/CatalogView.vue",
  "src/views/PracticeView.vue",
  "src/views/SavedView.vue",
  "src/views/SourcesView.vue",
  "src/views/TopicView.vue",
  "src/views/StudyLessonView.vue",
  "src/features/dictionary/dictionaryData.js",
  "src/features/dictionary/dictionaryApi.js",
  "src/features/dictionary/dictionaryController.js",
  "src/features/dictionary/dictionaryEvents.js",
  "src/features/dictionary/useDictionarySurface.js",
  "src/features/dictionary/DictionarySurface.vue",
  "src/features/dictionary/LexiconDialog.vue",
  "src/features/dictionary/DictionaryView.vue",
  "src/features/flashcards/WordCard.vue",
  "src/features/flashcards/FlashcardView.vue",
  "src/features/drills/DrillView.vue",
  "src/features/quiz/quizLogic.js",
  "src/features/quiz/QuizQuestionCard.vue",
  "src/features/quiz/QuizView.vue",
];

for (const rel of requiredFiles) {
  assert.ok(
    fs.existsSync(path.join(root, rel)),
    "Missing modular source file: " + rel,
  );
}

// 3. Enforce reasonable module size discipline (no new 1500+ line monoliths)
for (const rel of requiredFiles) {
  const lines = fs.readFileSync(path.join(root, rel), "utf8").split("\n").length;
  assert.ok(
    lines < 1000,
    `${rel} has ${lines} lines; keep modular files concise (< 1000 lines)`,
  );
}

// 4. index.html must mount Vue TypeScript entry and never reference app.js or raw <select>
const indexHtml = fs.readFileSync(path.join(root, "index.html"), "utf8");
assert.ok(indexHtml.includes('src="/src/main.ts"'), "index.html must load /src/main.ts");
assert.ok(!indexHtml.includes("app.js"), "index.html must not reference retired app.js");
assert.ok(!/<select[ >]/i.test(indexHtml), "index.html must not use native <select>");

// 5. Verify no Vue SFC uses native <select>
for (const rel of requiredFiles.filter((f) => f.endsWith(".vue"))) {
  const src = fs.readFileSync(path.join(root, rel), "utf8");
  assert.ok(!/<select[ >]/i.test(src), `${rel} must not use native <select>`);
}

// 6. Verify Vue-owned DOM ownership boundaries & Phase 4 Pinia/Platform hygiene
const appStoreSrc = fs.readFileSync(path.join(root, "src/stores/useAppStore.ts"), "utf8");
assert.ok(!appStoreSrc.includes('$("#course")'), "useAppStore must not mutate Vue-owned #course DOM");
assert.ok(!appStoreSrc.includes('$("#toast")'), "useAppStore must not mutate Vue-owned #toast DOM");
const mainTsSrc = fs.readFileSync(path.join(root, "src/main.ts"), "utf8");
assert.ok(!/bind\w+Hooks/.test(mainTsSrc), "src/main.ts must not contain circular bind*Hooks wiring");
assert.ok(mainTsSrc.includes("vueApp.use(pinia)"), "src/main.ts must install Pinia");
assert.ok(mainTsSrc.includes("vueApp.use(router)"), "src/main.ts must install Vue Router");
for (const retiredStore of [
  "src/main.js",
  "src/stores/progressStore.js",
  "src/stores/audioStore.js",
  "src/stores/sheetStore.js",
]) {
  assert.equal(
    fs.existsSync(path.join(root, retiredStore)),
    false,
    `Legacy ${retiredStore} must be retired after Phase 4 Pinia/TS migration`,
  );
}

// 6b. Verify Phase 2 & 3 retirements (zero innerHTML study views, zero mobile DOM hijacking)
assert.equal(fs.existsSync(path.join(root, "data/lexicon.js")), false, "data/lexicon.js must be retired into src/features/dictionary/");
assert.equal(fs.existsSync(path.join(root, "data/results.js")), false, "data/results.js must be retired into SessionResult.vue");
assert.equal(fs.existsSync(path.join(root, "src/services/quizEngine.js")), false, "src/services/quizEngine.js must be retired into src/features/quiz/");
assert.equal(fs.existsSync(path.join(root, "src/views/DictionaryView.vue")), false, "Legacy src/views/DictionaryView.vue stub must be removed");
assert.equal(fs.existsSync(path.join(root, "src/views/LegacyStudyView.vue")), false, "LegacyStudyView.vue must be retired after full Vue study migration");
assert.equal(fs.existsSync(path.join(root, "mobile/shell.js")), false, "mobile/shell.js DOM hijacker must be retired");
assert.equal(fs.existsSync(path.join(root, "mobile/study.js")), false, "mobile/study.js DOM hijacker must be retired");
assert.ok(!indexHtml.includes("lexicon.js"), "index.html must not load retired data/lexicon.js");
assert.ok(!indexHtml.includes("results.js"), "index.html must not load retired data/results.js");
assert.ok(!indexHtml.includes("<dialog"), "index.html must not contain imperative <dialog> shells");
const appVueSrc = fs.readFileSync(path.join(root, "src/App.vue"), "utf8");
assert.ok(!appVueSrc.includes("<dialog"), "App.vue must not contain empty imperative <dialog> shells");
assert.ok(!appVueSrc.includes("<Teleport"), "App.vue must not rely on global study Teleports");
assert.ok(appVueSrc.includes("<RouterView"), "App.vue must render routes via <RouterView>");
const rendererSrc = fs.readFileSync(path.join(root, "src/services/renderer.js"), "utf8");
assert.ok(!rendererSrc.includes("mountStudyNodes"), "renderer.js must not mount imperative innerHTML study nodes");
assert.ok(!rendererSrc.includes("data-study-node"), "renderer.js must not inject data-study-node elements");

const breakdownSrc = fs.readFileSync(path.join(root, "src/components/SentenceBreakdown.vue"), "utf8");
assert.ok(breakdownSrc.includes('v-html="mixedText('), "SentenceBreakdown.vue must render mixed Japanese notes via v-html=mixedText(...) to stay safe with MutationObserver");

// 7. Verify critical legacy bridge exports required by data/*.js and mobile/*.js (frozen: shrink-only)
const bridgeSrc = fs.readFileSync(path.join(root, "src/bridge.js"), "utf8");
const bridgeLines = bridgeSrc.split("\n").length;
assert.ok(
  bridgeLines <= 360,
  `src/bridge.js is frozen (shrink-only); expected <= 360 lines, got ${bridgeLines}`,
);
for (const symbol of [
  "selectPattern",
  "patternIndex",
  "rememberSection",
  "finishSection",
  "mkQ",
  "sceneIds",
  "spellings",
  "wordSection",
  "answerExplanation",
  "drillWord",
  "preferences",
  "showVoices",
  "draftVoices",
]) {
  assert.ok(bridgeSrc.includes(symbol), `src/bridge.js must bridge ${symbol}`);
}

// 8. Verify Phase 1 SCSS modularization: retired legacy CSS monoliths, strict file-size budget, and scoped SFC styles
const retiredCssFiles = [
  "style.css",
  "data/theme.css",
  "data/desktop.css",
  "data/mobile.css",
  "data/results.css",
  "data/lexicon.css",
  "data/n5-study.css",
  "mobile/app.css",
  "mobile/shell.css",
  "mobile/collections.css",
  "mobile/study.css",
  "mobile/practice.css",
  "src/styles/desktop.js",
  "src/styles/mobile.js",
];
for (const rel of retiredCssFiles) {
  assert.equal(
    fs.existsSync(path.join(root, rel)),
    false,
    `Legacy stylesheet ${rel} must be retired after SCSS modularization`,
  );
}

const requiredScssFiles = [
  "src/styles/_tokens.scss",
  "src/styles/_mixins.scss",
  "src/styles/_shared.scss",
  "src/styles/desktop.scss",
  "src/styles/mobile.scss",
  "src/styles/theme/_theme.scss",
];
for (const rel of requiredScssFiles) {
  assert.ok(fs.existsSync(path.join(root, rel)), "Missing SCSS architecture file: " + rel);
}

function collectFiles(dir, ext, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectFiles(full, ext, acc);
    else if (entry.name.endsWith(ext)) acc.push(full);
  }
  return acc;
}
const allScss = collectFiles(path.join(root, "src/styles"), ".scss");
assert.ok(allScss.length >= 25, `Expected modular SCSS partials (>= 25), found ${allScss.length}`);
for (const full of allScss) {
  const rel = path.relative(root, full);
  const lines = fs.readFileSync(full, "utf8").split("\n").length;
  assert.ok(
    lines <= 420,
    `${rel} has ${lines} lines; keep modular SCSS files concise (<= 420 lines)`,
  );
}

const scopedSfcs = [
  "src/components/SentenceBreakdown.vue",
  "src/components/StageDialog.vue",
  "src/views/HomeView.vue",
  "src/views/CatalogView.vue",
  "src/views/SourcesView.vue",
];
for (const rel of scopedSfcs) {
  const src = fs.readFileSync(path.join(root, rel), "utf8");
  assert.ok(
    src.includes('<style scoped lang="scss">'),
    `${rel} must own <style scoped lang="scss">`,
  );
}

console.log(
  `Vue 3 + Vite + SCSS architecture OK: ${requiredFiles.length} core modules, ${allScss.length} modular SCSS files (<= 420 lines each), ${scopedSfcs.length} scoped SFCs verified`,
);
