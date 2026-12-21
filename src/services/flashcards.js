// Flashcard Session Management and Spaced-Repetition Grading.
import {
  allStageWords,
  courseWords,
  firstWords,
  inStage,
  offsets,
  owners,
  PLAN,
  STAGES,
  WORDS,
} from "../stores/courseStore.js";
import {
  activity,
  dailyReviewSummary,
  db,
  dueCards,
  dueCardsForStage,
  filterRef,
  masterWord,
  recordDailyReview,
  requestRender,
  scheduleWord,
  stageRef,
  trackWord,
  uiState,
  vocabBatchRef,
} from "../stores/useAppStore.ts";
import { stopSound } from "../stores/useAudioStore.ts";
import { getVocabPack, selectVocabBatch } from "../domain/vocabBook.ts";
import { N4_DIALOGUE_WORD_IDS } from "../domain/levels/n4/wordGuide.ts";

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
    const s = stageRef.value >= 0 && stageRef.value <= 3 ? stageRef.value : 0;
    const wOff = offsets[s]?.w || 0;
    const allIds = allStageWords(s);
    const coreSet =
      s === 1
        ? new Set([...N4_DIALOGUE_WORD_IDS].map((id) => id + wOff))
        : new Set(inStage("w", s));
    const pack = getVocabPack(uiState.part, allIds, WORDS, coreSet, s, wOff);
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
  const allMatch = /^all-(n[2345])$/.exec(mode || "");
  if (allMatch) {
    const s = STAGES.indexOf(allMatch[1].toUpperCase());
    if (s >= 0) {
      const allIds = allStageWords(s);
      const dueSet = new Set(dueCards().filter((x) => typeof x === "number"));
      const ids = selectVocabBatch(allIds, db.review, dueSet, vocabBatchRef.value);
      uiState.flash = {
        ids,
        idx: 0,
        flip: false,
        again: [],
        mode,
        lesson: null,
        packTitle: `${STAGES[s]} 全部词库`,
      };
      return;
    }
  }
  const dueMatch = /^due-(n[2345])$/.exec(mode || "");
  if (dueMatch) {
    const s = STAGES.indexOf(dueMatch[1].toUpperCase());
    if (s >= 0) {
      const stageSet = new Set(allStageWords(s));
      const dueIds = dueCards()
        .filter((x) => typeof x === "number" && stageSet.has(x))
        .slice(0, vocabBatchRef.value);
      uiState.flash = {
        ids: dueIds,
        idx: 0,
        flip: false,
        again: [],
        mode,
        lesson: null,
        packTitle: `${STAGES[s]} 到期词复习`,
      };
      return;
    }
  }
  const s =
    filterRef.value === "all" ? stageRef.value : STAGES.indexOf(filterRef.value);
  const ids = [
    ...new Set([
      ...firstWords.filter((i) => owners.w[i] === s),
      ...inStage("w", s),
    ]),
  ];
  const due = dueCardsForStage(stageRef.value),
    fresh = ids.filter((i) => !db.review[i]);
  const summary = dailyReviewSummary(stageRef.value);
  const batchLimit =
    mode === "due" && summary.remainingToday > 0
      ? Math.min(summary.remainingToday, vocabBatchRef.value)
      : vocabBatchRef.value;
  const queue =
    mode === "saved"
      ? db.stars
          .filter((k) => /^[wx]/.test(k))
          .map((k) => (k[0] === "x" ? k : +k.slice(1)))
      : mode === "due"
        ? due
        : [...due, ...fresh];
  const idsToLearn =
    mode === "saved" ? queue : queue.slice(0, batchLimit);
  uiState.flash = {
    ids: idsToLearn,
    idx: 0,
    flip: false,
    again: [],
    mode,
    lesson: null,
  };
}

export function grade(outcome) {
  const f = uiState.flash;
  const i = f.ids[f.idx];
  if (outcome === 2) {
    masterWord(i);
    trackWord(i, true);
    recordDailyReview();
  } else {
    const ok = Boolean(outcome);
    trackWord(i, ok);
    scheduleWord(i, ok);
    if (ok) recordDailyReview();
    else f.again.push(i);
  }
  f.idx++;
  f.flip = false;
  activity();
  stopSound();
  requestRender(false);
}
