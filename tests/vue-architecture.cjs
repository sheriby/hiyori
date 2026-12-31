// Verify Vue 3 + Vite modular engineering architecture and strict
// Data / Domain / Platform / View separation guardrails.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");

function collectFiles(dir, filter, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectFiles(full, filter, acc);
    else if (typeof filter === "function" ? filter(entry.name, full) : entry.name.endsWith(filter)) {
      acc.push(full);
    }
  }
  return acc;
}

function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|\s)\/\/.*$/gm, "$1");
}

// 1. Monolithic app.js must be retired
assert.equal(
  fs.existsSync(path.join(root, "app.js")),
  false,
  "Monolithic app.js must be removed after Vue 3 + Vite refactor",
);

// 2. Required Vue 3 + Vite entry, domain, utils, platform, stores, services, components, and views must exist
const requiredFiles = [
  "vite.config.mjs",
  "src/main.ts",
  "src/App.vue",
  "src/bridge.ts",
  "src/domain/insights.ts",
  "src/domain/romaji.ts",
  "src/domain/review.ts",
  "src/domain/study.ts",
  "src/domain/drills.ts",
  "src/utils/icons.ts",
  "src/utils/text.ts",
  "src/utils/dom.ts",
  "src/utils/romajiInput.ts",
  "src/utils/studyPackFormat.ts",
  "src/platform/types.ts",
  "src/platform/adapter.ts",
  "src/router/hashHistory.ts",
  "src/router/index.ts",
  "src/router/routeCoordinator.ts",
  "src/stores/pinia.ts",
  "src/stores/courseStore.ts",
  "src/stores/useCourseStore.ts",
  "src/stores/useAppStore.ts",
  "src/stores/useAudioStore.ts",
  "src/stores/useSheetStore.ts",
  "src/composables/useSegmentedSlider.ts",
  "src/composables/usePageBook.ts",
  "src/services/storyExamples.ts",
  "src/services/pagination.ts",
  "src/services/breakdown.ts",
  "src/services/studyFlow.ts",
  "src/services/readerViews.ts",
  "src/services/flashcards.ts",
  "src/services/drills.ts",
  "src/services/keyboardShortcuts.ts",
  "src/services/actions.ts",
  "src/services/touch.ts",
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
  "src/components/TopicsList.vue",
  "src/components/study/FlowHeader.vue",
  "src/components/study/GlossaryPanel.vue",
  "src/components/study/readerHelpers.ts",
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
  "src/features/dictionary/dictionaryData.ts",
  "src/features/dictionary/dictionaryApi.ts",
  "src/features/dictionary/dictionaryController.ts",
  "src/features/dictionary/dictionaryEvents.ts",
  "src/features/dictionary/useDictionarySurface.ts",
  "src/features/dictionary/DictionarySurface.vue",
  "src/features/dictionary/LexiconDialog.vue",
  "src/features/dictionary/DictionaryView.vue",
  "src/features/flashcards/WordCard.vue",
  "src/features/flashcards/FlashcardView.vue",
  "src/features/drills/DrillView.vue",
  "src/features/quiz/quizLogic.ts",
  "src/features/quiz/QuizQuestionCard.vue",
  "src/features/quiz/QuizView.vue",
];

for (const rel of requiredFiles) {
  assert.ok(
    fs.existsSync(path.join(root, rel)),
    "Missing modular source file: " + rel,
  );
}

// 3. Enforce reasonable module size discipline (no new 1000+ line authored monoliths)
for (const rel of requiredFiles) {
  const lines = fs.readFileSync(path.join(root, rel), "utf8").split("\n").length;
  assert.ok(
    lines < 1000,
    `${rel} has ${lines} lines; keep modular files concise (< 1000 lines)`,
  );
}

// 4. Entry HTML & TypeScript Entry Point hygiene
const indexHtml = fs.readFileSync(path.join(root, "index.html"), "utf8");
assert.ok(indexHtml.includes('src="/src/main.ts"'), "index.html must load /src/main.ts");
assert.ok(!indexHtml.includes("app.js"), "index.html must not reference retired app.js");
assert.ok(!/<select[ >]/i.test(indexHtml), "index.html must not use native <select>");
assert.ok(!indexHtml.includes("<dialog"), "index.html must not contain imperative <dialog> shells");

const mainTsSrc = fs.readFileSync(path.join(root, "src/main.ts"), "utf8");
assert.ok(mainTsSrc.includes("vueApp.use(pinia)"), "src/main.ts must install Pinia");
assert.ok(mainTsSrc.includes("vueApp.use(router)"), "src/main.ts must install Vue Router");
assert.ok(/\binitTouch\s*\(\)/.test(mainTsSrc), "src/main.ts must call initTouch()");
assert.ok(!/\bbind\w+Hooks\b/.test(stripComments(mainTsSrc)), "src/main.ts must not contain circular bind*Hooks wiring");
assert.ok(!mainTsSrc.includes("window.initHiyoriTouch"), "src/main.ts must not access retired window.initHiyoriTouch");

// 5. Verify retired legacy files do NOT exist on disk (and retired data scripts are absent from index.html)
const retiredLegacyFiles = [
  "src/main.js",
  "src/domain/fsrs.js",
  "src/services/renderer.js",
  "src/stores/audioShadowing.ts",
  "src/components/study/ShadowingBar.vue",
  "src/stores/progressStore.js",
  "src/stores/audioStore.js",
  "src/stores/sheetStore.js",
  "data/lexicon.js",
  "data/results.js",
  "src/services/quizEngine.js",
  "src/views/DictionaryView.vue",
  "src/views/LegacyStudyView.vue",
  "mobile/shell.js",
  "mobile/study.js",
];
for (const rel of retiredLegacyFiles) {
  assert.equal(
    fs.existsSync(path.join(root, rel)),
    false,
    `Retired legacy file ${rel} must not exist`,
  );
}
assert.ok(!indexHtml.includes("lexicon.js"), "index.html must not load retired data/lexicon.js");
assert.ok(!indexHtml.includes("results.js"), "index.html must not load retired data/results.js");

const retiredPhase5DataScripts = [
  "data/saved.js",
  "data/touch.js",
  "data/insights.js",
  "data/romaji.js",
  "data/fsrs.js",
  "data/review.js",
  "data/study.js",
  "data/drills.js",
  "data/n5-study.js",
];
for (const rel of retiredPhase5DataScripts) {
  assert.equal(
    fs.existsSync(path.join(root, rel)),
    false,
    `Retired Phase 5 script ${rel} must not exist on disk`,
  );
  assert.ok(
    !indexHtml.includes(rel),
    `index.html must not reference retired script ${rel}`,
  );
}

// 6. Verify Vue-owned DOM ownership boundaries
const appStoreSrc = fs.readFileSync(path.join(root, "src/stores/useAppStore.ts"), "utf8");
assert.ok(!appStoreSrc.includes('$("#course")'), "useAppStore must not mutate Vue-owned #course DOM");
assert.ok(!appStoreSrc.includes('$("#toast")'), "useAppStore must not mutate Vue-owned #toast DOM");

const appVueSrc = fs.readFileSync(path.join(root, "src/App.vue"), "utf8");
assert.ok(!appVueSrc.includes("<dialog"), "App.vue must not contain empty imperative <dialog> shells");
assert.ok(!appVueSrc.includes("<Teleport"), "App.vue must not rely on global study Teleports");
assert.ok(appVueSrc.includes("<RouterView"), "App.vue must render routes via <RouterView>");

const coordinatorSrc = fs.readFileSync(path.join(root, "src/router/routeCoordinator.ts"), "utf8");
assert.ok(!coordinatorSrc.includes("mountStudyNodes"), "routeCoordinator.ts must not mount imperative innerHTML study nodes");
assert.ok(!coordinatorSrc.includes("data-study-node"), "routeCoordinator.ts must not inject data-study-node elements");

const breakdownSrc = fs.readFileSync(path.join(root, "src/components/SentenceBreakdown.vue"), "utf8");
assert.ok(
  breakdownSrc.includes('v-html="mixedText('),
  "SentenceBreakdown.vue must render mixed Japanese notes via v-html=mixedText(...) to stay safe with MutationObserver",
);

// 7. STRICT Data / Domain / Platform / View Separation Guardrails

// 7a. Data Layer: index.html may only load allowlisted static curriculum data scripts,
// and data/*.js (excluding generated data/core.js) must have ZERO DOM/view/framework coupling.
const allowedIndexDataScripts = new Set([
  "core",
  "course-meta",
  "words",
  "grammar",
  "levels",
  "context",
  "plan",
  "n5-meta",
  "voices",
]);
const indexDataScriptRefs = [...indexHtml.matchAll(/<script\b[^>]*\bsrc="data\/([^"]+)"[^>]*>/g)].map((m) => m[1]);
assert.ok(
  indexDataScriptRefs.length > 0,
  "index.html must reference static curriculum data scripts under data/",
);
assert.ok(
  !indexDataScriptRefs.includes("tokens.js"),
  "index.html must lazy-load 2.5 MB data/tokens.js on demand instead of blocking cold start",
);
assert.ok(
  !indexDataScriptRefs.includes("n5.js"),
  "index.html must load lightweight data/n5-meta.js instead of monolithic 1.38 MB data/n5.js",
);
assert.ok(
  !indexDataScriptRefs.includes("passages.js"),
  "index.html must lazy-load 175 KB data/passages.js on demand instead of blocking cold start",
);
for (const fileName of indexDataScriptRefs) {
  assert.ok(
    fileName.endsWith(".js") && allowedIndexDataScripts.has(fileName.slice(0, -3)),
    `index.html references non-allowlisted data script: data/${fileName}`,
  );
}

const staticDataFiles = fs
  .readdirSync(path.join(root, "data"))
  .filter((name) => name.endsWith(".js") && name !== "core.js");
const forbiddenDataPatterns = [
  { label: "document.", re: /\bdocument\./ },
  { label: "addEventListener", re: /\baddEventListener\b/ },
  { label: "querySelector", re: /\bquerySelector\b/ },
  { label: "innerHTML", re: /\binnerHTML\b/ },
  { label: "createElement", re: /\bcreateElement\b/ },
  { label: 'from "vue"', re: /\bfrom\s+["']vue["']/ },
];
for (const name of staticDataFiles) {
  const rel = path.join("data", name);
  const src = fs.readFileSync(path.join(root, rel), "utf8");
  for (const { label, re } of forbiddenDataPatterns) {
    assert.ok(!re.test(src), `Data layer ${rel} must not contain DOM/view coupling (${label})`);
  }
}

// 7b. Domain Layer (src/domain/*.{ts,js}): 100% pure business logic.
const domainFiles = collectFiles(
  path.join(root, "src/domain"),
  (name) => name.endsWith(".ts") || name.endsWith(".js"),
);
assert.ok(domainFiles.length >= 6, `Expected >= 6 pure domain modules in src/domain/, found ${domainFiles.length}`);

const forbiddenDomainPatterns = [
  { label: "document.", re: /\bdocument\./ },
  { label: "window.", re: /\bwindow\./ },
  { label: "HTMLElement", re: /\bHTMLElement\b/ },
  { label: "addEventListener", re: /\baddEventListener\b/ },
  { label: "querySelector", re: /\bquerySelector\b/ },
  { label: "innerHTML", re: /\binnerHTML\b/ },
  { label: "localStorage", re: /\blocalStorage\b/ },
  { label: "sessionStorage", re: /\bsessionStorage\b/ },
  { label: 'from "vue"', re: /\bfrom\s+["']vue["']/ },
  { label: 'from "pinia"', re: /\bfrom\s+["']pinia["']/ },
  { label: 'from "vue-router"', re: /\bfrom\s+["']vue-router["']/ },
  { label: "upward import into UI/app layers", re: /["'][^"']*\.\.\/(?:views|components|features|stores|services|platform|router)\// },
];
for (const full of domainFiles) {
  const rel = path.relative(root, full);
  const src = fs.readFileSync(full, "utf8");
  for (const { label, re } of forbiddenDomainPatterns) {
    assert.ok(!re.test(src), `Domain layer ${rel} must remain pure (forbidden: ${label})`);
  }
}

// 7c. Platform Layer: All platform window bridges must go through src/platform/adapter.ts.
const allSrcCodeFiles = collectFiles(
  path.join(root, "src"),
  (name) => name.endsWith(".ts") || name.endsWith(".js") || name.endsWith(".vue"),
);
const forbiddenPlatformGlobals = /\bwindow\.(mobileAudio|mobileUI|studyStorage|offlineLookup|initHiyoriTouch)\b/;
for (const full of allSrcCodeFiles) {
  const rel = path.relative(root, full).replace(/\\/g, "/");
  const src = fs.readFileSync(full, "utf8");

  // ZERO bind*Hooks anywhere in src/ code
  assert.ok(
    !/\bbind\w+Hooks\b/.test(stripComments(src)),
    `${rel} must not contain circular bind*Hooks wiring`,
  );

  if (rel.startsWith("src/platform/") || rel === "src/bridge.ts" || rel === "src/env.d.ts") {
    continue;
  }
  const platformMatch = src.match(forbiddenPlatformGlobals);
  assert.ok(
    !platformMatch,
    `${rel} must access platform capabilities via src/platform/adapter.ts, not ${platformMatch?.[0]}`,
  );
}

// 7d. View Layer (*.vue): ZERO native <select>, ZERO innerHTML, ZERO retired global renderers,
// and ZERO unimported global domain singletons.
const allVueFiles = allSrcCodeFiles.filter((full) => full.endsWith(".vue"));
assert.ok(allVueFiles.length >= 25, `Expected >= 25 Vue SFCs, found ${allVueFiles.length}`);

const retiredGlobalRenderers = /\b(?:StudyPack\.|N5Study\.|window\.StudyPack\b|window\.N5Study\b)/;
const domainSingletons = ["Insights", "Review", "Drills", "Romaji", "Hiyori"];

for (const full of allVueFiles) {
  const rel = path.relative(root, full).replace(/\\/g, "/");
  const src = fs.readFileSync(full, "utf8");
  const lineCount = src.split("\n").length;

  assert.ok(
    lineCount < 950,
    `Vue SFC ${rel} has ${lineCount} lines; keep every .vue component under 950 lines`,
  );
  assert.ok(!/<select[ >]/i.test(src), `${rel} must not use native <select>`);
  assert.ok(!/\binnerHTML\b/.test(src), `View ${rel} must not assign or read innerHTML`);

  const rendererMatch = src.match(retiredGlobalRenderers);
  assert.ok(
    !rendererMatch,
    `View ${rel} must not reference retired global renderer (${rendererMatch?.[0]})`,
  );

  for (const singleton of domainSingletons) {
    const usageRe = new RegExp(`\\b${singleton}\\.`);
    if (usageRe.test(src)) {
      const importRe = new RegExp(`import\\s+[^;]*\\b${singleton}\\b[^;]*from\\s+["'][^"']*\\/domain\\/`);
      assert.ok(
        importRe.test(src),
        `View ${rel} uses ${singleton}. without explicitly importing ${singleton} from .../domain/...`,
      );
    }
  }
}

// 8. Verify minimal compatibility bridge (src/bridge.ts: shrink-only, <= 160 lines)
const bridgeSrc = fs.readFileSync(path.join(root, "src/bridge.ts"), "utf8");
const bridgeLines = bridgeSrc.split("\n").length;
assert.ok(
  bridgeLines <= 160,
  `src/bridge.ts is frozen (shrink-only); expected <= 160 lines, got ${bridgeLines}`,
);
for (const symbol of [
  "db",
  "save",
  "render",
  "Review",
  "isPreviewClip",
  "groupTest",
  "mkQ",
  "sceneIds",
  "drillWord",
  "preferences",
  "showVoices",
  "draftVoices",
  "N5Study",
  "stage",
  "route",
  "quiz",
  "flash",
  "drill",
  "listening",
  "voices",
]) {
  assert.ok(
    new RegExp(`\\b${symbol}\\b`).test(bridgeSrc),
    `src/bridge.ts must bridge ${symbol}`,
  );
}
for (const retiredSymbol of [
  "spellings",
  "wordSection",
  "answerExplanation",
  "selectPattern",
  "patternIndex",
  "rememberSection",
  "finishSection",
  "startFlash",
  "startQuiz",
]) {
  assert.ok(
    !new RegExp(`\\b${retiredSymbol}\\b`).test(bridgeSrc),
    `src/bridge.ts must not re-introduce retired bridge symbol ${retiredSymbol}`,
  );
}

// 9. Verify Phase 1 SCSS modularization: retired legacy CSS monoliths, strict file-size budget, and scoped SFC styles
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
  "src/styles/theme/_design-tokens.scss",
  "src/styles/theme/_mobile-tokens.scss",
  "src/styles/theme/_theme.scss",
];
for (const rel of requiredScssFiles) {
  assert.ok(fs.existsSync(path.join(root, rel)), "Missing SCSS architecture file: " + rel);
}

const designTokensSrc = fs.readFileSync(
  path.join(root, "src/styles/theme/_design-tokens.scss"),
  "utf8",
);
assert.ok(
  designTokensSrc.includes(":root {") && designTokensSrc.includes(':root[data-theme="dark"]'),
  "src/styles/theme/_design-tokens.scss must define both light (:root) and dark (:root[data-theme=\"dark\"]) design tokens",
);

const allScss = collectFiles(path.join(root, "src/styles"), ".scss");
assert.ok(allScss.length >= 25, `Expected modular SCSS partials (>= 25), found ${allScss.length}`);
for (const full of allScss) {
  const rel = path.relative(root, full).replace(/\\/g, "/");
  const raw = fs.readFileSync(full, "utf8");
  const lines = raw.split("\n").length;
  assert.ok(
    lines <= 420,
    `${rel} has ${lines} lines; keep modular SCSS files concise (<= 420 lines)`,
  );
}

// Enforce unified CSS design tokens across ALL .scss files under src/ (including component/view companion stylesheets),
// excluding src/styles/theme/ where token palettes live.
const allSrcScss = collectFiles(path.join(root, "src"), ".scss");
for (const full of allSrcScss) {
  const rel = path.relative(root, full).replace(/\\/g, "/");
  if (rel.startsWith("src/styles/theme/")) continue;
  const raw = fs.readFileSync(full, "utf8");
  const cleanCss = raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  assert.ok(
    !/#[0-9a-fA-F]{3,8}\b/.test(cleanCss),
    `${rel} must use unified CSS design tokens from src/styles/theme/_design-tokens.scss instead of raw hex colors`,
  );
  assert.ok(
    !/\brgba?\s*\(/.test(cleanCss),
    `${rel} must use unified CSS design tokens instead of raw rgb()/rgba() literals`,
  );
  assert.ok(
    !/\[data-theme=["']?dark["']?\]/.test(cleanCss),
    `${rel} must not declare scattered [data-theme="dark"] overrides (drive dark mode via _design-tokens.scss)`,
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
  assert.match(
    src,
    /<style\s+scoped\s+lang="scss"(?:\s+src="[^"]+")?>/,
    `${rel} must own <style scoped lang="scss"> (inline or companion src)`,
  );
}

// Enforce unified CSS design tokens across ALL Vue SFC <style> blocks
for (const full of allVueFiles) {
  const rel = path.relative(root, full).replace(/\\/g, "/");
  const src = fs.readFileSync(full, "utf8");
  const styleBlocks = src.match(/<style[^>]*>([\s\S]*?)<\/style>/g);
  if (!styleBlocks) continue;
  const cleanCss = styleBlocks
    .join("\n")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
  assert.ok(
    !/#[0-9a-fA-F]{3,8}\b/.test(cleanCss),
    `Vue SFC ${rel} <style> must use unified CSS design tokens instead of raw hex colors`,
  );
  assert.ok(
    !/\brgba?\s*\(/.test(cleanCss),
    `Vue SFC ${rel} <style> must use unified CSS design tokens instead of raw rgb()/rgba() literals`,
  );
  assert.ok(
    !/\[data-theme=["']?dark["']?\]|prefers-color-scheme:\s*dark/.test(cleanCss),
    `Vue SFC ${rel} <style> must not declare component-level dark overrides (drive dark mode via _design-tokens.scss)`,
  );
}

// 10. ClozeSheet must parse ruby annotations on title, author, blank slots and options
const clozeSheetSrc = fs.readFileSync(
  path.join(root, "src/components/study/ClozeSheet.vue"),
  "utf8",
);
assert.doesNotMatch(
  clozeSheetSrc,
  /esc\(cloze\.title\)/,
  "ClozeSheet.vue must not render cloze.title with plain esc()",
);
assert.doesNotMatch(
  clozeSheetSrc,
  /\{\{\s*cloze\.author\s*\}\}/,
  "ClozeSheet.vue must not interpolate cloze.author without ruby parsing",
);
assert.match(
  clozeSheetSrc,
  /passageText\(cloze\.title\)/,
  "ClozeSheet.vue must render cloze.title via passageText()",
);
assert.match(
  clozeSheetSrc,
  /ruby\(cloze\.author\)/,
  "ClozeSheet.vue must render cloze.author via ruby()",
);

// 11. Zero orphan test files: every top-level tests/*.cjs must be wired in package.json or explicitly classified.
const pkgJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const allPkgScripts = Object.values(pkgJson.scripts || {}).join("\n");
const SHARED_TEST_SUBSUITES = new Set(["section-flow.cjs"]);
const MANUAL_DEVICE_TESTS = new Set(["android-lookup.cjs", "android-soak.cjs"]);
const topLevelTests = fs
  .readdirSync(path.join(root, "tests"))
  .filter((name) => name.endsWith(".cjs"))
  .sort();
const orphanTests = topLevelTests.filter(
  (name) =>
    !allPkgScripts.includes("tests/" + name) &&
    !SHARED_TEST_SUBSUITES.has(name) &&
    !MANUAL_DEVICE_TESTS.has(name),
);
assert.deepEqual(
  orphanTests,
  [],
  `Orphan test files not wired into package.json scripts: ${orphanTests.join(", ")}`,
);

// 12. Zero undefined CSS custom properties (every var(--token) without fallback in src/ must resolve to a defined token).
const allStyleAndCodeFiles = collectFiles(
  path.join(root, "src"),
  (name) => /\.(?:scss|css|vue|ts|js)$/.test(name),
);
const definedCssVars = new Set();
const undefinedCssRefs = [];
for (const full of allStyleAndCodeFiles) {
  const src = fs.readFileSync(full, "utf8");
  for (const m of src.matchAll(/(--[a-zA-Z0-9_-]+)\s*:/g)) definedCssVars.add(m[1]);
  for (const m of src.matchAll(/setProperty\(\s*["'](--[a-zA-Z0-9_-]+)["']/g)) definedCssVars.add(m[1]);
  for (const m of src.matchAll(/["'](--[a-zA-Z0-9_-]+)["']\s*:/g)) definedCssVars.add(m[1]);
}
for (const full of allStyleAndCodeFiles) {
  if (!/\.(?:scss|css|vue)$/.test(full)) continue;
  const rel = path.relative(root, full).replace(/\\/g, "/");
  const clean = stripComments(fs.readFileSync(full, "utf8"));
  for (const m of clean.matchAll(/var\(\s*(--[a-zA-Z0-9_-]+)\s*\)/g)) {
    if (!definedCssVars.has(m[1])) {
      undefinedCssRefs.push(`${rel}: var(${m[1]})`);
    }
  }
}
assert.deepEqual(
  [...new Set(undefinedCssRefs)],
  [],
  `Undefined CSS custom properties without fallback: ${[...new Set(undefinedCssRefs)].join(", ")}`,
);

// 13. Zero legacy worldview / VOICEVOX user-facing copy in UI, services, stores, index.html & NOTICE.md.
const LEGACY_UI_RE =
  /动漫社|アニメ部|漫画专门店|广播部|放送部|放送室|高木先生|高木老师|三分钟动画|VOICEVOX|ぽてねこ/;
const uiCopyTargets = [
  path.join(root, "index.html"),
  path.join(root, "data/NOTICE.md"),
  path.join(root, "src/App.vue"),
  ...collectFiles(path.join(root, "src/views"), (n) => /\.(?:vue|ts|js)$/.test(n)),
  ...collectFiles(path.join(root, "src/components"), (n) => /\.(?:vue|ts|js)$/.test(n)),
  ...collectFiles(path.join(root, "src/services"), (n) => /\.(?:vue|ts|js)$/.test(n)),
  ...collectFiles(path.join(root, "src/features"), (n) => /\.(?:vue|ts|js)$/.test(n)),
  ...collectFiles(path.join(root, "src/stores"), (n) => /\.(?:vue|ts|js)$/.test(n)),
];
const legacyHits = [];
for (const full of uiCopyTargets) {
  if (!fs.existsSync(full)) continue;
  const rel = path.relative(root, full).replace(/\\/g, "/");
  const body = rel.endsWith(".md") || rel.endsWith(".html")
    ? fs.readFileSync(full, "utf8")
    : stripComments(fs.readFileSync(full, "utf8"));
  const m = body.match(LEGACY_UI_RE);
  if (m) legacyHits.push(`${rel}: "${m[0]}"`);
}
assert.deepEqual(
  legacyHits,
  [],
  `Legacy worldview or VOICEVOX copy leaked in UI/services/stores: ${legacyHits.join(", ")}`,
);

// 14. ESM package boundaries (src/package.json & core/package.json) eliminate Node [MODULE_TYPELESS_PACKAGE_JSON] warnings.
for (const pkgRel of ["src/package.json", "core/package.json"]) {
  const full = path.join(root, pkgRel);
  assert.ok(fs.existsSync(full), `Missing ESM boundary file: ${pkgRel} (eliminates MODULE_TYPELESS_PACKAGE_JSON warnings)`);
  const parsed = JSON.parse(fs.readFileSync(full, "utf8"));
  assert.equal(parsed.type, "module", `${pkgRel} must declare "type": "module"`);
}

// 15. P2 architecture debt freeze guards:
//     - Zero innerHTML mutations in src/stores/ (all audio/app button states must be Vue-reactive)
//     - Freeze historical _wave*.scss patch files (zero new _waveN.scss files allowed)
const storeFiles = collectFiles(path.join(root, "src/stores"), (n) => /\.(?:ts|js)$/.test(n));
for (const full of storeFiles) {
  const rel = path.relative(root, full).replace(/\\/g, "/");
  const clean = stripComments(fs.readFileSync(full, "utf8"));
  assert.ok(!/\binnerHTML\b/.test(clean), `${rel} must not mutate DOM innerHTML directly`);
}
const waveScssFiles = collectFiles(path.join(root, "src/styles"), (n) => /^_wave\d+\.scss$/.test(n))
  .map((f) => path.basename(f))
  .sort();
assert.deepEqual(
  waveScssFiles,
  [],
  `Historical _waveN.scss patch files must remain at zero (use scoped SFC styles or semantic partials): ${waveScssFiles.join(", ")}`,
);

// 15b. Phase 4 reactivity & actions.js slimming guards:
//      - Zero uiState.renderTick references anywhere in src/ code
//      - src/services/actions.ts must remain slim (<= 250 lines)
const renderTickHits = [];
for (const full of allSrcCodeFiles) {
  const rel = path.relative(root, full).replace(/\\/g, "/");
  const clean = stripComments(fs.readFileSync(full, "utf8"));
  if (/\brenderTick\b/.test(clean)) renderTickHits.push(rel);
}
assert.deepEqual(
  renderTickHits,
  [],
  `Retired renderTick must not be re-introduced (use granular reactive refs): ${renderTickHits.join(", ")}`,
);
const actionsFilePath = path.join(root, "src/services/actions.ts");
const actionsLines = fs.readFileSync(actionsFilePath, "utf8").split("\n").length;
assert.ok(
  actionsLines <= 250,
  `Global click dispatcher src/services/actions.ts has ${actionsLines} lines (budget <= 250; move view handlers to Vue @click)`,
);

// 15c. Phase 6 100% TypeScript migration lock:
//      - Zero .js files anywhere under src/
//      - 100% of .vue SFCs under src/ declare <script setup lang="ts"> (or <script lang="ts">)
//      - Zero @ts-ignore / @ts-expect-error escape hatches under src/
const remainingSrcJs = collectFiles(path.join(root, "src"), ".js").map((f) =>
  path.relative(root, f).replace(/\\/g, "/"),
);
assert.deepEqual(
  remainingSrcJs,
  [],
  `src/ must be 100% TypeScript (0 .js files allowed): ${remainingSrcJs.join(", ")}`,
);
const nonTsVueSfcs = [];
for (const full of allVueFiles) {
  const rel = path.relative(root, full).replace(/\\/g, "/");
  const src = fs.readFileSync(full, "utf8");
  if (/<script\b/.test(src) && !/<script\b[^>]*\blang=["']ts["']/.test(src)) {
    nonTsVueSfcs.push(rel);
  }
}
assert.deepEqual(
  nonTsVueSfcs,
  [],
  `All Vue SFCs under src/ must use lang="ts": ${nonTsVueSfcs.join(", ")}`,
);
const tsSuppressHits = [];
for (const full of allSrcCodeFiles) {
  const rel = path.relative(root, full).replace(/\\/g, "/");
  const src = fs.readFileSync(full, "utf8");
  if (/@ts-ignore\b|@ts-expect-error\b/.test(src)) tsSuppressHits.push(rel);
}
assert.deepEqual(
  tsSuppressHits,
  [],
  `src/ must not contain @ts-ignore or @ts-expect-error suppressions: ${tsSuppressHits.join(", ")}`,
);

// 15d. No shadowing / recording / microphone bloat & no redundant Aa reader font toggle:
const forbiddenMicOrShadowRe = /\b(RECORD_AUDIO|getUserMedia|MediaRecorder|SpeechRecognition|webkitSpeechRecognition|ShadowingBar|audioShadowing|cycleReaderFontScale)\b/;
const micAuditTargets = [
  path.join(root, "android/app/src/main/AndroidManifest.xml"),
  ...collectFiles(path.join(root, "src"), (n) => /\.(?:ts|js|vue)$/.test(n)),
  ...collectFiles(path.join(root, "mobile"), (n) => /\.(?:ts|js)$/.test(n)),
];
for (const full of micAuditTargets) {
  if (!fs.existsSync(full)) continue;
  const rel = path.relative(root, full).replace(/\\/g, "/");
  const clean = stripComments(fs.readFileSync(full, "utf8"));
  const m = clean.match(forbiddenMicOrShadowRe);
  assert.ok(!m, `${rel} must not contain shadowing/mic/font-scale bloat (${m?.[0]})`);
}

// 16. Guard against Vite 8 LightningCSS dropping standard properties when -webkit- variant comes after them.
const reversedPrefixRe = /(?:^|[;\s])(backdrop-filter|box-decoration-break|mask-image)\s*:[^;]+;\s*-webkit-\1\s*:/;
for (const full of [...allScss, ...allVueFiles]) {
  const rel = path.relative(root, full).replace(/\\/g, "/");
  const raw = fs.readFileSync(full, "utf8");
  assert.ok(
    !reversedPrefixRe.test(raw),
    `${rel} puts -webkit- prefix after standard property (LightningCSS will strip the standard declaration)`,
  );
}

console.log(
  `Vue 3 + Vite + SCSS architecture, UI Token Unity & Data/Domain/Platform/View separation OK: ` +
    `${requiredFiles.length} core modules, ${staticDataFiles.length} pure data files, ` +
    `${domainFiles.length} pure domain modules, ${allVueFiles.length} Vue SFCs, ` +
    `bridge ${bridgeLines} lines (<= 160), ${allScss.length} modular SCSS files (0 raw colors outside theme/, 0 undefined CSS vars, 0 orphan tests)`,
);
