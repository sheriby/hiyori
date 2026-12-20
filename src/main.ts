// Hiyori Vue 3 + Vite + Pinia + Vue Router Entry Point (zero bind*Hooks!).
import "@styles";
import { createApp } from "vue";
import App from "./App.vue";
import { pinia } from "./stores/pinia.ts";
import { createAppRouter } from "./router/index.ts";
import { GRAMMAR, LESSONS } from "./stores/courseStore.js";
import {
  bindTimeTracking,
  initProgress,
  progress,
  refreshPlatform,
  rememberLevel,
  toast,
} from "./stores/useAppStore.ts";
import { closeVoiceDialog } from "./stores/useAudioStore.ts";
import { closeSheet } from "./stores/useSheetStore.ts";
import { initRenderer, render } from "./services/renderer.js";
import { bindGlobalEvents } from "./services/actions.js";
import { initTouch } from "./services/touch.ts";
import { bindDictionaryEvents } from "./features/dictionary/dictionaryEvents.js";
import { closeLexiconDialog } from "./features/dictionary/dictionaryController.js";
import { installBridge } from "./bridge.js";

async function bootstrap(): Promise<void> {
  const isMobileBuild = import.meta.env.MODE === "mobile";
  let mobileMod: {
    initMobilePreMount(): Promise<void>;
    initMobilePostMount(): Promise<void>;
  } | null = null;

  if (isMobileBuild) {
    mobileMod = await import("../mobile/main.js");
    await mobileMod.initMobilePreMount();
    refreshPlatform();
  } else if (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window) {
    const { initTauriDesktop } = await import("./platform/tauri.ts");
    await initTauriDesktop();
    refreshPlatform();
  }

  initProgress();
  installBridge();

  const { router, history } = createAppRouter({
    hasLesson: (id: number) => Boolean(LESSONS[id]),
    hasGrammar: (id: number) => Boolean(GRAMMAR[id]),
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
  vueApp.use(pinia);
  vueApp.use(router);
  await router.isReady();
  vueApp.mount("#vue-root");

  initRenderer({ router, history });

  if (isMobileBuild && mobileMod) {
    await mobileMod.initMobilePostMount();
    refreshPlatform();
  }

  rememberLevel();
  bindTimeTracking();
  // Bind dictionary capture/bubble listeners BEFORE global actions to preserve dblclick/touch precedence
  bindDictionaryEvents();
  bindGlobalEvents();
  initTouch();
  readyForRouteRender = true;
  render(true);
  if (progress?.readOnly) toast("原进度无法读取，已暂停保存");
}

bootstrap();
