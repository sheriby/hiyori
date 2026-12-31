// Cross-Stage (N5–N2) Skill Drills (Dictation, Recall, Particle, Word Order, Verb Conjugation).
import { $, range, shuffled } from "../utils/text.ts";
import { Review } from "../domain/review.ts";
import { Drills } from "../domain/drills.ts";
import { Romaji } from "../domain/romaji.ts";
import {
  classifyN5Word,
  conjugateVerb,
  getWordGuideData,
  verbDictForm,
  type VerbSubKind,
} from "../domain/wordGuide.ts";
import { generateDojoSession } from "../domain/conjugationDojo.ts";
import {
  allStageWords,
  courseWords,
  inStage,
  isPreviewStage,
  localId,
  offsets,
  owners,
  PLAN,
  vocabMap,
  WORDS,
} from "../stores/courseStore.ts";
import {
  activity,
  db,
  nextUnit,
  schedule,
  stageRef,
  toast,
  trackWord,
  uiState,
} from "../stores/useAppStore.ts";
import { stopSound } from "../stores/useAudioStore.ts";
import { syncViewEffects } from "../router/routeCoordinator.ts";

function normalizeStage(stage: number): number {
  return Number.isInteger(stage) && stage >= 0 && stage <= 3 ? stage : 0;
}

export function stageDrillModes(stage: number = stageRef.value) {
  const s = normalizeStage(stage);
  return Drills.stageDrillModes(s, !isPreviewStage(s));
}

export function stageDrillStats(stage: number = stageRef.value) {
  const s = normalizeStage(stage);
  const stageWordIds = inStage("w", s);
  const allWordIds = allStageWords(s);
  const reviewedWords = allWordIds.filter((w) => Boolean(db?.review?.[w])).length;
  const dueSkills = skillsDue(s).length;
  const guide = getWordGuideData(s);
  const verbIds = new Set<number>();
  for (const g of guide.verbSceneGroups) for (const id of g.ids) verbIds.add(id);
  for (const g of guide.verbPairGroups) {
    for (const p of g.pairs) {
      verbIds.add(p.left);
      verbIds.add(p.right);
    }
  }
  for (const id of guide.verbTrickyList) verbIds.add(id);
  return {
    stage: s,
    totalWords: allWordIds.length || stageWordIds.length,
    reviewedWords,
    dueSkills,
    verbCount: verbIds.size,
    adjCount: guide.adjIIds.size + guide.adjNaIds.size,
    availableModes: stageDrillModes(s),
  };
}

export function skillsDue(stage: number = stageRef.value): Array<{ mode: "hear" | "recall"; w: number }> {
  const s = normalizeStage(stage);
  if (!db) return [];
  return (["hear", "recall"] as const)
    .flatMap((mode) =>
      Review.due(db!.skills[mode])
        .filter((w) => owners.w[w] === s)
        .map((w) => ({ mode, w })),
    )
    .sort((a, b) => db!.skills[a.mode][a.w].due - db!.skills[b.mode][b.w].due);
}

export function drillWord({ mode, w }: { mode: string; w: number }): any {
  return HiyoriCore.wordQuestion(mode, w, WORDS[w]);
}

export function arrangeFrame(q: any): any {
  if (q.mode === "order") {
    q.tiles = shuffled(q.parts);
    if (q.tiles.join("") === q.answer) q.tiles.reverse();
  }
  return q;
}

function buildStageWordRows(s: number): any[] {
  const off = offsets[s]?.w || 0;
  const ids = inStage("w", s);
  const maxLocal = ids.reduce((m, id) => Math.max(m, id - off), -1);
  if (maxLocal < 0) return [];
  const rows = new Array(maxLocal + 1).fill(null);
  for (const id of ids) {
    const loc = id - off;
    if (loc >= 0) rows[loc] = WORDS[id] || null;
  }
  return rows;
}

export function newDrill(mode: string, stage: number = stageRef.value) {
  const explicitLesson = mode === "lesson" && /^\d+$/.test(String(uiState.part));
  const s = explicitLesson
    ? normalizeStage(owners.l[+uiState.part] ?? stage)
    : normalizeStage(stage);
  const i = explicitLesson ? +uiState.part : nextUnit(s);
  const localI = localId("l", i);
  const stageLessons = inStage("l", s);
  const stageDeck: number[] =
    s === 0
      ? PLAN.slice(0, N5_LESSONS.length).flatMap((groups: any[]) =>
          groups.flatMap(([ws]: [number[]]) => ws),
        )
      : inStage("w", s);
  const uniqueStageDeck = [...new Set(stageDeck)].filter(
    (w) => owners.w[w] === s,
  );
  const known = uniqueStageDeck.filter((w) => db?.review[w]);
  const lessonPool = courseWords(i).filter((w) => owners.w[w] === s);
  const pool = [
    ...new Set([
      ...known,
      ...lessonPool,
      ...(known.length + lessonPool.length < 10 ? uniqueStageDeck : []),
    ]),
  ];
  let qs: any[] = [];
  if (mode === "lesson") {
    const words = shuffled(lessonPool.length ? lessonPool : pool).slice(0, 4);
    const wordMode = (j: number) =>
      s === 0 ? (j % 2 ? "recall" : "hear") : "recall";
    qs = words.map((w, j) => drillWord({ mode: wordMode(j), w }));
    qs.splice(2, 0, Drills.frameForStage(s, localI, "particle"));
    qs.push(arrangeFrame(Drills.frameForStage(s, localI, "order")));
  } else if (mode === "due") {
    qs = skillsDue(s).slice(0, 10).map(drillWord);
  } else if (["hear", "recall"].includes(mode)) {
    const skillMap = db?.skills[mode] || {};
    const due = Review.due(skillMap).filter((w) => owners.w[w] === s);
    const ids = [
      ...new Set([
        ...due,
        ...shuffled(known.filter((w) => !skillMap[w])),
        ...shuffled(pool.filter((w) => !skillMap[w])),
        ...shuffled(pool),
      ]),
    ];
    qs = ids.slice(0, 10).map((w) => drillWord({ mode, w }));
  } else if (mode === "verb") {
    if (s >= 1) {
      const dojoQs = generateDojoSession({
        stage: s,
        category: "verb",
        count: 10,
        words: buildStageWordRows(s),
      });
      qs = dojoQs.map((q) => ({
        mode,
        stem: q.dict + " → " + q.formLabel,
        hint: (q.reading && q.reading !== q.dict ? q.reading + " · " : "") + q.meaning,
        answer: q.answer,
        also: [...new Set([q.kana, ...q.also])],
        why: q.ruleHint,
      }));
    } else {
      const forms = ["ます形", "ない形", "て形", "た形"];
      const through = Math.max(
        localI,
        ...(db?.done || [])
          .filter((id) => owners.l[id] === 0 && N5_LESSONS[id])
          .map((id) => localId("l", id)),
      );
      // N5 v4 grammar milestones: ます形(L04), ない形(L17), て形(L14), た形(L19)
      const available = [4, 17, 14, 19].flatMap((lesson, k) =>
        lesson <= through + 1 ? [k] : [],
      );
      if (!available.length) {
        return { mode, stage: s, qs: [], idx: 0, score: 0, used: [] };
      }
      const learnedIds = [
        ...new Set([
          ...known,
          ...stageLessons
            .slice(0, Math.min(through + 1, stageLessons.length))
            .flatMap((lessonId) => courseWords(lessonId)),
        ]),
      ].filter((w) => owners.w[w] === 0);
      const verbEntries: Array<{ dict: string; xs: string[]; reads: string[] }> = [];
      const seenDict = new Set<string>();
      for (const w of learnedIds) {
        const row = WORDS[w];
        if (!row) continue;
        const cls = classifyN5Word(w, row);
        if (cls.pos !== "verb" || !cls.sub) continue;
        const verbSub = cls.sub as VerbSubKind;
        const dict = verbDictForm(row[0], verbSub);
        if (seenDict.has(dict)) continue;
        seenDict.add(dict);
        const conj = conjugateVerb(row[0], row[1], verbSub);
        const xs = [conj.masu, conj.nai, conj.te, conj.ta];
        const kana = row[1] || dict;
        let reads: string[];
        if (dict === "来る" || dict.endsWith("来る")) {
          const pre = kana.endsWith("きます")
            ? kana.slice(0, -3)
            : kana.endsWith("くる")
              ? kana.slice(0, -2)
              : "";
          reads = ["きます", "こない", "きて", "きた"].map((suf) => pre + suf);
        } else if (dict === "行く" || dict.endsWith("行く")) {
          const pre = kana.endsWith("いきます")
            ? kana.slice(0, -4)
            : kana.endsWith("いく")
              ? kana.slice(0, -2)
              : "";
          reads = ["いきます", "いかない", "いって", "いった"].map((suf) => pre + suf);
        } else if (dict === "する" || dict.endsWith("する")) {
          const pre = kana.endsWith("します")
            ? kana.slice(0, -3)
            : kana.endsWith("する")
              ? kana.slice(0, -2)
              : "";
          reads = ["します", "しない", "して", "した"].map((suf) => pre + suf);
        } else if (dict === "ある" || kana === "ある") {
          reads = ["あります", "ない", "あって", "あった"];
        } else {
          const dictKana = verbDictForm(kana, verbSub);
          const kc = conjugateVerb(dictKana, dictKana, verbSub);
          reads = [kc.masu, kc.nai, kc.te, kc.ta];
        }
        verbEntries.push({ dict, xs, reads });
      }
      const learnedSpellings = new Set<string>(
        learnedIds.map((w) => WORDS[w]?.[0]).filter(Boolean),
      );
      for (const [v, ...xs] of Drills.verbs) {
        if (!learnedSpellings.has(v) || seenDict.has(v)) continue;
        seenDict.add(v);
        const w = vocabMap.get(v);
        const kanaText = w != null ? WORDS[w]?.[1] : undefined;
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
    }
  } else {
    qs = Drills.practiceFramesForStage(
      s,
      localI,
      mode as "particle" | "order",
      shuffled(range(localI)),
    ).map(arrangeFrame);
  }
  return { mode, stage: s, qs, idx: 0, score: 0, used: [] };
}

export function moveDrillTile(_button: unknown, index: number, place: boolean): void {
  HiyoriCore.moveTile(uiState.drill, index, place);
}

export function checkDrill(skip?: boolean): void {
  const inputEl = $("#app")?.querySelector<HTMLInputElement | HTMLTextAreaElement>(".drill-input");
  const rawInput = inputEl?.value ?? "";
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
  if (result !== "graded" || !uiState.drill) return;
  const q = uiState.drill.qs[uiState.drill.idx];
  if (q.w != null && db) {
    trackWord(q.w, q.ok);
    schedule(db.skills[q.mode], q.w, q.ok);
  }
  activity();
  stopSound();
  syncViewEffects();
}
