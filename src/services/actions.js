// Slim Global Event Coordinator: cross-page audio/star/v-html delegation, lifecycle & lookup annotator.
import { $, annotateJapanese } from "../utils/text.js";
import {
  passageClips,
  releaseLevels,
  resetCourseCaches,
  storyClips,
} from "../stores/courseStore.js";
import {
  readerSettings,
  rememberLevel,
  rememberReading,
  rubyCycle,
  save,
  stageRef,
  toast,
  toggleStar,
  uiState,
} from "../stores/useAppStore.ts";
import {
  audio,
  audioState,
  bindVoiceStorageSync,
  clearAudioCaches,
  closeVoiceDialog,
  draftVoices,
  playCurrent,
  preferences,
  previewClips,
  sceneIds,
  setVoices,
  showVoices,
  stopSound,
  toggleAudio,
  voices,
} from "../stores/useAudioStore.ts";
import { followLine } from "../utils/dom.ts";
import { turnPage } from "./pagination.js";
import { clearLine, inspectLine, selectBreakdownChunk } from "./breakdown.js";
import { wordExamples } from "./studyFlow.js";
import { openStudyTool, syncListening } from "./readerViews.js";
import { checkpoint, go, syncViewEffects } from "../router/routeCoordinator.ts";
import { findVisibleSearchInput, readerKeys } from "./keyboardShortcuts.ts";

export { findVisibleSearchInput, readerKeys };

const OBSERVER_SKIP_SELECTOR = "#toast, .toast, .dictate, .pitch-accent";
let eventsBound = false;

export function bindGlobalEvents() {
  if (eventsBound) return;
  eventsBound = true;

  const appEl = $("#app");
  bindVoiceStorageSync();

  // Click dialogue line to inspect breakdown; click chunk tabs if not handled by Vue
  appEl?.addEventListener("click", (e) => {
    const chunkBtn = e.target.closest(".detail-pane [data-chunk]");
    if (chunkBtn && uiState.chosenLine) {
      selectBreakdownChunk(+chunkBtn.dataset.chunk);
      return;
    }
    const line = e.target.closest(".scene-lines[data-scene] .dialogline");
    if (!line || e.target.closest("button") || window.getSelection()?.toString())
      return;
    const k = e.target.closest("[data-token]")?.dataset.token;
    inspectLine(
      [...line.parentElement.children].indexOf(line),
      k == null ? -1 : +k,
    );
  });

  // Cross-page universal data-do delegation (audio, star, voices, reader toggles & v-html widgets)
  document.addEventListener("click", (e) => {
    const el = e.target?.closest?.("[data-do]");
    if (el?.getAttribute("aria-disabled") === "true") return;
    if (!el) return;
    const [action, id] = el.dataset.do.split(":");
    const n = Number(id);
    switch (action) {
      case "voices":
        showVoices();
        break;
      case "audition":
        toggleAudio(["demo"], draftVoices().speed, "style-" + id);
        break;
      case "preview":
        toggleAudio(previewClips(uiState.scene).slice(0, 2), draftVoices().speed, id);
        break;
      case "close-voices":
        closeVoiceDialog();
        break;
      case "try-focus":
        go("quiz/focus/" + id);
        break;
      case "start-scene":
        go("listen/" + uiState.scene);
        break;
      case "audio":
        toggleAudio(id.split(","));
        break;
      case "scene-audio":
        toggleAudio(previewClips(uiState.scene));
        break;
      case "slow":
        toggleAudio(sceneIds(n), 0.75);
        break;
      case "dialog":
        toggleAudio(sceneIds(n));
        break;
      case "story":
      case "story-slow":
        toggleAudio(storyClips(n), action === "story" ? voices.speed : 0.75);
        break;
      case "passage":
      case "passage-slow":
        toggleAudio(passageClips(n), action === "passage" ? voices.speed : 0.75);
        break;
      case "star": {
        const added = toggleStar(id);
        save();
        document.querySelectorAll('[data-do="star:' + id + '"]').forEach((button) => {
          button.classList.toggle("on", added);
          button.setAttribute("aria-pressed", String(added));
          button.setAttribute("aria-label", added ? "取消收藏" : "收藏");
        });
        toast(added ? "已加入收藏" : "已取消收藏");
        break;
      }
      case "trans":
        uiState.showTrans = !uiState.showTrans;
        if (uiState.listening) syncListening();
        else {
          readerSettings.translation = uiState.showTrans;
          rememberReading();
          syncViewEffects();
        }
        break;
      case "ruby":
        if (appEl?.querySelector("[data-scene]")) {
          const next = rubyCycle.indexOf(readerSettings.mode) + 1;
          readerSettings.mode = rubyCycle[next % rubyCycle.length];
          rememberReading();
          uiState.showRuby = readerSettings.mode !== 3;
        } else {
          uiState.showRuby = !uiState.showRuby;
        }
        syncViewEffects();
        break;
      case "auto-read":
        audioState.autoRead = audioState.blocked || !audioState.autoRead;
        audioState.blocked = false;
        try {
          localStorage.setItem("hiyori-auto", audioState.autoRead ? "on" : "off");
        } catch {}
        stopSound();
        playCurrent(true);
        break;
      case "clear-line":
        clearLine();
        break;
      case "locate": {
        const box = appEl?.querySelector(".scene-lines");
        stopSound();
        const line = box?.children[n];
        if (line) {
          followLine(box, line);
          line.classList.add("current");
          el.parentElement.classList.add("linked");
        }
        break;
      }
      case "spoken":
        openStudyTool("spoken", n);
        break;
      case "turn":
        turnPage(n, el);
        break;
    }
  });

  document.addEventListener("keydown", readerKeys);

  window.addEventListener("pagehide", checkpoint);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      checkpoint();
      clearAudioCaches();
      wordExamples.clear();
      resetCourseCaches();
      releaseLevels(stageRef.value);
      stopSound();
    }
  });
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) {
      rememberLevel();
      const nextVoices = preferences();
      setVoices(nextVoices);
      audio.volume = nextVoices.volume / 100;
      syncViewEffects();
    }
  });

  const shouldSkipAnnotation = (node) => {
    const el = node?.nodeType === 1 ? node : node?.parentElement || null;
    return Boolean(el?.closest?.(OBSERVER_SKIP_SELECTOR));
  };
  const japaneseObserver = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === "characterData") {
        if (!shouldSkipAnnotation(record.target)) annotateJapanese(record.target);
      } else {
        for (const node of record.addedNodes) {
          if (!shouldSkipAnnotation(node)) annotateJapanese(node);
        }
      }
    }
  });
  japaneseObserver.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
  });
}
