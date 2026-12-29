// N5 Skill Drills (Dictation, Recall, Particle, Word Order, Verb Conjugation).
import { $, range, shuffled } from "../utils/text.js";
import { Review } from "../domain/review.ts";
import { Drills } from "../domain/drills.ts";
import { Romaji } from "../domain/romaji.ts";
import {
  classifyN5Word,
  conjugateVerb,
  verbDictForm,
} from "../domain/wordGuide.ts";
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
    const through = Math.max(i, ...db.done.filter((id) => N5_LESSONS[id]));
    // N5 v4 grammar milestones: ます形(L04), ない形(L17), て形(L14), た形(L19)
    const available = [4, 17, 14, 19].flatMap((lesson, k) =>
      lesson <= through + 1 ? [k] : [],
    );
    if (!available.length) {
      return { mode, qs: [], idx: 0, score: 0, used: [] };
    }
    const learnedIds = [
      ...new Set([
        ...known,
        ...PLAN.slice(0, Math.min(through + 1, N5_LESSONS.length)).flatMap(
          (_, j) => courseWords(j),
        ),
      ]),
    ];
    const verbEntries = [];
    const seenDict = new Set();
    for (const w of learnedIds) {
      const row = WORDS[w];
      if (!row) continue;
      const cls = classifyN5Word(w, row);
      if (cls.pos !== "verb" || !cls.sub) continue;
      const dict = verbDictForm(row[0], cls.sub);
      if (seenDict.has(dict)) continue;
      seenDict.add(dict);
      const conj = conjugateVerb(row[0], row[1], cls.sub);
      const xs = [conj.masu, conj.nai, conj.te, conj.ta];
      const kana = row[1] || dict;
      let reads;
      if (dict === "来る" || dict.endsWith("来る")) {
        const pre = kana.endsWith("きます")
          ? kana.slice(0, -3)
          : kana.endsWith("くる")
            ? kana.slice(0, -2)
            : "";
        reads = ["きます", "こない", "きて", "きた"].map((s) => pre + s);
      } else if (dict === "行く" || dict.endsWith("行く")) {
        const pre = kana.endsWith("いきます")
          ? kana.slice(0, -4)
          : kana.endsWith("いく")
            ? kana.slice(0, -2)
            : "";
        reads = ["いきます", "いかない", "いって", "いった"].map((s) => pre + s);
      } else if (dict === "する" || dict.endsWith("する")) {
        const pre = kana.endsWith("します")
          ? kana.slice(0, -3)
          : kana.endsWith("する")
            ? kana.slice(0, -2)
            : "";
        reads = ["します", "しない", "して", "した"].map((s) => pre + s);
      } else if (dict === "ある" || kana === "ある") {
        reads = ["あります", "ない", "あって", "あった"];
      } else {
        const dictKana = verbDictForm(kana, cls.sub);
        const kc = conjugateVerb(dictKana, dictKana, cls.sub);
        reads = [kc.masu, kc.nai, kc.te, kc.ta];
      }
      verbEntries.push({ dict, xs, reads });
    }
    const learnedSpellings = new Set(
      learnedIds.map((w) => WORDS[w]?.[0]).filter(Boolean),
    );
    for (const [v, ...xs] of Drills.verbs) {
      if (!learnedSpellings.has(v) || seenDict.has(v)) continue;
      seenDict.add(v);
      const w = vocabMap.get(v);
      const kanaText = WORDS[w]?.[1];
      const prefix = v.slice(0, -1);
      const reads = xs.map((x, k) =>
        v === "来る"
          ? ["きます", "こない", "きて", "きた"][k]
          : kanaText && x.startsWith(prefix)
            ? kanaText.slice(0, -1) + x.slice(prefix.length)
            : x,
      );
      verbEntries.push({ dict: v, xs, reads });
    }
    const verbs = shuffled(verbEntries);
    const start = Math.floor(Math.random() * available.length);
    qs = range(Math.min(10, verbs.length * available.length)).map((j) => {
      const { dict, xs, reads } = verbs[j % verbs.length];
      const k =
        available[
          (start + (j % verbs.length) + Math.floor(j / verbs.length)) %
            available.length
        ];
      return {
        mode,
        stem: dict + " → " + forms[k],
        answer: xs[k],
        also: [reads[k]],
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
  const rawInput = $("#app")?.querySelector(".drill-input")?.value ?? "";
  const curQ = uiState.drill?.qs?.[uiState.drill.idx];
  const value =
    curQ && (curQ.mode === "particle" || curQ.mode === "verb")
      ? Romaji.convert(rawInput, false)
      : rawInput;
  const result = HiyoriCore.gradeDrill(
    uiState.drill,
    value,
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
