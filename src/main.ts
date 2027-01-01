// Hiyori Vue 3 + Vite + Pinia + Vue Router Entry Point (zero bind*Hooks!).
import "@styles";
import { createApp } from "vue";
import App from "./App.vue";
import { pinia } from "./stores/pinia.ts";
import { createAppRouter, resolveStagesForSegments } from "./router/index.ts";
import { ensureStageLoaded, GRAMMAR, LESSONS } from "./stores/courseStore.ts";
import { stageFromLevelName } from "./domain/levels/stageMeta.ts";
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
import { getCloudAudioStore } from "./stores/useCloudAudioStore.ts";
import { getAppUpdateStore } from "./stores/useAppUpdateStore.ts";
import { isNativeCloudAudioAvailable } from "./services/cloudAudioPack.ts";
import { isNativeUpdaterAvailable } from "./services/appUpdater.ts";
import { initRouteCoordinator, syncRouteState } from "./router/routeCoordinator.ts";
import { ensureN5ContentLoaded } from "./utils/n5ContentLoader.ts";
import { ensurePassagesLoaded } from "./utils/passageLoader.ts";
import { bindGlobalEvents } from "./services/actions.ts";
import { initTouch } from "./services/touch.ts";
import { bindDictionaryEvents } from "./features/dictionary/dictionaryEvents.ts";
import { closeLexiconDialog } from "./features/dictionary/dictionaryController.ts";
import { installBridge } from "./bridge.ts";

function detectInitialStages(): number[] {
  const stages = new Set<number>();
  const add = (s: number) => {
    if (Number.isInteger(s) && s >= 1) stages.add(s);
  };
  const addFromHash = (hash: string) => {
    const clean = String(hash || "")
      .replace(/^#/, "")
      .split("?")[0]
      .replace(/^\/+/, "");
    if (!clean) return;
    const [route = "", arg = "", part = ""] = clean.split("/");
    for (const s of resolveStagesForSegments(route, arg, part)) add(s);
  };

  if (typeof location !== "undefined" && location.href) {
    try {
      add(stageFromLevelName(new URL(location.href).searchParams.get("stage")));
    } catch {}
    if (location.hash) addFromHash(location.hash);
  }
  if (typeof localStorage !== "undefined") {
    try {
      const savedStage =
        localStorage.getItem("hiyori-level") ||
        localStorage.getItem("hiyori-stage");
      add(stageFromLevelName(savedStage));
      if (typeof location !== "undefined" && !location.hash) {
        const desk = JSON.parse(localStorage.getItem("hiyori-desk") || "null");
        if (typeof desk?.hash === "string") addFromHash(desk.hash);
      }
    } catch {}
  }
  return [...stages];
}

function detectInitialHashRoute(): string {
  if (typeof location !== "undefined" && location.hash) {
    return location.hash.replace(/^#/, "").split("?")[0].replace(/^\/+/, "").split("/")[0] || "home";
  }
  if (typeof localStorage !== "undefined") {
    try {
      const desk = JSON.parse(localStorage.getItem("hiyori-desk") || "null");
      if (typeof desk?.hash === "string") {
        return desk.hash.replace(/^#/, "").split("?")[0].replace(/^\/+/, "").split("/")[0] || "home";
      }
    } catch {}
  }
  return "home";
}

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

  const initialStages = detectInitialStages();
  const initialRoute = detectInitialHashRoute();
  const preloads: Promise<unknown>[] = initialStages.map((s) =>
    ensureStageLoaded(s).catch(() => {}),
  );
  if (["lesson", "listen", "point", "topic", "quiz", "train", "flash"].includes(initialRoute)) {
    preloads.push(ensureN5ContentLoaded().catch(() => {}));
  } else if (["saved", "dictionary"].includes(initialRoute)) {
    void ensureN5ContentLoaded().catch(() => {});
  }
  if (["lesson", "listen", "point", "flash", "quiz", "saved", "dictionary"].includes(initialRoute)) {
    void ensurePassagesLoaded().catch(() => {});
  }
  if (preloads.length) {
    await Promise.all(preloads);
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
    syncRouteState(true);
  });

  const vueApp = createApp(App);
  vueApp.use(pinia);
  vueApp.use(router);
  await router.isReady();
  vueApp.mount("#vue-root");

  initRouteCoordinator({ router, history });

  if (isMobileBuild && mobileMod) {
    await mobileMod.initMobilePostMount();
    refreshPlatform();
    if (isNativeCloudAudioAvailable()) {
      void getCloudAudioStore().refreshCatalog(false);
    }
    if (isNativeUpdaterAvailable()) {
      setTimeout(() => {
        void getAppUpdateStore().checkAppUpdate(true);
      }, 3500);
    }
  }

  rememberLevel();
  bindTimeTracking();
  // Bind dictionary capture/bubble listeners BEFORE global actions to preserve dblclick/touch precedence
  bindDictionaryEvents();
  bindGlobalEvents();
  initTouch();
  readyForRouteRender = true;
  syncRouteState(true);
  if (progress?.readOnly) toast("原进度无法读取，已暂停保存");
}

bootstrap();
