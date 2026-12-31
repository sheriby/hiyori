// Reactive App, Progress, Navigation, Timer, and Preferences Pinia Store.
import { computed, markRaw, reactive, ref, shallowRef } from "vue";
import type { Ref, ShallowRef } from "vue";
import { defineStore } from "pinia";
import { ensurePinia } from "./pinia.ts";
import {
  applyCompanionToStorage,
  collectCompanionFromStorage,
  stampPrefsUpdated,
} from "./companionSync.ts";
import {
  hasNativeCredentialStore,
  migrateLegacyAndroidWebDavCredentials,
  registerAutoWebDavSyncHandlers,
  scheduleAutoWebDavSync,
} from "../services/webdavClient.ts";
import { platformAdapter } from "../platform/adapter.ts";
import { Insights } from "../domain/insights.ts";
import { Review, type FsrsRating } from "../domain/review.ts";
// @ts-ignore Pure JS icon helper without declaration file.
import { icon } from "../utils/icons.js";
// @ts-ignore Pure JS text/date helpers without declaration file.
import { $, day, today } from "../utils/text.js";
// @ts-ignore Pure JS dictionary data helpers without declaration file.
import { dueLexiconCards, extraQueue } from "../features/dictionary/dictionaryData.js";
// @ts-ignore Pure JS course data store; W3-02 adds optional async ensureStageLoaded/isStageLoaded.
import * as CourseStore from "./courseStore.js";
import {
  ACTIVE_STAGES, CLOZE, coursePacks, episodes, GRAMMAR, inStage, LESSONS,
  lessonLengths, offsets, owners, PLAN, sections, STAGES, WORDS,
} from "./useCourseStore.ts";

export interface ReaderSettings {
  mode: number; translation: boolean; fontScale?: number; repeat?: number; gap?: number;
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
  customFlashIds: Array<number | string>;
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
export const dailyGoalKey = "hiyori-daily-goal";
export const reviewGoalKey = "hiyori-review-goal";
export const reviewDoneKey = "hiyori-review-done";
export const VOCAB_BATCH_OPTIONS = [15, 20, 30, 50] as const;
export const DAILY_GOAL_OPTIONS = [15, 20, 30, 50] as const;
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
export const READER_FONT_SCALES = [0.9, 1, 1.15, 1.3] as const;
export const READER_FONT_LABELS: Readonly<Record<number, string>> = {
  0.9: "小",
  1: "标准",
  1.15: "大",
  1.3: "特大",
};

function normalizeFontScale(raw: unknown): number {
  const n = Number(raw);
  return (READER_FONT_SCALES as readonly number[]).includes(n) ? n : 1;
}

const initialReading = readJSON<ReaderSettings>("hiyori-reading") || { mode: 0, translation: false };
export const readerSettings: ReaderSettings = reactive<ReaderSettings>({
  ...initialReading,
  fontScale: normalizeFontScale(initialReading.fontScale),
});
if (!rubyCycle.includes(readerSettings.mode)) readerSettings.mode = 0;

export function setReaderFontScale(scale: number): number {
  const next = normalizeFontScale(scale);
  readerSettings.fontScale = next;
  rememberReading();
  return next;
}

export function cycleReaderFontScale(): number {
  const cur = normalizeFontScale(readerSettings.fontScale);
  const idx = (READER_FONT_SCALES as readonly number[]).indexOf(cur);
  const next = READER_FONT_SCALES[(idx + 1) % READER_FONT_SCALES.length];
  setReaderFontScale(next);
  toast(`阅读字号：${READER_FONT_LABELS[next] || "标准"}`);
  return next;
}

export function refreshPlatform(): void {
  platformAdapter.refresh();
  rubyCycle.splice(0, rubyCycle.length, ...(platform.mobile ? [0, 1, 3] : [0, 1, 2, 3]));
  if (!rubyCycle.includes(readerSettings.mode)) readerSettings.mode = 0;
}

export function rememberReading(): void {
  if (typeof localStorage === "undefined") return;
  try { localStorage.setItem("hiyori-reading", JSON.stringify(readerSettings)); } catch {}
  stampPrefsUpdated();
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
  stampPrefsUpdated();
}

function clampDailyGoal(raw: unknown): number | null {
  if (raw == null || raw === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  return Math.min(100, Math.max(10, Math.round(n)));
}

function readDailyGoal(): number {
  return (
    clampDailyGoal(stored(dailyGoalKey)) ??
    clampDailyGoal(stored(reviewGoalKey)) ??
    DEFAULT_REVIEW_GOAL
  );
}

export const dailyGoalRef: Ref<number> = ref<number>(readDailyGoal());
export const dailyReviewGoalRef: Ref<number> = dailyGoalRef;

export function setDailyGoal(n: number): void {
  const clamped = clampDailyGoal(n);
  if (clamped == null) return;
  dailyGoalRef.value = clamped;
  if (typeof localStorage !== "undefined") {
    try { localStorage.setItem(dailyGoalKey, String(clamped)); } catch {}
  }
  stampPrefsUpdated();
  progressVersion.value++;
}

export function setDailyReviewGoal(goal: number): void {
  setDailyGoal(goal);
}

interface DailyReviewDoneRecord {
  date?: string;
  count?: number;
  stages?: Record<string, number>;
}

export const clockMinuteRef: Ref<number> = ref<number>(Math.floor(Date.now() / 60000));

function readDailyDoneMap(): { date: string; stages: Record<string, number>; count: number } {
  const date = today();
  const saved = readJSON<DailyReviewDoneRecord>(reviewDoneKey);
  if (saved?.date !== date) return { date, stages: {}, count: 0 };
  const stages: Record<string, number> = {};
  if (saved.stages && typeof saved.stages === "object") {
    for (const [k, v] of Object.entries(saved.stages)) {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0) stages[k] = Math.floor(n);
    }
  }
  const count =
    Number.isFinite(Number(saved.count)) && Number(saved.count) >= 0
      ? Math.floor(Number(saved.count))
      : Object.values(stages).reduce((acc, n) => acc + n, 0);
  return { date, stages, count };
}

export function dailyReviewedCount(s: number = stageRef.value): number {
  void progressVersion.value;
  void clockMinuteRef.value;
  const saved = readDailyDoneMap();
  const key = String(s);
  if (key in saved.stages) return saved.stages[key];
  return Object.keys(saved.stages).length === 0 && s === 0 ? saved.count : 0;
}

export function recordDailyReview(s: number = stageRef.value): void {
  const saved = readDailyDoneMap();
  const key = String(s);
  const prev =
    key in saved.stages
      ? saved.stages[key]
      : Object.keys(saved.stages).length === 0 && s === 0
        ? saved.count
        : 0;
  saved.stages[key] = prev + 1;
  saved.count = Object.values(saved.stages).reduce((acc, n) => acc + n, 0);
  if (typeof localStorage !== "undefined") {
    try { localStorage.setItem(reviewDoneKey, JSON.stringify(saved)); } catch {}
  }
  progressVersion.value++;
}

export function decrementDailyReview(s: number = stageRef.value): void {
  const saved = readDailyDoneMap();
  const key = String(s);
  const prev =
    key in saved.stages
      ? saved.stages[key]
      : Object.keys(saved.stages).length === 0 && s === 0
        ? saved.count
        : 0;
  saved.stages[key] = Math.max(0, prev - 1);
  saved.count = Object.values(saved.stages).reduce((acc, n) => acc + n, 0);
  if (typeof localStorage !== "undefined") {
    try { localStorage.setItem(reviewDoneKey, JSON.stringify(saved)); } catch {}
  }
  progressVersion.value++;
}

export const uiState: UiState = reactive<UiState>({
  route: "home", arg: "", part: "", query: "", kType: 0, kGroup: 0,
  showTrans: false, showRuby: true, showScript: false,
  listening: null, flash: null, customFlashIds: [], quiz: null, drill: null,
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
export const studyTimes: Record<string, number> = reactive<Record<string, number>>(
  readJSON<Record<string, number>>(timeKey) || {},
);
export let lastLocation: Record<string, any> | null = readJSON<Record<string, any>>("hiyori-desk");
export let resumeClip: ResumeClipState | null = null;

const progressRef: ShallowRef<ProgressHandle | null> = shallowRef(null);
const dbRef: ShallowRef<ProgressDb | null> = shallowRef(null);
const studyTimesRef: Ref<Record<string, number>> = ref(studyTimes);
const lastLocationRef: Ref<Record<string, any> | null> = ref(lastLocation);
const resumeClipRef: Ref<ResumeClipState | null> = ref(resumeClip);

export const stageRef: Ref<number> = ref(0);
export const stageLoadingRef: Ref<boolean> = ref(false);
export const filterRef: Ref<string> = ref("N5");
export const progressVersion: Ref<number> = ref(0);
export const breakdownTargetRef: ShallowRef<HTMLElement | null> = shallowRef(null);
export const sectionQuizTargetRef: ShallowRef<HTMLElement | null> = shallowRef(null);

const courseStoreApi = CourseStore as Record<string, any>;
if (typeof courseStoreApi.onStageLoaded === "function") {
  courseStoreApi.onStageLoaded(() => {
    uiState.renderTick++;
    progressVersion.value++;
  });
}

export function setLastLocation(v: Record<string, any> | null): void { lastLocation = v; lastLocationRef.value = v; }
export function setResumeClip(v: ResumeClipState | null): void { resumeClip = v; resumeClipRef.value = v; }

export function pruneDailyHistory(
  daily: Record<string, any> | null | undefined,
  now = Date.now(),
  keepDays = 30,
): number {
  if (!daily || typeof daily !== "object") return 0;
  const cutoff = new Date(Number.isFinite(now) ? now : Date.now());
  cutoff.setHours(12, 0, 0, 0);
  cutoff.setDate(cutoff.getDate() - Math.max(1, Math.floor(keepDays)));
  const cutoffKey = day(cutoff);
  let removed = 0;
  for (const k of Object.keys(daily)) {
    const m = /^(\d{4}-\d{2}-\d{2})(?:-s\d+)?$/.exec(k);
    if (!m) continue;
    if (m[1] < cutoffKey) {
      delete daily[k];
      removed++;
    }
  }
  return removed;
}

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
  pruneDailyHistory(db.daily);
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
  const preferredStage = ACTIVE_STAGES.includes(STAGES[requestedIndex])
    ? requestedIndex
    : STAGES.indexOf(ACTIVE_STAGES[0]);
  const stageUnavailable =
    preferredStage > 0 &&
    typeof courseStoreApi.isStageLoaded === "function" &&
    !courseStoreApi.isStageLoaded(preferredStage);
  const initialStage = stageUnavailable ? 0 : preferredStage;
  stageRef.value = initialStage;
  filterRef.value = STAGES[initialStage];
  uiState.scene = nextUnit(initialStage);
  if (stageUnavailable) {
    toast("课程包加载失败，已暂切回 N5");
  }
  if (
    typeof location !== "undefined" && typeof history !== "undefined" && !location.hash &&
    typeof lastLocation?.hash === "string" &&
    /^#(lesson|flash|listen|point|quiz|train)\/[\w/-]+$/.test(lastLocation.hash)
  ) history.replaceState(null, "", lastLocation.hash);

  registerAutoWebDavSyncHandlers({
    getLocalBundle() {
      if (!progress || progress.readOnly || progress.conflict) return null;
      syncCompanionToProgress();
      const progressRaw = progress.exportRaw();
      if (!progressRaw) return null;
      return { progressRaw, studyTimes: { ...studyTimes } };
    },
    mergeBundles(localB, remoteB) {
      const a = HiyoriCore.decodeProgress(localB.progressRaw);
      const b = HiyoriCore.decodeProgress(remoteB.progressRaw);
      if (!a || !b) throw new Error("云端或本地进度校验失败");
      return {
        progressRaw: HiyoriCore.encodeProgress(HiyoriCore.mergeProgress(a, b)),
        studyTimes: HiyoriCore.mergeStudyTimes(localB.studyTimes, remoteB.studyTimes),
      };
    },
    async applyMergedSilent(progressRaw, incomingTimes) {
      if (!progress || progress.readOnly || progress.conflict) return;
      const mergedRaw = progress.mergeLive?.(progressRaw);
      if (!mergedRaw) return;
      await progress.flush();
      try {
        const decoded = HiyoriCore.decodeProgress(mergedRaw);
        if (decoded?.companion) applyCompanionFromProgress(decoded.companion);
      } catch {}
      if (incomingTimes && typeof incomingTimes === "object") {
        const mergedTimes = HiyoriCore.mergeStudyTimes(studyTimes, incomingTimes);
        syncStudyTimesInPlace(mergedTimes, true);
        if (typeof localStorage !== "undefined") {
          try { localStorage.setItem(timeKey, JSON.stringify(studyTimes)); } catch {}
        }
      }
      progressVersion.value++;
    },
  });
  if (hasNativeCredentialStore()) {
    void migrateLegacyAndroidWebDavCredentials();
  }
  return handle;
}

export function rememberLevel(): void {
  if (typeof localStorage === "undefined") return;
  try { localStorage.setItem("hiyori-level", STAGES[stageRef.value]); } catch {}
  stampPrefsUpdated();
}

let stageSwitchSeq = 0;

export function selectStage(s: number): void {
  if (!Number.isInteger(s) || s < 0 || s >= STAGES.length) return;
  const reqSeq = ++stageSwitchSeq;
  const courseApi = CourseStore as Record<string, any>;
  const hasLoader = typeof courseApi.ensureStageLoaded === "function";
  const isLoaded =
    typeof courseApi.isStageLoaded === "function"
      ? Boolean(courseApi.isStageLoaded(s))
      : !hasLoader;

  const commitStage = (): void => {
    if (reqSeq !== stageSwitchSeq) return;
    stageRef.value = s;
    filterRef.value = STAGES[s];
    rememberLevel();
    if (typeof location !== "undefined" && typeof history !== "undefined" && location.href) {
      const u = new URL(location.href);
      u.searchParams.set("stage", STAGES[s]);
      history.replaceState(history.state, "", u.href);
    }
    uiState.scene = nextUnit(s);
    uiState.renderTick++;
    progressVersion.value++;
  };

  if (hasLoader && !isLoaded) {
    stageLoadingRef.value = true;
    Promise.resolve(courseApi.ensureStageLoaded(s))
      .then(() => {
        if (reqSeq !== stageSwitchSeq) return;
        stageLoadingRef.value = false;
        commitStage();
      })
      .catch(() => {
        if (reqSeq !== stageSwitchSeq) return;
        stageLoadingRef.value = false;
        toast("阶段课程加载失败，请重试");
      });
    return;
  }

  stageLoadingRef.value = false;
  commitStage();
}

export function save(): void {
  if (db?.daily) pruneDailyHistory(db.daily);
  progressVersion.value++;
  if (!progress) return;
  if (progress.save()) {
    progress.flush().catch(() => toast("进度写入失败，请检查存储空间"));
    scheduleAutoWebDavSync();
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
export function schedule(queue: Record<string | number, any>, i: number | string, ok: boolean | number): void {
  const now = Date.now();
  const fuzzSeed = `${i}_${now}_${Number(queue[i]?.card?.reps) || 0}`;
  queue[i] =
    typeof ok === "number"
      ? Review.grade4(queue[i], ok as FsrsRating, now, { fuzzSeed })
      : Review.grade(queue[i], ok, now, { fuzzSeed });
}
export function scheduleWord(i: number | string, ok: boolean | number): void {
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
export const dueCardsForStage = (
  s: number = stageRef.value,
  includeOtherStages = false,
): Array<number | string> => {
  void clockMinuteRef.value;
  const all = dueCards();
  const current: Array<number | string> = [];
  const external: Array<number | string> = [];
  const other: Array<number | string> = [];
  for (const id of all) {
    if (typeof id === "string") external.push(id);
    else if (owners.w[id] === s) current.push(id);
    else if (includeOtherStages) other.push(id);
  }
  return includeOtherStages ? [...current, ...external, ...other] : [...current, ...external];
};
export function dailyReviewSummary(s: number = stageRef.value) {
  void clockMinuteRef.value;
  const totalDue = dueCardsForStage(s).length;
  const goal = dailyGoalRef.value;
  const doneToday = dailyReviewedCount(s);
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
  const scopedQueue: Record<string, any> = {};
  for (const [k, entry] of Object.entries(db.review)) {
    if (owners.w[Number(k)] === s) scopedQueue[k] = entry;
  }
  const exQ = extraQueue(db);
  for (const [k, entry] of Object.entries(exQ)) {
    scopedQueue["x" + k] = entry;
  }
  const moved = Review.snoozeDue(scopedQueue, now, {
    keep: summary.remainingToday,
    dailyGoal: summary.goal,
  });
  if (moved) {
    save();
    toast(`已将 ${moved} 个积压词卡顺延到未来几天`);
  }
  return moved;
}
export const cardClip = (id: number | string): string => (typeof id === "string" ? id : "w" + id);
export const dueGrammar = (s: number = stageRef.value): number[] => {
  void clockMinuteRef.value;
  return db ? Review.due(db.grammarReview).filter((id) => owners.g[id] === s) : [];
};
export const passed = (i: number): number[] => db?.groups[i]?.passed || [];
export const studied = (i: number): boolean => Boolean(sections[i]?.length) && passed(i).length === sections[i].length;
export const finished = (i: number): boolean => Boolean(db) && studied(i) && db!.done.includes(i);

export function nextGroup(i: number): number {
  return uiState.browsingSection?.i === i
    ? uiState.browsingSection.n
    : HiyoriCore.resumeSection(sections[i]?.length || 0, db?.groups[i]);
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
  const group = (db.groups[i] ??= { passed: [], sessions: {} });
  group.active = n;
  const s: number = owners.l[i];
  if (s == null) return;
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

export function toggleStar(id: string, now = Date.now()): boolean {
  if (!db || !id) return false;
  const at = db.stars.indexOf(id);
  const adding = at < 0;
  const ts = Math.floor(now);
  if (adding) {
    db.stars.push(id);
    const added = (db.starAdded ??= {});
    added[id] = ts;
    if (db.tombstones?.stars) delete db.tombstones.stars[id];
  } else {
    db.stars.splice(at, 1);
    const tombstones = (db.tombstones ??= {});
    const starTombs = (tombstones.stars ??= {});
    starTombs[id] = ts;
    if (db.starAdded) delete db.starAdded[id];
  }
  return adding;
}

export function syncCompanionToProgress(): void {
  if (!db) return;
  const next = collectCompanionFromStorage(db.companion);
  if (next) db.companion = next;
  else delete db.companion;
}

export function applyCompanionFromProgress(rawCompanion: unknown): void {
  applyCompanionToStorage(rawCompanion);
}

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

function syncStudyTimesInPlace(next: Record<string, number>, replace = false): void {
  if (replace) {
    for (const k of Object.keys(studyTimes)) {
      if (!(k in next)) delete studyTimes[k];
    }
  }
  for (const [k, v] of Object.entries(next)) {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) continue;
    const clamped = Math.min(86400000, Math.floor(n));
    studyTimes[k] = replace ? clamped : Math.max(studyTimes[k] || 0, clamped);
  }
}

// Study time clock
const studyTimeClock: TrackTimeFn = Insights.clock((start: number, end: number) => {
  const persisted = readJSON<Record<string, number>>(timeKey);
  if (persisted && typeof persisted === "object") {
    syncStudyTimesInPlace(persisted, false);
  }
  while (start < end) {
    const date = new Date(start);
    const key = day(date);
    const next = Math.min(end, date.setHours(24, 0, 0, 0));
    const delta = Math.max(0, next - start);
    studyTimes[key] = Math.min(86400000, (studyTimes[key] || 0) + delta);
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

function tickClockMinute(now: number): void {
  const minute = Math.floor(now / 60000);
  if (minute !== clockMinuteRef.value) clockMinuteRef.value = minute;
}

export function syncTime(): void {
  const now = Date.now();
  tickClockMinute(now);
  const visible = studyVisible();
  const audioPlaying =
    visible &&
    typeof document !== "undefined" &&
    Boolean(document.querySelector("#app .playing"));
  studyTimeClock(now, visible, audioPlaying);
}

let lastInteraction = 0;
export function studyInteraction(): void {
  const now = Date.now();
  if (now - lastInteraction < 1000 || !studyVisible()) return;
  lastInteraction = now;
  studyTimeClock(now, true, true);
}

let timeTrackingBound = false;
export function bindTimeTracking(): void {
  if (timeTrackingBound || typeof document === "undefined" || typeof window === "undefined") return;
  timeTrackingBound = true;
  for (const event of ["pointerdown", "keydown", "wheel", "input"] as const) {
    document.addEventListener(event, studyInteraction, { capture: true, passive: true });
  }
  document.addEventListener("visibilitychange", () => {
    syncTime();
    if (document.hidden) scheduleAutoWebDavSync({ immediate: true });
  });
  window.addEventListener("focus", syncTime);
  window.addEventListener("blur", () => studyTimeClock(Date.now(), false));
  window.addEventListener("pagehide", () => studyTimeClock(Date.now(), false));
  window.addEventListener("storage", (e: StorageEvent) => {
    if (e.key === timeKey) {
      const next = readJSON<Record<string, number>>(timeKey) || {};
      syncStudyTimesInPlace(next, true);
      progressVersion.value++;
    } else if (e.key === progressKey && e.newValue && e.newValue !== e.oldValue) {
      toast("进度在其他页面已变更，请刷新后继续");
    }
  });
  setInterval(syncTime, 15000);
}

export const useAppStore = defineStore("app", () => {
  const hasProgress = computed(() => progressRef.value !== null);
  return {
    uiState, toastState, readerSettings, stage: stageRef, stageLoading: stageLoadingRef,
    filter: filterRef,
    progressVersion, clockMinute: clockMinuteRef, breakdownTarget: breakdownTargetRef,
    sectionQuizTarget: sectionQuizTargetRef, platformMobile: platformMobileRef,
    progress: progressRef, db: dbRef, studyTimes: studyTimesRef,
    lastLocation: lastLocationRef, resumeClip: resumeClipRef,
    hasProgress, progressKey, timeKey, vocabBatchKey, vocabBatch: vocabBatchRef,
    dailyGoalKey, DAILY_GOAL_OPTIONS, dailyGoal: dailyGoalRef, setDailyGoal,
    reviewGoalKey, reviewDoneKey, dailyReviewGoal: dailyReviewGoalRef, setDailyReviewGoal,
    dailyReviewedCount, recordDailyReview, decrementDailyReview, dailyReviewSummary, snoozeBacklog,
    pruneDailyHistory,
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
