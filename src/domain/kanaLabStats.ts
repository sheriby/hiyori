// Pure domain module for Kana Mastery Lab persistent accuracy statistics.
// Zero UI, framework, or runtime storage API dependencies.

export const KANA_LAB_STATS_KEY = "hiyori-kana-lab-stats";

export const KANA_LAB_MODES = [
  "confusable",
  "minimal-pair",
  "pitch",
  "cross-script",
] as const;

export type KanaLabMode = (typeof KANA_LAB_MODES)[number];

export interface KanaLabModeStat {
  ok: number;
  total: number;
}

export type KanaLabStats = Record<KanaLabMode, KanaLabModeStat>;

export interface KanaLabModeSummary {
  ok: number;
  total: number;
  rate: number;
}

export interface KanaLabSummary {
  byMode: Record<KanaLabMode, KanaLabModeSummary>;
  total: number;
  ok: number;
  rate: number;
}

const MAX_ATTEMPTS = 100000;
const MODE_SET: ReadonlySet<string> = new Set(KANA_LAB_MODES);

function clampCount(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return 0;
  return Math.min(MAX_ATTEMPTS, Math.floor(value));
}

function calcRate(ok: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((ok / total) * 100);
}

export function createEmptyKanaLabStats(): KanaLabStats {
  const out = Object.create(null) as KanaLabStats;
  for (const mode of KANA_LAB_MODES) {
    out[mode] = { ok: 0, total: 0 };
  }
  return out;
}

export function sanitizeKanaLabStats(raw: unknown): KanaLabStats {
  const out = createEmptyKanaLabStats();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  const src = raw as Record<string, unknown>;
  for (const mode of KANA_LAB_MODES) {
    if (!Object.prototype.hasOwnProperty.call(src, mode)) continue;
    const entry = src[mode];
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const rec = entry as Record<string, unknown>;
    const total = Object.prototype.hasOwnProperty.call(rec, "total")
      ? clampCount(rec.total)
      : 0;
    const okRaw = Object.prototype.hasOwnProperty.call(rec, "ok")
      ? clampCount(rec.ok)
      : 0;
    out[mode] = { ok: Math.min(total, okRaw), total };
  }
  return out;
}

export function recordKanaLabAttempt(
  stats: unknown,
  mode: KanaLabMode,
  ok: boolean,
): KanaLabStats {
  const next = sanitizeKanaLabStats(stats);
  if (!MODE_SET.has(mode)) return next;
  const prev = next[mode];
  const total = Math.min(MAX_ATTEMPTS, prev.total + 1);
  const nextOk = Math.min(total, prev.ok + (ok ? 1 : 0));
  next[mode] = { ok: nextOk, total };
  return next;
}

export function summarizeKanaLabStats(stats: unknown): KanaLabSummary {
  const clean = sanitizeKanaLabStats(stats);
  const byMode = Object.create(null) as Record<KanaLabMode, KanaLabModeSummary>;
  let total = 0;
  let ok = 0;
  for (const mode of KANA_LAB_MODES) {
    const entry = clean[mode];
    byMode[mode] = {
      ok: entry.ok,
      total: entry.total,
      rate: calcRate(entry.ok, entry.total),
    };
    total += entry.total;
    ok += entry.ok;
  }
  return {
    byMode,
    total,
    ok,
    rate: calcRate(ok, total),
  };
}
