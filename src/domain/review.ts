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
  card?: StoredFsrsCard;
}

export interface GradedReviewRecord {
  level: number;
  due: number;
  card: StoredFsrsCard;
}

const engine = FSRS.fsrs({ request_retention: 0.9, enable_fuzz: false });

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
  queue: Record<string | number, { due: number }>,
  now = Date.now(),
): number[] {
  return Object.keys(queue)
    .filter((k) => queue[k].due <= now)
    .sort((a, b) => queue[a].due - queue[b].due)
    .map(Number);
}

export function clock(
  card: { due: number } | null | undefined,
  now = Date.now(),
): string {
  if (!card) return "未练";
  const m = Math.ceil((card.due - now) / 60000);
  return m <= 0
    ? "到期"
    : m < 60
      ? m + " 分钟后"
      : m < 1440
        ? Math.ceil(m / 60) + " 小时后"
        : Math.ceil(m / 1440) + " 天后";
}

export const Review = { grade, due, clock };
