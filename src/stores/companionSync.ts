// Synchronize auxiliary localStorage stats & cross-device learning preferences
// into and out of core progress snapshots so LAN sync, JSON backup, and WebDAV
// keep Dojo, KanaLab, daily review target ring, and study settings unified.
import { sanitizeCompanion, type ProgressCompanion } from "../../core/progress.ts";

export const PREFS_UPDATED_AT_KEY = "hiyori-prefs-updated-at";
export const DOJO_STATS_KEY = "hiyori-dojo-stats";
export const DOJO_UPDATED_AT_KEY = "hiyori-dojo-updated-at";
export const DOJO_RESET_AT_KEY = "hiyori-dojo-reset-at";
export const KANA_LAB_STATS_KEY = "hiyori-kana-lab-stats";
export const KANA_LAB_UPDATED_AT_KEY = "hiyori-kana-lab-updated-at";
export const KANA_LAB_RESET_AT_KEY = "hiyori-kana-lab-reset-at";
export const REVIEW_DONE_KEY = "hiyori-review-done";
export const DAILY_GOAL_KEY = "hiyori-daily-goal";
export const VOCAB_BATCH_KEY = "hiyori-vocab-batch";
export const SHADOW_GAP_KEY = "hiyori-shadow-gap";
export const READING_KEY = "hiyori-reading";
export const VOICES_KEY = "hiyori-voices";
export const AUTO_READ_KEY = "hiyori-auto";
export const LEVEL_KEY = "hiyori-level";
export const SAVED_TAGS_KEY = "hiyori-saved-tags";

function readRaw(key: string): string | null {
  if (typeof localStorage === "undefined") return null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function readJson(key: string): unknown {
  const raw = readRaw(key);
  if (raw == null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function writeRaw(key: string, value: string): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(key, value);
  } catch {}
}

function removeRaw(key: string): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.removeItem(key);
  } catch {}
}

export function stampPrefsUpdated(now = Date.now()): void {
  writeRaw(PREFS_UPDATED_AT_KEY, String(Math.floor(now)));
}

export function stampDojoUpdated(now = Date.now()): void {
  writeRaw(DOJO_UPDATED_AT_KEY, String(Math.floor(now)));
}

export function stampDojoReset(now = Date.now()): void {
  writeRaw(DOJO_RESET_AT_KEY, String(Math.floor(now)));
}

export function stampKanaLabUpdated(now = Date.now()): void {
  writeRaw(KANA_LAB_UPDATED_AT_KEY, String(Math.floor(now)));
}

export function stampKanaLabReset(now = Date.now()): void {
  writeRaw(KANA_LAB_RESET_AT_KEY, String(Math.floor(now)));
}

export function collectCompanionFromStorage(
  existing?: ProgressCompanion | null,
): ProgressCompanion | undefined {
  const raw: Record<string, unknown> = {
    ...(existing && typeof existing === "object" ? existing : {}),
  };

  const dojoStats = readJson(DOJO_STATS_KEY);
  if (dojoStats && typeof dojoStats === "object") {
    raw.dojoStats = dojoStats;
  } else {
    delete raw.dojoStats;
  }
  const dojoUpd = Number(readRaw(DOJO_UPDATED_AT_KEY));
  if (Number.isFinite(dojoUpd) && dojoUpd > 0) raw.dojoUpdatedAt = Math.floor(dojoUpd);
  const dojoReset = Number(readRaw(DOJO_RESET_AT_KEY));
  if (Number.isFinite(dojoReset) && dojoReset > 0) raw.dojoResetAt = Math.floor(dojoReset);

  const kanaLabStats = readJson(KANA_LAB_STATS_KEY);
  if (kanaLabStats && typeof kanaLabStats === "object") {
    raw.kanaLabStats = kanaLabStats;
  } else {
    delete raw.kanaLabStats;
  }
  const kanaUpd = Number(readRaw(KANA_LAB_UPDATED_AT_KEY));
  if (Number.isFinite(kanaUpd) && kanaUpd > 0) raw.kanaLabUpdatedAt = Math.floor(kanaUpd);
  const kanaReset = Number(readRaw(KANA_LAB_RESET_AT_KEY));
  if (Number.isFinite(kanaReset) && kanaReset > 0) raw.kanaLabResetAt = Math.floor(kanaReset);

  const reviewDone = readJson(REVIEW_DONE_KEY);
  if (reviewDone && typeof reviewDone === "object") {
    raw.reviewDone = reviewDone;
  }

  const prefsAt = Number(readRaw(PREFS_UPDATED_AT_KEY));
  if (Number.isFinite(prefsAt) && prefsAt > 0) {
    raw.prefsUpdatedAt = Math.floor(prefsAt);
  }

  const dailyGoal = Number(readRaw(DAILY_GOAL_KEY));
  if (Number.isFinite(dailyGoal) && dailyGoal > 0) raw.dailyGoal = dailyGoal;

  const vocabBatch = Number(readRaw(VOCAB_BATCH_KEY));
  if (Number.isFinite(vocabBatch) && vocabBatch > 0) raw.vocabBatch = vocabBatch;

  const shadowGap = Number(readRaw(SHADOW_GAP_KEY));
  if (Number.isFinite(shadowGap) && shadowGap > 0) raw.shadowGap = shadowGap;

  const reading = readJson(READING_KEY);
  if (reading && typeof reading === "object") raw.reading = reading;

  const voices = readJson(VOICES_KEY);
  if (voices && typeof voices === "object") raw.voices = voices;

  const autoRead = readRaw(AUTO_READ_KEY);
  if (autoRead === "on" || autoRead === "off") raw.autoRead = autoRead;

  const level = readRaw(LEVEL_KEY);
  if (level) raw.level = level;

  const savedTags = readJson(SAVED_TAGS_KEY);
  if (savedTags && typeof savedTags === "object") {
    raw.savedTags = savedTags;
  }

  return sanitizeCompanion(raw);
}

export function applyCompanionToStorage(rawCompanion: unknown): void {
  const companion = sanitizeCompanion(rawCompanion);
  if (!companion) return;

  if (companion.dojoStats && Object.keys(companion.dojoStats).length) {
    writeRaw(DOJO_STATS_KEY, JSON.stringify(companion.dojoStats));
  } else if (companion.dojoResetAt) {
    removeRaw(DOJO_STATS_KEY);
  }
  if (companion.dojoUpdatedAt) writeRaw(DOJO_UPDATED_AT_KEY, String(companion.dojoUpdatedAt));
  if (companion.dojoResetAt) writeRaw(DOJO_RESET_AT_KEY, String(companion.dojoResetAt));

  if (companion.kanaLabStats && Object.values(companion.kanaLabStats).some((s) => s.total > 0)) {
    writeRaw(KANA_LAB_STATS_KEY, JSON.stringify(companion.kanaLabStats));
  } else if (companion.kanaLabResetAt) {
    removeRaw(KANA_LAB_STATS_KEY);
  }
  if (companion.kanaLabUpdatedAt) writeRaw(KANA_LAB_UPDATED_AT_KEY, String(companion.kanaLabUpdatedAt));
  if (companion.kanaLabResetAt) writeRaw(KANA_LAB_RESET_AT_KEY, String(companion.kanaLabResetAt));

  if (companion.reviewDone) {
    writeRaw(REVIEW_DONE_KEY, JSON.stringify(companion.reviewDone));
  }

  if (companion.prefsUpdatedAt) {
    writeRaw(PREFS_UPDATED_AT_KEY, String(companion.prefsUpdatedAt));
  }

  if (typeof companion.dailyGoal === "number") {
    writeRaw(DAILY_GOAL_KEY, String(companion.dailyGoal));
  }
  if (typeof companion.vocabBatch === "number") {
    writeRaw(VOCAB_BATCH_KEY, String(companion.vocabBatch));
  }
  if (typeof companion.shadowGap === "number") {
    writeRaw(SHADOW_GAP_KEY, String(companion.shadowGap));
  }
  if (companion.reading) {
    writeRaw(READING_KEY, JSON.stringify(companion.reading));
  }
  if (companion.voices) {
    writeRaw(VOICES_KEY, JSON.stringify(companion.voices));
  }
  if (companion.autoRead) {
    writeRaw(AUTO_READ_KEY, companion.autoRead);
  }
  if (companion.level) {
    writeRaw(LEVEL_KEY, companion.level);
  }
  if (companion.savedTags) {
    writeRaw(SAVED_TAGS_KEY, JSON.stringify(companion.savedTags));
  }
}
