// Flashcard Session Management, Rendering, and Spaced-Repetition Grading.
import { icon } from "../utils/icons.js";
import { aud, back, btn, esc, head, link, pad, wordLabel } from "../utils/text.js";
import {
  courseWords,
  extensionFor,
  firstWords,
  inStage,
  levelOf,
  owners,
  PLAN,
  STAGES,
  unitName,
  WORDS,
} from "../stores/courseStore.js";
import {
  activity,
  cardClip,
  db,
  dueCards,
  filterRef,
  scheduleWord,
  stageRef,
  star,
  trackWord,
  uiState,
} from "../stores/progressStore.js";
import { autoButton, stopSound } from "../stores/audioStore.js";
import { lexiconCard } from "../features/dictionary/dictionaryData.js";
import { wordScene } from "./readerViews.js";


let _render = () => {};
export function bindFlashHooks({ render }) {
  if (render) _render = render;
}

export function startFlash(mode) {
  if (mode === "course" && /^\d+$/.test(uiState.part) && PLAN[+uiState.part]) {
    const ids = [...new Set(courseWords(+uiState.part))];
    uiState.flash = {
      ids,
      idx: 0,
      flip: false,
      again: [],
      mode,
      lesson: +uiState.part,
    };
    return;
  }
  const s =
    filterRef.value === "all" ? stageRef.value : STAGES.indexOf(filterRef.value);
  const ids = [
    ...new Set([
      ...firstWords.filter((i) => owners.w[i] === s),
      ...inStage("w", s),
    ]),
  ];
  const due = dueCards(),
    fresh = ids.filter((i) => !db.review[i]);
  const queue =
    mode === "saved"
      ? db.stars
          .filter((k) => /^[wx]/.test(k))
          .map((k) => (k[0] === "x" ? k : +k.slice(1)))
      : mode === "due"
        ? due
        : [...due, ...fresh];
  const idsToLearn = mode === "saved" ? queue : queue.slice(0, 12);
  uiState.flash = {
    ids: idsToLearn,
    idx: 0,
    flip: false,
    again: [],
    mode,
    lesson: null,
  };
}

export function wordCard(id, revealed, action, example, extension) {
  const clip = cardClip(id),
    external = clip.startsWith("x");
  const [word, reading, meaning] = external ? lexiconCard(db, id) : WORDS[id];
  const left = revealed
    ? btn("还不熟", action + ":0")
    : btn("查看释义", action === "learn" ? "reveal" : "flip");
  return (
    '<div class="panel-head" data-speak="' +
    clip +
    '"><span class="en">' +
    (external ? "词典" : levelOf("w", id)) +
    " VOCABULARY</span>" +
    star(clip, true) +
    '</div><div class="studybox word-card' +
    (extension ? " extension-card" : "") +
    '"><div class="word-body"><div class="word-copy"><div class="big" lang="ja">' +
    wordLabel(word, word, reading, external ? clip.slice(1) : "") +
    '</div><div class="sub">' +
    (word === reading
      ? ""
      : wordLabel(reading, word, reading, external ? clip.slice(1) : "") + " ") +
    aud(clip) +
    "</div>" +
    (revealed
      ? (extension
          ? '<small class="extension-label">扩展词 · ' +
            esc(extension.scene) +
            "</small>"
          : "") +
        '<div class="meaning">' +
        esc(meaning) +
        "</div>" +
        example() +
        (owners.w[id] === 0
          ? `<small class="skill-time">认词 ${Review.clock(db.review[id])}　听写 ${Review.clock(db.skills.hear[id])}　回忆 ${Review.clock(db.skills.recall[id])}</small>`
          : "")
      : "") +
    '</div></div><div class="actions center">' +
    left +
    btn(icon("check") + "记住了", action + ":1", "primary") +
    "</div></div>"
  );
}

export function flashPage() {
  if (!uiState.flash) startFlash(uiState.arg);
  const f = uiState.flash,
    i = f.ids[f.idx];
  const course = f.mode === "course";
  const returnUrl = course ? "lessons" : f.mode === "saved" ? "saved" : "words";
  const returnLabel = course ? "课程" : f.mode === "saved" ? "收藏" : "返回词库";
  const header =
    back(returnLabel, returnUrl) +
    head(course ? unitName(f.lesson) + " · 单词" : "单词记忆", "FLASHCARDS");
  if (i === undefined) {
    return (
      '<div class="narrow">' +
      header +
      '<div class="panel studybox"><h2>' +
      (f.ids.length ? "本组复习完成" : "当前没有待学词卡") +
      '</h2><p class="hint">' +
      (f.ids.length
        ? "已根据回忆结果安排下次复习。"
        : "可以去词库浏览词条，或练习收藏的单词。") +
      '</p><div class="actions center">' +
      (f.again.length ? btn("再练不熟的词", "retry-flash", "primary") : "") +
      (!f.mode && f.ids.length ? btn("下一组", "new-flash") : "") +
      (course
        ? link("阅读课文", "lesson/" + f.lesson, "btn primary")
        : link(returnLabel, returnUrl)) +
      "</div></div></div>"
    );
  }
  return (
    '<div class="narrow">' +
    header +
    '<div class="section-tools" data-speak="' +
    cardClip(i) +
    '"><span>词卡</span>' +
    autoButton() +
    "</div>" +
    '<div class="progresslabel"><span>本组进度</span><span>' +
    pad(f.idx + 1) +
    " / " +
    pad(f.ids.length) +
    '</span></div><div class="progressbar"><i style="width:' +
    (100 * f.idx) / f.ids.length +
    '%"></i></div><div class="panel above">' +
    wordCard(
      i,
      f.flip,
      "grade",
      () => (typeof i === "string" ? "" : wordScene(i, f.lesson)),
      extensionFor(i, f.lesson),
    ) +
    "</div></div>"
  );
}

export function grade(ok) {
  const f = uiState.flash;
  const i = f.ids[f.idx];
  trackWord(i, ok);
  scheduleWord(i, ok);
  if (!ok) f.again.push(i);
  f.idx++;
  f.flip = false;
  activity();
  stopSound();
  _render(false);
}
