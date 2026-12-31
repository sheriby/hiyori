type Fields = Record<string, unknown>;

const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const MAX_LEXICON_HISTORY = 100;
const MAX_LEXICON_COUNT = 999999;
export const MAX_LEXICON_CONTEXTS = 2000;
const MAX_TOMBSTONES = 4000;
const MAX_SAVED_TAGS = 4000;
const MAX_TAGS_PER_ITEM = 8;
const MAX_TAG_LENGTH = 24;
const MAX_CONTEXT_TEXT = 240;
const MAX_CONTEXT_SOURCE = 80;
const CONTEXT_KEY_RE = /^(?:w?\d{1,9})$/;
const CONTEXT_CLIP_RE = /^[a-z0-9_-]{1,32}$/i;
const STAR_KEY_RE = /^(?:x\d{1,9}|[wgl]\d{1,9}|(?:n\d+-)?[slp]\d{1,6}-\d{1,6})$/;
const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_LEVELS = new Set(["N5", "N4", "N3", "N2"]);
const KANA_LAB_MODES = ["confusable", "minimal-pair", "pitch", "cross-script"] as const;

function isSafeKey(key: string): boolean {
  return !UNSAFE_KEYS.has(key);
}

function record(value: unknown): value is Fields {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function safeEntries(table: Fields): Array<[string, unknown]> {
  return Object.entries(table).filter(([k]) => isSafeKey(k));
}

function safeCopy(table: Fields): Fields {
  const out: Fields = {};
  for (const [k, v] of safeEntries(table)) out[k] = v;
  return out;
}

function isNumericKey(key: string): boolean {
  return /^\d+$/.test(key);
}

function isQuotaError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const e = error as { name?: unknown; code?: unknown; message?: unknown };
  const name = String(e.name ?? "");
  const msg = String(e.message ?? "");
  return (
    name === "QuotaExceededError" ||
    name === "NS_ERROR_DOM_QUOTA_REACHED" ||
    e.code === 22 ||
    e.code === 1014 ||
    /quota|storage|space/i.test(msg)
  );
}

interface LexiconHistoryItem {
  id: number;
  word: string;
  kana: string;
  count: number;
}

export interface LexiconContextEntry {
  jp: string;
  zh?: string;
  clip?: string;
  source?: string;
  updatedAt?: number;
}

export interface ProgressTombstones {
  stars?: Record<string, number>;
  contexts?: Record<string, number>;
}

export interface CompanionStatEntry {
  ok: number;
  total: number;
}

export interface CompanionReviewDone {
  date: string;
  count: number;
  stages: Record<string, number>;
}

export interface ProgressCompanion {
  dojoStats?: Record<string, CompanionStatEntry>;
  dojoUpdatedAt?: number;
  dojoResetAt?: number;
  kanaLabStats?: Record<string, CompanionStatEntry>;
  kanaLabUpdatedAt?: number;
  kanaLabResetAt?: number;
  reviewDone?: CompanionReviewDone;
  prefsUpdatedAt?: number;
  dailyGoal?: number;
  vocabBatch?: number;
  shadowGap?: number;
  reading?: Fields;
  voices?: Fields;
  autoRead?: "on" | "off";
  level?: string;
  savedTags?: Record<string, string[]>;
}

function sanitizeTimestamp(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;
  return Math.floor(value);
}

function sanitizeTimestampMap(
  raw: unknown,
  keyPattern: RegExp,
  maxEntries = MAX_TOMBSTONES,
): Record<string, number> {
  if (!record(raw)) return {};
  const entries: Array<[string, number]> = [];
  for (const [k, v] of safeEntries(raw)) {
    if (!keyPattern.test(k)) continue;
    const ts = sanitizeTimestamp(v);
    if (ts !== null) entries.push([k, ts]);
  }
  if (entries.length > maxEntries) {
    entries.sort((a, b) => b[1] - a[1]);
    entries.length = maxEntries;
  }
  const out: Record<string, number> = {};
  for (const [k, ts] of entries) out[k] = ts;
  return out;
}

export function sanitizeTombstones(raw: unknown): ProgressTombstones | undefined {
  if (!record(raw)) return undefined;
  const out: ProgressTombstones = {};
  if (record(raw.stars)) {
    const stars = sanitizeTimestampMap(raw.stars, STAR_KEY_RE);
    if (Object.keys(stars).length) out.stars = stars;
  }
  if (record(raw.contexts)) {
    const contexts = sanitizeTimestampMap(raw.contexts, CONTEXT_KEY_RE);
    if (Object.keys(contexts).length) out.contexts = contexts;
  }
  return out.stars || out.contexts ? out : undefined;
}

function sanitizeStatMap(
  raw: unknown,
  allowedKeys?: ReadonlySet<string>,
): Record<string, CompanionStatEntry> {
  const out: Record<string, CompanionStatEntry> = {};
  if (!record(raw)) return out;
  let count = 0;
  for (const [k, v] of safeEntries(raw)) {
    if (count >= 64) break;
    if (allowedKeys && !allowedKeys.has(k)) continue;
    if (!allowedKeys && !/^[a-zA-Z0-9_-]{1,32}$/.test(k)) continue;
    if (!record(v)) continue;
    const rawTotal = Number(v.total);
    const rawOk = Number(v.ok);
    const total = Number.isFinite(rawTotal) && rawTotal > 0 ? Math.min(100000, Math.floor(rawTotal)) : 0;
    const ok = Number.isFinite(rawOk) && rawOk > 0 ? Math.min(total, Math.floor(rawOk)) : 0;
    if (total > 0 || allowedKeys) {
      out[k] = { ok, total };
      count++;
    }
  }
  return out;
}

function sanitizeReviewDone(raw: unknown): CompanionReviewDone | undefined {
  if (!record(raw)) return undefined;
  const date = typeof raw.date === "string" ? raw.date.trim() : "";
  if (!DAY_KEY_RE.test(date)) return undefined;
  const stages: Record<string, number> = {};
  if (record(raw.stages)) {
    for (const [k, v] of safeEntries(raw.stages)) {
      if (!/^[0-3]$/.test(k)) continue;
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0) stages[k] = Math.min(10000, Math.floor(n));
    }
  }
  const sumStages = Object.values(stages).reduce((acc, n) => acc + n, 0);
  const rawCount = Number(raw.count);
  const count =
    Object.keys(stages).length > 0
      ? sumStages
      : Number.isFinite(rawCount) && rawCount >= 0
        ? Math.min(10000, Math.floor(rawCount))
        : 0;
  return { date, count, stages };
}

function sanitizeSavedTags(raw: unknown): Record<string, string[]> | undefined {
  if (!record(raw)) return undefined;
  const out: Record<string, string[]> = {};
  let count = 0;
  for (const [k, v] of safeEntries(raw)) {
    if (count >= MAX_SAVED_TAGS) break;
    if (!STAR_KEY_RE.test(k) || !Array.isArray(v)) continue;
    const tags: string[] = [];
    for (const item of v) {
      if (typeof item !== "string") continue;
      const clean = item.replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, MAX_TAG_LENGTH);
      if (clean && !tags.includes(clean)) {
        tags.push(clean);
        if (tags.length >= MAX_TAGS_PER_ITEM) break;
      }
    }
    if (tags.length) {
      out[k] = tags;
      count++;
    }
  }
  return Object.keys(out).length ? out : undefined;
}

export function sanitizeCompanion(raw: unknown): ProgressCompanion | undefined {
  if (!record(raw)) return undefined;
  const out: ProgressCompanion = {};
  if (record(raw.dojoStats)) {
    const stats = sanitizeStatMap(raw.dojoStats);
    if (Object.keys(stats).length) out.dojoStats = stats;
  }
  const dojoUpdatedAt = sanitizeTimestamp(raw.dojoUpdatedAt);
  if (dojoUpdatedAt !== null) out.dojoUpdatedAt = dojoUpdatedAt;
  const dojoResetAt = sanitizeTimestamp(raw.dojoResetAt);
  if (dojoResetAt !== null) out.dojoResetAt = dojoResetAt;
  if (record(raw.kanaLabStats)) {
    const stats = sanitizeStatMap(raw.kanaLabStats, new Set<string>(KANA_LAB_MODES));
    if (Object.values(stats).some((s) => s.total > 0)) out.kanaLabStats = stats;
  }
  const kanaLabUpdatedAt = sanitizeTimestamp(raw.kanaLabUpdatedAt);
  if (kanaLabUpdatedAt !== null) out.kanaLabUpdatedAt = kanaLabUpdatedAt;
  const kanaLabResetAt = sanitizeTimestamp(raw.kanaLabResetAt);
  if (kanaLabResetAt !== null) out.kanaLabResetAt = kanaLabResetAt;
  const reviewDone = sanitizeReviewDone(raw.reviewDone);
  if (reviewDone) out.reviewDone = reviewDone;
  const prefsUpdatedAt = sanitizeTimestamp(raw.prefsUpdatedAt);
  if (prefsUpdatedAt !== null) out.prefsUpdatedAt = prefsUpdatedAt;
  if (typeof raw.dailyGoal === "number" && Number.isFinite(raw.dailyGoal)) {
    out.dailyGoal = Math.min(100, Math.max(10, Math.round(raw.dailyGoal)));
  }
  if (typeof raw.vocabBatch === "number" && Number.isFinite(raw.vocabBatch)) {
    out.vocabBatch = Math.min(100, Math.max(5, Math.round(raw.vocabBatch)));
  }
  if (typeof raw.shadowGap === "number" && Number.isFinite(raw.shadowGap) && raw.shadowGap >= 0.5 && raw.shadowGap <= 3) {
    out.shadowGap = Math.round(raw.shadowGap * 10) / 10;
  }
  if (record(raw.reading)) {
    const cleanReading: Fields = {};
    if (typeof raw.reading.mode === "number" && Number.isInteger(raw.reading.mode) && raw.reading.mode >= 0 && raw.reading.mode <= 3) {
      cleanReading.mode = raw.reading.mode;
    }
    if (typeof raw.reading.translation === "boolean") {
      cleanReading.translation = raw.reading.translation;
    }
    if (typeof raw.reading.fontScale === "number" && Number.isFinite(raw.reading.fontScale) && raw.reading.fontScale >= 0.8 && raw.reading.fontScale <= 1.6) {
      cleanReading.fontScale = Math.round(raw.reading.fontScale * 100) / 100;
    }
    if (typeof raw.reading.repeat === "number" && Number.isInteger(raw.reading.repeat) && raw.reading.repeat >= 1 && raw.reading.repeat <= 5) {
      cleanReading.repeat = raw.reading.repeat;
    }
    if (typeof raw.reading.gap === "number" && Number.isFinite(raw.reading.gap) && raw.reading.gap >= 0 && raw.reading.gap <= 10) {
      cleanReading.gap = raw.reading.gap;
    }
    if (Object.keys(cleanReading).length) out.reading = cleanReading;
  }
  if (record(raw.voices)) {
    const cleanVoices: Fields = {};
    for (const role of ["reader", "a", "b"]) {
      const id = raw.voices[role];
      if (typeof id === "number" && Number.isInteger(id) && id >= 0 && id <= 999) {
        cleanVoices[role] = id;
      }
    }
    if (typeof raw.voices.speed === "number" && Number.isFinite(raw.voices.speed) && raw.voices.speed >= 0.5 && raw.voices.speed <= 2) {
      cleanVoices.speed = raw.voices.speed;
    }
    if (typeof raw.voices.volume === "number" && Number.isInteger(raw.voices.volume) && raw.voices.volume >= 0 && raw.voices.volume <= 100) {
      cleanVoices.volume = raw.voices.volume;
    }
    if (Object.keys(cleanVoices).length) out.voices = cleanVoices;
  }
  if (raw.autoRead === "on" || raw.autoRead === "off") {
    out.autoRead = raw.autoRead;
  }
  if (typeof raw.level === "string" && VALID_LEVELS.has(raw.level)) {
    out.level = raw.level;
  }
  const savedTags = sanitizeSavedTags(raw.savedTags);
  if (savedTags) out.savedTags = savedTags;
  return Object.keys(out).length ? out : undefined;
}

function sanitizeLexiconContextEntry(value: unknown): LexiconContextEntry | null {
  if (!record(value)) return null;
  if (typeof value.jp !== "string") return null;
  const jp = value.jp.trim().slice(0, MAX_CONTEXT_TEXT);
  if (!jp) return null;
  const out: LexiconContextEntry = { jp };
  if (typeof value.zh === "string") {
    const zh = value.zh.trim().slice(0, MAX_CONTEXT_TEXT);
    if (zh) out.zh = zh;
  }
  if (typeof value.clip === "string") {
    const clip = value.clip.trim();
    if (clip && CONTEXT_CLIP_RE.test(clip)) out.clip = clip;
  }
  if (typeof value.source === "string") {
    const source = value.source.trim().slice(0, MAX_CONTEXT_SOURCE);
    if (source) out.source = source;
  }
  const updatedAt = sanitizeTimestamp(value.updatedAt);
  if (updatedAt !== null) out.updatedAt = updatedAt;
  return out;
}

export function sanitizeLexiconContexts(
  raw: unknown,
): Record<string, LexiconContextEntry> {
  const out: Record<string, LexiconContextEntry> = {};
  if (!record(raw)) return out;
  let count = 0;
  for (const [k, v] of safeEntries(raw)) {
    if (count >= MAX_LEXICON_CONTEXTS) break;
    if (!CONTEXT_KEY_RE.test(k)) continue;
    const clean = sanitizeLexiconContextEntry(v);
    if (!clean) continue;
    out[k] = clean;
    count++;
  }
  return out;
}

function sanitizeLexiconHistoryEntry(item: unknown): LexiconHistoryItem | null {
  if (!record(item)) return null;
  if (typeof item.id !== "number" || !Number.isInteger(item.id) || item.id < 0) return null;
  if (typeof item.word !== "string" || !item.word.trim()) return null;
  if ("kana" in item && item.kana !== undefined && typeof item.kana !== "string") return null;
  let count = 1;
  if ("count" in item && item.count !== undefined) {
    if (typeof item.count !== "number" || !Number.isFinite(item.count) || item.count < 0) {
      return null;
    }
    count = Math.min(Math.max(0, Math.floor(item.count)), MAX_LEXICON_COUNT);
  }
  return {
    id: item.id,
    word: item.word.slice(0, 120),
    kana: typeof item.kana === "string" ? item.kana.slice(0, 160) : "",
    count,
  };
}

function sanitizeLexiconCardTuple(value: unknown): [string, string, string] | null {
  if (!Array.isArray(value) || value.length < 3) return null;
  const [word, kana, meaning] = value;
  if (typeof word !== "string" || typeof kana !== "string" || typeof meaning !== "string") {
    return null;
  }
  return [word.slice(0, 120), kana.slice(0, 160), meaning.slice(0, 400)];
}

function sanitizeLexicon(value: unknown): Fields | null {
  if (!record(value) || !Array.isArray(value.history)) return null;
  const history: LexiconHistoryItem[] = [];
  for (const item of value.history) {
    // Gracefully drop legacy pure-string entries that cannot render in DictionarySurface.
    if (typeof item === "string") continue;
    const clean = sanitizeLexiconHistoryEntry(item);
    if (!clean) return null;
    history.push(clean);
  }
  const out: Fields = { history: history.slice(0, MAX_LEXICON_HISTORY) };
  if ("cards" in value && value.cards !== undefined) {
    if (!record(value.cards)) return null;
    const cards: Fields = {};
    for (const [k, v] of safeEntries(value.cards)) {
      const tuple = sanitizeLexiconCardTuple(v);
      if (!tuple) return null;
      cards[k] = tuple;
    }
    out.cards = cards;
  }
  if ("review" in value && value.review !== undefined) {
    if (!record(value.review)) return null;
    const review: Fields = {};
    for (const [k, v] of safeEntries(value.review)) {
      if (!record(v)) return null;
      review[k] = v;
    }
    out.review = review;
  }
  if ("contexts" in value && value.contexts !== undefined) {
    if (!record(value.contexts)) return null;
    const contexts = sanitizeLexiconContexts(value.contexts);
    if (Object.keys(contexts).length) out.contexts = contexts;
  }
  return out;
}

function emptyProgress() {
  return {
    version: 2,
    stars: [] as string[], done: [] as number[], points: [] as number[], heard: [] as string[],
    topics: [] as string[],
    skills: { hear: {}, recall: {} },
    review: {}, mistakes: {}, days: {}, groups: {}, grammarReview: {},
    daily: {}, sessions: {}, history: {},
  };
}

// Integrity check for accidental corruption, not an authenticity guarantee.
function checksum(text: string) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(16);
}

// FSRS cards account for most of a mature learner's data. Store their fixed
// fields once per schema, keeping incomplete or extended records verbatim.
const fields = ["stability", "difficulty", "elapsed_days", "scheduled_days",
  "reps", "lapses", "learning_steps", "state"] as const;

function pack(table: Fields) {
  const rows: Fields = {};
  for (const key of Object.keys(table)) {
    if (!isSafeKey(key)) continue;
    const row = table[key];
    rows[key] = row;
    if (!record(row) || Object.keys(row).length !== 3 || !record(row.card)) continue;
    const {level, due, card} = row;
    if (Object.keys(card).length !== fields.length + 2 || !Number.isFinite(level) ||
        !Number.isFinite(due) || !fields.every(k => Number.isFinite(card[k]))) continue;
    const reviewed = card.last_review instanceof Date ? card.last_review.getTime() : Date.parse(String(card.last_review));
    const cardDue = card.due instanceof Date ? card.due.getTime() : Date.parse(String(card.due));
    if (Number.isFinite(reviewed) && cardDue === due)
      rows[key] = [level, due, reviewed, ...fields.map(k => card[k])];
  }
  return rows;
}

function unpack(table: unknown) {
  if (!record(table)) return;
  for (const key of Object.keys(table)) {
    if (!isSafeKey(key)) {
      delete table[key];
      continue;
    }
    const row = table[key];
    if (!Array.isArray(row)) continue;
    if (row.length !== fields.length + 3 || !row.every(Number.isFinite)) throw Error("Invalid card");
    const [level, due, reviewed] = row;
    const card: Fields = {due: new Date(due).toISOString(), last_review: new Date(reviewed).toISOString()};
    fields.forEach((name, i) => card[name] = row[i+3]);
    table[key] = {level, due, card};
  }
}

function encode(state: ReturnType<typeof emptyProgress> & Fields) {
  let lexicon: Fields | undefined;
  if (record(state.lexicon)) {
    const base = safeCopy(state.lexicon);
    delete base.contexts;
    if (record(state.lexicon.review)) {
      base.review = pack(state.lexicon.review);
    }
    if (record(state.lexicon.contexts)) {
      const contexts = sanitizeLexiconContexts(state.lexicon.contexts);
      if (Object.keys(contexts).length) base.contexts = contexts;
    }
    lexicon = base;
  }
  const cleanBase = safeCopy(state);
  delete cleanBase.tombstones;
  delete cleanBase.starAdded;
  delete cleanBase.companion;
  const tombstones = sanitizeTombstones(state.tombstones);
  const starAdded = sanitizeTimestampMap(state.starAdded, STAR_KEY_RE);
  const companion = sanitizeCompanion(state.companion);
  const payload = JSON.stringify({
    ...cleanBase,
    version: 2,
    review: pack(state.review),
    grammarReview: pack(state.grammarReview),
    skills: {
      ...safeCopy(state.skills),
      hear: pack(state.skills.hear),
      recall: pack(state.skills.recall),
    },
    ...(lexicon ? { lexicon } : {}),
    ...(tombstones ? { tombstones } : {}),
    ...(Object.keys(starAdded).length ? { starAdded } : {}),
    ...(companion ? { companion } : {}),
  });
  return JSON.stringify({ version: 2, catalogue: 2, checksum: checksum(payload), payload });
}

interface Catalogue {
  w: number; g: number; l: number;
  sections: number[]; lines: Record<string, number[]>;
}
function index(value: unknown, length: number) {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < length;
}
// Structural story-line upper bounds for lazily loaded N4/N3/N2 packs so
// bookmarks like "n4-s0-2" stay valid during N5 cold start before lazy chunks load.
const LAZY_STORY_LINE_BOUNDS: Readonly<Record<string, readonly number[]>> = {
  "n4-s": [
    12, 12, 12, 3, 6, 0, 12, 12, 12, 3, 6, 0, 12, 12, 12, 3, 6, 0, 12, 12, 12, 3, 6, 0,
    12, 12, 12, 3, 6, 0, 12, 12, 12, 3, 6, 0, 12, 12, 12, 3, 6, 0, 12, 12, 12, 3, 6, 0,
    12, 12, 12, 3, 6, 0, 12, 12, 12, 3, 6, 0, 12, 12, 12, 3, 6, 0, 12, 12, 12, 4, 6, 0,
  ],
  "n3-s": [
    12, 12, 12, 3, 6, 0, 12, 12, 12, 3, 6, 0, 12, 12, 12, 3, 6, 0, 12, 12, 12, 3, 6, 0,
    12, 12, 12, 3, 6, 0, 12, 12, 12, 3, 6, 0, 12, 12, 12, 3, 6, 0, 12, 12, 12, 3, 6, 0,
    12, 12, 12, 3, 6, 0, 12, 12, 12, 3, 6, 0, 12, 12, 12, 4, 6, 0, 12, 12, 12, 3, 6, 0,
  ],
  "n2-s": [
    12, 12, 12, 3, 6, 0, 12, 12, 12, 3, 6, 0, 12, 12, 12, 3, 6, 0, 12, 12, 12, 3, 6, 0,
    12, 12, 12, 4, 6, 0, 12, 12, 12, 3, 6, 0, 12, 12, 12, 3, 6, 0, 12, 12, 12, 3, 6, 0,
    12, 12, 12, 3, 6, 0, 12, 12, 12, 3, 6, 0, 12, 12, 12, 3, 6, 0, 12, 12, 12, 3, 6, 0,
    12, 12, 12, 3, 6, 0, 12, 12, 12, 3, 6, 0, 12, 12, 12, 3, 6, 0,
  ],
};

function validStar(id: string, limits: Catalogue) {
  if (/^x[0-9]+$/.test(id)) return true;
  const line = /^((?:n\d+-)?[slp])(\d+)-(\d+)$/.exec(id);
  if (line) {
    const table = limits.lines[line[1]] ?? LAZY_STORY_LINE_BOUNDS[line[1]];
    return index(+line[3], table?.[+line[2]]);
  }
  return /^[wgl]\d+$/.test(id) && index(+id.slice(1), limits[id[0] as "w"|"g"|"l"]);
}
function validQuiz(q: unknown) {
  return record(q) && Array.isArray(q.qs) && q.qs.every(record) &&
    index(q.idx, q.qs.length + 1) && Array.isArray(q.answers);
}

function decode(raw: string, limits?: Catalogue) {
  const envelope: unknown = JSON.parse(raw);
  if (!record(envelope)) return null;
  let input = envelope;
  if (envelope.version === 2) {
    const payload = envelope.payload;
    if (envelope.catalogue !== 2 || typeof payload !== "string" || checksum(payload) !== envelope.checksum) return null;
    const parsed: unknown = JSON.parse(payload);
    if (!record(parsed) || parsed.version !== 2) return null;
    unpack(parsed.review);
    unpack(parsed.grammarReview);
    if (record(parsed.skills)) {
      unpack(parsed.skills.hear);
      unpack(parsed.skills.recall);
    }
    if (record(parsed.lexicon) && record(parsed.lexicon.review)) {
      unpack(parsed.lexicon.review);
    }
    input = parsed;
  } else if ("version" in envelope && envelope.version !== 1) return null;
  const safeInput = safeCopy(input);
  const defaults = emptyProgress();
  for (const [key, initial] of Object.entries(defaults)) {
    if (!(key in safeInput) || key === "version") continue;
    const value = safeInput[key];
    if (Array.isArray(initial)) {
      if (!Array.isArray(value)) return null;
      const numeric = key === "done" || key === "points";
      if (!value.every(item => numeric ? Number.isInteger(item) : typeof item === "string")) return null;
    } else if (!record(value)) return null;
  }
  const state: ReturnType<typeof emptyProgress> & Fields = {
    ...defaults,
    ...safeInput,
    version: defaults.version,
  };
  state.review = safeCopy(state.review);
  state.grammarReview = safeCopy(state.grammarReview);
  state.mistakes = safeCopy(state.mistakes);
  state.days = safeCopy(state.days);
  state.groups = safeCopy(state.groups);
  state.daily = safeCopy(state.daily);
  state.sessions = safeCopy(state.sessions);
  state.history = safeCopy(state.history);
  if (!record(state.skills) || !record(state.skills.hear) || !record(state.skills.recall)) return null;
  state.skills = {
    ...safeCopy(state.skills),
    hear: safeCopy(state.skills.hear),
    recall: safeCopy(state.skills.recall),
  };
  const cleanGroups: Fields = {};
  for (const [gid, group] of Object.entries(state.groups)) {
    if (!record(group) || !Array.isArray(group.passed) ||
        !group.passed.every(Number.isInteger) || !record(group.sessions)) return null;
    const cleanSessions = safeCopy(group.sessions);
    if (!Object.values(cleanSessions).every(record)) return null;
    cleanGroups[gid] = { ...safeCopy(group), sessions: cleanSessions };
  }
  state.groups = cleanGroups;
  for (const table of [state.review, state.grammarReview, state.skills.hear,
    state.skills.recall, state.mistakes, state.history, state.sessions, state.daily]) {
    if (!Object.values(table).every(record)) return null;
  }
  if ("weak" in safeInput) {
    if (!record(safeInput.weak)) return null;
    state.weak = safeCopy(safeInput.weak);
  }
  if ("lexicon" in safeInput) {
    const cleanLex = sanitizeLexicon(safeInput.lexicon);
    if (!cleanLex) return null;
    state.lexicon = cleanLex;
  }
  delete state.tombstones;
  if ("tombstones" in safeInput) {
    const cleanTombstones = sanitizeTombstones(safeInput.tombstones);
    if (cleanTombstones) state.tombstones = cleanTombstones;
  }
  delete state.starAdded;
  if ("starAdded" in safeInput) {
    const cleanStarAdded = sanitizeTimestampMap(safeInput.starAdded, STAR_KEY_RE);
    if (Object.keys(cleanStarAdded).length) state.starAdded = cleanStarAdded;
  }
  delete state.companion;
  if ("companion" in safeInput) {
    const cleanCompanion = sanitizeCompanion(safeInput.companion);
    if (cleanCompanion) state.companion = cleanCompanion;
  }
  if (limits) {
    if (!state.stars.every(id => validStar(id, limits)) ||
        !state.done.every(i => index(i, limits.l)) ||
        !state.points.every(i => index(i, limits.g))) return null;
    for (const table of [state.review, state.skills.hear, state.skills.recall, state.grammarReview]) {
      const size = table === state.grammarReview ? limits.g : limits.w;
      if (!Object.keys(table).every(k => isNumericKey(k) && index(+k, size))) return null;
    }
    for (const row of Object.values(state.history))
      if (!record(row) || !index(row.i, limits.l)) return null;
    for (const [id, group] of Object.entries(state.groups)) {
      const count = isNumericKey(id) ? limits.sections[+id] : 0;
      if (!count || !record(group) || !Array.isArray(group.passed) || !record(group.sessions) ||
          !group.passed.every(n => index(n, count)) || new Set(group.passed).size !== group.passed.length ||
          (group.active != null && !index(group.active, count))) return null;
      for (const [n, session] of Object.entries(group.sessions))
        if (!isNumericKey(n) || !index(+n, count) || !record(session) || (session.quiz && !validQuiz(session.quiz))) return null;
    }
  }
  return state;
}

export function encodeProgress(state: ReturnType<typeof emptyProgress>) {
  return encode(state);
}

export function decodeProgress(raw: string, limits?: Catalogue) {
  try {
    return decode(raw, limits);
  } catch {
    return null;
  }
}

function unionStrings(a: readonly string[], b: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of [...a, ...b]) {
    if (typeof item === "string" && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

function unionNumbers(a: readonly number[], b: readonly number[]): number[] {
  return [...new Set([...a, ...b].filter(Number.isInteger))].sort((x, y) => x - y);
}

function cardRank(entry: unknown): [number, number, number] {
  if (!record(entry)) return [0, 0, 0];
  const c = record(entry.card) ? entry.card : null;
  const rev = c && c.last_review != null
    ? (c.last_review instanceof Date ? c.last_review.getTime() : Date.parse(String(c.last_review)))
    : 0;
  const reps = c && Number.isFinite(Number(c.reps)) ? Number(c.reps) : 0;
  const due = Number.isFinite(Number(entry.due)) ? Number(entry.due) : 0;
  return [Number.isFinite(rev) ? rev : 0, reps, due];
}

function pickCard(a: unknown, b: unknown): unknown {
  if (a == null) return b;
  if (b == null) return a;
  const knownA = record(a) && a.known === true;
  const knownB = record(b) && b.known === true;
  if (knownA !== knownB) {
    const knownSide = knownA ? a : b;
    const otherSide = knownA ? b : a;
    const explicitReset =
      record(otherSide) &&
      otherSide.known === false &&
      cardRank(otherSide)[0] > cardRank(knownSide)[0];
    return explicitReset ? otherSide : knownSide;
  }
  const ra = cardRank(a);
  const rb = cardRank(b);
  for (let i = 0; i < 3; i++) {
    if (rb[i] !== ra[i]) return rb[i] > ra[i] ? b : a;
  }
  return a;
}

function mergeCardTable(a: Fields, b: Fields): Fields {
  const out: Fields = safeCopy(a);
  for (const [k, v] of safeEntries(b)) {
    out[k] = pickCard(out[k], v);
  }
  return out;
}

function mergeNumberMap(a: Fields, b: Fields): Record<string, number> {
  const out: Record<string, number> = {};
  for (const src of [a, b]) {
    for (const [k, v] of safeEntries(src)) {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0) {
        out[k] = Math.max(out[k] ?? 0, n);
      }
    }
  }
  return out;
}

function workProgress(w: unknown): number {
  if (!record(w)) return 0;
  let score = 0;
  const step = Number(w.step);
  if (Number.isFinite(step) && step > 0) score += step;
  if (Array.isArray(w.answers)) score += w.answers.filter((v) => v != null).length;
  if (Array.isArray(w.picks)) score += w.picks.filter((v) => v != null).length;
  if (record(w.clozeAnswers)) score += safeEntries(w.clozeAnswers).length;
  if (record(w.tabs)) {
    for (const [, tv] of safeEntries(w.tabs)) {
      if (!record(tv)) continue;
      const tStep = Number(tv.step);
      if (Number.isFinite(tStep) && tStep > 0) score += tStep;
      if (Array.isArray(tv.answers)) score += tv.answers.filter((v) => v != null).length;
    }
  }
  return score;
}

function sessionRank(s: unknown): [number, number, number, number, number] {
  if (!record(s)) return [0, 0, 0, 0, 0];
  const workScore = workProgress(s.work);
  let phaseRank = 0;
  if (record(s.quiz) || s.phase === "quiz") phaseRank = 7;
  else if (record(s.work) && s.phase === "grammar" && workScore > 0) phaseRank = 6;
  else if (s.phase === "reply" || s.phase === "comprehension") phaseRank = 5;
  else if (s.phase === "listen") phaseRank = 4;
  else if (s.phase === "grammar") phaseRank = 3;
  else if (s.phase === "reading" || s.phase === "read") phaseRank = 2;
  else if (s.phase === "words" || Number(s.pos) > 0 || s.flip === true || workScore > 0) phaseRank = 1;
  const quizIdx = record(s.quiz) && Number.isFinite(Number(s.quiz.idx)) ? Number(s.quiz.idx) : 0;
  const quizAns = record(s.quiz) && Array.isArray(s.quiz.answers) ? s.quiz.answers.length : 0;
  const pos = Number.isFinite(Number(s.pos))
    ? Number(s.pos)
    : Number.isFinite(Number(s.sentence))
      ? Number(s.sentence)
      : Number.isFinite(Number(s.at))
        ? Number(s.at)
        : 0;
  return [phaseRank, workScore, quizIdx, quizAns, pos];
}

function pickSession(a: unknown, b: unknown): unknown {
  if (a == null) return b;
  if (b == null) return a;
  const ra = sessionRank(a);
  const rb = sessionRank(b);
  for (let i = 0; i < 5; i++) {
    if (rb[i] !== ra[i]) return rb[i] > ra[i] ? b : a;
  }
  return a;
}

function mergeGroups(a: Fields, b: Fields): Fields {
  const out: Fields = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)].filter(isSafeKey));
  for (const k of keys) {
    const ga = record(a[k]) ? a[k] : null;
    const gb = record(b[k]) ? b[k] : null;
    if (!ga) { out[k] = gb; continue; }
    if (!gb) { out[k] = ga; continue; }
    const passedA = Array.isArray(ga.passed) ? (ga.passed as number[]) : [];
    const passedB = Array.isArray(gb.passed) ? (gb.passed as number[]) : [];
    const passed = unionNumbers(passedA, passedB);
    const passedSet = new Set(passed);
    const sessionsA = record(ga.sessions) ? safeCopy(ga.sessions) : {};
    const sessionsB = record(gb.sessions) ? safeCopy(gb.sessions) : {};
    const sessions: Fields = { ...sessionsA };
    for (const [sk, sv] of safeEntries(sessionsB)) {
      sessions[sk] = pickSession(sessions[sk], sv);
    }
    const actA = typeof ga.active === "number" ? ga.active : null;
    const actB = typeof gb.active === "number" ? gb.active : null;
    let active: number | null = null;
    if (actA != null && actB != null) {
      const aUnpassed = !passedSet.has(actA);
      const bUnpassed = !passedSet.has(actB);
      if (aUnpassed !== bUnpassed) {
        active = aUnpassed ? actA : actB;
      } else if (passedA.length !== passedB.length) {
        active = passedB.length > passedA.length ? actB : actA;
      } else {
        active = Math.max(actA, actB);
      }
    } else {
      active = actA ?? actB;
    }
    const merged: Fields = { passed, sessions };
    if (active != null) merged.active = active;
    out[k] = merged;
  }
  return out;
}

function mergeDays(a: Fields, b: Fields): Fields {
  const out: Fields = {};
  for (const src of [a, b]) {
    for (const [k, v] of safeEntries(src)) {
      if (v === true) {
        if (typeof out[k] !== "number") out[k] = true;
      } else if (typeof v === "number" && Number.isFinite(v) && v > 0) {
        out[k] = typeof out[k] === "number" ? Math.max(out[k] as number, v) : v;
      }
    }
  }
  return out;
}

function mergeDaily(a: Fields, b: Fields): Fields {
  const out: Fields = safeCopy(a);
  for (const [k, v] of safeEntries(b)) {
    const prev = out[k];
    if (!record(prev) || !record(v)) {
      out[k] = v;
      continue;
    }
    if (prev.completed && !v.completed) continue;
    if (v.completed && !prev.completed) {
      out[k] = v;
      continue;
    }
    const ta = Number(prev.at ?? prev.time ?? 0);
    const tb = Number(v.at ?? v.time ?? 0);
    if (ta || tb) {
      out[k] = tb >= ta ? v : prev;
      continue;
    }
    const la = Array.isArray(prev.answers) ? prev.answers.length : Number(prev.idx ?? 0);
    const lb = Array.isArray(v.answers) ? v.answers.length : Number(v.idx ?? 0);
    out[k] = lb > la ? v : prev;
  }
  return out;
}

function mergeTopSessions(a: Fields, b: Fields, doneSet: Set<number>): Fields {
  const out: Fields = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)].filter(isSafeKey))) {
    const m = /^[qf](\d+)$/.exec(k);
    if (m && doneSet.has(Number(m[1]))) continue;
    const va = record(a[k]) ? a[k] : null;
    const vb = record(b[k]) ? b[k] : null;
    if (!va) { if (vb) out[k] = vb; continue; }
    if (!vb) { out[k] = va; continue; }
    const ta = Number(va.at ?? va.time ?? 0);
    const tb = Number(vb.at ?? vb.time ?? 0);
    if (ta || tb) {
      out[k] = tb >= ta ? vb : va;
      continue;
    }
    const rankA = [
      Number.isFinite(Number(va.idx)) ? Number(va.idx) : 0,
      Array.isArray(va.answers) ? va.answers.length : 0,
      Number.isFinite(Number(va.pos)) ? Number(va.pos) : 0,
    ];
    const rankB = [
      Number.isFinite(Number(vb.idx)) ? Number(vb.idx) : 0,
      Array.isArray(vb.answers) ? vb.answers.length : 0,
      Number.isFinite(Number(vb.pos)) ? Number(vb.pos) : 0,
    ];
    let pickB = false;
    for (let i = 0; i < 3; i++) {
      if (rankB[i] !== rankA[i]) { pickB = rankB[i] > rankA[i]; break; }
    }
    out[k] = pickB ? vb : va;
  }
  return out;
}

function mergeHistory(a: Fields, b: Fields, doneSet: Set<number>, mergedGroups: Fields): Fields {
  const out: Fields = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)].filter(isSafeKey))) {
    const va = record(a[k]) ? a[k] : null;
    const vb = record(b[k]) ? b[k] : null;
    if (!va) { if (vb) out[k] = vb; continue; }
    if (!vb) { out[k] = va; continue; }
    const ia = Number(va.i ?? -1);
    const ib = Number(vb.i ?? -1);
    const aDone = doneSet.has(ia);
    const bDone = doneSet.has(ib);
    if (aDone !== bDone) {
      out[k] = aDone ? vb : va;
      continue;
    }
    const ta = Number(va.at ?? va.time ?? 0);
    const tb = Number(vb.at ?? vb.time ?? 0);
    if (ta > 0 && tb > 0 && ta !== tb) {
      out[k] = tb > ta ? vb : va;
      continue;
    }
    if (ib !== ia) {
      out[k] = ib > ia ? vb : va;
      continue;
    }
    const sa = Number(va.step ?? 0);
    const sb = Number(vb.step ?? 0);
    if (sb !== sa) {
      out[k] = sb > sa ? vb : va;
      continue;
    }
    const ga = record(mergedGroups[String(ia)]) && Array.isArray((mergedGroups[String(ia)] as Fields).passed)
      ? ((mergedGroups[String(ia)] as Fields).passed as number[]).length
      : 0;
    const gb = record(mergedGroups[String(ib)]) && Array.isArray((mergedGroups[String(ib)] as Fields).passed)
      ? ((mergedGroups[String(ib)] as Fields).passed as number[]).length
      : 0;
    out[k] = gb > ga ? vb : va;
  }
  return out;
}

function normalizeWeakEntry(v: Fields): { misses: number; correct: number } {
  const rawMisses = Number(v.misses ?? v.miss ?? 0);
  const rawCorrect = Number(v.correct ?? v.hit ?? 0);
  return {
    misses: Number.isFinite(rawMisses) && rawMisses >= 0 ? Math.floor(rawMisses) : 0,
    correct: Number.isFinite(rawCorrect) && rawCorrect >= 0 ? Math.floor(rawCorrect) : 0,
  };
}

function mergeWeak(a: Fields | undefined, b: Fields | undefined): Fields | undefined {
  if (!record(a) && !record(b)) return undefined;
  const out: Fields = {};
  const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})].filter(isSafeKey));
  for (const k of keys) {
    const va = a && record(a[k]) ? normalizeWeakEntry(a[k] as Fields) : null;
    const vb = b && record(b[k]) ? normalizeWeakEntry(b[k] as Fields) : null;
    if (!va) { if (vb) out[k] = vb; continue; }
    if (!vb) { out[k] = va; continue; }
    const totalA = va.misses + va.correct;
    const totalB = vb.misses + vb.correct;
    if (totalB !== totalA) out[k] = totalB > totalA ? vb : va;
    else out[k] = vb.misses > va.misses ? vb : va;
  }
  return out;
}

function mergeLexiconHistory(
  primary: readonly unknown[],
  secondary: readonly unknown[],
): LexiconHistoryItem[] {
  const byKey = new Map<number, number>();
  const out: LexiconHistoryItem[] = [];
  for (const raw of [...primary, ...secondary]) {
    const clean = sanitizeLexiconHistoryEntry(raw);
    if (!clean) continue;
    const prevIdx = byKey.get(clean.id);
    if (prevIdx !== undefined) {
      const prev = out[prevIdx];
      out[prevIdx] = {
        id: prev.id,
        word: prev.word || clean.word,
        kana: prev.kana || clean.kana,
        count: Math.min(Math.max(prev.count, clean.count), MAX_LEXICON_COUNT),
      };
    } else {
      byKey.set(clean.id, out.length);
      out.push(clean);
    }
  }
  return out.slice(0, MAX_LEXICON_HISTORY);
}

function contextScore(entry: LexiconContextEntry): [number, number] {
  const fieldsCount =
    1 + (entry.zh ? 1 : 0) + (entry.clip ? 1 : 0) + (entry.source ? 1 : 0);
  const length =
    entry.jp.length + (entry.zh?.length || 0) + (entry.source?.length || 0);
  return [fieldsCount, length];
}

function mergeContextEntry(
  a: LexiconContextEntry | undefined,
  b: LexiconContextEntry | undefined,
): LexiconContextEntry | undefined {
  if (!a) return b;
  if (!b) return a;
  const ua = a.updatedAt ?? 0;
  const ub = b.updatedAt ?? 0;
  let bWins: boolean;
  if (ua !== ub && (ua > 0 || ub > 0)) {
    bWins = ub > ua;
  } else {
    const sa = contextScore(a);
    const sb = contextScore(b);
    bWins = sb[0] !== sa[0] ? sb[0] > sa[0] : sb[1] >= sa[1];
  }
  const primary = bWins ? b : a;
  const secondary = bWins ? a : b;
  const merged: LexiconContextEntry = { jp: primary.jp };
  const zh = primary.zh || secondary.zh;
  const clip = primary.clip || secondary.clip;
  const source = primary.source || secondary.source;
  const updatedAt = Math.max(ua, ub);
  if (zh) merged.zh = zh;
  if (clip) merged.clip = clip;
  if (source) merged.source = source;
  if (updatedAt > 0) merged.updatedAt = updatedAt;
  return merged;
}

function mergeLexiconContexts(
  aRaw: unknown,
  bRaw: unknown,
  delA: Readonly<Record<string, number>> = {},
  delB: Readonly<Record<string, number>> = {},
): {
  contexts?: Record<string, LexiconContextEntry>;
  tombstones?: Record<string, number>;
} {
  const ca = sanitizeLexiconContexts(aRaw);
  const cb = sanitizeLexiconContexts(bRaw);
  const allKeys = new Set([
    ...Object.keys(cb),
    ...Object.keys(ca),
    ...Object.keys(delA),
    ...Object.keys(delB),
  ]);
  if (!allKeys.size) return {};
  const out: Record<string, LexiconContextEntry> = {};
  const tombstones: Record<string, number> = {};
  let count = 0;
  for (const k of allKeys) {
    const ea = ca[k];
    const eb = cb[k];
    const maxDel = Math.max(delA[k] ?? 0, delB[k] ?? 0);
    if (ea || eb) {
      const maxUpd = Math.max(ea ? (ea.updatedAt ?? 0) : -1, eb ? (eb.updatedAt ?? 0) : -1);
      if (maxDel > 0 && maxDel >= maxUpd) {
        tombstones[k] = maxDel;
        continue;
      }
      if (count >= MAX_LEXICON_CONTEXTS) continue;
      const merged = mergeContextEntry(ea, eb);
      if (merged) {
        out[k] = merged;
        count++;
      }
    } else if (maxDel > 0) {
      tombstones[k] = maxDel;
    }
  }
  return {
    ...(Object.keys(out).length ? { contexts: out } : {}),
    ...(Object.keys(tombstones).length ? { tombstones } : {}),
  };
}

function mergeStarsWithTombstones(
  aStars: readonly string[],
  bStars: readonly string[],
  aAdded: Readonly<Record<string, number>>,
  bAdded: Readonly<Record<string, number>>,
  aDeleted: Readonly<Record<string, number>>,
  bDeleted: Readonly<Record<string, number>>,
): {
  stars: string[];
  starAdded?: Record<string, number>;
  starTombstones?: Record<string, number>;
} {
  const inA = new Set(aStars.filter((s) => typeof s === "string"));
  const inB = new Set(bStars.filter((s) => typeof s === "string"));
  const ordered = unionStrings(aStars, bStars);
  const allDeletedKeys = new Set([...Object.keys(aDeleted), ...Object.keys(bDeleted)]);

  const stars: string[] = [];
  const starAdded: Record<string, number> = {};
  const starTombstones: Record<string, number> = {};

  for (const id of ordered) {
    const maxDel = Math.max(aDeleted[id] ?? 0, bDeleted[id] ?? 0);
    const maxAdd = Math.max(
      inA.has(id) ? (aAdded[id] ?? 0) : -1,
      inB.has(id) ? (bAdded[id] ?? 0) : -1,
    );
    if (maxDel > 0 && maxDel >= maxAdd) {
      starTombstones[id] = maxDel;
      continue;
    }
    stars.push(id);
    if (maxAdd > 0) starAdded[id] = maxAdd;
  }

  for (const id of allDeletedKeys) {
    if (inA.has(id) || inB.has(id)) continue;
    const maxDel = Math.max(aDeleted[id] ?? 0, bDeleted[id] ?? 0);
    if (maxDel > 0) starTombstones[id] = maxDel;
  }

  return {
    stars,
    ...(Object.keys(starAdded).length ? { starAdded } : {}),
    ...(Object.keys(starTombstones).length ? { starTombstones } : {}),
  };
}

function mergeStatMaps(
  a?: Record<string, CompanionStatEntry>,
  b?: Record<string, CompanionStatEntry>,
): Record<string, CompanionStatEntry> | undefined {
  if (!a && !b) return undefined;
  const out: Record<string, CompanionStatEntry> = {};
  const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})].filter(isSafeKey));
  for (const k of keys) {
    const va = a?.[k];
    const vb = b?.[k];
    if (!va) { if (vb) out[k] = { ok: vb.ok, total: vb.total }; continue; }
    if (!vb) { out[k] = { ok: va.ok, total: va.total }; continue; }
    if (vb.total !== va.total) {
      out[k] = vb.total > va.total ? { ok: vb.ok, total: vb.total } : { ok: va.ok, total: va.total };
    } else {
      out[k] = { ok: Math.max(va.ok, vb.ok), total: va.total };
    }
  }
  return Object.keys(out).length ? out : undefined;
}

function mergeReviewDone(
  a?: CompanionReviewDone,
  b?: CompanionReviewDone,
): CompanionReviewDone | undefined {
  if (!a) return b ? { date: b.date, count: b.count, stages: { ...b.stages } } : undefined;
  if (!b) return { date: a.date, count: a.count, stages: { ...a.stages } };
  if (a.date !== b.date) {
    const newer = b.date > a.date ? b : a;
    return { date: newer.date, count: newer.count, stages: { ...newer.stages } };
  }
  const stages: Record<string, number> = {};
  for (const k of new Set([...Object.keys(a.stages), ...Object.keys(b.stages)])) {
    stages[k] = Math.max(a.stages[k] ?? 0, b.stages[k] ?? 0);
  }
  const count = Object.keys(stages).length
    ? Object.values(stages).reduce((acc, n) => acc + n, 0)
    : Math.max(a.count, b.count);
  return { date: a.date, count, stages };
}

function mergeSavedTags(
  a?: Record<string, string[]>,
  b?: Record<string, string[]>,
  liveStars?: ReadonlySet<string>,
): Record<string, string[]> | undefined {
  if (!a && !b) return undefined;
  const out: Record<string, string[]> = {};
  for (const k of new Set([...Object.keys(a || {}), ...Object.keys(b || {})].filter(isSafeKey))) {
    if (liveStars && !liveStars.has(k)) continue;
    const merged = unionStrings(a?.[k] || [], b?.[k] || []).slice(0, MAX_TAGS_PER_ITEM);
    if (merged.length) out[k] = merged;
  }
  return Object.keys(out).length ? out : undefined;
}

function mergeCompanion(
  aRaw: unknown,
  bRaw: unknown,
  liveStars?: ReadonlySet<string>,
): ProgressCompanion | undefined {
  const a = sanitizeCompanion(aRaw);
  const b = sanitizeCompanion(bRaw);
  if (!a && !b) return undefined;
  const out: ProgressCompanion = {};

  // Dojo stats (respect explicit reset timestamp when newer than stat updates)
  const dojoResetAt = Math.max(a?.dojoResetAt ?? 0, b?.dojoResetAt ?? 0);
  const dojoUpdA = a?.dojoUpdatedAt ?? 0;
  const dojoUpdB = b?.dojoUpdatedAt ?? 0;
  const dojoUpdMax = Math.max(dojoUpdA, dojoUpdB);
  const activeDojoA = dojoResetAt > 0 && dojoResetAt >= dojoUpdA ? undefined : a?.dojoStats;
  const activeDojoB = dojoResetAt > 0 && dojoResetAt >= dojoUpdB ? undefined : b?.dojoStats;
  if (dojoResetAt > 0) out.dojoResetAt = dojoResetAt;
  if (dojoUpdMax > 0) out.dojoUpdatedAt = dojoUpdMax;
  const dojoStats = mergeStatMaps(activeDojoA, activeDojoB);
  if (dojoStats) out.dojoStats = dojoStats;

  // Kana Lab stats (respect explicit reset timestamp when newer than stat updates)
  const kanaLabResetAt = Math.max(a?.kanaLabResetAt ?? 0, b?.kanaLabResetAt ?? 0);
  const kanaUpdA = a?.kanaLabUpdatedAt ?? 0;
  const kanaUpdB = b?.kanaLabUpdatedAt ?? 0;
  const kanaUpdMax = Math.max(kanaUpdA, kanaUpdB);
  const activeKanaA = kanaLabResetAt > 0 && kanaLabResetAt >= kanaUpdA ? undefined : a?.kanaLabStats;
  const activeKanaB = kanaLabResetAt > 0 && kanaLabResetAt >= kanaUpdB ? undefined : b?.kanaLabStats;
  if (kanaLabResetAt > 0) out.kanaLabResetAt = kanaLabResetAt;
  if (kanaUpdMax > 0) out.kanaLabUpdatedAt = kanaUpdMax;
  const kanaLabStats = mergeStatMaps(activeKanaA, activeKanaB);
  if (kanaLabStats && Object.values(kanaLabStats).some((s) => s.total > 0)) {
    out.kanaLabStats = kanaLabStats;
  }

  // Daily review target ring
  const reviewDone = mergeReviewDone(a?.reviewDone, b?.reviewDone);
  if (reviewDone) out.reviewDone = reviewDone;

  // LWW learning preferences (newer prefsUpdatedAt wins per field, falling back to other side when unset)
  const ta = a?.prefsUpdatedAt ?? 0;
  const tb = b?.prefsUpdatedAt ?? 0;
  const primary = tb >= ta ? b : a;
  const secondary = tb >= ta ? a : b;
  const maxPrefsAt = Math.max(ta, tb);
  if (maxPrefsAt > 0) out.prefsUpdatedAt = maxPrefsAt;
  if (primary?.dailyGoal ?? secondary?.dailyGoal) out.dailyGoal = primary?.dailyGoal ?? secondary?.dailyGoal;
  if (primary?.vocabBatch ?? secondary?.vocabBatch) out.vocabBatch = primary?.vocabBatch ?? secondary?.vocabBatch;
  if (primary?.shadowGap ?? secondary?.shadowGap) out.shadowGap = primary?.shadowGap ?? secondary?.shadowGap;
  if (primary?.reading || secondary?.reading) {
    out.reading = { ...(secondary?.reading || {}), ...(primary?.reading || {}) };
  }
  if (primary?.voices || secondary?.voices) {
    out.voices = { ...(secondary?.voices || {}), ...(primary?.voices || {}) };
  }
  if (primary?.autoRead ?? secondary?.autoRead) out.autoRead = primary?.autoRead ?? secondary?.autoRead;
  if (primary?.level ?? secondary?.level) out.level = primary?.level ?? secondary?.level;

  const savedTags = mergeSavedTags(a?.savedTags, b?.savedTags, liveStars);
  if (savedTags) out.savedTags = savedTags;

  return Object.keys(out).length ? out : undefined;
}

function mergeLexicon(
  a: unknown,
  b: unknown,
  delCtxA: Readonly<Record<string, number>> = {},
  delCtxB: Readonly<Record<string, number>> = {},
): { lexicon?: Fields; contextTombstones?: Record<string, number> } {
  const la = record(a) ? a : null;
  const lb = record(b) ? b : null;
  const ctxMerged = mergeLexiconContexts(la?.contexts, lb?.contexts, delCtxA, delCtxB);
  if (!la && !lb) {
    return ctxMerged.tombstones ? { contextTombstones: ctxMerged.tombstones } : {};
  }
  const ha = la && Array.isArray(la.history) ? la.history : [];
  const hb = lb && Array.isArray(lb.history) ? lb.history : [];
  const out: Fields = { history: mergeLexiconHistory(hb, ha) };
  if ((la && record(la.cards)) || (lb && record(lb.cards))) {
    const cards: Fields = {};
    for (const src of [la && record(la.cards) ? la.cards : {}, lb && record(lb.cards) ? lb.cards : {}]) {
      for (const [k, v] of safeEntries(src)) {
        const tuple = sanitizeLexiconCardTuple(v);
        if (tuple) cards[k] = tuple;
      }
    }
    if (Object.keys(cards).length) out.cards = cards;
  }
  if ((la && record(la.review)) || (lb && record(lb.review))) {
    out.review = mergeCardTable(
      la && record(la.review) ? la.review : {},
      lb && record(lb.review) ? lb.review : {},
    );
  }
  if (ctxMerged.contexts) out.contexts = ctxMerged.contexts;
  return {
    lexicon: out,
    ...(ctxMerged.tombstones ? { contextTombstones: ctxMerged.tombstones } : {}),
  };
}

export function mergeProgress(
  a: ReturnType<typeof emptyProgress> & Fields,
  b: ReturnType<typeof emptyProgress> & Fields,
) {
  const done = unionNumbers(a.done || [], b.done || []);
  const doneSet = new Set(done);
  const groups = mergeGroups(a.groups || {}, b.groups || {});
  const mistakes: Fields = {};
  for (const src of [a.mistakes || {}, b.mistakes || {}]) {
    for (const [k, v] of safeEntries(src)) {
      if (record(v)) mistakes[k] = v;
    }
  }

  const tombA = sanitizeTombstones(a.tombstones);
  const tombB = sanitizeTombstones(b.tombstones);
  const starAddedA = sanitizeTimestampMap(a.starAdded, STAR_KEY_RE);
  const starAddedB = sanitizeTimestampMap(b.starAdded, STAR_KEY_RE);
  const starMerged = mergeStarsWithTombstones(
    a.stars || [],
    b.stars || [],
    starAddedA,
    starAddedB,
    tombA?.stars || {},
    tombB?.stars || {},
  );

  const merged: ReturnType<typeof emptyProgress> & Fields = {
    ...emptyProgress(),
    version: 2,
    stars: starMerged.stars,
    done,
    points: unionNumbers(a.points || [], b.points || []),
    heard: unionStrings(a.heard || [], b.heard || []),
    topics: unionStrings(a.topics || [], b.topics || []),
    skills: {
      hear: mergeCardTable(a.skills?.hear || {}, b.skills?.hear || {}),
      recall: mergeCardTable(a.skills?.recall || {}, b.skills?.recall || {}),
    },
    review: mergeCardTable(a.review || {}, b.review || {}),
    grammarReview: mergeCardTable(a.grammarReview || {}, b.grammarReview || {}),
    mistakes,
    days: mergeDays(a.days || {}, b.days || {}),
    groups,
    daily: mergeDaily(a.daily || {}, b.daily || {}),
    sessions: mergeTopSessions(a.sessions || {}, b.sessions || {}, doneSet),
    history: mergeHistory(a.history || {}, b.history || {}, doneSet, groups),
  };
  if (starMerged.starAdded) merged.starAdded = starMerged.starAdded;
  const weak = mergeWeak(record(a.weak) ? a.weak : undefined, record(b.weak) ? b.weak : undefined);
  if (weak) merged.weak = weak;
  const lexMerged = mergeLexicon(a.lexicon, b.lexicon, tombA?.contexts || {}, tombB?.contexts || {});
  if (lexMerged.lexicon) merged.lexicon = lexMerged.lexicon;

  const tombstones: ProgressTombstones = {};
  if (starMerged.starTombstones) tombstones.stars = starMerged.starTombstones;
  if (lexMerged.contextTombstones) tombstones.contexts = lexMerged.contextTombstones;
  if (tombstones.stars || tombstones.contexts) merged.tombstones = tombstones;

  const companion = mergeCompanion(a.companion, b.companion, new Set(starMerged.stars));
  if (companion) merged.companion = companion;
  return merged;
}

export function mergeStudyTimes(
  a: Record<string, number> | null | undefined,
  b: Record<string, number> | null | undefined,
): Record<string, number> {
  return mergeNumberMap(record(a) ? a : {}, record(b) ? b : {});
}

type Slot = "manual" | "previous";
type Store = Pick<Storage, "getItem" | "setItem"> & { flush?(): Promise<void> };
export function openProgress(storage: () => Store, key: string, limits?: Catalogue) {
  let raw: string | null = null;
  let protectedVersion = false;
  let conflict = false;
  let quotaExceeded = false;
  function load() {
    try {
      raw = storage().getItem(key);
      if (raw === null) return emptyProgress();
      const header = JSON.parse(raw);
      protectedVersion = record(header) && (
        ("version" in header && ![1, 2].includes(Number(header.version))) ||
        (header.version === 2 && header.catalogue !== 2)
      );
      return decode(raw, limits);
    } catch {
      return null;
    }
  }
  const loaded = load();
  const state = loaded ?? emptyProgress();
  const slotKey = (slot: Slot) => key + "-" + slot;
  function snapshot(slot: Slot) {
    try {
      const copy = JSON.parse(storage().getItem(slotKey(slot)) ?? "null");
      if (copy && Number.isFinite(copy.time) && typeof copy.raw === "string" && decode(copy.raw, limits))
        return { time: Number(copy.time), raw: String(copy.raw) };
    } catch { /* Invalid snapshots cannot be restored. */ }
    return null;
  }
  function unchanged() {
    if (conflict) return false;
    conflict = raw !== storage().getItem(key);
    return !conflict;
  }
  function write(slot: Slot, content: string) {
    storage().setItem(slotKey(slot), JSON.stringify({ time: Date.now(), raw: content }));
  }
  function commit(next: string) {
    if (!unchanged()) return false;
    if (raw === next) return true;
    quotaExceeded = false;
    if (raw !== null) {
      if (loaded) {
        try {
          write("previous", raw);
        } catch (err) {
          // Prioritize preserving the main record when storage is nearly full.
          if (!isQuotaError(err)) throw err;
        }
      } else {
        storage().setItem(key + "-damaged", raw);
      }
    }
    try {
      storage().setItem(key, next);
    } catch (err) {
      if (isQuotaError(err)) {
        quotaExceeded = true;
        return false;
      }
      throw err;
    }
    raw = next;
    return true;
  }
  return {
    state,
    readOnly: !loaded,
    flush: () => storage().flush?.() ?? Promise.resolve(),
    get conflict() { return conflict; },
    get quotaExceeded() { return quotaExceeded; },
    save() {
      try { return !!loaded && commit(encode(state)); }
      catch (err) {
        if (isQuotaError(err)) quotaExceeded = true;
        return false;
      }
    },
    backup() {
      try {
        if (!loaded || !unchanged()) return false;
        quotaExceeded = false;
        write("manual", encode(state));
        return true;
      } catch (err) {
        if (isQuotaError(err)) quotaExceeded = true;
        return false;
      }
    },
    backupTime(slot: Slot) { return protectedVersion ? null : snapshot(slot)?.time; },
    exportRaw() {
      try { return encode(state); }
      catch { return null; }
    },
    importMerged(incomingRaw: string) {
      try {
        if (protectedVersion || !loaded) return null;
        const incoming = decode(incomingRaw, limits);
        if (!incoming) return null;
        const merged = mergeProgress(state, incoming);
        const encoded = encode(merged);
        if (!commit(encoded)) return null;
        // Followed by reload so all reactive views hydrate from the merged state.
        conflict = true;
        return encoded;
      } catch {
        return null;
      }
    },
    mergeLive(incomingRaw: string) {
      try {
        if (protectedVersion || !loaded) return null;
        const incoming = decode(incomingRaw, limits);
        if (!incoming) return null;
        const merged = mergeProgress(state, incoming);
        const encoded = encode(merged);
        if (!commit(encoded)) return null;
        for (const k of Object.keys(state)) {
          if (!(k in merged)) delete (state as Fields)[k];
        }
        Object.assign(state, merged);
        return encoded;
      } catch {
        return null;
      }
    },
    restore(slot: Slot) {
      try {
        const copy = snapshot(slot);
        if (protectedVersion || !copy || !commit(copy.raw)) return false;
        // A restore is followed by reload. Invalidate this writer immediately.
        conflict = true;
        return true;
      } catch { return false; }
    },
  };
}

function filterIndexTable(table: Fields, limit?: number): Fields {
  const out: Fields = {};
  for (const [k, v] of safeEntries(table)) {
    if (!record(v) || !isNumericKey(k)) continue;
    if (limit != null && !index(+k, limit)) continue;
    out[k] = v;
  }
  return out;
}

// Carry over stable word/grammar/kana/activity records when moving from N5 v2 to N5 v3,
// while isolating v2 broadcast-club lesson/section/sentence bookmarks.
export function migrateV2ToV3(storage: () => Store, oldKey: string, newKey: string, limits?: Catalogue) {
  try {
    const store = storage();
    if (store.getItem(newKey) !== null) return false;
    const raw = store.getItem(oldKey);
    if (!raw) return false;
    const old = decode(raw);
    if (!old) return false;

    const cleanGroups: Fields = {};
    for (const [id, group] of safeEntries(old.groups)) {
      if (!isNumericKey(id) || +id < 24 || !record(group)) continue;
      if (limits && !index(+id, limits.l)) continue;
      const count = limits ? limits.sections[+id] : undefined;
      if (limits && !count) continue;
      const passedRaw = Array.isArray(group.passed) ? group.passed : [];
      const passed = [...new Set(
        passedRaw.filter((n): n is number => Number.isInteger(n) && (count == null || index(n, count))),
      )];
      const sessions: Fields = {};
      if (record(group.sessions)) {
        for (const [n, session] of safeEntries(group.sessions)) {
          if (!isNumericKey(n) || !record(session)) continue;
          if (count != null && !index(+n, count)) continue;
          if (session.quiz && !validQuiz(session.quiz)) continue;
          sessions[n] = session;
        }
      }
      const nextGroup: Fields = { passed, sessions };
      if (group.active != null && (count == null || index(group.active, count))) {
        nextGroup.active = group.active;
      }
      cleanGroups[id] = nextGroup;
    }

    const cleanHistory: Fields = {};
    for (const [s, h] of safeEntries(old.history)) {
      if (!isNumericKey(s) || +s <= 0 || !record(h)) continue;
      if (limits && !index(h.i, limits.l)) continue;
      cleanHistory[s] = h;
    }

    const lessonMistakeTypes = new Set(["story", "read", "listen", "focus", "dictation", "meaning"]);
    const cleanMistakes: Fields = {};
    for (const [k, m] of safeEntries(old.mistakes)) {
      if (!record(m)) continue;
      const t = typeof m.type === "string" ? m.type : "";
      if (lessonMistakeTypes.has(t) && typeof m.i === "number" && m.i < 24) continue;
      if (limits) {
        if (t === "word" && !index(m.i, limits.w)) continue;
        if (t === "point" && !index(m.i, limits.g)) continue;
        if (lessonMistakeTypes.has(t) && !index(m.i, limits.l)) continue;
      }
      cleanMistakes[k] = m;
    }

    const cleanDaily: Fields = {};
    for (const [k, d] of safeEntries(old.daily)) {
      if (!record(d)) continue;
      if (d.stage === 0 || (!("-s" in d) && !/-s[1-3]$/.test(k))) continue;
      cleanDaily[k] = d;
    }

    const next: ReturnType<typeof emptyProgress> & Fields = {
      ...old,
      stars: old.stars.filter((id) => {
        if (/^[wgx]/.test(id)) return !limits || validStar(id, limits);
        const m = /^([lp])(\d+)/.exec(id);
        if (!m) return false;
        const ok = m[1] === "l" ? +m[2] >= 24 : +m[2] >= 96;
        return ok && (!limits || validStar(id, limits));
      }),
      done: old.done.filter((i) => i >= 24 && (!limits || index(i, limits.l))),
      points: old.points.filter((i) => !limits || index(i, limits.g)),
      review: filterIndexTable(old.review, limits?.w),
      grammarReview: filterIndexTable(old.grammarReview, limits?.g),
      skills: {
        hear: filterIndexTable(old.skills.hear, limits?.w),
        recall: filterIndexTable(old.skills.recall, limits?.w),
      },
      groups: cleanGroups,
      history: cleanHistory,
      mistakes: cleanMistakes,
      daily: cleanDaily,
      sessions: {},
    };
    const encoded = encode(next);
    if (limits && !decode(encoded, limits)) return false;
    store.setItem(newKey, encoded);
    store.flush?.().catch(() => {});
    return true;
  } catch {
    return false;
  }
}
