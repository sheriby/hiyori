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
} from "../stores/courseStore.ts";
import {
  activity,
  dailyReviewSummary,
  db,
  decrementDailyReview,
  dueCards,
  dueCardsForStage,
  filterRef,
  masterWord,
  recordDailyReview,
  save,
  scheduleWord,
  stageRef,
  toast,
  trackWord,
  uiState,
  vocabBatchRef,
} from "../stores/useAppStore.ts";
import { stopSound } from "../stores/useAudioStore.ts";
import { syncViewEffects } from "../router/routeCoordinator.ts";
import { Review } from "../domain/review.ts";
import { getVocabPack, selectVocabBatch } from "../domain/vocabBook.ts";
import { N4_DIALOGUE_WORD_IDS } from "../domain/levels/n4/wordGuide.ts";
import { extraQueue } from "../features/dictionary/dictionaryData.ts";

function cloneEntry(entry: any) {
  if (!entry) return undefined;
  return {
    ...entry,
    ...(entry.card ? { card: { ...entry.card } } : {}),
  };
}

function stageForWord(id: number | string): number {
  if (typeof id === "number" && owners.w[id] != null) return owners.w[id];
  return stageRef.value;
}

const MAX_UNDO_STACK = 20;

function pushUndo(f: any, snap: any): void {
  if (!Array.isArray(f.undoStack)) f.undoStack = [];
  f.undoStack.push(snap);
  if (f.undoStack.length > MAX_UNDO_STACK) {
    f.undoStack.splice(0, f.undoStack.length - MAX_UNDO_STACK);
  }
  f.undo = snap;
}

export function undoDepth(f = uiState.flash): number {
  if (!f) return 0;
  if (Array.isArray(f.undoStack)) return f.undoStack.length;
  return f.undo ? 1 : 0;
}

export function startFlash(mode: string): void {
  if (mode === "course" && /^\d+$/.test(uiState.part) && PLAN[+uiState.part]) {
    const ids = [...new Set(courseWords(+uiState.part))];
    uiState.flash = {
      ids,
      idx: 0,
      flip: false,
      again: [],
      undo: null,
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
    const dueSet = new Set<number>(
      dueCards().filter((x): x is number => typeof x === "number"),
    );
    const ids = pack
      ? selectVocabBatch(pack.ids, db?.review || {}, dueSet, vocabBatchRef.value)
      : [];
    uiState.flash = {
      ids,
      idx: 0,
      flip: false,
      again: [],
      undo: null,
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
      const dueSet = new Set<number>(
        dueCards().filter((x): x is number => typeof x === "number"),
      );
      const ids = selectVocabBatch(allIds, db?.review || {}, dueSet, vocabBatchRef.value);
      uiState.flash = {
        ids,
        idx: 0,
        flip: false,
        again: [],
        undo: null,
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
        .filter((x): x is number => typeof x === "number" && stageSet.has(x))
        .slice(0, vocabBatchRef.value);
      uiState.flash = {
        ids: dueIds,
        idx: 0,
        flip: false,
        again: [],
        undo: null,
        mode,
        lesson: null,
        packTitle: `${STAGES[s]} 到期词复习`,
      };
      return;
    }
  }
  if (mode === "leech") {
    const s = stageRef.value >= 0 && stageRef.value <= 3 ? stageRef.value : 0;
    const leeches = Review.detectLeeches(db?.review || {}, allStageWords(s), 6);
    const ids = leeches.map((item) => item.id).slice(0, vocabBatchRef.value);
    uiState.flash = {
      ids,
      idx: 0,
      flip: false,
      again: [],
      undo: null,
      mode: "leech",
      lesson: null,
      packTitle: `${STAGES[s]} 易忘词特训`,
    };
    return;
  }
  if (mode === "custom") {
    const raw = Array.isArray(uiState.customFlashIds) ? uiState.customFlashIds : [];
    const seen = new Set<number | string>();
    const ids: Array<number | string> = [];
    for (const item of raw) {
      let normalized: number | string | null = null;
      if (typeof item === "number" && Number.isInteger(item) && owners.w[item] != null) {
        normalized = item;
      } else if (typeof item === "string" && /^w\d+$/.test(item)) {
        const wId = Number(item.slice(1));
        if (owners.w[wId] != null) normalized = wId;
      } else if (typeof item === "string" && /^x\d+$/.test(item)) {
        normalized = item;
      }
      if (normalized !== null && !seen.has(normalized)) {
        seen.add(normalized);
        ids.push(normalized);
      }
    }
    if (!ids.length) {
      startFlash("saved");
      return;
    }
    uiState.flash = {
      ids,
      idx: 0,
      flip: false,
      again: [],
      undo: null,
      mode: "custom",
      lesson: null,
      packTitle: "筛选词集复习",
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
  const due = dueCardsForStage(stageRef.value),
    fresh = ids.filter((i) => !db?.review[i]);
  const summary = dailyReviewSummary(stageRef.value);
  const batchLimit =
    mode === "due" && summary.remainingToday > 0
      ? Math.min(summary.remainingToday, vocabBatchRef.value)
      : vocabBatchRef.value;
  const queue: Array<number | string> =
    mode === "saved"
      ? (db?.stars || [])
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
    undo: null,
    mode,
    lesson: null,
  };
}

export function gradeRating(rating: number): void {
  const f = uiState.flash;
  if (!f || !db || !f.flip || f.idx >= f.ids.length) return;
  const r: 1 | 2 | 3 | 4 =
    rating === 1 || rating === 2 || rating === 3 || rating === 4
      ? rating
      : rating < 2
        ? 1
        : rating > 4
          ? 4
          : 3;
  const i = f.ids[f.idx];
  const now = Date.now();
  const prevReview =
    typeof i === "string"
      ? cloneEntry(extraQueue(db)[i.slice(1)])
      : cloneEntry(db.review[i]);
  const prevWeak =
    typeof i === "number" && db.weak?.["w" + i]
      ? { ...db.weak["w" + i] }
      : null;
  const wasDue = Boolean(prevReview && !prevReview.known && prevReview.due <= now);
  const isDueSession =
    f.mode === "due" || f.mode === "leech" || /^due-n[2345]$/.test(f.mode || "");
  const cardStage = stageForWord(i);
  const prevIdx = f.idx;
  const prevAgainLen = f.again.length;
  const isPass = r >= 2;
  let countedDaily = false;

  trackWord(i, isPass);
  scheduleWord(i, r);
  if (isPass) {
    if (wasDue || isDueSession) {
      recordDailyReview(cardStage);
      countedDaily = true;
    }
  } else {
    f.again.push(i);
  }

  pushUndo(f, {
    id: i,
    outcome: isPass ? 1 : 0,
    rating: r,
    at: now,
    prevIdx,
    prevAgainLen,
    prevReview,
    prevWeak,
    countedDaily,
    stage: cardStage,
  });
  f.idx++;
  f.flip = false;
  activity();
  stopSound();
  syncViewEffects();
}

export function grade(outcome: number | boolean): void {
  const f = uiState.flash;
  if (!f || !db || f.idx >= f.ids.length) return;
  const i = f.ids[f.idx];
  const now = Date.now();
  const prevReview =
    typeof i === "string"
      ? cloneEntry(extraQueue(db)[i.slice(1)])
      : cloneEntry(db.review[i]);
  const prevWeak =
    typeof i === "number" && db.weak?.["w" + i]
      ? { ...db.weak["w" + i] }
      : null;
  const wasDue = Boolean(prevReview && !prevReview.known && prevReview.due <= now);
  const isDueSession = f.mode === "due" || /^due-n[2345]$/.test(f.mode || "");
  const cardStage = stageForWord(i);
  const prevIdx = f.idx;
  const prevAgainLen = f.again.length;
  let countedDaily = false;

  if (outcome === 2) {
    masterWord(i);
    trackWord(i, true);
    if (wasDue || isDueSession) {
      recordDailyReview(cardStage);
      countedDaily = true;
    }
  } else {
    const ok = Boolean(outcome);
    trackWord(i, ok);
    scheduleWord(i, ok);
    if (ok) {
      if (wasDue || isDueSession) {
        recordDailyReview(cardStage);
        countedDaily = true;
      }
    } else {
      f.again.push(i);
    }
  }

  pushUndo(f, {
    id: i,
    outcome,
    prevIdx,
    prevAgainLen,
    prevReview,
    prevWeak,
    countedDaily,
    stage: cardStage,
  });
  f.idx++;
  f.flip = false;
  activity();
  stopSound();
  syncViewEffects();
}

export function undoFlash(): boolean {
  const f = uiState.flash;
  const stack = Array.isArray(f?.undoStack) ? f.undoStack : null;
  const snap = stack?.length ? stack.pop() : f?.undo;
  if (!f || !snap || !db) return false;
  const { id, prevIdx, prevAgainLen, prevReview, prevWeak, countedDaily, stage } = snap;
  if (typeof id === "string") {
    const q = extraQueue(db);
    const key = id.slice(1);
    if (prevReview === undefined) delete q[key];
    else q[key] = cloneEntry(prevReview);
  } else {
    if (prevReview === undefined) delete db.review[id];
    else db.review[id] = cloneEntry(prevReview);
    if (db.weak) {
      if (prevWeak) db.weak["w" + id] = { ...prevWeak };
      else delete db.weak["w" + id];
    }
  }
  if (countedDaily) {
    decrementDailyReview(stage);
  }
  f.again.length = prevAgainLen;
  f.idx = prevIdx;
  f.flip = true;
  f.undo = stack?.length ? stack[stack.length - 1] : null;
  stopSound();
  save();
  toast(snap.outcome === 2 ? "已撤销“不再复习”标记" : "已撤销上一步评分");
  syncViewEffects();
  return true;
}
