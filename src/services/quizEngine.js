// Quiz Question Generation, Rendering, and Answer Grading Engine.
import { icon } from "../utils/icons.js";
import {
  aud,
  back,
  btn,
  esc,
  head,
  indexDay,
  link,
  mixedText,
  pad,
  passageText,
  pickOne,
  plain,
  range,
  ruby,
  shuffled,
  today,
} from "../utils/text.js";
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
  owners,
  packForStage,
  PLAN,
  sections,
  storyClipId,
  storyRef,
  WORDS,
} from "../stores/courseStore.js";
import {
  activity,
  db,
  dueGrammar,
  dueWords,
  nextGroup,
  nextStep,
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
} from "../stores/progressStore.js";
import { autoButton } from "../stores/audioStore.js";
import {
  answerExplanation,
  flowState,
  packQuestions,
  passageExample,
  stepUrl,
} from "./studyFlow.js";
import { storyNames, wordScene } from "./readerViews.js";


let _render = () => {};
export function bindQuizHooks({ render }) {
  if (render) _render = render;
}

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
  if (owners.l[i] === 1) return N4_FOCUS_NOTES[localId("l", i)];
  const [line, token] = FOCUS[i],
    [cueLine, cue, note] = CUES[i];
  if (line === cueLine && (cue.includes(token) || token.includes(cue)))
    return note;
  return GRAMMAR[LESSONS[i][2]][1];
}

export function storyFeedback(q) {
  if (q.transcript) {
    return q.transcript
      .map(
        ([jp, zh]) =>
          `<div class="usage"><div lang="ja">${passageText(jp)}</div><small>${esc(zh)}</small></div>`,
      )
      .join("");
  }
  const [s, j] = q.source,
    [jp, zh] = storyRef(s).story.lines[j];
  return `<div class="usage"><div lang="ja">${passageText(jp)}${aud(storyClipId(s, j), "重听原句")}</div><small>${zh}</small></div>`;
}

export function mkQ(type, i, r = Math.random, katakana = false, lesson = null) {
  if (["read", "focus", "listen"].includes(type) && episodes(i).length) {
    const pool = packQuestions(i, 4).filter(
      (q) => q.kind === { read: "阅读理解", focus: "语法", listen: "听力" }[type],
    );
    return pool[Math.floor(r() * pool.length)];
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
  const links = units.map((j) => (typeof RECALL !== "undefined" ? RECALL : undefined)?.[j]?.[0]).filter((j) => j < group);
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
        const c = CLOZE.findIndex((row) => row[2] === g);
        return c >= 0 && db.grammarReview[g].level % 2 === 0
          ? mkQ("grammar", c)
          : mkQ("point", g);
      });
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
      const gap = CLOZE.findIndex(([, , gi]) => gi === qs[0].i);
      if (gap !== -1) qs.push(mkQ("grammar", gap));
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

export function dailyKey(s = stageRef.value) {
  return s ? today() + "-s" + s : today();
}

export function quizPage() {
  const { arg, part } = uiState;
  if (!uiState.quiz) {
    if (
      arg === "read" &&
      part !== "" &&
      db.sessions["q" + part] &&
      (!episodes(+part).length ||
        db.sessions["q" + part].qs[0]?.type === "story")
    ) {
      uiState.quiz = db.sessions["q" + part];
    } else startQuiz(arg, part);
  }
  const z = uiState.quiz,
    q = z.qs[z.idx],
    ans = z.answers[z.idx];
  if (!q) {
    const score = z.qs.filter((x, i) => x.ans === z.answers[i]).length;
    return (
      '<div class="narrow">' +
      back("练习", "practice") +
      head(quizNames[arg] || "练习", "RESULT") +
      '<div class="panel studybox"><span class="en">' +
      (z.qs.length ? "SESSION COMPLETE" : "REVIEW") +
      "</span><h2>" +
      (z.qs.length
        ? "本次练习完成"
        : arg === "revisit"
          ? "没有到期语法"
          : "当前没有待练习的错题") +
      "</h2>" +
      (z.qs.length
        ? '<div class="big">' +
          score +
          " / " +
          z.qs.length +
          '</div><p class="hint">答对题数</p>'
        : "") +
      '<div class="actions center">' +
      (arg === "revisit"
        ? dueGrammar().length
          ? btn("下一组", "more-review", "primary")
          : link(
              "继续学习",
              stepUrl(nextUnit(), nextStep(nextUnit())),
              "btn primary",
            )
        : "") +
      (stageMistakes(stageRef.value).length
        ? btn("重练错题", "wrong", "primary")
        : "") +
      ((arg === "listen" || arg === "read") && part !== "" && LESSONS[+part]
        ? link("回看课文", "lesson/" + part)
        : "") +
      (arg === "read" && part !== "" && owners.l[part] === 0
        ? link("本课巩固", "train/lesson/" + part)
        : "") +
      (arg === "read" && part !== "" && LESSONS[part] && !studied(+part)
        ? link(
            "继续本课词句 · " +
              passed(+part).length +
              "/" +
              sections[part].length +
              " 节",
            stepUrl(+part),
            "btn primary",
          )
        : "") +
      (arg === "read" && part !== "" && studied(+part) && LESSONS[+part + 1]
        ? link(
            owners.l[+part + 1] === owners.l[part]
              ? "下一课"
              : "进入 " + levelOf("l", +part + 1),
            stepUrl(+part + 1, nextStep(+part + 1)),
            "btn primary",
          )
        : "") +
      (arg === "read" && part !== "" && Number(part) % 3 === 2
        ? link("单元复习", "quiz/unit/" + part)
        : "") +
      (arg === "unit"
        ? link(
            "继续学习",
            stepUrl(nextUnit(), nextStep(nextUnit())),
            "btn primary",
          )
        : "") +
      (arg === "read" && part !== "" ? link("回到课程", "lessons") : "") +
      (arg === "focus" && part !== ""
        ? link("继续盲听", stepUrl(+part, 3), "btn primary")
        : "") +
      (arg === "kana" ? link("去学第一课", stepUrl(offsets[stageRef.value]?.l || 0), "btn primary") : "") +
      (arg === "read" && part !== "" ? "" : link("返回练习", "practice")) +
      "</div></div></div>"
    );
  }
  return (
    '<div class="narrow">' +
    (flowState()
      ? ""
      : back("练习", "practice") + head(quizNames[arg], "PRACTICE")) +
    '<div class="progresslabel"><span>' +
    (kindOf[q.type] ? levelOf(kindOf[q.type], q.i) + " · " : "") +
    (z.type === "group" ? "第 " + (nextGroup(+part) + 1) + " 节 · " : "") +
    (q.kind || quizNames[q.type]) +
    "</span><span>" +
    pad(z.idx + 1) +
    " / " +
    pad(z.qs.length) +
    '</span></div><div class="progressbar"><i style="width:' +
    (100 * z.idx) / z.qs.length +
    '%"></i></div><div class="panel above">' +
    (q.clip
      ? '<div class="section-tools" data-speak="' +
        q.clip +
        '">' +
        btn(icon("speaker") + " 重听原句", "audio:" + q.clip) +
        autoButton() +
        "</div>"
      : "") +
    (q.media !== null
      ? '<div class="actions">' +
        btn(icon("headphones") + "播放对话", "dialog:" + q.media) +
        btn("慢速 0.75×", "slow:" + q.media) +
        "</div>"
      : "") +
    (q.blocks
      ? '<div class="lesson-sheet quiz-sources">' +
        N5Study.materials(q.blocks) +
        "</div>"
      : "") +
    (q.type !== "word" && q.reading
      ? '<div class="quiz-media" lang="ja">' + q.reading + "</div>"
      : "") +
    '<h2 class="quiz-stem">' +
    mixedText(q.stem) +
    "</h2>" +
    N5Study.translation(q) +
    (q.oral && ans === undefined
      ? '<details class="oral-options"><summary>先用日语回答，再查看选项</summary>'
      : "") +
    '<div class="options">' +
    q.opts
      .map(
        (o, j) =>
          '<button class="option ' +
          (ans !== undefined
            ? o === q.ans
              ? "good"
              : o === ans
                ? "bad"
                : ""
            : "") +
          '" data-do="answer:' +
          j +
          '" ' +
          (ans !== undefined ? 'aria-disabled="true"' : "") +
          "><b>" +
          String.fromCharCode(65 + j) +
          "</b>" +
          "<span>" +
          (["dictation", "focus", "grammar"].includes(q.type) ||
          ["词汇", "语法", "填空", "应答", "口语"].includes(q.kind)
            ? passageText(o)
            : mixedText(o)) +
          "</span></button>",
      )
      .join("") +
    "</div>" +
    (q.oral && ans === undefined ? "</details>" : "") +
    (ans !== undefined
      ? '<div class="feedback" data-correct="' +
        (ans === q.ans) +
        '"><b>' +
        (ans === q.ans
          ? "回答正确"
          : "正确答案为「" + mixedText(q.ans) + "」") +
        "</b><p>" +
        mixedText(q.reasons?.[ans] || answerExplanation(q)) +
        (q.type === "focus"
          ? aud("l" + q.i + "-" + FOCUS[q.i][0], "重听原句")
          : "") +
        "</p>" +
        (q.type === "story" ? storyFeedback(q) : "") +
        (q.type === "word"
          ? (q.passage != null && passageExample(q.passage, q.i)) ||
            wordScene(q.i, q.lesson)
          : "") +
        (q.media !== null
          ? "<details><summary>逐句对照</summary>" +
            LESSONS[q.media][3]
              .map(
                ([jp, zh], line) =>
                  '<p lang="ja">' +
                  passageText(jp) +
                  aud("l" + q.media + "-" + line, "重听原句") +
                  '</p><p class="hint">' +
                  zh +
                  "</p>",
              )
              .join("") +
            "</details>"
          : "") +
        "</div>" +
        btn(
          z.idx + 1 === z.qs.length
            ? z.type === "group"
              ? ans === q.ans
                ? "完成本节"
                : "再试一次"
              : "查看结果"
            : "下一题",
          "next",
          "primary",
        )
      : "") +
    "</div></div>"
  );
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
  _render(false);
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
