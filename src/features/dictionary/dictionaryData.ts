// Pure Dictionary Progress & History Data Helpers.
// All functions accept `db` explicitly to avoid circular imports with useAppStore.ts.
import { icon } from "../../utils/icons.ts";
import { esc, wordLabel } from "../../utils/text.ts";
import { Review } from "../../domain/review.ts";

export interface MinedContext {
  jp: string;
  zh?: string;
  clip?: string;
  source?: string;
  updatedAt?: number;
}

const CONTEXT_KEY_RE = /^(?:w?\d{1,9})$/;
const CLIP_KEY_RE = /^[a-z0-9_-]{1,32}$/i;
export const MAX_CONTEXTS = 2000;
export const CONTEXT_WARN_THRESHOLD = 1800;

export function lexiconState(db: any) {
  return (db.lexicon ??= { history: [] });
}

export function lexiconContexts(db: any): Record<string, MinedContext> {
  return (lexiconState(db).contexts ??= {});
}

function cleanText(raw: unknown, maxLen: number): string {
  return String(raw ?? "")
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

export function sanitizeContext(raw: unknown): MinedContext | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const jp = cleanText(obj.jp, 240);
  if (!jp) return null;
  const zh = cleanText(obj.zh, 240);
  const source = cleanText(obj.source, 80);
  const clipRaw = typeof obj.clip === "string" ? obj.clip.trim() : "";
  const clip = CLIP_KEY_RE.test(clipRaw) ? clipRaw : "";
  const updatedAt =
    typeof obj.updatedAt === "number" && Number.isFinite(obj.updatedAt) && obj.updatedAt > 0
      ? Math.floor(obj.updatedAt)
      : undefined;
  return {
    jp,
    ...(zh ? { zh } : {}),
    ...(clip ? { clip } : {}),
    ...(source ? { source } : {}),
    ...(updatedAt ? { updatedAt } : {}),
  };
}

export function getContextCapacity(db: any) {
  const count = Object.keys(db?.lexicon?.contexts || {}).length;
  return {
    count,
    limit: MAX_CONTEXTS,
    nearLimit: count >= CONTEXT_WARN_THRESHOLD,
    full: count >= MAX_CONTEXTS,
  };
}

export function entryContextKey(x: any, courseWordId: number): string {
  if (courseWordId >= 0) return "w" + courseWordId;
  if (x && x.id != null) return String(x.id);
  return "";
}

export function getEntryContext(db: any, key: string): MinedContext | null {
  if (!db || typeof key !== "string" || !CONTEXT_KEY_RE.test(key)) return null;
  const raw = lexiconState(db).contexts?.[key];
  return sanitizeContext(raw);
}

export function saveEntryContext(
  db: any,
  save: (() => void) | null | undefined,
  key: string,
  context: unknown,
  now = Date.now(),
): boolean {
  if (!db || typeof key !== "string" || !CONTEXT_KEY_RE.test(key)) return false;
  const clean = sanitizeContext(context);
  if (!clean) return false;
  const map = lexiconContexts(db);
  const exists = Object.prototype.hasOwnProperty.call(map, key);
  if (!exists && Object.keys(map).length >= MAX_CONTEXTS) {
    return false;
  }
  const ts = Math.floor(now);
  delete map[key];
  map[key] = { ...clean, updatedAt: clean.updatedAt ?? ts };
  if (db.tombstones?.contexts) {
    delete db.tombstones.contexts[key];
  }
  save?.();
  return true;
}

export function deleteEntryContext(
  db: any,
  save: (() => void) | null | undefined,
  key: string,
  now = Date.now(),
): boolean {
  if (!db || typeof key !== "string" || !CONTEXT_KEY_RE.test(key)) return false;
  const map = lexiconState(db).contexts;
  if (!map || !Object.prototype.hasOwnProperty.call(map, key)) return false;
  delete map[key];
  const tombstones = (db.tombstones ??= {});
  const ctxTombs = (tombstones.contexts ??= {});
  ctxTombs[key] = Math.floor(now);
  save?.();
  return true;
}

export function extraQueue(db: any): Record<string, any> {
  return (lexiconState(db).review ??= {});
}

export function dueLexiconCards(db: any): string[] {
  return Review.due(extraQueue(db)).map((id) => "x" + id);
}

export function lexiconCard(db: any, id: string): [string, string, string] | undefined {
  return lexiconState(db).cards?.[id.slice(1)];
}

export function rememberEntry(db: any, save: () => void, x: any): void {
  if (!db || !x) return;
  const data = lexiconState(db);
  const old = data.history.find((t: any) => t.id === x.id);
  data.history = [
    { word: x.word, kana: x.kana, id: x.id, count: (old?.count || 0) + 1 },
    ...data.history.filter((t: any) => t.id !== x.id),
  ].slice(0, 100);
  save();
}

export function clearHistory(db: any, save: () => void): void {
  if (!db) return;
  lexiconState(db).history = [];
  save();
}

export function keepEntry(db: any, x: any): void {
  if (!db || !x) return;
  const cards = (lexiconState(db).cards ??= {});
  cards[x.id] = [x.word, x.kana, x.senses[0][0]];
}

export function addEntryToReview(
  db: any,
  save: () => void,
  x: any,
  courseWordId: number,
  context: unknown = null,
) {
  if (!db || !x) return { added: false, savedContext: false, contextFull: false };
  const outside = !(courseWordId >= 0);
  const id = outside ? x.id : courseWordId;
  if (outside) keepEntry(db, x);
  const queue = outside ? extraQueue(db) : db.review;
  queue[id] ??= { level: 0, due: Date.now() };
  let savedContext = false;
  let contextFull = false;
  if (context) {
    const ctxKey = entryContextKey(x, courseWordId);
    const cap = getContextCapacity(db);
    const hasExisting = Boolean(ctxKey && lexiconState(db).contexts?.[ctxKey]);
    savedContext = saveEntryContext(db, null, ctxKey, context);
    contextFull = !savedContext && !hasExisting && cap.full;
  }
  save();
  const after = getContextCapacity(db);
  return {
    added: true,
    savedContext,
    contextFull,
    contextCount: after.count,
    contextLimit: after.limit,
  };
}

export function savedRowInnerHtml(db: any, key: string): string {
  const row = lexiconCard(db, key);
  if (!row) return "";
  const [word, kana, meaning] = row;
  const entryId = key.slice(1);
  const starred = db.stars.includes(key);
  const starBtn =
    '<button class="linkbtn' +
    (starred ? " on" : "") +
    '" data-do="star:' +
    key +
    '" aria-label="' +
    (starred ? "取消收藏" : "收藏") +
    '" aria-pressed="' +
    starred +
    '">' +
    icon("bookmark") +
    "</button>";
  return (
    `<button data-lookup="${esc(word)}" data-entry="${esc(entryId)}">` +
    `<small class="tiny">词典 · </small>` +
    `<strong>${wordLabel(word, word, kana, entryId)}</strong>` +
    `<small class="reading">${wordLabel(kana, word, kana, entryId)} · ${esc(meaning)}</small>` +
    `</button><span class="push"></span>${starBtn}`
  );
}
