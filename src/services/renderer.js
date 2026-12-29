// Route State Coordinator (100% declarative Vue 3 rendering — zero innerHTML mounting).
import { nextTick } from "vue";
import { $ } from "../utils/text.js";
import { Drills } from "../domain/drills.ts";
import {
  episodes,
  GRAMMAR,
  LESSONS,
  sections,
  STAGES,
  unitName,
} from "../stores/courseStore.js";
import {
  db,
  filterRef,
  lastLocation,
  nextUnit,
  platform,
  readerSettings,
  setLastLocation,
  setRenderer,
  setResumeClip,
  stageRef,
  syncTime,
  uiState,
} from "../stores/useAppStore.ts";
import {
  audio,
  audioState,
  playCurrent,
  prepareChapter,
  showVoices,
  stopSound,
  updatePlayback,
  voiceFor,
} from "../stores/useAudioStore.ts";
import { inspectLine } from "./breakdown.js";
import { flowState, stepUrl } from "./studyFlow.js";
import { startFlash } from "./flashcards.js";
import { newDrill } from "./drills.js";
import { ensureQuizSession } from "../features/quiz/quizLogic.js";

let _router = null;
let _history = null;

export function initRenderer({ router, history }) {
  if (router) _router = router;
  if (history) _history = history;
  setRenderer(render);
}

export function go(url) {
  const normalized = "/" + String(url || "").replace(/^#?\/?/, "");
  if (_router) {
    _history?.syncFromLocation();
    if (_router.currentRoute.value.fullPath === normalized) render();
    else _router.push(normalized);
    return;
  }
  if (location.hash === "#" + url) render();
  else location.hash = url;
}

export function checkpoint() {
  const appEl = $("#app");
  if (!appEl?.classList.contains("study")) {
    try {
      localStorage.removeItem("hiyori-desk");
    } catch {}
    return;
  }
  const list = appEl.querySelector(".scene-lines");
  const clip =
    !audioState.activePreview && audioState.activeClip.startsWith("s")
      ? audioState.activeClip
      : null;
  let rc = null;
  if (clip) {
    rc = {
      id: clip,
      at: audio.currentTime,
      actor: voiceFor(clip),
      version: 2,
    };
    setResumeClip(rc);
  }
  if (uiState.drill?.qs[uiState.drill.idx] && appEl.querySelector(".drill-input")) {
    uiState.drill.qs[uiState.drill.idx].input =
      appEl.querySelector(".drill-input").value;
  }
  const pos = {
    hash: location.hash,
    drill: uiState.route === "train" ? uiState.drill : null,
    line: uiState.chosenLine,
    scroll: list?.scrollTop,
    scene: list?.dataset.scene,
    index: uiState.listening?.index,
    slow: uiState.listening?.slow,
    pattern: uiState.patternIndex,
    lastSceneIndex: uiState.lastSceneIndex,
    flash: uiState.route === "flash" && uiState.arg !== "lesson" ? uiState.flash : null,
    quiz:
      uiState.route === "quiz" &&
      uiState.quiz &&
      uiState.quiz.idx < uiState.quiz.qs.length
        ? uiState.quiz
        : null,
    audio: rc,
  };
  try {
    localStorage.setItem("hiyori-desk", JSON.stringify(pos));
  } catch {}
}

let renderSeq = 0;
let lastFullHashPath = "";

export function render(reset = true) {
  const seq = ++renderSeq;
  const appEl = $("#app");
  if (!appEl) return;

  syncTime();
  const old = uiState.route + "/" + uiState.arg + "/" + uiState.part;
  const previousLines = appEl.querySelector(".scene-lines");
  const previousScroll = previousLines?.scrollTop;
  const previousView = appEl.lastElementChild?.className;

  _history?.syncFromLocation();
  if (uiState.studyDialog) uiState.studyDialog = null;

  const rawHashPath = (location.hash.slice(1) || "home")
    .split("?")[0]
    .replace(/^\/+/, "");
  const hashSegments = (rawHashPath || "home").split("/");
  let [route, arg = "", part = ""] = hashSegments;
  if (route === "roadmap") route = "lessons";
  const restore = lastLocation?.hash === location.hash ? lastLocation : null;
  setLastLocation(null);
  const openGallery = route === "voices";
  if (openGallery) route = "home";

  const validRoutes = [
    "home",
    "dictionary",
    "kana",
    "topics",
    "words",
    "lessons",
    "grammar",
    "topic",
    "train",
    "practice",
    "quiz",
    "saved",
    "flash",
    "vocab",
    "guide",
    "sources",
    "lesson",
    "listen",
    "point",
  ];
  if (
    !validRoutes.includes(route) ||
    (["lesson", "listen"].includes(route) && (!/^\d+$/.test(arg) || !LESSONS[+arg])) ||
    (route === "point" && (!/^\d+$/.test(arg) || !GRAMMAR[+arg]))
  ) {
    route = "home";
    arg = "";
    part = "";
  }

  uiState.route = route;
  uiState.arg = arg;
  uiState.part = part;

  const normalizedHashPath = [route, arg, part, ...hashSegments.slice(3)]
    .filter((seg, idx) => idx === 0 || seg !== "")
    .join("/");
  const baseChanged = old !== route + "/" + arg + "/" + part;
  const fullPathChanged =
    lastFullHashPath !== "" && lastFullHashPath !== normalizedHashPath;
  let effectiveFullPath = normalizedHashPath;

  if (baseChanged) {
    stopSound();
    setResumeClip(null);
    uiState.browsingSection = null;
    if (route === "flash" && arg === "lesson") {
      const section = Number(hashSegments[3]);
      if (Number.isInteger(section) && section >= 0 && sections[+part]?.[section]) {
        uiState.browsingSection = { i: +part, n: section };
        const cleanStep = stepUrl(+part);
        history.replaceState(history.state, "", "#" + cleanStep);
        _history?.syncFromLocation();
        effectiveFullPath = cleanStep;
      }
    }
    uiState.previewReading = false;
    uiState.query = "";
    uiState.quiz = null;
    uiState.flash = null;
    uiState.drill = null;
    uiState.listening = null;
    uiState.showScript = false;
    uiState.patternIndex = 0;
    uiState.lastSceneIndex = 0;
    uiState.showRuby = true;
    uiState.showTrans = false;
    uiState.breakdown = null;
    uiState.chosenLine = null;
  } else if (fullPathChanged) {
    stopSound();
    setResumeClip(null);
    if (route === "flash" && arg === "lesson" && hashSegments.length > 3) {
      const section = Number(hashSegments[3]);
      if (Number.isInteger(section) && section >= 0 && sections[+part]?.[section]) {
        uiState.browsingSection = { i: +part, n: section };
        uiState.previewReading = false;
        uiState.listening = null;
        uiState.showScript = false;
        uiState.breakdown = null;
        uiState.chosenLine = null;
        const cleanStep = stepUrl(+part);
        history.replaceState(history.state, "", "#" + cleanStep);
        _history?.syncFromLocation();
        effectiveFullPath = cleanStep;
      }
    }
  }
  lastFullHashPath = effectiveFullPath;

  if (route === "lesson" || route === "flash") {
    uiState.showTrans = readerSettings.translation;
    if (episodes(route === "lesson" ? +arg : +part).length)
      uiState.showRuby = readerSettings.mode !== 3;
  }

  if (restore) {
    uiState.chosenLine = restore.line;
    setResumeClip(restore.audio?.version === 2 ? restore.audio : null);
    uiState.patternIndex = restore.pattern || 0;
    uiState.lastSceneIndex = restore.lastSceneIndex || 0;
    uiState.drill = restore.drill;
    uiState.flash = restore.flash;
    uiState.quiz = restore.quiz;
  }

  const flow = flowState();
  uiState.activeFlow = !!flow;
  uiState.scene = nextUnit();
  document.body.dataset.page = route;

  if (route === "home") filterRef.value = STAGES[stageRef.value];

  // Synchronously seed reactive study sessions for study routes
  if (route === "flash" && arg !== "lesson" && !uiState.flash) {
    startFlash(arg);
  } else if (route === "train" && !uiState.drill) {
    const local =
      arg === "lesson" && /^\d+$/.test(part) && +part < N5_LESSONS.length;
    const mode = local
      ? "lesson"
      : Object.hasOwn(Drills.modes, arg)
        ? arg
        : "hear";
    uiState.drill = newDrill(mode);
  } else if (route === "quiz" && !uiState.quiz) {
    ensureQuizSession(arg, part);
  }

  const isStudy =
    ["flash", "lesson", "listen", "quiz", "train", "topic"].includes(route) ||
    (route === "point" && Boolean(part));
  appEl.classList.toggle("study", isStudy);
  appEl.classList.toggle("desktop", !platform.mobile);
  syncTime();

  if (reset && uiState.indexDialog) uiState.indexDialog = null;

  uiState.renderTick++;

  nextTick(() => {
    if (seq !== renderSeq) return;

    const content = appEl.lastElementChild;
    if (
      restore &&
      uiState.listening &&
      !uiState.listening.session &&
      uiState.listening.lines[restore.index]
    ) {
      uiState.listening.index = restore.index;
      uiState.listening.slow = restore.slow;
    }
    if (
      restore?.scene &&
      restore.scene === appEl.querySelector(".scene-lines")?.dataset.scene
    ) {
      appEl.querySelector(".scene-lines").scrollTop = restore.scroll || 0;
    }
    if (
      uiState.chosenLine &&
      uiState.chosenLine.s ===
        Number(appEl.querySelector(".scene-lines")?.dataset.scene)
    ) {
      inspectLine(uiState.chosenLine.j, uiState.chosenLine.k);
    } else {
      uiState.chosenLine = null;
      uiState.breakdown = null;
    }

    if (!reset && previousScroll) {
      const lines = appEl.querySelector(".scene-lines");
      if (
        lines &&
        previousLines &&
        lines.closest("[data-book]")?.dataset.book ===
          previousLines.closest("[data-book]")?.dataset.book
      ) {
        lines.scrollTop = previousScroll;
      }
    }

    if (
      previousView &&
      !(platform.mobile && content?.classList.contains("reader")) &&
      appEl.querySelector(".flowhead") &&
      content?.className !== previousView &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      content.animate(
        [
          { opacity: 0.45, transform: "translateY(5px)" },
          { opacity: 1, transform: "none" },
        ],
        { duration: 180, easing: "ease-out" },
      );
    }

    updatePlayback();
    playCurrent();
    prepareChapter();
    document.title =
      (flow
        ? unitName(flow.i) + " · " + LESSONS[flow.i][0]
        : appEl.querySelector("h1")?.textContent ||
          $("#nav .active")?.textContent ||
          "学习总览") + " · hiyori";
    platform.mount();
    if (openGallery && reset) showVoices();
    if (reset) {
      window.scrollTo(0, 0);
      appEl.scrollTop = 0;
    }
  });
}
