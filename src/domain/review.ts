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

const KNOWN_HORIZON_MS = 100 * 365 * 86400000;
const engine = FSRS.fsrs({ request_retention: 0.9, enable_fuzz: false });

export function isKnown(card: { known?: boolean } | null | undefined): boolean {
  return Boolean(card?.known);
}

export function master(
  old: ReviewRecord | null | undefined,
  now = Date.now(),
): GradedReviewRecord {
  const date = new Date(now);
  const due = now + KNOWN_HORIZON_MS;
  const base: any = old?.card
    ? { ...old.card }
    : FSRS.createEmptyCard(date);
  const card: StoredFsrsCard = {
    ...base,
    due: new Date(due).toISOString(),
    last_review: date.toISOString(),
    reps: Math.max((Number(base.reps) || 0) + 1, 1),
  };
  return { level: 5, due, known: true, card };
}

export function grade(
  old: ReviewRecord | null | undefined,
  ok: boolean,
  now = Date.now(),
): GradedReviewRecord {
  const date = new Date(now);
  const level = ok ? Math.min(5, (old?.level || 0) + 1) : 0;
  let card: any = FSRS.createEmptyCard(date);
  if (old?.card)
    card = {
      ...old.card,
      due: new Date(old.due),
      last_review: new Date(old.card.last_review as Date | string | number),
    };
  else if (old?.level) {
    const days = [0, 1, 3, 7, 14, 30][old.level] || 1;
    card = engine.next(
      card,
      new Date(Math.min(old.due, now) - days * 86400000),
      FSRS.Rating.Good,
    ).card;
    card.state = FSRS.State.Review;
    card.stability = days;
    card.scheduled_days = days;
    card.due = new Date(old.due);
  }
  const next = engine.next(
    card,
    date,
    ok ? FSRS.Rating.Good : FSRS.Rating.Again,
  ).card;
  return { level, due: next.due.getTime(), card: next };
}

export function due(
  queue: Record<string | number, { due: number; known?: boolean }>,
  now = Date.now(),
): number[] {
  return Object.keys(queue)
    .filter((k) => !queue[k].known && queue[k].due <= now)
    .sort((a, b) => queue[a].due - queue[b].due)
    .map(Number);
}

export function snoozeDue(
  queue: Record<string | number, { due: number; known?: boolean; card?: StoredFsrsCard }>,
  now = Date.now(),
  opts: { keep?: number; dailyGoal?: number } = {},
): number {
  const keep = Math.max(0, Math.floor(opts.keep ?? 0));
  const dailyGoal = Math.max(1, Math.floor(opts.dailyGoal ?? 20));
  const dueKeys = Object.keys(queue)
    .filter((k) => !queue[k].known && queue[k].due <= now)
    .sort((a, b) => queue[a].due - queue[b].due);
  const excess = dueKeys.slice(keep);
  excess.forEach((k, idx) => {
    const dayOffset = Math.floor(idx / dailyGoal) + 1;
    const nextDue = now + dayOffset * 86400000;
    const entry = queue[k];
    entry.due = nextDue;
    if (entry.card) {
      entry.card = { ...entry.card, due: new Date(nextDue).toISOString() };
    }
  });
  return excess.length;
}

export function clock(
  card: { due: number; known?: boolean } | null | undefined,
  now = Date.now(),
): string {
  if (!card) return "未练";
  if (card.known) return "已熟记";
  const m = Math.ceil((card.due - now) / 60000);
  return m <= 0
    ? "到期"
    : m < 60
      ? m + " 分钟后"
      : m < 1440
        ? Math.ceil(m / 60) + " 小时后"
        : Math.ceil(m / 1440) + " 天后";
}

export const Review = { grade, master, isKnown, due, snoozeDue, clock };
