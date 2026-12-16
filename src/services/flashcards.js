// Flashcard Session Management and Spaced-Repetition Grading.
import {
  courseWords,
  firstWords,
  inStage,
  owners,
  PLAN,
  STAGES,
} from "../stores/courseStore.js";
import {
  activity,
  db,
  dueCards,
  filterRef,
  requestRender,
  scheduleWord,
  stageRef,
  trackWord,
  uiState,
} from "../stores/useAppStore.ts";
import { stopSound } from "../stores/useAudioStore.ts";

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
  requestRender(false);
}
