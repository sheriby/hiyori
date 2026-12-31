// The stored form is JSON-safe. Keep legacy due timestamps until a card is graded.
import { FSRS } from "./fsrs.js";

export interface StoredFsrsCard {
  due: Date | string | number;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  learning_steps?: number;
  reps: number;
  lapses: number;
  state: number;
  last_review?: Date | string | number;
  [key: string]: unknown;
}

export interface ReviewRecord {
  level: number;
  due: number;
  known?: boolean;
  card?: StoredFsrsCard;
}

export interface GradedReviewRecord {
  level: number;
  due: number;
  known?: boolean;
  card: StoredFsrsCard;
}

export type FsrsRating = 1 | 2 | 3 | 4;

export interface IntervalPreview {
  rating: FsrsRating;
  due: number;
  ms: number;
  days: number;
  label: string;
}

export type IntervalPreviewMap = Record<FsrsRating, IntervalPreview>;

export interface ForecastDay {
  dayOffset: number;
  date: string;
  start: number;
  count: number;
  overdue: number;
}

export interface LeechItem<Id extends number | string = number | string> {
  id: Id;
  lapses: number;
  difficulty: number;
  stability: number;
  reps: number;
  due: number;
}

export interface GradeOptions {
  enableFuzz?: boolean;
  fuzzSeed?: string | number;
}

export const STUDY_DAY_ROLLOVER_HOUR = 4;
const KNOWN_HORIZON_MS = 100 * 365 * 86400000;
// Single 10m step for learning/relearning:
// - New + Good graduates directly to Review (~2d) instead of bouncing back in 10m.
// - New/Review + Again enters 10m short-term learning/relearning; immediate retry Good
//   graduates to ~1d (< direct Good 2d), eliminating scheduling inversion.
// - Production enables FSRS fuzz (enable_fuzz: true) to spread same-day reviews across
//   adjacent days and avoid review avalanches; callers/tests can pass deterministic
//   `fuzzSeed` or `enableFuzz: false` via GradeOptions.
export const FSRS_DEFAULT_PARAMS = Object.freeze({
  request_retention: 0.9,
  enable_fuzz: true,
  enable_short_term: true,
  learning_steps: ["10m"],
  relearning_steps: ["10m"],
});

const fuzzedEngine = FSRS.fsrs({ ...FSRS_DEFAULT_PARAMS, enable_fuzz: true });
const deterministicEngine = FSRS.fsrs({ ...FSRS_DEFAULT_PARAMS, enable_fuzz: false });

function runEngineNext(card: any, reviewDate: Date, rating: number, opts?: GradeOptions) {
  if (opts?.enableFuzz === false) {
    return deterministicEngine.next(card, reviewDate, rating);
  }
  if (opts?.fuzzSeed != null) {
    const seedStr = String(opts.fuzzSeed);
    fuzzedEngine.useStrategy(FSRS.StrategyMode.SEED, () => seedStr);
    try {
      return fuzzedEngine.next(card, reviewDate, rating);
    } finally {
      fuzzedEngine.clearStrategy(FSRS.StrategyMode.SEED);
    }
  }
  return fuzzedEngine.next(card, reviewDate, rating);
}

function toTimestamp(value: unknown): number | null {
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string" && value.trim()) {
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

export function studyDayStart(now = Date.now(), dayOffset = 0): number {
  const safeNow = Number.isFinite(now) ? now : Date.now();
  const d = new Date(safeNow);
  if (d.getHours() < STUDY_DAY_ROLLOVER_HOUR) {
    d.setDate(d.getDate() - 1);
  }
  d.setDate(d.getDate() + dayOffset);
  d.setHours(STUDY_DAY_ROLLOVER_HOUR, 0, 0, 0);
  return d.getTime();
}

export function studyDayBucket(ts: number, baseNow: number): number {
  const baseStart = studyDayStart(baseNow, 0);
  const targetStart = studyDayStart(ts, 0);
  return Math.round((targetStart - baseStart) / 86400000);
}

export function isKnown(card: { known?: boolean } | null | undefined): boolean {
  return Boolean(card?.known);
}

export function master(
  old: ReviewRecord | null | undefined,
  now = Date.now(),
): GradedReviewRecord {
  const safeNow = Number.isFinite(now) ? now : Date.now();
  const date = new Date(safeNow);
  const due = safeNow + KNOWN_HORIZON_MS;
  const base: any = old?.card
    ? { ...old.card }
    : FSRS.createEmptyCard(date);
  const prevStability = Number(base.stability);
  const prevDifficulty = Number(base.difficulty);
  const card: StoredFsrsCard = {
    ...base,
    state: FSRS.State.Review,
    stability: Number.isFinite(prevStability) && prevStability > 0 ? Math.max(prevStability, 365) : 365,
    difficulty: Number.isFinite(prevDifficulty) && prevDifficulty >= 1 && prevDifficulty <= 10 ? prevDifficulty : 1,
    learning_steps: 0,
    due: new Date(due).toISOString(),
    last_review: date.toISOString(),
    reps: Math.max((Number(base.reps) || 0) + 1, 1),
  };
  return { level: 5, due, known: true, card };
}

function resolveRating(okOrRating: boolean | number): number {
  if (typeof okOrRating === "number") {
    if (
      okOrRating === FSRS.Rating.Again ||
      okOrRating === FSRS.Rating.Hard ||
      okOrRating === FSRS.Rating.Good ||
      okOrRating === FSRS.Rating.Easy
    ) {
      return okOrRating;
    }
    return okOrRating > 0 ? FSRS.Rating.Good : FSRS.Rating.Again;
  }
  return okOrRating ? FSRS.Rating.Good : FSRS.Rating.Again;
}

export function grade(
  old: ReviewRecord | null | undefined,
  ok: boolean | number,
  now = Date.now(),
  opts?: GradeOptions,
): GradedReviewRecord {
  const safeNow = Number.isFinite(now) ? now : Date.now();
  const rating = resolveRating(ok);
  const isPass = rating !== FSRS.Rating.Again;

  // Preserve permanently mastered status when re-confirmed as known;
  // only an explicit miss (Again) returns a mastered card to active review.
  if (old?.known && isPass) {
    return master(old, safeNow);
  }

  const date = new Date(safeNow);
  let effectiveNow = safeNow;
  let oldDueMs = toTimestamp(old?.due);
  let card: any = FSRS.createEmptyCard(date);
  let usedLegacy = false;

  if (old?.card) {
    const raw = old.card;
    const rawState = Number(raw.state);
    const lastRevMs = toTimestamp(raw.last_review);
    const cardDueMs = oldDueMs ?? toTimestamp(raw.due) ?? safeNow;
    oldDueMs = cardDueMs;
    const stability = Number(raw.stability);
    const difficulty = Number(raw.difficulty);
    const validState =
      rawState === FSRS.State.New ||
      (lastRevMs !== null &&
        Number.isFinite(stability) &&
        stability > 0 &&
        Number.isFinite(difficulty) &&
        difficulty >= 1 &&
        difficulty <= 10);

    if (validState) {
      if (lastRevMs !== null && effectiveNow < lastRevMs) {
        effectiveNow = lastRevMs;
      }
      card = {
        ...raw,
        state: rawState,
        learning_steps: Number.isFinite(Number(raw.learning_steps))
          ? Math.max(0, Math.floor(Number(raw.learning_steps)))
          : 0,
        due: new Date(cardDueMs),
        last_review: lastRevMs !== null ? new Date(lastRevMs) : undefined,
      };
    } else if (old.level && Number.isFinite(old.level) && old.level > 0) {
      usedLegacy = true;
    }
  } else if (old?.level && Number.isFinite(old.level) && old.level > 0) {
    usedLegacy = true;
  }

  if (usedLegacy && old?.level) {
    const lvl = Math.min(5, Math.max(1, Math.floor(old.level)));
    const days = [0, 1, 3, 7, 14, 30][lvl] || 1;
    const legacyDueMs = oldDueMs ?? safeNow;
    oldDueMs = legacyDueMs;
    const syntheticReviewMs = Math.min(legacyDueMs, safeNow) - days * 86400000;
    card = deterministicEngine.next(
      FSRS.createEmptyCard(new Date(syntheticReviewMs)),
      new Date(syntheticReviewMs),
      FSRS.Rating.Good,
    ).card;
    card.state = FSRS.State.Review;
    card.stability = days;
    card.scheduled_days = days;
    card.learning_steps = 0;
    card.due = new Date(legacyDueMs);
  }

  const clockRolledBack = effectiveNow > safeNow;
  const effectiveOpts: GradeOptions | undefined = clockRolledBack
    ? { ...opts, enableFuzz: false }
    : opts;
  const reviewDate = new Date(effectiveNow);
  let next = runEngineNext(card, reviewDate, rating, effectiveOpts).card;

  // Final defensive check: never allow NaN / Invalid Date to poison storage.
  if (
    !next ||
    !Number.isFinite(next.due?.getTime?.()) ||
    !Number.isFinite(next.stability) ||
    !Number.isFinite(next.difficulty)
  ) {
    next = runEngineNext(FSRS.createEmptyCard(date), date, rating, effectiveOpts).card;
  }

  if (clockRolledBack && isPass && oldDueMs !== null && next.due.getTime() < oldDueMs) {
    next = { ...next, due: new Date(oldDueMs) };
  }

  let level = 0;
  if (isPass) {
    const wasReview =
      old?.card && Number(old.card.state) === FSRS.State.Review;
    const progressed =
      !wasReview ||
      next.elapsed_days >= 1 ||
      (oldDueMs !== null && safeNow >= oldDueMs);
    level = progressed
      ? Math.min(5, (Number(old?.level) || 0) + 1)
      : Math.max(1, Math.min(5, Number(old?.level) || 1));
  }

  return { level, due: next.due.getTime(), card: next };
}

export function due(
  queue: Record<string | number, { due: number; known?: boolean }>,
  now = Date.now(),
): number[] {
  const safeNow = Number.isFinite(now) ? now : Date.now();
  return Object.keys(queue)
    .filter((k) => {
      const entry = queue[k];
      return entry && !entry.known && Number.isFinite(entry.due) && entry.due <= safeNow;
    })
    .sort((a, b) => queue[a].due - queue[b].due)
    .map(Number);
}

export function snoozeDue(
  queue: Record<string | number, { due: number; known?: boolean; card?: StoredFsrsCard }>,
  now = Date.now(),
  opts: { keep?: number; dailyGoal?: number } = {},
): number {
  const safeNow = Number.isFinite(now) ? now : Date.now();
  const keep = Math.max(0, Math.floor(opts.keep ?? 0));
  const dailyGoal = Math.max(1, Math.floor(opts.dailyGoal ?? 20));
  const allKeys = Object.keys(queue);
  const dueKeys = allKeys
    .filter((k) => {
      const entry = queue[k];
      return entry && !entry.known && Number.isFinite(entry.due) && entry.due <= safeNow;
    })
    .sort((a, b) => queue[a].due - queue[b].due);
  const excess = dueKeys.slice(keep);
  if (!excess.length) return 0;

  // Measure existing future daily load so snoozing never double-stacks tomorrow.
  const futureLoad = new Map<number, number>();
  for (const k of allKeys) {
    const entry = queue[k];
    if (!entry || entry.known || !Number.isFinite(entry.due) || entry.due <= safeNow) continue;
    const bucket = studyDayBucket(entry.due, safeNow);
    if (bucket >= 1) {
      futureLoad.set(bucket, (futureLoad.get(bucket) || 0) + 1);
    }
  }

  let dayOffset = 1;
  for (const k of excess) {
    while ((futureLoad.get(dayOffset) || 0) >= dailyGoal) {
      dayOffset++;
    }
    const nextDue = studyDayStart(safeNow, dayOffset);
    futureLoad.set(dayOffset, (futureLoad.get(dayOffset) || 0) + 1);
    const entry = queue[k];
    entry.due = nextDue;
    if (entry.card) {
      entry.card = { ...entry.card, due: new Date(nextDue).toISOString() };
    }
  }
  return excess.length;
}

function formatLocalDayKey(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dayNum = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dayNum}`;
}

export function formatShortInterval(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "现在";
  const minutes = Math.max(1, Math.round(ms / 60000));
  if (minutes < 60) return `${minutes}分`;
  const hours = Math.round(ms / 3600000);
  if (hours < 24) return `${Math.max(1, hours)}小时`;
  const days = Math.max(1, Math.round(ms / 86400000));
  if (days < 30) return `${days}天`;
  const months = Math.max(1, Math.round(days / 30));
  if (months < 12) return `${months}个月`;
  const years = (days / 365).toFixed(1).replace(/\.0$/, "");
  return `${years}年`;
}

export function grade4(
  old: ReviewRecord | null | undefined,
  rating: FsrsRating,
  now = Date.now(),
  opts?: GradeOptions,
): GradedReviewRecord {
  const normalized: FsrsRating =
    rating === 1 || rating === 2 || rating === 3 || rating === 4
      ? rating
      : rating < 2
        ? 1
        : rating > 4
          ? 4
          : 3;
  return grade(old, normalized, now, opts);
}

export function previewIntervals(
  old: ReviewRecord | null | undefined,
  now = Date.now(),
): IntervalPreviewMap {
  const safeNow = Number.isFinite(now) ? now : Date.now();
  const ratings: readonly FsrsRating[] = [1, 2, 3, 4];
  const out = {} as IntervalPreviewMap;
  for (const rating of ratings) {
    const next = grade4(old, rating, safeNow, { enableFuzz: false });
    const ms = Math.max(0, next.due - safeNow);
    const days = ms / 86400000;
    const label = next.known ? "已熟记" : formatShortInterval(ms);
    out[rating] = {
      rating,
      due: next.due,
      ms,
      days,
      label,
    };
  }
  return out;
}

export function forecastDue(
  reviewMap: Record<string | number, ReviewRecord | undefined> | null | undefined,
  wordIds?: readonly (number | string)[] | null,
  days = 7,
  now = Date.now(),
): ForecastDay[] {
  const safeNow = Number.isFinite(now) ? now : Date.now();
  const dayCount = Math.max(1, Math.min(90, Math.floor(Number(days)) || 7));
  const starts: number[] = [];
  for (let d = 0; d <= dayCount; d++) {
    starts.push(studyDayStart(safeNow, d));
  }
  const result: ForecastDay[] = [];
  for (let d = 0; d < dayCount; d++) {
    result.push({
      dayOffset: d,
      date: formatLocalDayKey(starts[d]),
      start: starts[d],
      count: 0,
      overdue: 0,
    });
  }
  if (!reviewMap || typeof reviewMap !== "object") return result;

  const keys: readonly (number | string)[] =
    Array.isArray(wordIds) ? wordIds : Object.keys(reviewMap);
  const windowEnd = starts[dayCount];
  const day1Start = starts[1];
  const seen = new Set<string | number>();

  for (const id of keys) {
    if (seen.has(id)) continue;
    seen.add(id);
    const entry = reviewMap[id];
    if (!entry || entry.known || !Number.isFinite(entry.due)) continue;
    const dueMs = entry.due;
    if (dueMs >= windowEnd) continue;
    if (dueMs < day1Start) {
      result[0].count++;
      if (dueMs <= safeNow) result[0].overdue++;
      continue;
    }
    for (let d = 1; d < dayCount; d++) {
      if (dueMs >= starts[d] && dueMs < starts[d + 1]) {
        result[d].count++;
        break;
      }
    }
  }
  return result;
}

export function detectLeeches<Id extends number | string = number | string>(
  reviewMap: Record<string | number, ReviewRecord | undefined> | null | undefined,
  wordIds?: readonly Id[] | null,
  lapseThreshold = 6,
): LeechItem<Id>[] {
  if (!reviewMap || typeof reviewMap !== "object") return [];
  const threshold = Math.max(1, Math.floor(Number(lapseThreshold)) || 6);
  const keys = (Array.isArray(wordIds) ? wordIds : Object.keys(reviewMap)) as readonly Id[];
  const leeches: LeechItem<Id>[] = [];
  const seen = new Set<string | number>();
  for (const id of keys) {
    if (seen.has(id)) continue;
    seen.add(id);
    const entry = reviewMap[id];
    if (!entry || entry.known) continue;
    const lapses = Number(entry.card?.lapses) || 0;
    if (lapses < threshold) continue;
    leeches.push({
      id,
      lapses,
      difficulty: Number(entry.card?.difficulty) || 0,
      stability: Number(entry.card?.stability) || 0,
      reps: Number(entry.card?.reps) || 0,
      due: Number.isFinite(entry.due) ? entry.due : 0,
    });
  }
  leeches.sort(
    (a, b) =>
      b.lapses - a.lapses ||
      b.difficulty - a.difficulty ||
      a.stability - b.stability,
  );
  return leeches;
}

export function clock(
  card: { due: number; known?: boolean } | null | undefined,
  now = Date.now(),
): string {
  if (!card) return "未练";
  if (card.known) return "已熟记";
  if (!Number.isFinite(card.due)) return "到期";
  const m = Math.ceil((card.due - now) / 60000);
  return m <= 0
    ? "到期"
    : m < 60
      ? m + " 分钟后"
      : m < 1440
        ? Math.ceil(m / 60) + " 小时后"
        : Math.ceil(m / 1440) + " 天后";
}

export const Review = {
  grade,
  grade4,
  previewIntervals,
  forecastDue,
  detectLeeches,
  master,
  isKnown,
  due,
  snoozeDue,
  clock,
  studyDayStart,
  formatShortInterval,
};
