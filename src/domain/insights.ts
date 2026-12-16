// Dates are local calendar days, including across daylight-saving changes.

export interface CalendarCell {
  date: string;
  level: number;
  ms: number;
  future: boolean;
}

export interface CalendarResult {
  streak: number;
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
  [key: string]: unknown;
}

export function calendar(
  days: Record<string, unknown>,
  times: Record<string, number>,
  now: number,
  key: (date: Date) => string,
): CalendarResult {
  const date = new Date(now);
  date.setHours(12, 0, 0, 0);
  const shift = (n: number) => date.setDate(date.getDate() + n);
  const active = (d: string) => !!days[d] || times[d] >= 30000;
  if (!active(key(date))) shift(-1);
  let streak = 0;
  while (active(key(date))) {
    streak++;
    shift(-1);
  }
  date.setTime(now);
  date.setHours(12, 0, 0, 0);
  shift(-15 * 7 - ((date.getDay() + 6) % 7));
  const cells: CalendarCell[] = [];
  const end = key(new Date(now));
  for (let i = 0; i < 112; i++) {
    const d = key(date);
    const ms = times[d] || 0;
    const level =
      ms >= 2700000
        ? 4
        : ms >= 1200000
          ? 3
          : ms >= 300000
            ? 2
            : active(d)
              ? 1
              : 0;
    cells.push({ date: d, level, ms, future: d > end });
    shift(1);
  }
  return { streak, cells };
}

// Start on entry; inactive time after one minute never accrues.
export function clock(
  write: (start: number, end: number) => void,
): (now: number, enabled: boolean, interaction?: boolean) => void {
  let last: number | null = null;
  let until = 0;
  return (now: number, enabled: boolean, interaction = false) => {
    if (last !== null) {
      const end = Math.min(now, until);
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
    const level = queue[i]?.level;
    if (level !== undefined && level >= 3) mastered++;
    else if (level !== undefined && level > 0) learning++;
    else if (queue[i] || seen?.has(i)) touched++;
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

export const Insights = { calendar, clock, progress, track };
