// Flashcard Session Management, Rendering, and Spaced-Repetition Grading.
import { icon } from "../utils/icons.js";
import { aud, btn, esc, wordLabel } from "../utils/text.js";
import {
  courseWords,
  firstWords,
  inStage,
  levelOf,
  owners,
  PLAN,
  STAGES,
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
import { stopSound } from "../stores/audioStore.js";
import { lexiconCard } from "../features/dictionary/dictionaryData.js";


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
