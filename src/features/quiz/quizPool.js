// Pure Quiz Formatting, Stage-Isolation Helpers, and Result Action Builders.
import { esc, mixedText, passageText } from "../../utils/text.js";
import {
  kindOf,
  LESSONS,
  levelOf,
  localId,
  offsets,
  owners,
  packForStage,
  sections,
} from "../../stores/courseStore.js";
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
import { stepUrl } from "../../services/studyFlow.js";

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

export function resolveQuestionKind(type) {
  return (
    kindOf[type] ||
    (["story", "dictation", "meaning"].includes(type) ? "l" : null)
  );
}

export function pruneOldDailyPlans(dailyMap, maxAgeDays = 14) {
  if (!dailyMap || typeof dailyMap !== "object") return;
  const cutoff = Date.now() - maxAgeDays * 86400000;
  for (const key of Object.keys(dailyMap)) {
    const m = /^(\d{4}-\d{2}-\d{2})/.exec(key);
    if (!m) continue;
    const ts = Date.parse(m[1] + "T00:00:00");
    if (Number.isFinite(ts) && ts < cutoff) delete dailyMap[key];
  }
}

export function stageMistakes(stage = stageRef.value) {
  return Object.values(db.mistakes).filter((m) => {
    if (!m || typeof m !== "object") return false;
    if (m.type === "kana") return stage === 0;
    const k = resolveQuestionKind(m.type);
    return k ? owners[k]?.[m.i] === stage : false;
  });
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

export function quizProgressLabel(quiz, part = "", headingTitle = "") {
  const q = quiz?.qs?.[quiz.idx];
  if (!q) return "";
  const k = resolveQuestionKind(q.type);
  const label =
    (k ? levelOf(k, q.i) + " · " : "") +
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
