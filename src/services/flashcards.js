// Flashcard Session Management and Spaced-Repetition Grading.
import {
  allStageWords,
  courseWords,
  firstWords,
  inStage,
  owners,
  PLAN,
  STAGES,
  WORDS,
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
  vocabBatchRef,
} from "../stores/useAppStore.ts";
import { stopSound } from "../stores/useAudioStore.ts";
import { getN5VocabPack, selectVocabBatch } from "../domain/vocabBook.ts";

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
  if (mode === "pack") {
    const allIds = allStageWords(0);
    const coreSet = new Set(inStage("w", 0));
    const pack = getN5VocabPack(uiState.part, allIds, WORDS, coreSet);
    const dueSet = new Set(dueCards().filter((x) => typeof x === "number"));
    const ids = pack
      ? selectVocabBatch(pack.ids, db.review, dueSet, vocabBatchRef.value)
      : [];
    uiState.flash = {
      ids,
      idx: 0,
      flip: false,
      again: [],
      mode: "pack",
      lesson: null,
      packId: pack?.id || "",
      packTitle: pack?.title || "词汇书",
    };
    return;
  }
  if (mode === "all-n5") {
    const allIds = allStageWords(0);
    const dueSet = new Set(dueCards().filter((x) => typeof x === "number"));
    const ids = selectVocabBatch(allIds, db.review, dueSet, vocabBatchRef.value);
    uiState.flash = {
      ids,
      idx: 0,
      flip: false,
      again: [],
      mode: "all-n5",
      lesson: null,
      packTitle: "N5 全部词库",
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
  const idsToLearn =
    mode === "saved" ? queue : queue.slice(0, vocabBatchRef.value);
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
