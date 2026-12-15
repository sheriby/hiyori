// Hiyori Vue 3 + Vite Modular Entry Point.
import "@styles";
import { createApp } from "vue";
import App from "./App.vue";
import { icon } from "./utils/icons.js";
import { $ } from "./utils/text.js";
import {
  bindTimeTracking,
  breakdownTargetRef,
  initProgress,
  progress,
  refreshPlatform,
  rememberLevel,
  toast,
} from "./stores/progressStore.js";
import { bindAudioHooks } from "./stores/audioStore.js";
import { followLine } from "./services/pagination.js";
import { bindStudyFlowHooks } from "./services/studyFlow.js";
import {
  bindReaderHooks,
  episodeGrammar,
  firstGrammar,
  glossary,
  listeningPlayer,
  replyPractice,
  storyExample,
  storyReader,
  syncListening,
  wordScene,
} from "./services/readerViews.js";
import { bindDrillHooks } from "./services/drills.js";
import { bindFlashHooks, wordCard } from "./services/flashcards.js";
import {
  bindQuizHooks,
  explainFocus,
  mkQ,
  quizPage,
  storyFeedback,
} from "./services/quizEngine.js";
import { bindRendererHooks, render } from "./services/renderer.js";
import { bindGlobalEvents } from "./services/actions.js";
import { installBridge } from "./bridge.js";

async function bootstrap() {
  const isMobileBuild = import.meta.env.MODE === "mobile";
  let mobileMod = null;

  if (isMobileBuild) {
    mobileMod = await import("../mobile/main.js");
    await mobileMod.initMobilePreMount();
    refreshPlatform();
  }

  initProgress();

  // Wire cross-service hooks cleanly (no circular runtime dependencies)
  bindAudioHooks({ followLine, syncListening, render });
  bindStudyFlowHooks({
    storyExample,
    storyReader,
    glossary,
    listeningPlayer,
    replyPractice,
    episodeGrammar,
    firstGrammar,
    wordScene,
    wordCard,
    quizPage,
    mkQ,
    render,
  });
  bindReaderHooks({ storyFeedback, explainFocus, render });
  bindFlashHooks({ render });
  bindDrillHooks({ render });
  bindQuizHooks({ render });

  // Install global compatibility bridge before mounting Vue or mobile shell
  installBridge();

  const vueApp = createApp(App);
  vueApp.mount("#vue-root");

  bindRendererHooks({
    updateNavigation: HiyoriCore.navigation($("#nav"), icon),
    onBreakdownTarget(el) {
      breakdownTargetRef.value = el;
    },
  });

  if (isMobileBuild && mobileMod) {
    await mobileMod.initMobilePostMount();
    refreshPlatform();
  }

  rememberLevel();
  bindTimeTracking();
  bindGlobalEvents();
  if (typeof window.initHiyoriTouch === "function") {
    window.initHiyoriTouch();
  }
  Lexicon.setupSearch();
  render();
  if (progress.readOnly) toast("原进度无法读取，已暂停保存");
}

bootstrap();
