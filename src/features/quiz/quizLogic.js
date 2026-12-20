// Quiz Question Generation, Session State, Answer Grading, and Pure Formatters.
import { Insights } from "../../domain/insights.ts";
import {
  getGrammarEntry,
  getGrammarGuideMap,
} from "../../domain/grammarGuide/index.ts";
import {
  aud,
  esc,
  indexDay,
  mixedText,
  passageText,
  pickOne,
  plain,
  range,
  ruby,
  shuffled,
  today,
} from "../../utils/text.js";
import {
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
  levelOf,
  LISTEN,
  localId,
  offsets,
  owners,
  packForStage,
  passageId,
  PLAN,
  sections,
  storyClipId,
  storyRef,
  WORDS,
} from "../../stores/courseStore.js";
import {
  activity,
  db,
  dueGrammar,
  dueWords,
  finished,
  nextGroup,
  nextStep,
  nextUnit,
  passed,
  rememberSection,
  requestRender,
  save,
  schedule,
  scheduleWord,
  stageRef,
  studied,
  topicOf,
  uiState,
} from "../../stores/useAppStore.ts";
import { stopSound } from "../../stores/useAudioStore.ts";
import {
  advanceCourse,
  applicationQuestions,
  packQuestions,
  passageQuestions,
  stepUrl,
} from "../../services/studyFlow.js";
import {
  storyFeedback,
  storyFeedbackData,
  storyNames,
} from "../../services/storyExamples.ts";
export { storyFeedback, storyFeedbackData };

export const quizNames = {
  story: "情景练习",
  revisit: "语法复习",
  dictation: "听音补词",
  meaning: "课文理解",
  unit: "单元复习",
  daily: "每日巩固",
  focus: "原句填空",
  line: "听懂原句",
  kana: "假名认读",
  word: "词义选择",
  grammar: "语法填空",
  read: "阅读理解",
  listen: "听力问答",
  point: "句意理解",
  wrong: "错题重练",
};

export function scoped(k, i) {
  if (k === "w") {
    const s = owners.w[i];
    const ctx = packForStage(s)?.contextual || (s === 0 ? N5_CONTEXTUAL : []);
    if (ctx.includes(i)) return false;
  }
  return owners[k][i] === stageRef.value;
}

export function explainFocus(i) {
  const [line, token] = FOCUS[i],
    [cueLine, cue, note] = CUES[i];
  if (line === cueLine && (cue.includes(token) || token.includes(cue)))
    return note;
  return GRAMMAR[LESSONS[i][2]][1];
}

export function mkQ(type, i, r = Math.random, katakana = false, lesson = null) {
  if (["read", "focus", "listen"].includes(type) && episodes(i).length) {
    const kindMatch = {
      read: (k) => k === "阅读理解" || k === "阅读",
      focus: (k) => k === "语法",
      listen: (k) => k === "听力",
    }[type];
    const all = packQuestions(i, 4);
    const pool = kindMatch ? all.filter((q) => kindMatch(q.kind)) : all;
    const src = pool.length ? pool : all;
    return src[Math.floor(r() * src.length)];
  }
  let stem,
    ans,
    opts,
    why,
    reading = "",
    media = null;
  if (type === "kana") {
    const k = kana.flat()[i];
    stem = "「" + (katakana ? k.k : k.h) + "」的罗马音是？";
    ans = k.r;
    opts = [
      ans,
      ...shuffled(
        [
          ...new Set(
            kana
              .flat()
              .map((x) => x.r)
              .filter((n) => n !== ans),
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
    const meanings = new Set([ans]);
    const addFrom = (ids) => {
      for (const other of shuffled(ids, r)) {
        if (WORDS[other][0] !== w[0]) meanings.add(WORDS[other][2]);
        if (meanings.size === 3) break;
      }
    };
    if (lessonWords[lesson]) {
      addFrom(
        PLAN[lesson].find(([ws]) => ws.includes(i))?.[0] || lessonWords[lesson],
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
    if (type === "read") reading = l[3].map((x) => ruby(x[0])).join("<br>");
    else media = i;
  }
  if (type === "point") {
    const g = GRAMMAR[i];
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
          ...new Set(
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

export function unitQuiz(i) {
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
    .filter((j) => j < group);
  const earlier = links.length ? links : db.done.filter((j) => j < group);
  if (earlier.length) qs.push(mkQ("focus", pickOne(earlier)));
  return shuffled(qs);
}

export function stageMistakes(stage = stageRef.value) {
  return Object.values(db.mistakes).filter((m) =>
    m.type === "kana"
      ? stage === 0
      : !kindOf[m.type] || owners[kindOf[m.type]]?.[m.i] === stage,
  );
}

export function dailyKey(s = stageRef.value) {
  return s ? today() + "-s" + s : today();
}

function guideCheckQuestion(gi, ci, r = Math.random) {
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

export function startQuiz(type, specific) {
  const sizes = {
    kana: kana.flat().length,
    focus: LESSONS.length,
    word: WORDS.length,
    grammar: CLOZE.length,
    read: LESSONS.length,
    listen: LESSONS.length,
    point: GRAMMAR.length,
  };
  let qs = [];
  if (type === "read" && specific !== "" && episodes(+specific).length) {
    qs = packQuestions(+specific, 4);
  } else if (type === "revisit") {
    qs = dueGrammar()
      .slice(0, 10)
      .map((g) => {
        if (getGrammarEntry(localId("g", g), owners.g[g] ?? 0)?.checks?.length) {
          return mkQ("point", g);
        }
        const c = CLOZE.findIndex((row) => row[2] === g);
        return c >= 0 && db.grammarReview[g].level % 2 === 0
          ? mkQ("grammar", c)
          : mkQ("point", g);
      });
  } else if (
    type === "grammar" &&
    (specific === "" || specific === undefined) &&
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
  } else if (type === "unit" && LESSONS[specific]) qs = unitQuiz(+specific);
  else if (type === "wrong") {
    qs = shuffled(stageMistakes(stageRef.value))
      .slice(0, 10)
      .map((q) => ({ ...q, opts: shuffled(q.opts) }));
  } else if (type === "daily") {
    let n = indexDay() + stageRef.value * 97;
    const r = () =>
      (n = (Math.imul(1664525, n) + 1013904223) >>> 0) / 4294967296;
    const dKey = dailyKey(stageRef.value);
    let plan = db.daily[dKey];
    if (!plan?.questions || (plan.stage !== stageRef.value && !plan.completed)) {
      const pick = (items) => items[Math.floor(r() * items.length)],
        cur = nextUnit(stageRef.value);
      const stageDone = db.done.filter((i) => owners.l[i] === stageRef.value);
      const pool = [...new Set([...stageDone, cur])];
      const older = pool.filter((i) => i !== cur);
      const past = older.length ? pick(older) : cur;
      const due = dueWords();
      const familiar = passed(past).flatMap((idx) => sections[past][idx].words);
      const patterns = passed(past).flatMap(
        (idx) => sections[past][idx].grammar,
      );
      const words = due.length
        ? due
        : familiar.length
          ? familiar
          : PLAN[past][0][0];
      const questions = [
        mkQ("word", pick(words), r),
        mkQ("focus", cur, r),
        mkQ("point", pick(patterns.length ? patterns : PLAN[past][0][1]), r),
        mkQ("read", cur, r),
        mkQ("listen", past, r),
      ];
      const misses = stageMistakes(stageRef.value).filter(
        (m) => !questions.some((q) => q.id === m.id),
      );
      if (misses.length) questions[2] = pick(misses);
      plan = { stage: stageRef.value, questions, completed: !!plan?.completed };
      db.daily[dKey] = plan;
      save();
    }
    qs = plan.questions;
  } else if (type === "kana" && /^[012]-[01]$/.test(specific)) {
    const [group, script] = specific.split("-").map(Number);
    const offset = kana.slice(0, group).flat().length;
    const subset = kana[group]
      .map((item, j) => j)
      .filter((j) => db.heard.includes(kana[group][j].id + "-" + script));
    const ids = subset.length >= 5 ? subset : range(kana[group].length);
    qs = shuffled(ids)
      .slice(0, 5)
      .map((i) => mkQ("kana", offset + i, Math.random, script === 1));
  } else if (sizes[type]) {
    const ids =
      specific !== "" && specific !== undefined
        ? [Number(specific)]
        : shuffled(
            range(sizes[type]).filter(
              (i) => type === "kana" || scoped(kindOf[type], i),
            ),
          ).slice(0, 5);
    qs = ids
      .filter((i) => Number.isInteger(i) && i >= 0 && i < sizes[type])
      .map((i) => mkQ(type, i));
    if (type === "point" && specific !== "" && qs.length) {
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
    if (type === "read" && specific !== "" && qs.length) {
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
  };
}

export function ensureQuizSession(arg = uiState.arg, part = uiState.part) {
  if (!uiState.quiz) {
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

function decodeHtmlEntities(s) {
  return String(s)
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/&amp;/g, "&");
}

export function formatQuizReading(rawReading) {
  if (!rawReading) return "";
  return String(rawReading)
    .split(/<br\s*\/?>/gi)
    .map((segment) => {
      const line = decodeHtmlEntities(
        segment.replace(
          /<ruby>([^<]*)<rt>([^<]*)<\/rt><\/ruby>/gi,
          "{$1|$2}",
        ),
      );
      const dialog = /^([^：「]+：「)([\s\S]*)(」)$/.exec(line);
      if (dialog) {
        const [, prefix, inner, suffix] = dialog;
        const body =
          inner.includes("{") || /[ぁ-ヿ]/.test(inner)
            ? passageText(inner)
            : esc(inner);
        return mixedText(prefix) + body + esc(suffix);
      }
      if (line.includes("{") || /[ぁ-ヿ]/.test(line)) {
        return passageText(line);
      }
      return esc(line);
    })
    .join("<br>");
}

export function formatOptionHtml(q, opt) {
  if (/\{[^|{}]+\|[^{}]+\}/.test(String(opt || ""))) {
    return passageText(opt);
  }
  return ["dictation", "focus", "grammar"].includes(q.type) ||
    ["词汇", "语法", "填空", "应答", "口语"].includes(q.kind)
    ? passageText(opt)
    : mixedText(opt);
}

export function quizProgressLabel(quiz, part = "", headingTitle = "") {
  const q = quiz?.qs?.[quiz.idx];
  if (!q) return "";
  const label =
    (kindOf[q.type] ? levelOf(kindOf[q.type], q.i) + " · " : "") +
    (quiz.type === "group" ? "第 " + (nextGroup(+part) + 1) + " 节 · " : "") +
    (q.kind || quizNames[q.type] || "");
  return headingTitle && label === headingTitle ? "" : label;
}

export function quizNextLabel(quiz, isCorrect) {
  if (!quiz) return "下一题";
  if (quiz.idx + 1 === quiz.qs.length) {
    if (quiz.type === "group") {
      return isCorrect ? "完成本节" : "再试一次";
    }
    return "查看结果";
  }
  return "下一题";
}

export function buildQuizResultActions(arg, part = "") {
  const actions = [];
  if (arg === "revisit") {
    if (dueGrammar().length) {
      actions.push({
        type: "button",
        label: "下一组",
        do: "more-review",
        primary: true,
      });
    } else {
      actions.push({
        type: "link",
        label: "继续学习",
        href: stepUrl(nextUnit(), nextStep(nextUnit())),
        primary: true,
      });
    }
  }
  if (stageMistakes(stageRef.value).length) {
    actions.push({
      type: "button",
      label: "重练错题",
      do: "wrong",
      primary: true,
    });
  }
  if ((arg === "listen" || arg === "read") && part !== "" && LESSONS[+part]) {
    actions.push({
      type: "link",
      label: "回看课文",
      href: "lesson/" + part,
    });
  }
  if (arg === "read" && part !== "" && owners.l[part] === 0) {
    actions.push({
      type: "link",
      label: "本课巩固",
      href: "train/lesson/" + part,
    });
  }
  if (arg === "read" && part !== "" && LESSONS[part] && !studied(+part)) {
    actions.push({
      type: "link",
      label:
        "继续本课词句 · " +
        passed(+part).length +
        "/" +
        sections[part].length +
        " 节",
      href: stepUrl(+part),
      primary: true,
    });
  }
  if (arg === "read" && part !== "" && studied(+part) && LESSONS[+part + 1]) {
    actions.push({
      type: "link",
      label:
        owners.l[+part + 1] === owners.l[part]
          ? "下一课"
          : "进入 " + levelOf("l", +part + 1),
      href: stepUrl(+part + 1, nextStep(+part + 1)),
      primary: true,
    });
  }
  if (arg === "read" && part !== "") {
    const lessonIdx = +part;
    const localIdx = localId("l", lessonIdx);
    const stagePack = packForStage(owners.l[lessonIdx]);
    const unitIdx = Math.floor(localIdx / 3);
    const hasUnitReview = stagePack
      ? Boolean(stagePack.reviews?.[unitIdx]?.questions?.length)
      : true;
    if (localIdx % 3 === 2 && hasUnitReview) {
      actions.push({
        type: "link",
        label: "单元复习",
        href: "quiz/unit/" + part,
      });
    }
  }
  if (arg === "unit") {
    actions.push({
      type: "link",
      label: "继续学习",
      href: stepUrl(nextUnit(), nextStep(nextUnit())),
      primary: true,
    });
  }
  if (arg === "read" && part !== "") {
    actions.push({
      type: "link",
      label: "回到课程",
      href: "lessons",
    });
  }
  if (arg === "focus" && part !== "") {
    actions.push({
      type: "link",
      label: "继续盲听",
      href: stepUrl(+part, 3),
      primary: true,
    });
  }
  if (arg === "kana") {
    actions.push({
      type: "link",
      label: "去学第一课",
      href: stepUrl(offsets[stageRef.value]?.l || 0),
      primary: true,
    });
  }
  if (arg === "point" && part !== "") {
    actions.push({
      type: "link",
      label: "返回语法详情",
      href: "point/" + part,
      primary: true,
    });
  }
  if (!(arg === "read" && part !== "") && !(arg === "point" && part !== "")) {
    actions.push({
      type: "link",
      label: "返回练习",
      href: "practice",
    });
  }
  return actions;
}

export function recordAnswer(j) {
  const z = uiState.quiz;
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
  if (
    q.type === "word" &&
    (a !== q.ans || !db.review[q.i] || db.review[q.i].due <= Date.now())
  )
    scheduleWord(q.i, a === q.ans);
  if (a === q.ans) delete db.mistakes[q.id];
  else db.mistakes[q.id] = q;
  activity();
  requestRender(false);
}

export function advanceQuiz(afterGroupFn) {
  const z = uiState.quiz;
  if (!z || z.answers[z.idx] === undefined) return false;
  if (z.type === "group") {
    if (typeof afterGroupFn === "function") afterGroupFn(+uiState.part);
    return true;
  }
  z.idx++;
  if (uiState.arg === "read" && uiState.part !== "" && LESSONS[uiState.part]) {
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
  if (z.idx === z.qs.length && uiState.arg === "daily") {
    if (db.daily[z.date]) db.daily[z.date].completed = true;
    save();
  }
  requestRender(false);
  return true;
}

export function groupTest(i, n) {
  if (episodes(i).length) {
    const packed = packQuestions(i, n);
    if (packed.length) {
      return { type: "group", qs: packed, idx: 0, answers: [] };
    }
    const [ids = [], gs = []] = PLAN[i]?.[n] || [[], []];
    const wordQs = shuffled([...ids])
      .slice(0, 2)
      .map((w) => {
        const q = mkQ("word", w, Math.random, false, i);
        const alternatives = [
          ...new Set(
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
    const grammarQs = [];
    if (gs.length) {
      const targetGrammar = 3;
      const seenChecks = new Set();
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
      answers: [],
    };
  }
  const { scene } = sections[i][n];
  if (scene)
    return {
      type: "group",
      qs: applicationQuestions(i, n, scene),
      idx: 0,
      answers: [],
    };
  const [ids, gs] = PLAN[i][n];
  const qs = ids.map((w) => {
    const q = mkQ("word", w, Math.random, false, i);
    const alternatives = [
      ...new Set(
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
    )?.[q.passage]?.extensions?.find((item) => item.id === w);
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
    answers: [],
  };
}

export function episodeQuiz(i) {
  const result = [],
    scenes = episodes(i);
  function add(n, j, kind, stem, options, reading = "", grammar = null) {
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
  const mistakes = (rows, j, col) =>
    shuffled(
      [...new Set(rows.map((r) => r[col]))].filter((t) => t !== rows[j][col]),
    ).slice(0, 2);
  scenes.forEach(({ lines, check, focus }, n) => {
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
            ([jp], a) =>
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
      const a = lines.findIndex(([, , hits]) =>
        Object.values(hits).some((x) => x.length >= 2),
      );
      const [jp, zh, hits] = lines[a],
        key = Object.values(hits).find((t) => t.length >= 2);
      const distractors = shuffled(
        PLAN[i][n][0]
          .map((w) => WORDS[w][0])
          .filter(
            (t) =>
              !plain(jp).includes(t) &&
              !Object.keys(hits).some((w) => WORDS[w][0] === t),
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
      focus.forEach((term, k) => {
        const row = lines.findIndex(([l]) => plain(l).includes(term));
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
  return FIRST_CHECK.map(([kind, s, j, stem, options, why, grammar], idx) => {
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
