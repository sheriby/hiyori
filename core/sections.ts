interface Session { pos?: number; phase?: string; quiz?: unknown }
interface Group { active?: number; passed: number[]; sessions: Record<number, Session> }

export function hasSectionWork(session?: Session) {
  return Boolean(session?.pos || session?.phase || session?.quiz);
}

// Browsing belongs to the view and never participates in saved resume priority.
export function resumeSection(count: number, group?: Group) {
  const pending = (n: number) => !group?.passed.includes(n);
  const started = (n: number) => pending(n) && hasSectionWork(group?.sessions[n]);
  const active = group?.active;
  if (active != null && active >= 0 && active < count && started(active)) return active;
  let first = -1;
  for (let n = 0; n < count; n++) {
    if (started(n)) return n;
    if (first < 0 && pending(n)) first = n;
  }
  return first;
}
