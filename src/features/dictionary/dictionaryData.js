// Pure Dictionary Progress & History Data Helpers.
// All functions accept `db` explicitly to avoid circular imports with useAppStore.ts.
import { icon } from "../../utils/icons.js";
import { esc, wordLabel } from "../../utils/text.js";
import { Review } from "../../domain/review.ts";

const CONTEXT_KEY_RE = /^(?:w?\d{1,9})$/;
const CLIP_KEY_RE = /^[a-z0-9_-]{1,32}$/i;
const MAX_CONTEXTS = 200;

export function lexiconState(db) {
  return (db.lexicon ??= { history: [] });
}

export function lexiconContexts(db) {
  return (lexiconState(db).contexts ??= {});
}

function cleanText(raw, maxLen) {
  return String(raw ?? "")
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

export function sanitizeContext(raw) {
  if (!raw || typeof raw !== "object") return null;
  const jp = cleanText(raw.jp, 240);
  if (!jp) return null;
  const zh = cleanText(raw.zh, 240);
  const source = cleanText(raw.source, 80);
  const clipRaw = typeof raw.clip === "string" ? raw.clip.trim() : "";
  const clip = CLIP_KEY_RE.test(clipRaw) ? clipRaw : "";
  return {
    jp,
    ...(zh ? { zh } : {}),
    ...(clip ? { clip } : {}),
    ...(source ? { source } : {}),
  };
}

export function entryContextKey(x, courseWordId) {
  if (courseWordId >= 0) return "w" + courseWordId;
  if (x && x.id != null) return String(x.id);
  return "";
}

export function getEntryContext(db, key) {
  if (!db || typeof key !== "string" || !CONTEXT_KEY_RE.test(key)) return null;
  const raw = lexiconState(db).contexts?.[key];
  return sanitizeContext(raw);
}

export function saveEntryContext(db, save, key, context) {
  if (!db || typeof key !== "string" || !CONTEXT_KEY_RE.test(key)) return false;
  const clean = sanitizeContext(context);
  if (!clean) return false;
  const map = lexiconContexts(db);
  delete map[key];
  map[key] = clean;
  const keys = Object.keys(map);
  if (keys.length > MAX_CONTEXTS) {
    for (const oldKey of keys.slice(0, keys.length - MAX_CONTEXTS)) {
      delete map[oldKey];
    }
  }
  save?.();
  return true;
}

export function extraQueue(db) {
  return (lexiconState(db).review ??= {});
}

export function dueLexiconCards(db) {
  return Review.due(extraQueue(db)).map((id) => "x" + id);
}

export function lexiconCard(db, id) {
  return lexiconState(db).cards?.[id.slice(1)];
}

export function rememberEntry(db, save, x) {
  if (!db || !x) return;
  const data = lexiconState(db);
  const old = data.history.find((t) => t.id === x.id);
  data.history = [
    { word: x.word, kana: x.kana, id: x.id, count: (old?.count || 0) + 1 },
    ...data.history.filter((t) => t.id !== x.id),
  ].slice(0, 100);
  save();
}

export function clearHistory(db, save) {
  if (!db) return;
  lexiconState(db).history = [];
  save();
}

export function keepEntry(db, x) {
  if (!db || !x) return;
  const cards = (lexiconState(db).cards ??= {});
  cards[x.id] = [x.word, x.kana, x.senses[0][0]];
}

export function addEntryToReview(db, save, x, courseWordId, context = null) {
  if (!db || !x) return { added: false, savedContext: false };
  const outside = !(courseWordId >= 0);
  const id = outside ? x.id : courseWordId;
  if (outside) keepEntry(db, x);
  const queue = outside ? extraQueue(db) : db.review;
  queue[id] ??= { level: 0, due: Date.now() };
  let savedContext = false;
  if (context) {
    const ctxKey = entryContextKey(x, courseWordId);
    savedContext = saveEntryContext(db, null, ctxKey, context);
  }
  save();
  return { added: true, savedContext };
}

export function savedRowInnerHtml(db, key) {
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
