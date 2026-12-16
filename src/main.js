// Hiyori Vue 3 + Vite Modular Entry Point.
import "@styles";
import { createApp } from "vue";
import App from "./App.vue";
import { createAppRouter } from "./router/index.ts";
import { GRAMMAR, LESSONS } from "./stores/courseStore.js";
import {
  bindTimeTracking,
  breakdownTargetRef,
  initProgress,
  progress,
  refreshPlatform,
  rememberLevel,
  sectionQuizTargetRef,
  toast,
} from "./stores/progressStore.js";
import { bindAudioHooks, closeVoiceDialog } from "./stores/audioStore.js";
import { closeSheet } from "./stores/sheetStore.js";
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
  storyFeedback,
} from "./features/quiz/quizLogic.js";
import { bindRendererHooks, render } from "./services/renderer.js";
import { bindGlobalEvents } from "./services/actions.js";
import { bindDictionaryEvents } from "./features/dictionary/dictionaryEvents.js";
import { closeLexiconDialog } from "./features/dictionary/dictionaryController.js";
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
    mkQ,
    render,
  });
  bindReaderHooks({ storyFeedback, explainFocus, render });
  bindFlashHooks({ render });
  bindDrillHooks({ render });
  bindQuizHooks({ render });

  // Install global compatibility bridge before mounting Vue or mobile shell
  installBridge();

  const { router, history } = createAppRouter({
    hasLesson: (id) => Boolean(LESSONS[id]),
    hasGrammar: (id) => Boolean(GRAMMAR[id]),
  });

  let readyForRouteRender = false;
  router.afterEach((_to, _from, failure) => {
    if (failure || !readyForRouteRender) return;
    closeVoiceDialog();
    closeLexiconDialog();
    closeSheet();
    render(true);
  });

  const vueApp = createApp(App);
  vueApp.use(router);
  await router.isReady();
  vueApp.mount("#vue-root");

  bindRendererHooks({
    router,
    history,
    onBreakdownTarget(el) {
      breakdownTargetRef.value = el;
    },
    onSectionQuizTarget(el) {
      sectionQuizTargetRef.value = el;
    },
  });

  if (isMobileBuild && mobileMod) {
    await mobileMod.initMobilePostMount();
    refreshPlatform();
  }

  rememberLevel();
  bindTimeTracking();
  // Bind dictionary capture/bubble listeners BEFORE global actions to preserve dblclick/touch precedence
  bindDictionaryEvents();
  bindGlobalEvents();
  if (typeof window.initHiyoriTouch === "function") {
    window.initHiyoriTouch();
  }
  readyForRouteRender = true;
  render(true);
  if (progress.readOnly) toast("原进度无法读取，已暂停保存");
}

bootstrap();
