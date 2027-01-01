// Quiz Question Generation, Session State, Answer Grading, and Pure Formatters.
import { Insights } from "../../domain/insights.ts";
import {
  getGrammarEntry,
  getGrammarGuideMap,
} from "../../domain/grammarGuide/index.ts";
import { getVocabPack } from "../../domain/vocabBook.ts";
import { N4_DIALOGUE_WORD_IDS } from "../../domain/levels/n4/wordGuide.ts";
import {
  esc,
  indexDay,
  pickOne,
  plain,
  range,
  ruby,
  shuffled,
  today,
} from "../../utils/text.ts";
import {
  allStageWords,
  CLOZE,
  courseGrammar,
  courseWords,
  CUES,
  episodes,
  GRAMMAR,
  inStage,
  kana,
  kindOf,
  LESSONS,
  lessonWords,
  LISTEN,
  localId,
  offsets,
  owners,
  packForStage,
  passageId,
  PLAN,
  sections,
  WORDS,
} from "../../stores/courseStore.ts";
import {
  activity,
  db,
  dueGrammar,
  dueWords,
  finished,
  nextUnit,
  passed,
  rememberSection,
  save,
  schedule,
  scheduleWord,
  stageRef,
  studied,
  topicOf,
  uiState,
} from "../../stores/useAppStore.ts";
import { stopSound } from "../../stores/useAudioStore.ts";
import { syncViewEffects } from "../../router/routeCoordinator.ts";
import {
  advanceCourse,
  applicationQuestions,
  packQuestions,
  passageQuestions,
} from "../../services/studyFlow.ts";
import {
  storyFeedback,
  storyFeedbackData,
  storyNames,
} from "../../services/storyExamples.ts";
import {
  buildQuizResultActions as poolBuildQuizResultActions,
  buildWeakTargetPlan,
  formatOptionHtml,
  formatQuizReading,
  pruneOldDailyPlans,
  quizNames as poolQuizNames,
  quizNextLabel,
  quizProgressLabel,
  stageLeeches,
  stageMistakes,
  stageWeakSummary,
  type QuizResultAction,
} from "./quizPool.ts";
import type { OwnerKey } from "../../stores/courseStore.ts";

export const quizNames: Record<string, string> = {
  ...poolQuizNames,
  pack: "词包速测",
};

export function buildQuizResultActions(arg: string, part = ""): QuizResultAction[] {
  if (arg === "pack") {
    const emptyPack =
      uiState.quiz?.type === "pack" && !(uiState.quiz.qs?.length > 0);
    if (emptyPack) {
      return [
        {
          type: "link",
          label: "返回词汇书",
          href: "vocab",
          primary: true,
        },
      ];
    }
    const actions: QuizResultAction[] = [];
    if (stageMistakes(stageRef.value).length) {
      actions.push({
        type: "button",
        label: "重练错题",
        do: "wrong",
      });
    }
    if (part) {
      actions.push({
        type: "link",
        label: "进入词卡背诵",
        href: "flash/pack/" + part,
        primary: true,
      });
    }
    actions.push({
      type: "link",
      label: "返回词汇书",
      href: "vocab",
      primary: !part,
    });
    return actions;
  }
  return poolBuildQuizResultActions(arg, part);
}

export {
  formatOptionHtml,
  formatQuizReading,
  quizNextLabel,
  quizProgressLabel,
  stageLeeches,
  stageMistakes,
  stageWeakSummary,
  storyFeedback,
  storyFeedbackData,
};

export function scoped(k: OwnerKey, i: number): boolean {
  if (k === "w") {
    const s = owners.w[i];
    const ctx: number[] = packForStage(s)?.contextual || (s === 0 ? N5_CONTEXTUAL : []);
    if (ctx.includes(i)) return false;
  }
  return owners[k][i] === stageRef.value;
}

export function explainFocus(i: number): string {
  const [line, token] = FOCUS[i],
    [cueLine, cue, note] = CUES[i];
  if (line === cueLine && (cue.includes(token) || token.includes(cue)))
    return note;
  return GRAMMAR[LESSONS[i][2]][1];
}

export function mkQ(
  type: string,
  i: number,
  r: () => number = Math.random,
  katakana = false,
  lesson: number | null = null,
): any {
  if (["read", "focus", "listen"].includes(type) && episodes(i).length) {
    const kindMatchMap: Record<string, (k: string) => boolean> = {
      read: (k) => k === "阅读理解" || k === "阅读",
      focus: (k) =>
        k === "语法" || k === "词汇与语法" || k === "句序排序",
      listen: (k) => k === "听力",
    };
    const kindMatch = kindMatchMap[type];
    const all = packQuestions(i, 4);
    let pool = kindMatch ? all.filter((q: any) => kindMatch(q.kind)) : all;
    if (!pool.length && type === "read") {
      // TRY! N4/N3/N2 reading comprehension passages live in unit review papers (n = 5).
      pool = packQuestions(i, 5).filter((q: any) => kindMatch(q.kind));
      if (!pool.length) {
        const stageLessons = inStage("l", owners.l[i] ?? stageRef.value);
        const seen = new Set<string>();
        for (const li of stageLessons) {
          for (const q of packQuestions(li, 5)) {
            if (kindMatch(q.kind) && !seen.has(q.id)) {
              seen.add(q.id);
              pool.push(q);
            }
          }
        }
      }
    }
    const src = pool.length ? pool : all;
    return src.length ? src[Math.floor(r() * src.length)] : null;
  }
  let stem = "",
    ans = "",
    opts: string[] = [],
    why = "",
    reading = "",
    media: number | null = null;
  if (type === "kana") {
    const k = kana.flat()[i];
    stem = "「" + (katakana ? k.k : k.h) + "」的罗马音是？";
    ans = k.r;
    opts = [
      ans,
      ...shuffled(
        [
          ...new Set<string>(
            kana
              .flat()
              .map((x: any) => x.r)
              .filter((n: string) => n !== ans),
          ),
        ],
        r,
      ).slice(0, 2),
    ];
    why =
      k.h === "を"
        ? "を（ヲ）的罗马音在本表记作 wo，作助词时读 o。"
        : k.h + "（" + k.k + "）读作 " + ans + "。";
  }
  if (type === "word") {
    const w = WORDS[i];
    stem = "「" + w[0] + "」是什么意思？";
    ans = w[2];
    const meanings = new Set<string>([ans]);
    const addFrom = (ids: number[]) => {
      for (const other of shuffled(ids, r)) {
        if (WORDS[other][0] !== w[0]) meanings.add(WORDS[other][2]);
        if (meanings.size === 3) break;
      }
    };
    if (lesson != null && lessonWords[lesson]) {
      addFrom(
        PLAN[lesson].find(([ws]: [number[]]) => ws.includes(i))?.[0] || lessonWords[lesson],
      );
    }
    if (meanings.size < 3) addFrom(inStage("w", owners.w[i]));
    opts = [...meanings];
    why =
      w[0] +
      (w[0] === w[1] ? "" : "（" + w[1] + "）") +
      "的基础词义是“" +
      ans +
      "”。";
  }
  if (type === "focus") {
    const [j, token, others] = FOCUS[i],
      [jp, zh] = LESSONS[i][3][j];
    stem = plain(jp).replace(token, "（　）");
    reading = esc(zh);
    ans = token;
    opts = [ans, ...others];
    why = plain(jp) + "　" + explainFocus(i);
  }
  if (type === "grammar") {
    [stem, opts] = CLOZE[i];
    ans = opts[0];
    if (owners.c[i] >= 2) reading = esc(GRAMMAR[CLOZE[i][2]][2]);
    why = stem.replace("（　）", ans) + "  " + GRAMMAR[CLOZE[i][2]][1];
  }
  if (type === "read" || type === "listen") {
    const l = LESSONS[i];
    [stem, opts, why] = type === "listen" ? LISTEN[i] : l.slice(4);
    ans = opts[0];
    if (type === "read") reading = l[3].map((x: any) => ruby(x[0])).join("<br>");
    else media = i;
  }
  if (type === "point") {
    const g = GRAMMAR[i];
    if (!g) return null;
    const entry = getGrammarEntry(localId("g", i), owners.g[i] ?? 0);
    if (entry?.checks?.length) {
      const check = entry.checks[Math.floor(r() * entry.checks.length)];
      return {
        id: "point-" + i,
        type,
        i,
        stem: check.stem,
        reading: esc(check.zh),
        ans: check.opts[check.ans],
        opts: shuffled([...check.opts], r),
        why: check.why,
        media: null,
      };
    }
    stem = "这句日语表达了什么？";
    reading = ruby(g[3]);
    ans = g[2];
    opts = [
      ans,
      ...shuffled(
        [
          ...new Set<string>(
            GRAMMAR.filter(
              (v, idx) => owners.g[idx] === owners.g[i] && v[2] !== ans,
            ).map((v) => v[2]),
          ),
        ],
        r,
      ).slice(0, 2),
    ];
    why = g[1];
  }
  return {
    lesson,
    id: type + "-" + i + (katakana ? "-kata" : ""),
    type,
    i,
    stem,
    opts: shuffled(opts, r),
    ans,
    why,
    reading,
    media,
  };
}

export function unitQuiz(i: number): any[] {
  if (episodes(i).length) return packQuestions(i, 5);
  const group = Math.floor(i / 3) * 3;
  const units = [group, group + 1, group + 2];
  const qs = units.flatMap((j) => [
    mkQ("focus", j),
    mkQ("word", pickOne(courseWords(j)), Math.random, false, j),
    mkQ("point", pickOne(courseGrammar(j))),
    mkQ("listen", j),
  ]);
  const links = units
    .map((j) => (typeof RECALL !== "undefined" ? RECALL : undefined)?.[j]?.[0])
    .filter((j): j is number => typeof j === "number" && j < group);
  const earlier = links.length ? links : (db?.done || []).filter((j) => j < group);
  if (earlier.length) qs.push(mkQ("focus", pickOne(earlier)));
  return shuffled(qs);
}

export function dailyKey(s = stageRef.value): string {
  return s ? today() + "-s" + s : today();
}

function guideCheckQuestion(gi: number, ci: number, r: () => number = Math.random) {
  const entry = getGrammarEntry(localId("g", gi), owners.g[gi] ?? 0);
  const check = entry?.checks?.[ci];
  if (!check) return null;
  return {
    id: `point-${gi}-${ci}`,
    type: "point",
    i: gi,
    stem: check.stem,
    reading: esc(check.zh),
    ans: check.opts[check.ans],
    opts: shuffled([...check.opts], r),
    why: check.why,
    media: null,
  };
}

function buildPackQuizQuestions(
  packId: string | number | undefined,
  stage = stageRef.value,
  r: () => number = Math.random,
) {
  const s = stage >= 0 && stage <= 3 ? stage : 0;
  const wOff = offsets[s]?.w || 0;
  const allIds = allStageWords(s);
  const coreSet =
    s === 1
      ? new Set([...N4_DIALOGUE_WORD_IDS].map((id) => id + wOff))
      : new Set(inStage("w", s));
  const pack = getVocabPack(
    String(packId || ""),
    allIds,
    WORDS,
    coreSet,
    s,
    wOff,
  );
  if (!pack || !pack.ids.length) return { pack: null, questions: [] as any[] };
  const validPackIds = pack.ids.filter(
    (id) => Array.isArray(WORDS[id]) && WORDS[id][0] && WORDS[id][2],
  );
  const picked = shuffled(validPackIds, r).slice(
    0,
    Math.min(10, validPackIds.length),
  );
  const stageValidIds = allIds.filter(
    (id) => Array.isArray(WORDS[id]) && WORDS[id][0] && WORDS[id][2],
  );
  const questions = picked.map((wordId, idx) => {
    const [jp, kanaStr, zh] = WORDS[wordId];
    const hasKanji =
      Boolean(kanaStr) && jp !== kanaStr && /\p{Script=Han}/u.test(jp);
    const askReading = hasKanji && idx % 3 === 2;
    const ans = askReading ? kanaStr : zh;
    const optsSet = new Set<string>([ans]);
    const collectDistractors = (pool: number[]) => {
      for (const otherId of shuffled(pool, r)) {
        if (optsSet.size >= 4) break;
        const row = WORDS[otherId];
        if (!row || row[0] === jp) continue;
        const val = askReading ? row[1] : row[2];
        if (val && val !== ans) optsSet.add(val);
      }
    };
    collectDistractors(validPackIds);
    if (optsSet.size < 4) collectDistractors(stageValidIds);
    return {
      id: `pack-${pack.id}-${askReading ? "read" : "meaning"}-${wordId}`,
      type: "word",
      kind: pack.title,
      i: wordId,
      stem: askReading
        ? `「${jp}」的正确读音是？`
        : `「${jp}」是什么意思？`,
      reading: askReading ? esc(zh) : "",
      opts: shuffled([...optsSet], r),
      ans,
      why:
        jp +
        (jp === kanaStr ? "" : "（" + kanaStr + "）") +
        "的词义是“" +
        zh +
        "”。",
      media: null,
    };
  });
  return { pack, questions };
}

export function startQuiz(type: string, specific?: string | number): void {
  const sizes: Record<string, number> = {
    kana: kana.flat().length,
    focus: LESSONS.length,
    word: WORDS.length,
    grammar: CLOZE.length,
    read: LESSONS.length,
    listen: LESSONS.length,
    point: GRAMMAR.length,
  };
  let qs: any[] = [];
  let packMeta: any = null;
  const specStr = specific == null ? "" : String(specific);
  if (type === "pack") {
    const built = buildPackQuizQuestions(specific, stageRef.value);
    packMeta = built.pack;
    qs = built.questions;
  } else if (type === "read" && specStr !== "" && episodes(+specStr).length) {
    qs = packQuestions(+specStr, 4);
  } else if (type === "revisit") {
    qs = dueGrammar()
      .filter((g) => owners.g[g] === stageRef.value)
      .slice(0, 10)
      .map((g) => {
        if (getGrammarEntry(localId("g", g), owners.g[g] ?? 0)?.checks?.length) {
          return mkQ("point", g);
        }
        const c = CLOZE.findIndex((row) => row[2] === g);
        return c >= 0 && (db?.grammarReview[g]?.level ?? 0) % 2 === 0
          ? mkQ("grammar", c)
          : mkQ("point", g);
      })
      .filter(Boolean);
  } else if (
    type === "grammar" &&
    specStr === "" &&
    Object.keys(getGrammarGuideMap(stageRef.value)).length > 0
  ) {
    const ids = shuffled(Object.keys(getGrammarGuideMap(stageRef.value)).map(Number)).slice(0, 5);
    qs = ids
      .map((gi) => {
        const entry = getGrammarEntry(gi, stageRef.value);
        if (!entry?.checks?.length) return null;
        const ci = Math.floor(Math.random() * entry.checks.length);
        return guideCheckQuestion(gi + (offsets[stageRef.value]?.g || 0), ci);
      })
      .filter(Boolean);
  } else if (type === "unit" && LESSONS[+specStr]) qs = unitQuiz(+specStr);
  else if (type === "wrong") {
    qs = shuffled(stageMistakes(stageRef.value))
      .slice(0, 10)
      .map((q) => ({ ...q, opts: shuffled(q.opts) }));
  } else if (type === "weak-target") {
    const plan = buildWeakTargetPlan(stageRef.value, 8);
    const seenIds = new Set<string>();
    for (const item of plan) {
      let q: any = null;
      if (item.kind === "mistake" && item.q) {
        q = { ...item.q, opts: shuffled(item.q.opts) };
      } else if (item.kind === "grammar") {
        const g = item.id;
        if (getGrammarEntry(localId("g", g), owners.g[g] ?? 0)?.checks?.length) {
          q = mkQ("point", g);
        } else {
          const c = CLOZE.findIndex((row) => row[2] === g);
          q = c >= 0 ? mkQ("grammar", c) : mkQ("point", g);
        }
      } else if (item.kind === "word" && WORDS[item.id]) {
        q = mkQ("word", item.id);
      }
      if (q && !seenIds.has(q.id)) {
        seenIds.add(q.id);
        qs.push(q);
      }
      if (qs.length >= 8) break;
    }
  } else if (type === "daily") {
    let n = indexDay() + stageRef.value * 97;
    const r = () =>
      (n = (Math.imul(1664525, n) + 1013904223) >>> 0) / 4294967296;
    const dKey = dailyKey(stageRef.value);
    const dailyMap = db?.daily || {};
    pruneOldDailyPlans(dailyMap);
    let plan = dailyMap[dKey];
    if (!plan?.questions || (plan.stage !== stageRef.value && !plan.completed)) {
      const pick = <T>(items: readonly T[] | undefined): T | undefined =>
        items?.length ? items[Math.floor(r() * items.length)] : undefined;
      const cur = nextUnit(stageRef.value);
      const stageDone = (db?.done || []).filter((i) => owners.l[i] === stageRef.value);
      const pool = [...new Set([...stageDone, cur])];
      const older = pool.filter((i) => i !== cur);
      const past = (older.length ? pick(older) : cur) ?? cur;
      const stageDue = dueWords().filter((w) => owners.w[w] === stageRef.value);
      const familiar = passed(past).flatMap(
        (idx) => sections[past]?.[idx]?.words || [],
      );
      const patterns = passed(past).flatMap(
        (idx) => sections[past]?.[idx]?.grammar || [],
      );
      const words: number[] = stageDue.length
        ? stageDue
        : familiar.length
          ? familiar
          : PLAN[past]?.[0]?.[0]?.length
            ? PLAN[past][0][0]
            : courseWords(past).length
              ? courseWords(past)
              : inStage("w", stageRef.value);
      const grammarPool: number[] = patterns.length
        ? patterns
        : PLAN[past]?.[0]?.[1]?.length
          ? PLAN[past][0][1]
          : courseGrammar(past).length
            ? courseGrammar(past)
            : courseGrammar(cur).length
              ? courseGrammar(cur)
              : inStage("g", stageRef.value);
      const pickedWord = pick(words);
      const pickedGrammar = pick(grammarPool);
      const rawQuestions = [
        pickedWord != null ? mkQ("word", pickedWord, r) : null,
        mkQ("focus", cur, r),
        pickedGrammar != null ? mkQ("point", pickedGrammar, r) : null,
        mkQ("read", cur, r),
        mkQ("listen", past, r),
      ].filter(Boolean);
      const seenIds = new Set<string>();
      const questions: any[] = [];
      for (const q of rawQuestions) {
        if (!seenIds.has(q.id)) {
          seenIds.add(q.id);
          questions.push(q);
        }
      }
      // Top up back to 5 unique questions if deduplication removed any collision.
      const fallbackWordPool = shuffled(words, r);
      for (const w of fallbackWordPool) {
        if (questions.length >= 5) break;
        const candidate = mkQ("word", w, r);
        if (candidate && !seenIds.has(candidate.id)) {
          seenIds.add(candidate.id);
          questions.push(candidate);
        }
      }
      const misses = stageMistakes(stageRef.value).filter(
        (m) => !questions.some((q) => q.id === m.id),
      );
      if (misses.length && questions.length > 2) questions[2] = pick(misses);
      plan = { stage: stageRef.value, questions, completed: !!plan?.completed };
      if (db) {
        db.daily[dKey] = plan;
        save();
      }
    }
    qs = plan.questions;
  } else if (type === "kana" && /^[012]-[01]$/.test(specStr)) {
    const [group, script] = specStr.split("-").map(Number);
    const offset = kana.slice(0, group).flat().length;
    const subset = kana[group]
      .map((_: any, j: number) => j)
      .filter((j: number) => (db?.heard || []).includes(kana[group][j].id + "-" + script));
    const ids = subset.length >= 5 ? subset : range(kana[group].length);
    qs = shuffled(ids)
      .slice(0, 5)
      .map((i) => mkQ("kana", offset + i, Math.random, script === 1));
  } else if (sizes[type]) {
    const ids =
      specStr !== ""
        ? [Number(specStr)]
        : shuffled(
            range(sizes[type]).filter(
              (i) => type === "kana" || scoped(kindOf[type], i),
            ),
          ).slice(0, 5);
    qs = ids
      .filter((i) => Number.isInteger(i) && i >= 0 && i < sizes[type])
      .map((i) => mkQ(type, i));
    if (type === "point" && specStr !== "" && qs.length) {
      const gi = qs[0].i;
      const entry = getGrammarEntry(localId("g", gi), owners.g[gi] ?? 0);
      if (entry?.checks?.length) {
        qs = entry.checks
          .map((_, ci) => guideCheckQuestion(gi, ci))
          .filter(Boolean);
      } else {
        const gap = CLOZE.findIndex(([, , g]) => g === gi);
        if (gap !== -1) qs.push(mkQ("grammar", gap));
      }
    }
    if (type === "read" && specStr !== "" && qs.length) {
      const lesson = qs[0].i;
      qs = [
        mkQ("listen", lesson),
        ...shuffled(lessonWords[lesson])
          .slice(0, 2)
          .map((i) => mkQ("word", i, Math.random, false, lesson)),
        mkQ("focus", lesson),
        qs[0],
      ];
    }
  }
  uiState.quiz = {
    type,
    qs,
    idx: 0,
    answers: [],
    date: type === "daily" ? dailyKey(stageRef.value) : today(),
    ...(type === "pack"
      ? { packId: specStr, packTitle: packMeta?.title || "" }
      : {}),
  };
}

export function ensureQuizSession(arg = uiState.arg, part = uiState.part) {
  if (
    !uiState.quiz ||
    (arg === "pack" &&
      (uiState.quiz.type !== "pack" ||
        uiState.quiz.packId !== String(part || "")))
  ) {
    if (
      arg === "read" &&
      part !== "" &&
      db?.sessions?.["q" + part] &&
      (!episodes(+part).length ||
        db.sessions["q" + part].qs[0]?.type === "story")
    ) {
      uiState.quiz = db.sessions["q" + part];
    } else {
      startQuiz(arg, part);
    }
  }
  return uiState.quiz;
}

export function recordAnswer(j: number): void {
  const z = uiState.quiz;
  if (!z || !Array.isArray(z.qs) || !db) return;
  const q = z.qs[z.idx];
  if (!q || z.answers[z.idx] !== undefined || q.opts[j] === undefined) return;
  const a = q.opts[j];
  if (z.type === "group") rememberSection(+uiState.part);
  z.answers.push(a);
  const topic = topicOf(q);
  if (topic) Insights.track(db.weak, topic, a === q.ans);
  if (uiState.arg === "read" && uiState.part !== "")
    db.sessions["q" + uiState.part] = z;
  if (topic?.startsWith("g")) {
    const gi = Number(topic.slice(1));
    if (!db.points.includes(gi)) db.points.push(gi);
    if (
      a !== q.ans ||
      !db.grammarReview[gi] ||
      db.grammarReview[gi].due <= Date.now()
    )
      schedule(db.grammarReview, gi, a === q.ans);
  }
  const wordTarget =
    q.type === "word" ? q.i : typeof q.word === "number" ? q.word : null;
  if (
    wordTarget != null &&
    (a !== q.ans ||
      !db.review[wordTarget] ||
      db.review[wordTarget].due <= Date.now())
  ) {
    if (q.type !== "word") Insights.track(db.weak, "w" + wordTarget, a === q.ans);
    scheduleWord(wordTarget, a === q.ans);
  }
  if (a === q.ans) delete db.mistakes[q.id];
  else db.mistakes[q.id] = q;
  activity();
  syncViewEffects();
}

export function advanceQuiz(
  afterGroupFn?: (lessonId: number) => void,
  explicitLessonId?: number,
): boolean {
  const z = uiState.quiz;
  if (!z || z.answers[z.idx] === undefined) return false;
  if (z.type === "group") {
    const lessonId =
      explicitLessonId != null && Number.isInteger(explicitLessonId) && explicitLessonId >= 0
        ? explicitLessonId
        : uiState.route === "lesson"
          ? +uiState.arg
          : +uiState.part;
    if (typeof afterGroupFn === "function") afterGroupFn(lessonId);
    return true;
  }
  z.idx++;
  if (db && uiState.arg === "read" && uiState.part !== "" && LESSONS[+uiState.part]) {
    const i = +uiState.part;
    if (z.idx === z.qs.length) {
      const completesMain =
        studied(i) &&
        !finished(i) &&
        stageRef.value === owners.l[i] &&
        nextUnit() === i;
      if ((!episodes(i).length || studied(i)) && !db.done.includes(i))
        db.done.push(i);
      delete db.sessions["q" + uiState.part];
      delete db.sessions["f" + uiState.part];
      if (completesMain) advanceCourse(i);
    } else {
      db.sessions["q" + uiState.part] = z;
    }
    save();
  }
  stopSound();
  if (db && z.idx === z.qs.length && uiState.arg === "daily") {
    if (db.daily[z.date]) db.daily[z.date].completed = true;
    save();
  }
  syncViewEffects();
  return true;
}

export function groupTest(i: number, n: number) {
  if (episodes(i).length) {
    const packed = packQuestions(i, n);
    if (packed.length) {
      return { type: "group", qs: packed, idx: 0, answers: [] as string[] };
    }
    const [ids = [], gs = []]: [number[], number[]] = PLAN[i]?.[n] || [[], []];
    const wordQs = shuffled([...ids])
      .slice(0, 2)
      .map((w) => {
        const q = mkQ("word", w, Math.random, false, i);
        const alternatives = [
          ...new Set<string>(
            ids
              .filter((id) => WORDS[id]?.[0] !== WORDS[w]?.[0])
              .map((id) => WORDS[id]?.[2])
              .filter((t) => t && t !== q.ans),
          ),
        ];
        if (alternatives.length >= 2) {
          q.opts = shuffled([q.ans, ...shuffled(alternatives).slice(0, 2)]);
        }
        return { ...q, kind: "词汇" };
      });
    const grammarQs: any[] = [];
    if (gs.length) {
      const targetGrammar = 3;
      const seenChecks = new Set<string>();
      for (let k = 0; k < targetGrammar; k++) {
        const g = gs[k % gs.length];
        const entry = getGrammarEntry(localId("g", g), owners.g[g] ?? 0);
        if (entry?.checks?.length) {
          const ci = [...Array(entry.checks.length).keys()].find(
            (idx) => !seenChecks.has(`${g}:${idx}`),
          ) ?? 0;
          seenChecks.add(`${g}:${ci}`);
          const q = guideCheckQuestion(g, ci);
          if (q) grammarQs.push({ ...q, kind: "语法" });
        } else {
          grammarQs.push({ ...mkQ("point", g), kind: "语法" });
        }
      }
    }
    return {
      type: "group",
      qs: [...wordQs, ...grammarQs].filter(Boolean),
      idx: 0,
      answers: [] as string[],
    };
  }
  const { scene } = sections[i][n];
  if (scene)
    return {
      type: "group",
      qs: applicationQuestions(i, n, scene),
      idx: 0,
      answers: [] as string[],
    };
  const [ids, gs]: [number[], number[]] = PLAN[i][n];
  const qs = ids.map((w) => {
    const q = mkQ("word", w, Math.random, false, i);
    const alternatives = [
      ...new Set<string>(
        ids
          .filter((id) => WORDS[id][0] !== WORDS[w][0])
          .map((id) => WORDS[id][2])
          .filter((t) => t !== q.ans),
      ),
    ];
    if (alternatives.length >= 2)
      q.opts = shuffled([q.ans, ...shuffled(alternatives).slice(0, 2)]);
    q.passage = passageId(i, n);
    const entry = (
      typeof MAIN_SCENES !== "undefined" ? MAIN_SCENES : undefined
    )?.[q.passage]?.extensions?.find((item: any) => item.id === w);
    if (entry) {
      q.stem = entry.prompt;
      q.opts = shuffled(entry.choices);
      q.ans = WORDS[w][0];
      q.why = entry.scene;
    }
    return q;
  });
  for (const g of gs) {
    const gap = CLOZE.findIndex((row) => row[2] === g);
    qs.push(gap < 0 ? mkQ("point", g) : mkQ("grammar", gap));
  }
  return {
    type: "group",
    qs: [...passageQuestions(i, n), ...shuffled(qs)],
    idx: 0,
    answers: [] as string[],
  };
}

export function episodeQuiz(i: number) {
  const result: any[] = [],
    scenes = episodes(i);
  function add(
    n: number,
    j: number,
    kind: string,
    stem: string,
    options: string[],
    reading = "",
    grammar: number | null = null,
  ) {
    const s = i * 6 + n;
    result.push({
      id: "episode-" + i + "-" + result.length,
      type: "story",
      i,
      kind,
      stem,
      opts: shuffled(options),
      ans: options[0],
      media: null,
      source: [s, j],
      reading,
      grammar,
      clip: kind === "听力" ? "s" + s + "-" + j : null,
      why: grammar == null ? scenes[n].label : scenes[n].tip,
    });
  }
  const mistakes = (rows: any[], j: number, col: number): string[] =>
    shuffled(
      [...new Set<string>(rows.map((r) => r[col]))].filter((t) => t !== rows[j][col]),
    ).slice(0, 2);
  scenes.forEach(({ lines, check, focus }: any, n: number) => {
    if (check) {
      const [j, stem, ...opts] = check;
      add(
        n,
        j,
        "阅读",
        stem,
        opts,
        lines
          .slice(Math.max(0, j - 2), j + 1)
          .map(
            ([jp]: [string], a: number) =>
              (scenes[n].roles?.[Math.max(0, j - 2) + a] ||
                storyNames[(Math.max(0, j - 2) + a) % 2]) +
              "　" +
              ruby(jp),
          )
          .join("<br>"),
      );
      const hear = (j + 3) % lines.length;
      add(n, hear, "听力", "这句话是什么意思？", [
        lines[hear][1],
        ...mistakes(lines, hear, 1),
      ]);
      const a = lines.findIndex(([, , hits]: any) =>
        Object.values(hits).some((x: any) => x.length >= 2),
      );
      const [jp, zh, hits] = lines[a],
        key = Object.values(hits).find((t: any) => t.length >= 2) as string;
      const distractors = shuffled<string>(
        PLAN[i][n][0]
          .map((w: number) => WORDS[w][0])
          .filter(
            (t: string) =>
              !plain(jp).includes(t) &&
              !Object.keys(hits).some((w) => WORDS[+w][0] === t),
          ),
      );
      add(
        n,
        a,
        "词汇",
        plain(jp).replace(key, "（　）"),
        [key, ...distractors.slice(0, 2)],
        esc(zh),
      );
      focus.forEach((term: string, k: number) => {
        const row = lines.findIndex(([l]: [string]) => plain(l).includes(term));
        add(
          n,
          row,
          "语法",
          plain(lines[row][0]).replace(term, "（　）"),
          [term, ...scenes[n].alternatives[k]],
          esc(lines[row][1]),
          PLAN[i][n][1][k],
        );
      });
    } else {
      const j = lines.length - 1;
      if (n === 5)
        add(
          n,
          j,
          "口语",
          "根据本篇对话，下一句是什么？",
          [plain(lines[j][0]), ...mistakes(lines, j, 0).map(plain)],
          ruby(lines[j - 1][0]),
        );
      else
        add(
          n,
          j,
          "阅读",
          "这句话是什么意思？",
          [lines[j][1], ...mistakes(lines, j, 1)],
          ruby(lines[j][0]),
        );
      const h = 2;
      add(n, h, "听力", "这句话是什么意思？", [
        lines[h][1],
        ...mistakes(lines, h, 1),
      ]);
    }
  });
  return result;
}

export function firstQuiz() {
  return FIRST_CHECK.map(([kind, s, j, stem, options, why, grammar]: any[], idx: number) => {
    const [jp] = STORIES[s].lines[j];
    return {
      id: "first-day-" + idx,
      type: "story",
      kind,
      i: 0,
      media: null,
      grammar,
      stem,
      opts: shuffled(options),
      ans: options[0],
      why,
      clip: kind === "听力" ? "s" + s + "-" + j : null,
      reading: ["阅读", "口语"].includes(kind) ? ruby(jp) : "",
      source: [s, j],
    };
  });
}
