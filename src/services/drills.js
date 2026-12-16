// N5 Skill Drills (Dictation, Recall, Particle, Word Order, Verb Conjugation).
import { $, range, shuffled } from "../utils/text.js";
import { Review } from "../domain/review.ts";
import { Drills } from "../domain/drills.ts";
import { Romaji } from "../domain/romaji.ts";
import {
  courseWords,
  PLAN,
  vocabMap,
  WORDS,
} from "../stores/courseStore.js";
import {
  activity,
  db,
  nextUnit,
  requestRender,
  schedule,
  toast,
  trackWord,
  uiState,
} from "../stores/useAppStore.ts";
import { stopSound } from "../stores/useAudioStore.ts";

export function skillsDue() {
  return ["hear", "recall"]
    .flatMap((mode) => Review.due(db.skills[mode]).map((w) => ({ mode, w })))
    .sort((a, b) => db.skills[a.mode][a.w].due - db.skills[b.mode][b.w].due);
}

export function drillWord({ mode, w }) {
  return HiyoriCore.wordQuestion(mode, w, WORDS[w]);
}

export function arrangeFrame(q) {
  if (q.mode === "order") {
    q.tiles = shuffled(q.parts);
    if (q.tiles.join("") === q.answer) q.tiles.reverse();
  }
  return q;
}

export function newDrill(mode) {
  const i = mode === "lesson" ? +uiState.part : nextUnit(0),
    deck = PLAN.slice(0, N5_LESSONS.length).flatMap((groups) =>
      groups.flatMap(([ws]) => ws),
    );
  const known = deck.filter((w) => db.review[w]),
    pool = [...new Set([...known, ...courseWords(i)])];
  let qs = [];
  if (mode === "lesson") {
    const words = shuffled(courseWords(i)).slice(0, 4);
    qs = words.map((w, j) => drillWord({ mode: j % 2 ? "recall" : "hear", w }));
    qs.splice(2, 0, Drills.frame(i, "particle"));
    qs.push(arrangeFrame(Drills.frame(i, "order")));
  } else if (mode === "due") qs = skillsDue().slice(0, 10).map(drillWord);
  else if (["hear", "recall"].includes(mode)) {
    const due = Review.due(db.skills[mode]);
    const ids = [
      ...new Set([
        ...due,
        ...shuffled(known.filter((w) => !db.skills[mode][w])),
        ...shuffled(pool.filter((w) => !db.skills[mode][w])),
        ...shuffled(pool),
      ]),
    ];
    qs = ids.slice(0, 10).map((w) => drillWord({ mode, w }));
  } else if (mode === "verb") {
    const forms = ["ます形", "ない形", "て形", "た形"];
    const learned = new Set(
      [...known, ...PLAN.slice(0, i + 1).flatMap((_, j) => courseWords(j))].map(
        (w) => WORDS[w][0],
      ),
    );
    const verbs = shuffled(Drills.verbs.filter(([v]) => learned.has(v)));
    const through = Math.max(i, ...db.done.filter((id) => N5_LESSONS[id]));
    const available = [4, 16, 13, 15].flatMap((lesson, k) =>
      lesson <= through + 1 ? [k] : [],
    );
    const start = Math.floor(Math.random() * available.length);
    qs = range(Math.min(10, verbs.length * available.length)).map((j) => {
      const [v, ...xs] = verbs[j % verbs.length],
        k =
          available[
            (start + (j % verbs.length) + Math.floor(j / verbs.length)) %
              available.length
          ],
        w = vocabMap.get(v),
        kanaText = WORDS[w]?.[1];
      const prefix = v.slice(0, -1);
      const read =
        v === "来る"
          ? ["きます", "こない", "きて", "きた"][k]
          : kanaText && xs[k].startsWith(prefix)
            ? kanaText.slice(0, -1) + xs[k].slice(prefix.length)
            : xs[k];
      return {
        mode,
        stem: v + " → " + forms[k],
        answer: xs[k],
        also: [read],
        why: available.map((index) => xs[index]).join("　"),
      };
    });
  } else {
    qs = Drills.practiceFrames(i, mode, shuffled(range(i))).map(arrangeFrame);
  }
  return { mode, qs, idx: 0, score: 0, used: [] };
}

export function moveDrillTile(button, index, place) {
  HiyoriCore.moveTile(uiState.drill, index, place);
}

export function checkDrill(skip) {
  const result = HiyoriCore.gradeDrill(
    uiState.drill,
    $("#app")?.querySelector(".drill-input")?.value ?? "",
    skip,
    Romaji.convert,
    Drills.accepts,
  );
  if (result === "empty") toast("先输入答案");
  if (result !== "graded") return;
  const q = uiState.drill.qs[uiState.drill.idx];
  if (q.w != null) {
    trackWord(q.w, q.ok);
    schedule(db.skills[q.mode], q.w, q.ok);
  }
  activity();
  stopSound();
  requestRender(false);
}
