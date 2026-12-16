// Reactive Progress, Navigation State, Timer, and Preferences Store.
import { reactive, ref, shallowRef } from "vue";
import { icon } from "../utils/icons.js";
import { $, day, pad, today } from "../utils/text.js";
import {
  dueLexiconCards,
  extraQueue,
} from "../features/dictionary/dictionaryData.js";
import {
  ACTIVE_STAGES,
  CLOZE,
  coursePacks,
  episodes,
  inStage,
  LESSONS,
  lessonLengths,
  offsets,
  owners,
  PLAN,
  sections,
  STAGES,
  WORDS,
  GRAMMAR,
} from "./courseStore.js";


export const progressKey = "hiyori-progress-3";
export const timeKey = "hiyori-study-time";

export function stored(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function readJSON(k) {
  try {
    return JSON.parse(stored(k));
  } catch {
    return null;
  }
}

let _platform = HiyoriCore.createPlatform(window);
export const platformMobileRef = ref(Boolean(window.mobileUI) || _platform.mobile);
export const platform = {
  get mobile() {
    return platformMobileRef.value || Boolean(window.mobileUI) || _platform.mobile;
  },
  source(url) {
    return window.mobileAudio
      ? window.mobileAudio.source(url.split("?")[0])
      : _platform.source(url);
  },
  stop() {
    return window.mobileAudio ? window.mobileAudio.stop() : _platform.stop();
  },
  mount() {
    return window.mobileUI ? window.mobileUI.mount() : _platform.mount();
  },
  setupRomajiPad(input) {
    return window.mobileUI
      ? window.mobileUI.setupRomajiPad(input)
      : _platform.setupRomajiPad(input);
  },
};

export function refreshPlatform() {
  _platform = HiyoriCore.createPlatform(window);
  platformMobileRef.value = Boolean(window.mobileUI) || _platform.mobile;
  rubyCycle.splice(0, rubyCycle.length, ...(platform.mobile ? [0, 1, 3] : [0, 1, 2, 3]));
  if (!rubyCycle.includes(readerSettings.mode)) readerSettings.mode = 0;
}

export const rubyModes = ["全部假名", "生词假名", "悬停假名", "隐藏假名"];
export const rubyCycle = platform.mobile ? [0, 1, 3] : [0, 1, 2, 3];

export const readerSettings = reactive(
  readJSON("hiyori-reading") || {
    mode: 0,
    translation: false,
  },
);
if (!rubyCycle.includes(readerSettings.mode)) readerSettings.mode = 0;

export function rememberReading() {
  try {
    localStorage.setItem("hiyori-reading", JSON.stringify(readerSettings));
  } catch {}
}

// Reactive UI state shared across Vue views and services
export const uiState = reactive({
  route: "home",
  arg: "",
  part: "",
  query: "",
  kType: 0,
  kGroup: 0,
  showTrans: false,
  showRuby: true,
  showScript: false,
  listening: null,
  flash: null,
  quiz: null,
  drill: null,
  chosenLine: null,
  patternIndex: 0,
  lastSceneIndex: 0,
  browsingSection: null,
  previewReading: false,
  scene: 0,
  renderTick: 0,
  // Reactive breakdown payload consumed by SentenceBreakdown.vue
  breakdown: null,
  // Reactive dialog visibility
  stageDialogOpen: false,
  themeDialogOpen: false,
  backupDialogOpen: false,
  indexDialog: null,
  studyDialog: null,
  activeFlow: false,
});

export const toastState = reactive({
  text: "",
  visible: false,
});

let notifyTimer;
export function toast(s) {
  toastState.text = String(s || "");
  toastState.visible = true;
  clearTimeout(notifyTimer);
  notifyTimer = setTimeout(() => {
    toastState.visible = false;
  }, 1900);
}

// Progress object initialized after optional Capacitor native storage loads
export let progress = null;
export let db = null;
export const stageRef = ref(0);
export const filterRef = ref("N5");
export const progressVersion = ref(0);
export const breakdownTargetRef = shallowRef(null);
export const sectionQuizTargetRef = shallowRef(null);

export let studyTimes = readJSON(timeKey) || {};
export let lastLocation = readJSON("hiyori-desk");
export let resumeClip = null;

export function setLastLocation(v) {
  lastLocation = v;
}
export function setResumeClip(v) {
  resumeClip = v;
}

export function initProgress() {
  const storyLines = { s: (typeof STORIES !== "undefined" ? STORIES : []).map((scene) => scene.lines.length) };
  for (const p of Object.values(coursePacks())) {
    if (p?.prefix && p.stories?.length)
      storyLines[p.prefix + "s"] = p.stories.map((scene) => scene.lines.length);
  }
  const progressLimits = {
    w: WORDS.length,
    g: GRAMMAR.length,
    l: LESSONS.length,
    sections: PLAN.map((rows, i) => Math.max(rows.length, episodes(i).length)),
    lines: {
      ...storyLines,
      p: (typeof PASSAGES !== "undefined" ? PASSAGES : []).map((rows) => rows.length),
      l: lessonLengths,
    },
  };
  HiyoriCore.migrateV2ToV3(
    () => window.studyStorage ?? localStorage,
    "hiyori-progress-2",
    progressKey,
    progressLimits,
  );
  progress = HiyoriCore.openProgress(
    () => window.studyStorage ?? localStorage,
    progressKey,
    progressLimits,
  );
  db = progress.state;
  if (!db.weak) {
    db.weak = {};
    for (const q of Object.values(db.mistakes)) {
      const key = topicOf(q);
      if (key) Insights.track(db.weak, key, false);
    }
  }
  const requestedStage = new URL(location.href).searchParams.get("stage");
  const requestedIndex = STAGES.indexOf(
    requestedStage || stored("hiyori-level") || ACTIVE_STAGES[0],
  );
  const initialStage = ACTIVE_STAGES.includes(STAGES[requestedIndex])
    ? requestedIndex
    : STAGES.indexOf(ACTIVE_STAGES[0]);
  stageRef.value = initialStage;
  filterRef.value = STAGES[initialStage];
  uiState.scene = nextUnit();
  if (
    !location.hash &&
    lastLocation?.hash?.match(/^#(lesson|flash|listen|point|quiz|train)\/[\w/-]+$/)
  ) {
    history.replaceState(null, "", lastLocation.hash);
  }
  return progress;
}

export function rememberLevel() {
  const s = stageRef.value;
  try {
    localStorage.setItem("hiyori-level", STAGES[s]);
  } catch {}
}

export function selectStage(s) {
  stageRef.value = s;
  filterRef.value = STAGES[s];
  rememberLevel();
  const u = new URL(location.href);
  u.searchParams.set("stage", STAGES[s]);
  history.replaceState(history.state, "", u.href);
  progressVersion.value++;
}

export function save() {
  progressVersion.value++;
  if (progress.save()) {
    progress.flush().catch(() => toast("进度写入失败，请检查存储空间"));
    return;
  }
  toast(
    progress.conflict
      ? "进度已变更，请刷新后继续"
      : progress.readOnly
        ? "原进度无法读取，已暂停保存"
        : "此浏览器无法保存学习进度",
  );
}

export function activity() {
  db.days[today()] = true;
  save();
}

export function topicOf(q) {
  if (q.type === "word") return "w" + q.i;
  const gi =
    q.grammar ??
    (q.type === "focus"
      ? LESSONS[q.i]?.[2]
      : q.type === "point"
        ? q.i
        : q.type === "grammar"
          ? CLOZE[q.i]?.[2]
          : null);
  return gi == null ? null : "g" + gi;
}

export function trackWord(i, ok) {
  if (typeof i === "number") Insights.track(db.weak, "w" + i, ok);
}

export function schedule(queue, i, ok) {
  queue[i] = Review.grade(queue[i], ok);
}

export function scheduleWord(i, ok) {
  if (typeof i === "string") schedule(extraQueue(db), i.slice(1), ok);
  else schedule(db.review, i, ok);
}

export const dueWords = () => Review.due(db.review);
export const dueCards = () => {
  const when = (id) =>
    typeof id === "string"
      ? extraQueue(db)[id.slice(1)].due
      : db.review[id].due;
  return [...dueWords(), ...dueLexiconCards(db)].sort((a, b) => when(a) - when(b));
};
export const cardClip = (id) => (typeof id === "string" ? id : "w" + id);
export const dueGrammar = () => Review.due(db.grammarReview);
export const passed = (i) => db.groups[i]?.passed || [];
export const studied = (i) => passed(i).length === sections[i].length;
export const finished = (i) => studied(i) && db.done.includes(i);

export function nextGroup(i) {
  return uiState.browsingSection?.i === i
    ? uiState.browsingSection.n
    : HiyoriCore.resumeSection(sections[i].length, db.groups[i]);
}

export function groupSession(i) {
  const b = (db.groups[i] ??= { passed: [], sessions: {} });
  const n = nextGroup(i);
  if (n < 0) return null;
  return (b.sessions[n] ??= { pos: 0, flip: false });
}

export function rememberSection(i) {
  const n = nextGroup(i);
  if (n < 0 || passed(i).includes(n)) return;
  db.groups[i].active = n;
  const s = owners.l[i];
  db.history[s] = { i, step: 0 };
  if (stageRef.value !== s) selectStage(s);
}

export function nextUnit(s = stageRef.value) {
  const saved = db.history[s];
  const pending = inStage("l", s).filter((i) => !finished(i));
  const hasWork = (i) =>
    passed(i).length ||
    Object.values(db.groups[i]?.sessions || {}).some(HiyoriCore.hasSectionWork);
  const current = saved && pending.includes(saved.i) ? saved.i : null;
  if (current != null && hasWork(current)) return current;
  return (
    pending.find(hasWork) ??
    (saved?.step === 0 ? current : null) ??
    pending[0] ??
    offsets[s].l
  );
}

export function nextStep(i) {
  if (finished(i)) return 1;
  return studied(i) ? 4 : 0;
}

export const star = (id, round = false) =>
  '<button class="' +
  (round ? "round" : "linkbtn") +
  (db.stars.includes(id) ? " on" : "") +
  '" data-do="star:' +
  id +
  '" aria-label="' +
  (db.stars.includes(id) ? "取消收藏" : "收藏") +
  '" aria-pressed="' +
  db.stars.includes(id) +
  '">' +
  icon("bookmark") +
  "</button>";

// Study time clock
const trackTime = Insights.clock((start, end) => {
  while (start < end) {
    const date = new Date(start);
    const key = day(date);
    const next = Math.min(end, date.setHours(24, 0, 0, 0));
    studyTimes[key] = (studyTimes[key] || 0) + next - start;
    start = next;
  }
  try {
    localStorage.setItem(timeKey, JSON.stringify(studyTimes));
  } catch {}
});

export function studyVisible() {
  const appEl = $("#app");
  return (
    !document.hidden &&
    document.hasFocus() &&
    (!!appEl?.classList.contains("study") || uiState.route === "kana")
  );
}

export function syncTime() {
  trackTime(Date.now(), studyVisible());
}

let lastInteraction = 0;
export function studyInteraction() {
  const now = Date.now();
  if (now - lastInteraction < 1000 || !studyVisible()) return;
  lastInteraction = now;
  trackTime(now, true, true);
}

export function bindTimeTracking() {
  for (const event of ["pointerdown", "keydown", "wheel", "input"]) {
    document.addEventListener(event, studyInteraction, {
      capture: true,
      passive: true,
    });
  }
  document.addEventListener("visibilitychange", syncTime);
  window.addEventListener("focus", syncTime);
  window.addEventListener("blur", () => trackTime(Date.now(), false));
  window.addEventListener("pagehide", () => trackTime(Date.now(), false));
  window.addEventListener("storage", (e) => {
    if (e.key === timeKey) {
      studyTimes = readJSON(timeKey) || {};
      progressVersion.value++;
    }
  });
  setInterval(syncTime, 15000);
}
