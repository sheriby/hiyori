// Pure Quiz Formatting, Stage-Isolation Helpers, and Result Action Builders.
import { Review } from "../../domain/review.ts";
import { esc, mixedText, passageText, shuffled } from "../../utils/text.ts";
import {
  allStageWords,
  kindOf,
  LESSONS,
  levelOf,
  localId,
  offsets,
  owners,
  packForStage,
  sections,
  type OwnerKey,
} from "../../stores/courseStore.ts";
import {
  db,
  dueGrammar,
  nextGroup,
  nextStep,
  nextUnit,
  passed,
  stageRef,
  studied,
} from "../../stores/useAppStore.ts";
import { stepUrl } from "../../services/studyFlow.ts";

export interface QuizResultAction {
  type: "button" | "link";
  label: string;
  do?: string;
  href?: string;
  primary?: boolean;
}

export const quizNames: Record<string, string> = {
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
  "weak-target": "薄弱靶向速清",
};

export function resolveQuestionKind(type: string): OwnerKey | null {
  return (
    kindOf[type] ||
    (["story", "dictation", "meaning"].includes(type) ? "l" : null)
  );
}

export function pruneOldDailyPlans(dailyMap: Record<string, any> | null | undefined, maxAgeDays = 14): void {
  if (!dailyMap || typeof dailyMap !== "object") return;
  const cutoff = Date.now() - maxAgeDays * 86400000;
  for (const key of Object.keys(dailyMap)) {
    const m = /^(\d{4}-\d{2}-\d{2})/.exec(key);
    if (!m) continue;
    const ts = Date.parse(m[1] + "T00:00:00");
    if (Number.isFinite(ts) && ts < cutoff) delete dailyMap[key];
  }
}

export function stageMistakes(stage: number = stageRef.value): any[] {
  return Object.values(db?.mistakes || {}).filter((m: any) => {
    if (!m || typeof m !== "object") return false;
    if (m.type === "kana") return stage === 0;
    const k = resolveQuestionKind(m.type);
    return k ? owners[k]?.[m.i] === stage : false;
  });
}

export function stageLeeches(stage: number = stageRef.value, threshold = 6) {
  if (!db?.review) return [];
  return Review.detectLeeches(db.review, allStageWords(stage), threshold);
}

export function stageWeakSummary(stage: number = stageRef.value) {
  const mistakes = stageMistakes(stage);
  const seenMistakeWords = new Set<number>(
    mistakes
      .filter((m) => m.type === "word" && typeof m.i === "number")
      .map((m) => m.i),
  );
  const seenMistakeGrammar = new Set<number>(
    mistakes
      .filter((m) => m.type === "point" && typeof m.i === "number")
      .map((m) => m.i),
  );
  const dueGrammarIds = dueGrammar().filter(
    (g) => owners.g[g] === stage && !seenMistakeGrammar.has(g),
  );
  const leeches = stageLeeches(stage, 6);
  const weakWordIds: number[] = [];
  const seenWords = new Set<number>(seenMistakeWords);
  for (const item of leeches) {
    if (typeof item.id === "number" && !seenWords.has(item.id)) {
      seenWords.add(item.id);
      weakWordIds.push(item.id);
    }
  }
  const trackedWeak = Object.entries(db?.weak || {})
    .filter(([key, rec]: [string, any]) => {
      if (!key.startsWith("w") || !rec) return false;
      const wid = Number(key.slice(1));
      if (!Number.isInteger(wid) || owners.w[wid] !== stage || seenWords.has(wid))
        return false;
      const misses = Number(rec.misses ?? rec.miss ?? 0);
      const hits = Number(rec.correct ?? rec.hit ?? 0);
      return misses >= 2 || (misses > 0 && misses >= hits);
    })
    .sort(([, a]: [string, any], [, b]: [string, any]) => {
      const aMiss = Number(a.misses ?? a.miss ?? 0);
      const bMiss = Number(b.misses ?? b.miss ?? 0);
      return bMiss - aMiss;
    });
  for (const [key] of trackedWeak) {
    const wid = Number(key.slice(1));
    if (!seenWords.has(wid)) {
      seenWords.add(wid);
      weakWordIds.push(wid);
    }
  }
  return {
    mistakes,
    dueGrammarIds,
    leechIds: leeches.map((x) => x.id),
    weakWordIds,
    total: mistakes.length + dueGrammarIds.length + weakWordIds.length,
  };
}

export type WeakTargetPlanItem =
  | { kind: "mistake"; q: any }
  | { kind: "grammar"; id: number }
  | { kind: "word"; id: number };

export function buildWeakTargetPlan(
  stage: number = stageRef.value,
  limit = 8,
): WeakTargetPlanItem[] {
  const cap = Math.max(1, Math.min(20, Math.floor(Number(limit) || 8)));
  const { mistakes, dueGrammarIds, weakWordIds } = stageWeakSummary(stage);
  const mPool: WeakTargetPlanItem[] = shuffled(mistakes).map((q) => ({ kind: "mistake", q }));
  const gPool: WeakTargetPlanItem[] = shuffled(dueGrammarIds).map((id) => ({ kind: "grammar", id }));
  const wPool: WeakTargetPlanItem[] = shuffled(weakWordIds).map((id) => ({ kind: "word", id }));

  const picked: WeakTargetPlanItem[] = [
    ...mPool.splice(0, Math.min(4, cap)),
    ...gPool.splice(0, Math.min(2, cap)),
    ...wPool.splice(0, Math.min(2, cap)),
  ];
  const overflow = [...mPool, ...gPool, ...wPool];
  while (picked.length < cap && overflow.length) {
    const next = overflow.shift();
    if (next) picked.push(next);
  }
  return shuffled(picked.slice(0, cap));
}

function decodeHtmlEntities(s: string): string {
  return String(s)
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/&amp;/g, "&");
}

export function formatQuizReading(rawReading: string | null | undefined): string {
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

export function formatOptionHtml(q: any, opt: string): string {
  if (/\{[^|{}]+\|[^{}]+\}/.test(String(opt || ""))) {
    return passageText(opt);
  }
  return ["dictation", "focus", "grammar"].includes(q.type) ||
    [
      "词汇",
      "语法",
      "词汇与语法",
      "句序排序",
      "填空",
      "应答",
      "情景应答",
      "口语",
      "口语接话",
      "综合运用",
    ].includes(q.kind)
    ? passageText(opt)
    : mixedText(opt);
}

export function quizProgressLabel(quiz: any, part = "", headingTitle = ""): string {
  const q = quiz?.qs?.[quiz.idx];
  if (!q) return "";
  const k = resolveQuestionKind(q.type);
  const label =
    (k ? levelOf(k, q.i) + " · " : "") +
    (quiz.type === "group" ? "第 " + (nextGroup(+part) + 1) + " 节 · " : "") +
    (q.kind || quizNames[q.type] || "");
  return headingTitle && label === headingTitle ? "" : label;
}

export function quizNextLabel(quiz: any, isCorrect: boolean): string {
  if (!quiz) return "下一题";
  if (quiz.idx + 1 === quiz.qs.length) {
    if (quiz.type === "group") {
      return isCorrect ? "完成本节" : "再试一次";
    }
    return "查看结果";
  }
  return "下一题";
}

export function buildQuizResultActions(arg: string, part = ""): QuizResultAction[] {
  const actions: QuizResultAction[] = [];
  if (arg === "revisit") {
    if (dueGrammar().some((g) => owners.g[g] === stageRef.value)) {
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
  if (arg === "weak-target") {
    if (stageWeakSummary(stageRef.value).total > 0) {
      actions.push({
        type: "button",
        label: "继续速清",
        do: "weak-target",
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
  if (arg !== "weak-target" && stageMistakes(stageRef.value).length) {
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
  if (arg === "read" && part !== "" && owners.l[+part] === 0) {
    actions.push({
      type: "link",
      label: "本课巩固",
      href: "train/lesson/" + part,
    });
  }
  if (arg === "read" && part !== "" && LESSONS[+part] && !studied(+part)) {
    actions.push({
      type: "link",
      label:
        "继续本课词句 · " +
        passed(+part).length +
        "/" +
        sections[+part].length +
        " 节",
      href: stepUrl(+part),
      primary: true,
    });
  }
  if (arg === "read" && part !== "" && studied(+part) && LESSONS[+part + 1]) {
    actions.push({
      type: "link",
      label:
        owners.l[+part + 1] === owners.l[+part]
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
