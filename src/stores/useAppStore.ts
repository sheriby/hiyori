// Reactive App, Progress, Navigation, Timer, and Preferences Pinia Store.
import { computed, markRaw, reactive, ref, shallowRef } from "vue";
import type { Ref, ShallowRef } from "vue";
import { defineStore } from "pinia";
import { ensurePinia } from "./pinia.ts";
import { platformAdapter } from "../platform/adapter.ts";
import { Insights } from "../domain/insights.ts";
import { Review } from "../domain/review.ts";
// @ts-ignore Pure JS icon helper without declaration file.
import { icon } from "../utils/icons.js";
// @ts-ignore Pure JS text/date helpers without declaration file.
import { $, day, today } from "../utils/text.js";
// @ts-ignore Pure JS dictionary data helpers without declaration file.
import { dueLexiconCards, extraQueue } from "../features/dictionary/dictionaryData.js";
import {
  ACTIVE_STAGES, CLOZE, coursePacks, episodes, GRAMMAR, inStage, LESSONS,
  lessonLengths, offsets, owners, PLAN, sections, STAGES, WORDS,
} from "./useCourseStore.ts";

export interface ReaderSettings {
  mode: number; translation: boolean; repeat?: number; gap?: number;
  [key: string]: unknown;
}

export interface ListeningState {
  lines: Array<[string, string] | Record<string, unknown>>;
  ids: string[];
  session: { sentence?: number; pos?: number; flip?: boolean; [key: string]: unknown } | null;
  story: boolean; repeat: number; gap: number; index: number;
  slow: boolean; tools: boolean; write: boolean;
  from: number | null; to: number | null;
}

export interface UiState {
  route: string; arg: string; part: string; query: string;
  kType: number; kGroup: number;
  showTrans: boolean; showRuby: boolean; showScript: boolean;
  listening: ListeningState | null;
  flash: Record<string, any> | null;
  quiz: Record<string, any> | null;
  drill: Record<string, any> | null;
  chosenLine: number | null; patternIndex: number; lastSceneIndex: number;
  browsingSection: { i: number; n: number } | null;
  previewReading: boolean; scene: number; renderTick: number;
  breakdown: Record<string, any> | null;
  stageDialogOpen: boolean; themeDialogOpen: boolean; backupDialogOpen: boolean;
  indexDialog: Record<string, any> | null; studyDialog: Record<string, any> | null;
  activeFlow: boolean;
}

export interface ToastState { text: string; visible: boolean; }
export interface QuestionLike { type?: string; i: number; grammar?: number | null; }
export interface GroupSessionState { pos: number; flip: boolean; sentence?: number; [key: string]: any; }
export interface ResumeClipState { id: string; at: number; actor: number | null; version: number; }
export interface PlatformFacade {
  readonly mobile: boolean;
  source(url: string): string | null | Promise<string | null>;
  stop(): void;
  mount(): void;
  setupRomajiPad(input: HTMLInputElement | HTMLTextAreaElement): void;
}

type RenderFn = (reset?: boolean) => void;
type TrackTimeFn = (now: number, active: boolean, interact?: boolean) => void;

export const progressKey = "hiyori-progress-3";
export const timeKey = "hiyori-study-time";
export const vocabBatchKey = "hiyori-vocab-batch";
export const reviewGoalKey = "hiyori-review-goal";
export const reviewDoneKey = "hiyori-review-done";
export const VOCAB_BATCH_OPTIONS = [15, 20, 30, 50] as const;
export const DEFAULT_REVIEW_GOAL = 20;

export function stored(key: string): string | null {
  if (typeof localStorage === "undefined") return null;
  try { return localStorage.getItem(key); } catch { return null; }
}
export function readJSON<T = any>(k: string): T | null {
  try { const raw = stored(k); return raw == null ? null : (JSON.parse(raw) as T); } catch { return null; }
}

export const platformMobileRef: Ref<boolean> = platformAdapter.mobileRef;

export const platform: PlatformFacade = {
  get mobile(): boolean { return platformAdapter.mobile; },
  source(url: string): string | null | Promise<string | null> { return platformAdapter.source(url); },
  stop(): void { platformAdapter.stopAudio(); },
  mount(): void { platformAdapter.mount(); },
  setupRomajiPad(input: HTMLInputElement | HTMLTextAreaElement): void { platformAdapter.setupRomajiPad(input); },
};

export const rubyModes: readonly string[] = ["全部假名", "生词假名", "悬停假名", "隐藏假名"];
export const rubyCycle: number[] = platform.mobile ? [0, 1, 3] : [0, 1, 2, 3];

export const readerSettings: ReaderSettings = reactive<ReaderSettings>(
  readJSON<ReaderSettings>("hiyori-reading") || { mode: 0, translation: false },
);
if (!rubyCycle.includes(readerSettings.mode)) readerSettings.mode = 0;

export function refreshPlatform(): void {
  platformAdapter.refresh();
  rubyCycle.splice(0, rubyCycle.length, ...(platform.mobile ? [0, 1, 3] : [0, 1, 2, 3]));
  if (!rubyCycle.includes(readerSettings.mode)) readerSettings.mode = 0;
}

export function rememberReading(): void {
  if (typeof localStorage === "undefined") return;
  try { localStorage.setItem("hiyori-reading", JSON.stringify(readerSettings)); } catch {}
}

function readVocabBatch(): number {
  const raw = Number(stored(vocabBatchKey));
  return (VOCAB_BATCH_OPTIONS as readonly number[]).includes(raw) ? raw : 20;
}

export const vocabBatchRef: Ref<number> = ref<number>(readVocabBatch());

export function setVocabBatch(size: number): void {
  if (!(VOCAB_BATCH_OPTIONS as readonly number[]).includes(size)) return;
  vocabBatchRef.value = size;
  if (typeof localStorage === "undefined") return;
  try { localStorage.setItem(vocabBatchKey, String(size)); } catch {}
}

function readReviewGoal(): number {
  const raw = Number(stored(reviewGoalKey));
  return Number.isInteger(raw) && raw >= 5 && raw <= 200 ? raw : DEFAULT_REVIEW_GOAL;
}

export const dailyReviewGoalRef: Ref<number> = ref<number>(readReviewGoal());

export function setDailyReviewGoal(goal: number): void {
  if (!Number.isInteger(goal) || goal < 5 || goal > 200) return;
  dailyReviewGoalRef.value = goal;
  if (typeof localStorage === "undefined") return;
  try { localStorage.setItem(reviewGoalKey, String(goal)); } catch {}
}

export function dailyReviewedCount(): number {
  void progressVersion.value;
  const saved = readJSON<{ date?: string; count?: number }>(reviewDoneKey);
  if (saved?.date !== today()) return 0;
  const n = Number(saved.count);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}

export function recordDailyReview(): void {
  const date = today();
  const saved = readJSON<{ date?: string; count?: number }>(reviewDoneKey);
  const count = (saved?.date === date ? Math.max(0, Math.floor(Number(saved.count) || 0)) : 0) + 1;
  if (typeof localStorage !== "undefined") {
    try { localStorage.setItem(reviewDoneKey, JSON.stringify({ date, count })); } catch {}
  }
  progressVersion.value++;
}

export const uiState: UiState = reactive<UiState>({
  route: "home", arg: "", part: "", query: "", kType: 0, kGroup: 0,
  showTrans: false, showRuby: true, showScript: false,
  listening: null, flash: null, quiz: null, drill: null,
  chosenLine: null, patternIndex: 0, lastSceneIndex: 0, browsingSection: null,
  previewReading: false, scene: 0, renderTick: 0, breakdown: null,
  stageDialogOpen: false, themeDialogOpen: false, backupDialogOpen: false,
  indexDialog: null, studyDialog: null, activeFlow: false,
});

export const toastState: ToastState = reactive<ToastState>({ text: "", visible: false });

let notifyTimer: ReturnType<typeof setTimeout> | undefined;
export function toast(s: unknown): void {
  toastState.text = String(s || "");
  toastState.visible = true;
  clearTimeout(notifyTimer);
  notifyTimer = setTimeout(() => { toastState.visible = false; }, 1900);
}

// Live module bindings synced with Pinia store refs
export let progress: ProgressHandle | null = null;
export let db: ProgressDb | null = null;
export let studyTimes: Record<string, number> = readJSON<Record<string, number>>(timeKey) || {};
export let lastLocation: Record<string, any> | null = readJSON<Record<string, any>>("hiyori-desk");
export let resumeClip: ResumeClipState | null = null;

const progressRef: ShallowRef<ProgressHandle | null> = shallowRef(null);
const dbRef: ShallowRef<ProgressDb | null> = shallowRef(null);
const studyTimesRef: Ref<Record<string, number>> = ref(studyTimes);
const lastLocationRef: Ref<Record<string, any> | null> = ref(lastLocation);
const resumeClipRef: Ref<ResumeClipState | null> = ref(resumeClip);

export const stageRef: Ref<number> = ref(0);
export const filterRef: Ref<string> = ref("N5");
export const progressVersion: Ref<number> = ref(0);
export const breakdownTargetRef: ShallowRef<HTMLElement | null> = shallowRef(null);
export const sectionQuizTargetRef: ShallowRef<HTMLElement | null> = shallowRef(null);

export function setLastLocation(v: Record<string, any> | null): void { lastLocation = v; lastLocationRef.value = v; }
export function setResumeClip(v: ResumeClipState | null): void { resumeClip = v; resumeClipRef.value = v; }

export function initProgress(): ProgressHandle {
  const storyLines: Record<string, number[]> = {
    s: (typeof STORIES !== "undefined" ? (STORIES as Array<{ lines: unknown[] }>) : []).map((s) => s.lines.length),
  };
  for (const p of Object.values(coursePacks()) as Array<{ prefix?: string; stories?: Array<{ lines?: unknown[] } | null> }>) {
    if (p?.prefix && p.stories?.length) {
      storyLines[p.prefix + "s"] = p.stories.map((scene) => scene?.lines?.length || 0);
    }
  }
  const progressLimits = {
    w: WORDS.length, g: GRAMMAR.length, l: LESSONS.length,
    sections: PLAN.map((rows: unknown[], i: number) => Math.max(rows.length, episodes(i).length)),
    lines: {
      ...storyLines,
      p: (typeof PASSAGES !== "undefined" ? (PASSAGES as unknown[][]) : []).map((rows) => rows.length),
      l: lessonLengths,
    },
  };
  const storage = () => platformAdapter.getStudyStorage();
  HiyoriCore.migrateV2ToV3(storage, "hiyori-progress-2", progressKey, progressLimits);
  const handle: ProgressHandle = HiyoriCore.openProgress(storage, progressKey, progressLimits);
  progress = handle;
  db = handle.state;
  progressRef.value = handle;
  dbRef.value = handle.state;
  if (!db.weak) {
    db.weak = {};
    for (const q of Object.values(db.mistakes) as QuestionLike[]) {
      const key = topicOf(q);
      if (key) Insights.track(db.weak, key, false);
    }
  }
  const requestedStage =
    typeof location !== "undefined" && location.href ? new URL(location.href).searchParams.get("stage") : null;
  const requestedIndex = STAGES.indexOf(requestedStage || stored("hiyori-level") || ACTIVE_STAGES[0]);
  const initialStage = ACTIVE_STAGES.includes(STAGES[requestedIndex])
    ? requestedIndex
    : STAGES.indexOf(ACTIVE_STAGES[0]);
  stageRef.value = initialStage;
  filterRef.value = STAGES[initialStage];
  uiState.scene = nextUnit();
  if (
    typeof location !== "undefined" && typeof history !== "undefined" && !location.hash &&
    typeof lastLocation?.hash === "string" &&
    /^#(lesson|flash|listen|point|quiz|train)\/[\w/-]+$/.test(lastLocation.hash)
  ) history.replaceState(null, "", lastLocation.hash);
  return handle;
}

export function rememberLevel(): void {
  if (typeof localStorage === "undefined") return;
  try { localStorage.setItem("hiyori-level", STAGES[stageRef.value]); } catch {}
}

export function selectStage(s: number): void {
  stageRef.value = s;
  filterRef.value = STAGES[s];
  rememberLevel();
  if (typeof location !== "undefined" && typeof history !== "undefined" && location.href) {
    const u = new URL(location.href);
    u.searchParams.set("stage", STAGES[s]);
    history.replaceState(history.state, "", u.href);
  }
  progressVersion.value++;
}

export function save(): void {
  progressVersion.value++;
  if (!progress) return;
  if (progress.save()) {
    progress.flush().catch(() => toast("进度写入失败，请检查存储空间"));
    return;
  }
  toast(
    progress.conflict ? "进度已变更，请刷新后继续"
      : progress.readOnly ? "原进度无法读取，已暂停保存"
        : "此浏览器无法保存学习进度",
  );
}

export function activity(): void { if (!db) return; db.days[today()] = true; save(); }

export function topicOf(q: QuestionLike): string | null {
  if (q.type === "word") return "w" + q.i;
  const gi =
    q.grammar ??
    (q.type === "focus" ? LESSONS[q.i]?.[2]
      : q.type === "point" ? q.i
        : q.type === "grammar" ? CLOZE[q.i]?.[2] : null);
  return gi == null ? null : "g" + gi;
}

export function trackWord(i: number | string, ok: boolean): void { if (db && typeof i === "number") Insights.track(db.weak, "w" + i, ok); }
export function schedule(queue: Record<string | number, any>, i: number | string, ok: boolean): void { queue[i] = Review.grade(queue[i], ok); }
export function scheduleWord(i: number | string, ok: boolean): void {
  if (!db) return;
  if (typeof i === "string") schedule(extraQueue(db), i.slice(1), ok);
  else schedule(db.review, i, ok);
}
export function masterWord(i: number | string): void {
  if (!db) return;
  if (typeof i === "string") {
    const q = extraQueue(db);
    const key = i.slice(1);
    q[key] = Review.master(q[key]);
  } else {
    db.review[i] = Review.master(db.review[i]);
    if (db.weak) delete db.weak["w" + i];
  }
}

export const dueWords = (): number[] => (db ? Review.due(db.review) : []);
export const dueCards = (): Array<number | string> => {
  if (!db) return [];
  const curDb = db;
  const when = (id: number | string): number =>
    typeof id === "string" ? extraQueue(curDb)[id.slice(1)].due : curDb.review[id].due;
  return [...dueWords(), ...dueLexiconCards(curDb)].sort((a, b) => when(a) - when(b));
};
export const dueCardsForStage = (s: number = stageRef.value): Array<number | string> => {
  const all = dueCards();
  const current: Array<number | string> = [];
  const external: Array<number | string> = [];
  const other: Array<number | string> = [];
  for (const id of all) {
    if (typeof id === "string") external.push(id);
    else if (owners.w[id] === s) current.push(id);
    else other.push(id);
  }
  return [...current, ...external, ...other];
};
export function dailyReviewSummary(s: number = stageRef.value) {
  const totalDue = dueCardsForStage(s).length;
  const goal = dailyReviewGoalRef.value;
  const doneToday = dailyReviewedCount();
  const remainingToday = Math.min(totalDue, Math.max(0, goal - doneToday));
  const backlog = Math.max(0, totalDue - remainingToday);
  const goalMet = totalDue === 0 || doneToday >= goal;
  return { totalDue, goal, doneToday, remainingToday, backlog, goalMet };
}
export function snoozeBacklog(s: number = stageRef.value): number {
  if (!db) return 0;
  const summary = dailyReviewSummary(s);
  if (summary.backlog <= 0) return 0;
  const now = Date.now();
  const ordered = dueCardsForStage(s);
  const excess = ordered.slice(summary.remainingToday);
  const exQ = extraQueue(db);
  excess.forEach((id, idx) => {
    const dayOffset = Math.floor(idx / summary.goal) + 1;
    const nextDue = now + dayOffset * 86400000;
    const entry = typeof id === "string" ? exQ[id.slice(1)] : db!.review[id];
    if (!entry || entry.known) return;
    entry.due = nextDue;
    if (entry.card) {
      entry.card = { ...entry.card, due: new Date(nextDue).toISOString() };
    }
  });
  if (excess.length) {
    save();
    toast(`已将 ${excess.length} 个积压词卡顺延到未来几天`);
  }
  return excess.length;
}
export const cardClip = (id: number | string): string => (typeof id === "string" ? id : "w" + id);
export const dueGrammar = (): number[] => (db ? Review.due(db.grammarReview) : []);
export const passed = (i: number): number[] => db?.groups[i]?.passed || [];
export const studied = (i: number): boolean => passed(i).length === sections[i].length;
export const finished = (i: number): boolean => Boolean(db) && studied(i) && db!.done.includes(i);

export function nextGroup(i: number): number {
  return uiState.browsingSection?.i === i
    ? uiState.browsingSection.n
    : HiyoriCore.resumeSection(sections[i].length, db?.groups[i]);
}

export function groupSession(i: number): GroupSessionState | null {
  if (!db) return null;
  const b = (db.groups[i] ??= { passed: [], sessions: {} });
  const n = nextGroup(i);
  return n < 0 ? null : (b.sessions[n] ??= { pos: 0, flip: false });
}

export function rememberSection(i: number): void {
  if (!db) return;
  const n = nextGroup(i);
  if (n < 0 || passed(i).includes(n)) return;
  db.groups[i].active = n;
  const s: number = owners.l[i];
  db.history[s] = { i, step: 0 };
  if (stageRef.value !== s) selectStage(s);
}

export function nextUnit(s: number = stageRef.value): number {
  if (!db) return offsets[s].l;
  const curDb = db;
  const saved = curDb.history[s];
  const pending: number[] = inStage("l", s).filter((i: number) => !finished(i));
  const hasWork = (i: number): boolean =>
    Boolean(passed(i).length) || Object.values(curDb.groups[i]?.sessions || {}).some(HiyoriCore.hasSectionWork);
  const current = saved && pending.includes(saved.i) ? (saved.i as number) : null;
  if (current != null && hasWork(current)) return current;
  return pending.find(hasWork) ?? (saved?.step === 0 ? current : null) ?? pending[0] ?? offsets[s].l;
}

export const nextStep = (i: number): number => (finished(i) ? 1 : studied(i) ? 4 : 0);

export const star = (id: string, round = false): string => {
  const on = Boolean(db?.stars.includes(id));
  return (
    `<button class="${round ? "round" : "linkbtn"}${on ? " on" : ""}" data-do="star:${id}"` +
    ` aria-label="${on ? "取消收藏" : "收藏"}" aria-pressed="${on}">${icon("bookmark")}</button>`
  );
};

// Central renderer & listening sync (replaces bind*Hooks & bindAudioHooks)
let _renderer: RenderFn = () => {};
export function setRenderer(fn: RenderFn): void { _renderer = fn; }
export function requestRender(reset = false): void { _renderer(reset); }

export function selectListeningSentence(index: number, onPrepareChapter?: () => void): void {
  const cur = uiState.listening;
  if (!cur || cur.index === index || index < 0 || index >= cur.lines.length) return;
  cur.index = index;
  if (cur.session) {
    cur.session.sentence = index;
    const lessonId = Number(uiState.part);
    if (Number.isInteger(lessonId) && lessonId >= 0) rememberSection(lessonId);
    save();
  }
  onPrepareChapter?.();
  uiState.showScript = false;
  uiState.showTrans = false;
}

// Study time clock
const studyTimeClock: TrackTimeFn = Insights.clock((start: number, end: number) => {
  while (start < end) {
    const date = new Date(start);
    const key = day(date);
    const next = Math.min(end, date.setHours(24, 0, 0, 0));
    studyTimes[key] = (studyTimes[key] || 0) + next - start;
    start = next;
  }
  if (typeof localStorage !== "undefined") {
    try { localStorage.setItem(timeKey, JSON.stringify(studyTimes)); } catch {}
  }
});

export function studyVisible(): boolean {
  if (typeof document === "undefined") return false;
  const appEl = $("#app");
  return (
    !document.hidden &&
    document.hasFocus() &&
    (Boolean(appEl?.classList.contains("study")) ||
      ["kana", "guide", "vocab", "point"].includes(uiState.route))
  );
}

export function syncTime(): void { studyTimeClock(Date.now(), studyVisible()); }

let lastInteraction = 0;
export function studyInteraction(): void {
  const now = Date.now();
  if (now - lastInteraction < 1000 || !studyVisible()) return;
  lastInteraction = now;
  studyTimeClock(now, true, true);
}

export function bindTimeTracking(): void {
  if (typeof document === "undefined" || typeof window === "undefined") return;
  for (const event of ["pointerdown", "keydown", "wheel", "input"] as const) {
    document.addEventListener(event, studyInteraction, { capture: true, passive: true });
  }
  document.addEventListener("visibilitychange", syncTime);
  window.addEventListener("focus", syncTime);
  window.addEventListener("blur", () => studyTimeClock(Date.now(), false));
  window.addEventListener("pagehide", () => studyTimeClock(Date.now(), false));
  window.addEventListener("storage", (e: StorageEvent) => {
    if (e.key === timeKey) {
      const next = readJSON<Record<string, number>>(timeKey) || {};
      studyTimes = next;
      studyTimesRef.value = next;
      progressVersion.value++;
    }
  });
  setInterval(syncTime, 15000);
}

export const useAppStore = defineStore("app", () => {
  const hasProgress = computed(() => progressRef.value !== null);
  return {
    uiState, toastState, readerSettings, stage: stageRef, filter: filterRef,
    progressVersion, breakdownTarget: breakdownTargetRef, sectionQuizTarget: sectionQuizTargetRef,
    platformMobile: platformMobileRef, progress: progressRef, db: dbRef,
    studyTimes: studyTimesRef, lastLocation: lastLocationRef, resumeClip: resumeClipRef,
    hasProgress, progressKey, timeKey, vocabBatchKey, vocabBatch: vocabBatchRef,
    reviewGoalKey, reviewDoneKey, dailyReviewGoal: dailyReviewGoalRef, setDailyReviewGoal,
    dailyReviewedCount, recordDailyReview, dailyReviewSummary, snoozeBacklog,
    setVocabBatch, platform: markRaw(platform), rubyModes: markRaw(rubyModes), rubyCycle,
    stored, readJSON, refreshPlatform, rememberReading, toast, setLastLocation,
    setResumeClip, initProgress, rememberLevel, selectStage, save, activity,
    topicOf, trackWord, schedule, scheduleWord, masterWord, dueWords, dueCards, dueCardsForStage, cardClip,
    dueGrammar, passed, studied, finished, nextGroup, groupSession, rememberSection,
    nextUnit, nextStep, star, studyVisible, syncTime, studyInteraction, bindTimeTracking,
    setRenderer, requestRender, selectListeningSentence,
  };
});

export function getAppStore() { return useAppStore(ensurePinia()); }
