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

export const STUDY_DAY_ROLLOVER_HOUR = 4;
const KNOWN_HORIZON_MS = 100 * 365 * 86400000;
// Single 10m step for learning/relearning:
// - New + Good graduates directly to Review (~2d) instead of bouncing back in 10m.
// - New/Review + Again enters 10m short-term learning/relearning; immediate retry Good
//   graduates to ~1d (< direct Good 2d), eliminating scheduling inversion.
const engine = FSRS.fsrs({
  request_retention: 0.9,
  enable_fuzz: false,
  enable_short_term: true,
  learning_steps: ["10m"],
  relearning_steps: ["10m"],
});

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
    card = engine.next(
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

  const reviewDate = new Date(effectiveNow);
  let next = engine.next(card, reviewDate, rating).card;

  // Final defensive check: never allow NaN / Invalid Date to poison storage.
  if (
    !next ||
    !Number.isFinite(next.due?.getTime?.()) ||
    !Number.isFinite(next.stability) ||
    !Number.isFinite(next.difficulty)
  ) {
    next = engine.next(FSRS.createEmptyCard(date), date, rating).card;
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
  master,
  isKnown,
  due,
  snoozeDue,
  clock,
  studyDayStart,
};
