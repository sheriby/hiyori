// Dates are local calendar days, including across daylight-saving changes.
import {
  detectLeeches,
  forecastDue,
  type ForecastDay,
  type LeechItem,
} from "./review.ts";

export { detectLeeches, forecastDue, type ForecastDay, type LeechItem };

export interface CalendarCell {
  date: string;
  level: number;
  ms: number;
  future: boolean;
}

export interface CalendarResult {
  streak: number;
  todayActive: boolean;
  cells: CalendarCell[];
}

export interface ProgressCounts {
  total: number;
  mastered: number;
  learning: number;
  touched: number;
}

export interface ErrorEntry {
  misses: number;
  correct: number;
}

export interface ReviewQueueItem {
  level?: number;
  known?: boolean;
  card?: {
    state?: number;
    stability?: number;
    reps?: number;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export function calendar(
  days: Record<string, unknown>,
  times: Record<string, number>,
  now: number,
  key: (date: Date) => string,
): CalendarResult {
  const safeNow = Number.isFinite(now) ? now : Date.now();
  const date = new Date(safeNow);
  date.setHours(12, 0, 0, 0);
  const shift = (n: number) => date.setDate(date.getDate() + n);
  const active = (d: string) => !!days[d] || (times[d] || 0) >= 30000;
  const end = key(new Date(safeNow));
  const todayActive = active(end);

  // Support westbound cross-timezone travel where tomorrow's local key already has study activity.
  const tomorrow = new Date(safeNow);
  tomorrow.setHours(12, 0, 0, 0);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowKey = key(tomorrow);
  if (active(tomorrowKey)) {
    date.setTime(tomorrow.getTime());
  } else if (!todayActive) {
    shift(-1);
  }

  let streak = 0;
  while (active(key(date))) {
    streak++;
    shift(-1);
  }

  date.setTime(safeNow);
  date.setHours(12, 0, 0, 0);
  shift(-15 * 7 - ((date.getDay() + 6) % 7));
  const cells: CalendarCell[] = [];
  for (let i = 0; i < 112; i++) {
    const d = key(date);
    const ms = Math.max(0, Math.min(86400000, Number(times[d]) || 0));
    const isActive = active(d);
    const level =
      ms >= 2700000
        ? 4
        : ms >= 1200000
          ? 3
          : ms >= 300000
            ? 2
            : isActive
              ? 1
              : 0;
    cells.push({ date: d, level, ms, future: d > end && !isActive });
    shift(1);
  }
  return { streak, todayActive: todayActive || active(tomorrowKey), cells };
}

// Start on entry; inactive time after one minute never accrues.
// Guard against backward system clock jumps so stale future deadlines never inflate study time.
export function clock(
  write: (start: number, end: number) => void,
): (now: number, enabled: boolean, interaction?: boolean) => void {
  let last: number | null = null;
  let until = 0;
  return (now: number, enabled: boolean, interaction = false) => {
    if (!Number.isFinite(now)) return;
    if (last !== null) {
      if (now < last) {
        until = enabled && interaction ? now + 60000 : now;
        last = enabled ? now : null;
        return;
      }
      const end = Math.min(now, until, last + 60000);
      if (end > last) write(last, end);
    }
    if (enabled && (interaction || last === null)) until = now + 60000;
    last = enabled ? now : null;
  };
}

export function progress(
  ids: readonly (number | string)[],
  queue: Record<string | number, ReviewQueueItem | undefined>,
  seen?: ReadonlySet<number | string> | null,
): ProgressCounts {
  let mastered = 0;
  let learning = 0;
  let touched = 0;
  for (const i of ids) {
    const item = queue[i];
    if (!item) {
      if (seen?.has(i)) touched++;
      continue;
    }
    if (item.known) {
      mastered++;
      continue;
    }
    const card = item.card;
    if (card && typeof card === "object" && Number.isFinite(Number(card.stability))) {
      const stability = Number(card.stability);
      const state = Number(card.state);
      if (state === 2 && stability >= 14) mastered++;
      else if (state === 2 || stability >= 1) learning++;
      else touched++;
      continue;
    }
    const level = item.level;
    if (level !== undefined && level >= 3) mastered++;
    else if (level !== undefined && level > 0) learning++;
    else touched++;
  }
  return { total: ids.length, mastered, learning, touched };
}

export function track(
  errors: Record<string, ErrorEntry>,
  key: string,
  ok: boolean,
): void {
  if (!ok)
    errors[key] = { misses: (errors[key]?.misses || 0) + 1, correct: 0 };
  else if (errors[key] && ++errors[key].correct >= 2) delete errors[key];
}

export const Insights = {
  calendar,
  clock,
  progress,
  track,
  forecastDue,
  detectLeeches,
};
