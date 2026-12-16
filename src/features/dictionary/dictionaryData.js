// Pure Dictionary Progress & History Data Helpers.
// All functions accept `db` explicitly to avoid circular imports with useAppStore.ts.
import { icon } from "../../utils/icons.js";
import { aud, esc, wordLabel } from "../../utils/text.js";
import { Review } from "../../domain/review.ts";

export function lexiconState(db) {
  return (db.lexicon ??= { history: [] });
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

export function addEntryToReview(db, save, x, courseWordId) {
  if (!db || !x) return;
  const outside = !(courseWordId >= 0);
  const id = outside ? x.id : courseWordId;
  if (outside) keepEntry(db, x);
  const queue = outside ? extraQueue(db) : db.review;
  queue[id] ??= { level: 0, due: Date.now() };
  save();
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
    `<button data-lookup="${esc(word)}" data-entry="${entryId}">` +
    `<small class="tiny">词典 · </small>` +
    `<strong>${wordLabel(word, word, kana, entryId)}</strong>` +
    `<small class="reading">${wordLabel(kana, word, kana, entryId)} · ${esc(meaning)}</small>` +
    `</button><span class="push"></span>${aud(key)}${starBtn}`
  );
}
