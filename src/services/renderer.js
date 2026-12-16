// Central Route Renderer & Imperative Study View Coordinator.
// Routes declarative pages (home/lessons/topics/kana/words/grammar/practice/saved/dictionary/sources)
// through Vue 3 SFCs, and mounts study views (flash/lesson/listen/point/quiz/train/topic)
// directly as children of #app with SentenceBreakdown.vue Teleported into .detail-pane.
import { nextTick } from "vue";
import { $, esc, passageText } from "../utils/text.js";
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
  setResumeClip,
  stageRef,
  syncTime,
  uiState,
} from "../stores/progressStore.js";
import {
  audio,
  audioState,
  playCurrent,
  prepareChapter,
  showVoices,
  stopSound,
  toggleAudio,
  updatePlayback,
  voiceFor,
  voices,
} from "../stores/audioStore.js";
import { layoutPages, pageObserver } from "./pagination.js";
import { clearLine, inspectLine } from "./breakdown.js";
import { flowHeader, flowState, groupPage, stepUrl } from "./studyFlow.js";
import { lessonGrammar, point, reader, syncListening } from "./readerViews.js";
import { drillPage } from "./drills.js";
import { flashPage } from "./flashcards.js";
import { quizPage } from "./quizEngine.js";


let _updateNavigation = () => {};
let _onBreakdownTarget = () => {};
let _router = null;
let _history = null;

export function bindRendererHooks({ updateNavigation, onBreakdownTarget, router, history }) {
  if (updateNavigation) _updateNavigation = updateNavigation;
  if (onBreakdownTarget) _onBreakdownTarget = onBreakdownTarget;
  if (router) _router = router;
  if (history) _history = history;
}

export function isDeclarativeRoute(route) {
  return [
    "home",
    "lessons",
    "topics",
    "kana",
    "words",
    "grammar",
    "practice",
    "saved",
    "dictionary",
    "sources",
  ].includes(route);
}

export function clearStudyNodes(appEl) {
  if (!appEl) return;
  for (const node of [...appEl.querySelectorAll(":scope > [data-study-node]")]) {
    node.remove();
  }
}

function mountStudyNodes(appEl, html, previousFlow, flow, header) {
  if (
    previousFlow &&
    header &&
    flow &&
    flow.i === previousFlow.i &&
    flow.step === previousFlow.step
  ) {
    const next = document.createElement("template");
    next.innerHTML = header + html;
    const headEl = appEl.querySelector(":scope > .flowhead");
    if (headEl) {
      const nextTabs = next.content.querySelector(".flowtabs");
      if (nextTabs) headEl.querySelector(".flowtabs")?.replaceWith(nextTabs);
      next.content.firstElementChild?.remove();
      let sib = headEl.nextSibling;
      while (sib) {
        const cur = sib;
        sib = sib.nextSibling;
        if (cur.nodeType === 1 && cur.dataset.studyNode) cur.remove();
      }
      for (const el of [...next.content.children]) {
        el.dataset.studyNode = "1";
        appEl.append(el);
      }
      return;
    }
  }
  clearStudyNodes(appEl);
  const tpl = document.createElement("template");
  tpl.innerHTML = header + html;
  for (const el of [...tpl.content.children]) {
    el.dataset.studyNode = "1";
    appEl.append(el);
  }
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
      !flowState() &&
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

export function render(reset = true) {
  const seq = ++renderSeq;
  const appEl = $("#app");
  if (!appEl) return;

  syncTime();
  const oldRoute = uiState.route;
  const oldWasDeclarative = isDeclarativeRoute(oldRoute);
  const old = uiState.route + "/" + uiState.arg + "/" + uiState.part;
  const previousFlow =
    platform.mobile && appEl.querySelector(":scope > .reader")
      ? flowState()
      : null;
  const previousLines = appEl.querySelector(".scene-lines");
  const previousScroll = previousLines?.scrollTop;
  const previousView = appEl.lastElementChild?.className;

  const anchors = new Map();
  for (const box of appEl.querySelectorAll(".page-body")) {
    if (!reset && box.closest("[data-book]")) {
      anchors.set(
        box.closest("[data-book]").dataset.book,
        [...box.children].findIndex((row) => !row.hidden),
      );
    }
    pageObserver.unobserve(box);
  }

  _history?.syncFromLocation();
  if (uiState.studyDialog) uiState.studyDialog = null;

  let [route, arg = "", part = ""] = (location.hash.slice(1) || "home").split("/");
  if (route === "roadmap") route = "lessons";
  const restore = lastLocation?.hash === location.hash ? lastLocation : null;
  setLastLocation(null);
  const openGallery = route === "voices";
  if (openGallery) route = "home";

  // Fallback unknown routes to home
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
    "sources",
    "lesson",
    "listen",
    "point",
  ];
  if (
    !validRoutes.includes(route) ||
    (["lesson", "listen"].includes(route) && !LESSONS[+arg]) ||
    (route === "point" && !GRAMMAR[+arg])
  ) {
    route = "home";
    arg = "";
    part = "";
  }

  uiState.route = route;
  uiState.arg = arg;
  uiState.part = part;

  if (old !== route + "/" + arg + "/" + part) {
    N5Study.leave();
    stopSound();
    setResumeClip(null);
    uiState.browsingSection = null;
    if (route === "flash" && arg === "lesson") {
      const section = Number(location.hash.split("/")[3]);
      if (Number.isInteger(section) && section >= 0 && sections[+part]?.[section]) {
        uiState.browsingSection = { i: +part, n: section };
        history.replaceState(history.state, "", "#" + stepUrl(+part));
        _history?.syncFromLocation();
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
  }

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
  _updateNavigation(route, !!flow);

  if (route === "home") filterRef.value = STAGES[stageRef.value];

  const isStudy = [
    "flash",
    "lesson",
    "listen",
    "point",
    "quiz",
    "train",
    "topic",
  ].includes(route);
  // Clear old study nodes before dropping .study class to prevent 1-frame layout flash
  if (isDeclarativeRoute(route)) {
    clearStudyNodes(appEl);
    _onBreakdownTarget(null);
  }
  appEl.classList.toggle("study", isStudy);
  appEl.classList.toggle("desktop", !platform.mobile);
  syncTime();

  if (reset && uiState.indexDialog) uiState.indexDialog = null;

  // Trigger Vue update for declarative routes
  uiState.renderTick++;

  const finishMount = () => {
    if (seq !== renderSeq) return;
    if (!isDeclarativeRoute(route)) {
      let view = "";
      if (route === "topic") {
        const explicitStage = STAGES.indexOf(arg);
        view =
          explicitStage >= 0
            ? N5Study.topic(+part || 0, explicitStage)
            : N5Study.topic(+arg || 0, stageRef.value);
      } else if (route === "train") view = drillPage();
      else if (route === "quiz") view = quizPage();
      else if (route === "flash") view = flow ? groupPage(flow.i) : flashPage();
      else if (["lesson", "listen"].includes(route) && LESSONS[+arg])
        view = reader(+arg, route === "listen");
      else if (route === "point" && GRAMMAR[+arg])
        view = flow ? lessonGrammar(flow.i) : point(+arg);

      const header =
        flow && !(uiState.quiz && uiState.quiz.idx === uiState.quiz.qs.length)
          ? flowHeader(flow.i, flow.step)
          : "";
      mountStudyNodes(appEl, view, previousFlow, flow, header);

      // Register detail-pane target for SentenceBreakdown.vue Teleport
      const detailPane = appEl.querySelector(".detail-pane");
      if (detailPane) {
        detailPane.dataset.vueManaged = "1";
        _onBreakdownTarget(detailPane);
      } else {
        _onBreakdownTarget(null);
      }
    } else {
      clearStudyNodes(appEl);
      _onBreakdownTarget(null);
    }

    if (route === "quiz" || route === "train") {
      const progress = appEl.querySelector(".progresslabel span");
      if (
        !platform.mobile &&
        progress &&
        progress.textContent === appEl.querySelector("h1")?.textContent
      ) {
        progress.textContent = "";
      }
      const result = appEl.querySelector(".panel.studybox");
      if (result && typeof showResult === "function") {
        showResult(
          result,
          route === "train" ? uiState.drill : uiState.quiz,
          route === "train",
        );
      }
    }

    const media = appEl.querySelector(".quiz-media");
    if (media) {
      const lines = [""];
      for (const node of media.childNodes) {
        if (node.nodeName === "BR") lines.push("");
        else if (node.nodeName === "RUBY")
          lines[lines.length - 1] +=
            "{" +
            node.firstChild.textContent +
            "|" +
            node.querySelector("rt").textContent +
            "}";
        else lines[lines.length - 1] += node.textContent;
      }
      media.innerHTML = lines
        .map((line) =>
          line.includes("{") || /[ぁ-ヿ]/.test(line)
            ? passageText(line)
            : esc(line),
        )
        .join("<br>");
    }

    for (const box of appEl.querySelectorAll(".page-body")) {
      layoutPages(
        box,
        anchors.get(box.closest("[data-book]")?.dataset.book) ?? 0,
      );
      pageObserver.observe(box);
    }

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

    if (route === "train" && uiState.drill) {
      const q = uiState.drill.qs[uiState.drill.idx];
      if (q && q.ok == null) {
        const input = appEl.querySelector(".drill-input");
        if (input && HiyoriCore.isWordInput(q)) {
          Romaji.bind(input, HiyoriCore.usesKatakana(q));
          platform.setupRomajiPad(input);
        }
        input?.focus({ preventScroll: true });
        if (q.mode === "hear" && !audioState.activeClip)
          toggleAudio(["w" + q.w], voices.speed, "", true);
      }
    }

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
  };

  // Run synchronously for study-to-study transitions (zero flicker/lag),
  // and after Vue flushes DOM changes when declarative views mount or unmount.
  if (!oldWasDeclarative && !isDeclarativeRoute(route)) {
    finishMount();
  } else {
    nextTick(finishMount);
  }
}
