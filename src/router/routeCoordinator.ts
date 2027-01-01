// Vue Router Route Coordinator (declarative reactive sync — zero renderTick / zero innerHTML).
import { nextTick } from "vue";
import type { Router } from "vue-router";
import type { SlashlessHashHistory } from "./hashHistory.ts";
import { isStudyRoute } from "../../core/navigation.ts";
import { $ } from "../utils/text.ts";
import { Drills } from "../domain/drills.ts";
import {
  episodes,
  GRAMMAR,
  LESSONS,
  sections,
  STAGES,
  unitName,
} from "../stores/courseStore.ts";
import {
  filterRef,
  getExistingSession,
  groupSession,
  lastLocation,
  nextGroup,
  nextUnit,
  platform,
  progressVersion,
  readerSettings,
  setLastLocation,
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
import { inspectLine } from "../services/breakdown.ts";
import {
  flowState,
  normalizeSectionStep,
  resolveResumedStep,
  stepUrl,
} from "../services/studyFlow.ts";
import { startFlash } from "../services/flashcards.ts";
import { newDrill } from "../services/drills.ts";
import { ensureQuizSession } from "../features/quiz/quizLogic.ts";

let _router: Router | null = null;
let _history: SlashlessHashHistory | null = null;

export function initRouteCoordinator(opts: {
  router?: Router;
  history?: SlashlessHashHistory;
}): void {
  if (opts.router) _router = opts.router;
  if (opts.history) _history = opts.history;
}

export function go(url: string): void {
  const normalized = "/" + String(url || "").replace(/^#?\/?/, "");
  if (_router) {
    _history?.syncFromLocation();
    if (_router.currentRoute.value.fullPath === normalized) syncRouteState(true);
    else void _router.push(normalized);
    return;
  }
  if (location.hash === "#" + url) syncRouteState(true);
  else location.hash = url;
}

export function checkpoint(): void {
  const appEl = $("#app") as HTMLElement | null;
  if (!appEl?.classList.contains("study")) {
    try {
      localStorage.removeItem("hiyori-desk");
    } catch {}
    return;
  }
  const list = appEl.querySelector<HTMLElement>(".scene-lines");
  const clip =
    !audioState.activePreview && audioState.activeClip.startsWith("s")
      ? audioState.activeClip
      : null;
  let rc: { id: string; at: number; actor: number | null; version: number } | null = null;
  if (clip) {
    rc = {
      id: clip,
      at: audio.currentTime,
      actor: voiceFor(clip),
      version: 2,
    };
    setResumeClip(rc);
  }
  const drillInput = appEl.querySelector<HTMLInputElement>(".drill-input");
  if (uiState.drill?.qs?.[uiState.drill.idx] && drillInput) {
    uiState.drill.qs[uiState.drill.idx].input = drillInput.value;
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

let effectsSeq = 0;

/**
 * Lightweight post-mutation side-effect flush (audio playback sync + chapter prep + mobile chrome).
 * Vue reactivity already updates the DOM from Pinia / reactive uiState without full route re-render.
 */
export function syncViewEffects(): void {
  const seq = ++effectsSeq;
  nextTick(() => {
    if (seq !== effectsSeq) return;
    updatePlayback();
    playCurrent();
    prepareChapter();
    platform.mount();
  });
}

let renderSeq = 0;
let lastFullHashPath = "";

const VALID_ROUTES = new Set([
  "home",
  "dictionary",
  "kana",
  "topics",
  "words",
  "lessons",
  "grammar",
  "topic",
  "train",
  "dojo",
  "kana-lab",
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
]);

export function syncRouteState(reset = true): void {
  const seq = ++renderSeq;
  const appEl = $("#app") as HTMLElement | null;
  if (!appEl) return;

  syncTime();
  const old = uiState.route + "/" + uiState.arg + "/" + uiState.part;
  const previousLines = appEl.querySelector<HTMLElement>(".scene-lines");
  const previousScroll = previousLines?.scrollTop;
  const previousView = appEl.lastElementChild?.className;

  _history?.syncFromLocation();
  if (uiState.studyDialog) uiState.studyDialog = null;

  const rawHashPath = (location.hash.slice(1) || "home")
    .split("?")[0]
    .replace(/^\/+/, "");
  const hashSegments = (rawHashPath || "home").split("/");
  let [route, arg = "", part = "", seg3 = "", seg4 = ""] = hashSegments;
  if (route === "roadmap") route = "lessons";
  if (route === "lesson" && /^\d+$/.test(arg) && part === "exam") {
    route = "quiz";
    part = arg;
    arg = "read";
    seg3 = "";
    seg4 = "";
  }
  const restore = lastLocation?.hash === location.hash ? lastLocation : null;
  setLastLocation(null);
  const openGallery = route === "voices";
  if (openGallery) route = "home";

  if (
    !VALID_ROUTES.has(route) ||
    ((route === "lesson" || route === "listen") && (!/^\d+$/.test(arg) || !LESSONS[+arg])) ||
    (route === "point" && (!/^\d+$/.test(arg) || !GRAMMAR[+arg]))
  ) {
    route = "home";
    arg = "";
    part = "";
    seg3 = "";
    seg4 = "";
  }

  uiState.route = route;
  uiState.arg = arg;
  uiState.part = part;
  uiState.sectionStep = route === "lesson" ? normalizeSectionStep(seg3) : "";
  uiState.sectionSub = route === "lesson" ? seg4 : "";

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
    uiState.previewReading = false;
    uiState.listening = null;
    uiState.showScript = false;
    uiState.breakdown = null;
    uiState.chosenLine = null;
    if (route === "flash" && arg === "lesson" && hashSegments.length > 3) {
      const section = Number(hashSegments[3]);
      if (Number.isInteger(section) && section >= 0 && sections[+part]?.[section]) {
        uiState.browsingSection = { i: +part, n: section };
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
    if (episodes(route === "lesson" ? +arg : +part).length) {
      uiState.showRuby = readerSettings.mode !== 3;
    }
  }

  if (restore) {
    uiState.chosenLine = restore.line;
    setResumeClip(restore.audio?.version === 2 ? restore.audio : null);
    uiState.patternIndex = restore.pattern || 0;
    uiState.lastSceneIndex = restore.lastSceneIndex || 0;
    if (restore.drill) uiState.drill = restore.drill;
    if (restore.flash) uiState.flash = restore.flash;
    if (restore.quiz) uiState.quiz = restore.quiz;
  }

  const flow = flowState();
  uiState.activeFlow = Boolean(flow);
  uiState.scene = nextUnit();
  document.body.dataset.page = route;

  if (route === "home") filterRef.value = STAGES[stageRef.value];

  if (route === "flash" && arg === "lesson" && /^\d+$/.test(part)) {
    const i = +part;
    const n = nextGroup(i);
    const b = n >= 0 ? groupSession(i) : null;
    const scene = n >= 0 ? sections[i]?.[n]?.scene : null;
    const resumedStep = n >= 0 ? resolveResumedStep(i, n, b) : "words";
    uiState.quiz =
      !b || (episodes(i).length && scene) || resumedStep !== "quiz"
        ? null
        : b.quiz || null;
  } else if (route === "lesson" && /^\d+$/.test(arg)) {
    const i = +arg;
    const n = /^\d+$/.test(part) ? +part : 0;
    const b = getExistingSession(i, n);
    uiState.quiz = uiState.sectionStep === "quiz" ? b?.quiz || null : null;
  } else if (route === "flash" && arg !== "lesson" && !uiState.flash) {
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

  const isStudy = isStudyRoute(route, part);
  appEl.classList.toggle("study", isStudy);
  appEl.classList.toggle("desktop", !platform.mobile);
  syncTime();

  if (reset && uiState.indexDialog) uiState.indexDialog = null;

  // Ensure external callers like window.render() flush computed views reading db.*
  if (!baseChanged && !fullPathChanged) {
    progressVersion.value++;
  }

  nextTick(() => {
    if (seq !== renderSeq) return;

    const content = appEl.lastElementChild as HTMLElement | null;
    if (
      restore &&
      uiState.listening &&
      !uiState.listening.session &&
      uiState.listening.lines[restore.index]
    ) {
      uiState.listening.index = restore.index;
      uiState.listening.slow = restore.slow;
    }
    const sceneLines = appEl.querySelector<HTMLElement>(".scene-lines");
    if (restore?.scene && restore.scene === sceneLines?.dataset.scene && sceneLines) {
      sceneLines.scrollTop = restore.scroll || 0;
    }
    if (
      uiState.chosenLine &&
      (uiState.chosenLine as any).s === Number(sceneLines?.dataset.scene)
    ) {
      inspectLine((uiState.chosenLine as any).j, (uiState.chosenLine as any).k);
    } else {
      uiState.chosenLine = null;
      uiState.breakdown = null;
    }

    if (!reset && previousScroll && sceneLines && previousLines) {
      if (
        sceneLines.closest<HTMLElement>("[data-book]")?.dataset.book ===
        previousLines.closest<HTMLElement>("[data-book]")?.dataset.book
      ) {
        sceneLines.scrollTop = previousScroll;
      }
    }

    if (
      previousView &&
      !(platform.mobile && content?.classList.contains("reader")) &&
      appEl.querySelector(".flowhead") &&
      content &&
      content.className !== previousView &&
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
