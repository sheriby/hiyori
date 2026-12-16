// Lesson Flow, Section Progression, Passage/Application Study, and Section Tests.
import { icon } from "../utils/icons.js";
import {
  aud,
  btn,
  esc,
  link,
  mixedText,
  pad,
  passageText,
  pickOne,
  plain,
  ruby,
  shuffled,
  wordLabel,
} from "../utils/text.js";
import {
  courseGrammar,
  courseWords,
  episodes,
  extensionFor,
  GRAMMAR,
  inStage,
  isDialogue,
  LESSONS,
  lessonWords,
  owners,
  packForLesson,
  packLocalLesson,
  passageId,
  PLAN,
  sections,
  storyClipId,
  storyWords,
  unitName,
  WORDS,
  CLOZE,
} from "../stores/courseStore.js";
import {
  activity,
  db,
  finished,
  groupSession,
  nextGroup,
  nextStep,
  passed,
  rememberSection,
  scheduleWord,
  selectStage,
  star,
  studied,
  toast,
  trackWord,
  uiState,
} from "../stores/progressStore.js";
import { autoButton, resetLastSpeak, stopSound } from "../stores/audioStore.js";


export const flowLabels = ["分节学", "课文", "精讲", "盲听", "测验"];

export function stepUrl(i, step = 0) {
  return [
    "flash/lesson/" + i,
    "lesson/" + i,
    "point/" + LESSONS[i][2] + "/" + i,
    "listen/" + i,
    "quiz/read/" + i,
  ][step];
}

export function flowState() {
  const { route, arg, part } = uiState;
  const i =
    (route === "flash" && arg === "lesson") ||
    (route === "quiz" && arg === "read") ||
    route === "point"
      ? part
      : ["lesson", "listen"].includes(route)
        ? arg
        : "";
  if (!/^\d+$/.test(i) || !LESSONS[i]) return null;
  const step = ["flash", "lesson", "point", "listen", "quiz"].indexOf(route);
  if (step < 0 || (step === 2 && +arg !== LESSONS[i][2])) return null;
  return { i: +i, step };
}

export function visited(i, step) {
  if (step === 4) return db.done.includes(i);
  if (step === 0) return studied(i);
  return false;
}

export function flowHeader(i, step) {
  const lessonPage = episodes(i).length;
  const local =
    lessonPage && (step === 1 || step === 2 || step === 3)
      ? N5Study.section()
      : 0;
  const destination = (j) => {
    if (!lessonPage || !local) return stepUrl(i, j);
    if (j === 2)
      return local < 4 ? N5Study.pointUrl(i, local) : "lesson/" + i + "/" + local;
    if (j === 1 || j === 3) return stepUrl(i, j) + "/" + local;
    return stepUrl(i, j);
  };
  return (
    '<div class="flowhead narrow"><div class="panel-head">' +
    link(icon("arrow") + unitName(i), "lessons", "back") +
    "<strong>" +
    LESSONS[i][0] +
    "</strong>" +
    '<button class="linkbtn" data-lookup="" title="查词 · ⌘ K" aria-label="查词">' +
    icon("search") +
    "</button>" +
    star("l" + i) +
    '</div><div class="flowtabs">' +
    flowLabels
      .map((label, j) =>
        link(
          "<b>" + (visited(i, j) && j !== step ? "✓" : j + 1) + "</b>" + label,
          destination(j),
          j === step ? "chosen" : "",
        ),
      )
      .join("") +
    "</div></div>"
  );
}

export const nextButton = (i, step) =>
  link(flowLabels[step] + icon("arrow"), stepUrl(i, step), "btn primary");

export function groupHead(i, n, tools = "") {
  return (
    '<div class="narrow lesson-tools"><div class="groupbar">' +
    sections[i]
      .map(
        (row, j) =>
          '<button data-do="group:' +
          j +
          '" class="' +
          (j === n ? "chosen" : "") +
          '" aria-label="第 ' +
          (j + 1) +
          ' 节" aria-pressed="' +
          (j === n) +
          '">' +
          (passed(i).includes(j) ? "✓ " : "") +
          row.label +
          "</button>",
      )
      .join("") +
    '</div><button class="index-btn" data-do="open-index" aria-haspopup="dialog">目录</button>' +
    tools +
    "</div>"
  );
}

export function passageToolbar(i, n, b) {
  if (uiState.previewReading || b.pos >= PLAN[i][n][0].length) return "";
  return (
    '<div class="narrow section-tools"><span>第 ' +
    (n + 1) +
    " 节</span>" +
    btn(icon("book") + " 本节课文", "open-reading") +
    autoButton() +
    "</div>"
  );
}

export function extensionExample(entry) {
  const [jp, zh] = entry.example;
  return `<div class="usage extension-example">
    <div lang="ja">${passageText(jp, [WORDS[entry.id][0]])}${aud("extra-" + entry.id, "播放用例")}</div>
    <small>${esc(zh)}</small><p>${mixedText(entry.usage)}</p></div>`;
}

export const wordExamples = new Map();

export function exampleFor(id, gs) {
  if (lessonWords.some((row) => row.includes(id))) return "";
  const w = WORDS[id][0];
  if (w.length === 1 && !/[一-龯]/.test(w)) return "";
  if (!wordExamples.has(id)) {
    const g = [...gs, ...inStage("g", owners.w[id])].find((g) =>
      plain(GRAMMAR[g][3]).includes(w),
    );
    wordExamples.set(id, g);
  }
  const g = wordExamples.get(id);
  if (g === undefined) return "";
  return (
    '<div class="usage"><div lang="ja">' +
    passageText(GRAMMAR[g][3]) +
    aud("g" + g) +
    "</div><small>" +
    esc(GRAMMAR[g][2]) +
    "</small></div>"
  );
}

let _storyExample = () => "";
let _storyReader = () => "";
let _glossary = () => "";
let _listeningPlayer = () => "";
let _replyPractice = () => "";
let _episodeGrammar = () => "";
let _firstGrammar = () => "";
let _wordScene = () => "";
let _wordCard = () => "";
let _quizPage = () => "";
let _mkQ = () => null;
let _render = () => {};

export function bindStudyFlowHooks(hooks) {
  if (hooks.storyExample) _storyExample = hooks.storyExample;
  if (hooks.storyReader) _storyReader = hooks.storyReader;
  if (hooks.glossary) _glossary = hooks.glossary;
  if (hooks.listeningPlayer) _listeningPlayer = hooks.listeningPlayer;
  if (hooks.replyPractice) _replyPractice = hooks.replyPractice;
  if (hooks.episodeGrammar) _episodeGrammar = hooks.episodeGrammar;
  if (hooks.firstGrammar) _firstGrammar = hooks.firstGrammar;
  if (hooks.wordScene) _wordScene = hooks.wordScene;
  if (hooks.wordCard) _wordCard = hooks.wordCard;
  if (hooks.quizPage) _quizPage = hooks.quizPage;
  if (hooks.mkQ) _mkQ = hooks.mkQ;
  if (hooks.render) _render = hooks.render;
}

export function passageExample(k, id) {
  const entry = (typeof MAIN_SCENES !== "undefined" ? MAIN_SCENES : undefined)?.[k]?.extensions?.find((w) => w.id === id);
  if (entry) return extensionExample(entry);
  const j = PASSAGES[k].findIndex((row) => row[2][id]);
  if (j < 0 && (typeof MAIN_SCENES !== "undefined" ? MAIN_SCENES : undefined)?.[k]) return _storyExample(id);
  if (j < 0) return "";
  const [jp, zh] = PASSAGES[k][j];
  return (
    '<div class="usage"><div lang="ja">' +
    passageText(jp) +
    aud("p" + k + "-" + j, "重听原句") +
    "</div><small>" +
    esc(zh) +
    "</small></div>"
  );
}

export function sectionExample(i, n, id) {
  const scenes = episodes(i);
  if (scenes.length) {
    const scene = scenes[n];
    const j = scene?.lines?.findIndex((row) => row[2]?.[id]) ?? -1;
    if (j >= 0) {
      const [jp, zh] = scene.lines[j];
      return (
        '<div class="usage"><div lang="ja">' +
        passageText(jp) +
        aud(storyClipId(6 * i + n, j), "重听原句") +
        "</div><small>" +
        esc(zh) +
        "</small></div>"
      );
    }
    return _storyExample(id);
  }
  return passageExample(passageId(i, n), id);
}

export function passagePage(i, n, b) {
  const [ws, gs] = PLAN[i][n],
    k = passageId(i, n),
    lines = PASSAGES[k],
    dialog = isDialogue(k);
  const ids = ws.filter((id) => lines.some((row) => row[2][id]));
  const action = uiState.previewReading
    ? btn("返回学习", "close-reading", "primary")
    : btn("语法精讲" + icon("arrow"), "section-grammar", "primary");
  if (episodes(i).length) return _storyReader(i * 6 + n, action);
  return (
    '<div class="narrow reader wide-study"><div class="reading-desk"><section class="panel story-panel" data-book="section-' +
    k +
    '"><div class="panel-head"><h2>' +
    (dialog ? "情景对话" : "短文精读") +
    '</h2><span class="en">' +
    gs.map((g) => esc(GRAMMAR[g][0])).join("　") +
    '</span></div><div class="actions">' +
    btn(icon("play") + " 连播", "passage:" + k, "primary") +
    btn("慢速", "passage-slow:" + k) +
    btn(uiState.showTrans ? "隐藏译文" : "显示译文", "trans") +
    btn(uiState.showRuby ? "隐藏假名" : "显示假名", "ruby") +
    '</div><div class="scene-lines">' +
    lines
      .map(
        ([jp, zh], j) =>
          '<div class="dialogline"><span class="speaker">' +
          (dialog ? "AB"[j % 2] : pad(j + 1)) +
          '</span><div><div class="jp" lang="ja">' +
          passageText(jp, PASSAGE_FOCUS[k], uiState.showRuby) +
          "</div>" +
          (uiState.showTrans ? '<div class="hint">' + esc(zh) + "</div>" : "") +
          "</div>" +
          aud("p" + k + "-" + j, "播放本句") +
          "</div>",
      )
      .join("") +
    '</div><div class="story-foot">' +
    action +
    "</div></section>" +
    _glossary(
      "section-" + k,
      ids,
      lines,
      [],
      gs
        .map(
          (g) =>
            `<div class="gloss-grammar"><b>${mixedText(GRAMMAR[g][0])}</b> ${mixedText(GRAMMAR[g][1])}</div>`,
        )
        .join(""),
    ) +
    "</div></div>"
  );
}

export function passageQuestions(i, n) {
  const k = passageId(i, n),
    lines = PASSAGES[k],
    [ws] = PLAN[i][n];
  const targets = lines.flatMap(([jp, zh, matches], j) =>
    Object.entries(matches).map(([w, text]) => ({ j, w: +w, text })),
  );
  const exact = targets.filter(
    ({ w, text }) => WORDS[w][0] === text && text.length > 1,
  );
  const { j, w, text } = pickOne(exact.length ? exact : targets);
  const [jp, zh] = lines[j],
    other = (j + 1) % lines.length;
  const candidates = shuffled([
    ...new Set(
      ws
        .filter((id) => id !== w)
        .map((id) => WORDS[id][0])
        .filter((t) => t !== text && !plain(jp).includes(t)),
    ),
  ]);
  if (candidates.length < 2) {
    for (const id of ws) {
      const choice = WORDS[id][0];
      if (choice !== text && !candidates.includes(choice))
        candidates.push(choice);
    }
  }
  const options = shuffled([text, ...candidates.slice(0, 2)]);
  const otherTranslations = shuffled(
    [
      ...new Set(
        PLAN[i].flatMap((_, a) =>
          PASSAGES[passageId(i, a)].map((row) => row[1]),
        ),
      ),
    ].filter((t) => t !== lines[other][1]),
  );
  return [
    {
      id: "dictation-" + k,
      type: "dictation",
      i,
      media: null,
      clip: "p" + k + "-" + j,
      stem: plain(jp).replace(text, "（　）"),
      opts: options,
      ans: text,
      why: plain(jp) + "　" + zh,
      reading: "",
    },
    {
      id: "meaning-" + k,
      type: "meaning",
      i,
      media: null,
      clip: "p" + k + "-" + other,
      stem: "结合课文，哪一项符合这句话的意思？",
      opts: shuffled([lines[other][1], ...otherTranslations.slice(0, 2)]),
      ans: lines[other][1],
      why: plain(lines[other][0]) + "　" + lines[other][1],
      reading: ruby(lines[other][0]),
    },
  ];
}

export const applicationTitle = (scene) =>
  scene.taskTitle || (scene.reading ? "长句拆解" : "口语精讲");

export function applicationExplanation(s, scene, nav) {
  const j = scene.reading ? scene.split[0] : scene.reply[0];
  const indices = scene.reading ? [j] : [j, j + 1];
  const focus = scene.reading
    ? `<p class="chunked" lang="ja">${scene.split[1]
        .split("/")
        .map((t) => "<span>" + passageText(t) + "</span>")
        .join("")}</p>`
    : `<p>${esc(scene.cue)}</p>`;
  const prefix = packForLesson(Math.floor(s / 6))?.prefix || "";
  return `<div class="narrow wide-study grammar-desk application">
    <div class="rule-column">${nav.tabs}<section class="panel rule"><h2>${nav.tabs ? esc(scene.label) : applicationTitle(scene)}</h2>
      ${focus}<div class="contrast">${mixedText(scene.explanation || scene.speech)}</div></section>
      <div class="actions story-next">${nav.actions}</div></div>
    <section class="panel examples"><h3>${scene.reading ? "原句" : "对话原声"}</h3>
      <div class="example-deck">${indices
        .map((k) => {
          const [jp, zh] = scene.lines[k];
          return `<article><div><div class="jp" lang="ja"><span>${passageText(jp)}</span>${aud(prefix + "s" + s + "-" + k, "朗读")}</div><p>${esc(zh)}</p></div></article>`;
        })
        .join("")}</div></section></div>`;
}

export function applicationPage(i, n, session, scene) {
  const s = i * 6 + n;
  if (session.phase === "listen") return _listeningPlayer(i, n, session);
  if (session.phase === "reply") {
    return `<div class="narrow panel studybox role-play"><h2>接话练习</h2>
      ${_replyPractice(s)}
      <div class="actions">${btn("回到盲听", "section-listen")}${btn("接话挑战", "start-section", "primary")}</div></div>`;
  }
  if (session.phase !== "grammar")
    return _storyReader(
      s,
      btn(applicationTitle(scene) + icon("arrow"), "section-grammar", "primary"),
    );
  const action = scene.reading
    ? btn("阅读理解", "start-section", "primary")
    : btn("本节盲听", "section-listen", "primary");
  return applicationExplanation(s, scene, {
    tabs: "",
    actions: btn("回到课文", "section-reading") + action,
  });
}

export function applicationQuestions(i, n, scene) {
  const s = i * 6 + n,
    lines = scene.lines;
  function question(j, stem, choices, reading, why) {
    return {
      id: "application-" + s + "-" + j,
      type: "story",
      i,
      source: [s, j],
      kind: scene.reading ? "阅读" : "口语",
      stem,
      reading,
      why,
      media: null,
      opts: shuffled([...choices]),
      ans: choices[0],
    };
  }
  const alternatives = (j, col) => {
    const values = lines.map((row) => (col ? row[col] : plain(row[col])));
    const other = [...new Set(values)].filter((t) => t !== values[j]);
    return [values[j], ...shuffled(other).slice(0, 2)];
  };
  if (scene.reading) {
    const [j, stem, ...choices] = scene.comprehension;
    const [k] = scene.split;
    return [
      question(j, stem, choices, "", "原文第 " + (j + 1) + " 句"),
      question(
        k,
        "这句话是什么意思？",
        alternatives(k, 1),
        ruby(lines[k][0]),
        scene.explanation,
      ),
    ];
  }
  const [j] = scene.reply;
  return [
    question(
      j + 1,
      scene.cue,
      alternatives(j + 1, 0),
      ruby(lines[j][0]),
      scene.speech,
    ),
  ];
}

export function groupPage(i) {
  const n = nextGroup(i),
    b = groupSession(i);
  if (!b) {
    uiState.quiz = null;
    const next =
      finished(i) && LESSONS[i + 1]
        ? link("下一课", stepUrl(i + 1, nextStep(i + 1)), "btn primary")
        : nextButton(i, nextStep(i));
    return (
      groupHead(i, n) +
      '<div class="panel narrow studybox"><h2>本课所有小节已完成</h2><p class="hint">' +
      courseWords(i).length +
      " 个词 · " +
      courseGrammar(i).length +
      " 项语法</p>" +
      next +
      "</div>"
    );
  }
  const { words: ids, grammar: gs, scene } = sections[i][n],
    total = ids.length;
  const header = groupHead(i, n, b.quiz || scene ? "" : passageToolbar(i, n, b));
  uiState.quiz = b.quiz || null;
  if (episodes(i).length) {
    if (scene) {
      uiState.quiz = null;
      return header + N5Study.exercise(i, n, b);
    }
    if (!uiState.quiz && b.phase === "grammar")
      return header + N5Study.grammar(i, n, b);
  }
  if (uiState.quiz) {
    return (
      header +
      '<div class="narrow" data-section-quiz-host data-study-title="测验" data-vue-managed="1"></div>'
    );
  }
  if (scene) return header + applicationPage(i, n, b, scene);
  if (uiState.previewReading) return header + passagePage(i, n, b);
  if (b.pos >= total) {
    if (b.phase === "grammar")
      return header + (i === 0 ? _firstGrammar(n) : _episodeGrammar(i, n));
    if (b.phase === "listen") return header + _listeningPlayer(i, n, b);
    return header + passagePage(i, n, b);
  }
  const label =
    '<div class="narrow"><div class="progresslabel"><span>' +
    total +
    " 词 · " +
    gs.length +
    " 项语法</span><span>" +
    (b.pos + 1) +
    " / " +
    total +
    '</span></div><div class="progressbar"><i style="width:' +
    (100 * b.pos) / total +
    '%"></i></div><div class="panel above">';
  const id = ids[b.pos];
  return (
    header +
    label +
    _wordCard(
      id,
      b.flip,
      "learn",
      () => sectionExample(i, n, id) || _wordScene(id, i) || exampleFor(id, gs),
      episodes(i)[n]?.extensions?.find((w) => w.id === id),
    ) +
    "</div></div>"
  );
}

export function groupIndex(i) {
  return (
    '<div class="voice-title"><h2>本课目录 · ' +
    passed(i).length +
    " / " +
    sections[i].length +
    ' 节</h2><button type="button" class="voice-close" data-do="close-index" aria-label="关闭">' +
    icon("close") +
    '</button></div><div class="index-list">' +
    sections[i]
      .map(
        ({ words: ws, grammar: gs, scene }, j) =>
          '<div class="related"><strong>第 ' +
          (j + 1) +
          " 节 " +
          (episodes(i).length ? episodes(i)[j].label + " " : "") +
          (passed(i).includes(j) ? "✓" : "") +
          '</strong><p lang="ja">' +
          (scene
            ? passageText(scene.title)
            : ws
                .map((w) => wordLabel(WORDS[w][0], WORDS[w][0], WORDS[w][1]))
                .join("　")) +
          "</p>" +
          gs
            .map(
              (g) =>
                '<p lang="ja">' +
                passageText(GRAMMAR[g][0]) +
                "　<small>" +
                esc(GRAMMAR[g][1]) +
                "</small></p>",
            )
            .join("") +
          btn(passed(i).includes(j) ? "再练一次" : "进入本节", "group:" + j) +
          "</div>",
      )
      .join("") +
    "</div>"
  );
}

export function courseIndex(i) {
  const current = nextGroup(i);
  const entries = sections[i]
    .map((row, n) => {
      const name = typeof row.label === "string" ? row.label : "第 " + (n + 1) + " 节";
      const state = passed(i).includes(n)
        ? icon("check")
        : n === current
          ? "当前"
          : "";
      return link(
        `<span class="route-num">${pad(n + 1)}</span><strong>${esc(name)}</strong>
      <span class="push"></span><small>${state}</small>${icon("chev")}`,
        stepUrl(i) + "/" + n,
        "route-item section-entry" + (n === current ? " current" : ""),
      );
    })
    .join("");
  return `<div class="voice-title"><h2>${esc(LESSONS[i][0])}</h2>
    <button type="button" class="voice-close" data-do="close-index" aria-label="关闭">${icon("close")}</button></div>
    <div class="index-list course-index">
      <div class="course-shortcuts">${link("整课单词", "flash/course/" + i)}
      ${link("课文", stepUrl(i, 1))}${link("整课测验", stepUrl(i, 4))}</div>
      ${entries}</div>`;
}

export function packQuestions(i, n) {
  const pack = packForLesson(i);
  const local = packLocalLesson(i);
  const unit = n === 5,
    exam = n === 4,
    id = unit ? Math.floor(local / 3) : local;
  const paper = unit ? pack?.reviews?.[id] : exam ? pack?.papers?.[id] : null;
  const tasks = paper ? paper.questions : episodes(i)[n].tasks;
  const from = unit ? 6 : 9;
  const prefix = pack?.prefix || "";
  const idPrefix = (pack?.level || "n5").toLowerCase();
  return tasks.map((q, k) => {
    const code = (id * 6 + n) * 20 + k;
    const isLegacyOralLayout = !pack || pack.level === "N5" || pack.level === "N4";
    const reading = paper && k >= from && k < from + (unit ? 2 : 3);
    const oral = unit ? k === 10 : exam ? (isLegacyOralLayout ? k >= 16 && k <= 18 : false) : k === 7;
    const isVocabQ = /怎么读|读音|对应的汉字|意思是|词义/.test(q.ask || "");
    const vocabCut = isLegacyOralLayout ? (exam ? 4 : 3) : unit ? 2 : exam ? 3 : 4;
    const kind = q.turns
      ? "听力"
      : reading
        ? "阅读理解"
        : oral
          ? "口语接话"
          : paper && k === tasks.length - 1 && isLegacyOralLayout
            ? "专题"
            : isVocabQ || (!paper && k < vocabCut) || (unit && k < 2) || (exam && k < vocabCut)
              ? "词汇"
              : "语法";
    return {
      id: idPrefix + "-" + code,
      type: "story",
      i,
      kind,
      media: null,
      clip:
        q.turns?.map((_, j) => prefix + "t" + code + "-" + j).join(",") || null,
      stem: q.ask,
      askZh: q.askZh,
      opts: shuffled(q.options),
      original: q.options,
      ans: q.options[q.answer],
      why: q.why,
      blocks: reading ? paper.blocks : null,
      oral,
      transcript: q.turns?.map(({ jp }) => [jp, ""]) || [],
    };
  });
}

export function answerExplanation(q) {
  const why = q.why || "";
  return q.original
    ? why.replace(/[A-D]/g, (c) => {
        const j = q.opts.indexOf(q.original[c.charCodeAt(0) - 65]);
        return j === -1 ? c : "ABCD"[j];
      })
    : why;
}

export function groupTest(i, n) {
  if (episodes(i).length)
    return { type: "group", qs: packQuestions(i, n), idx: 0, answers: [] };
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
    const q = _mkQ("word", w, Math.random, false, i);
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
    const entry = (typeof MAIN_SCENES !== "undefined" ? MAIN_SCENES : undefined)?.[q.passage]?.extensions?.find(
      (item) => item.id === w,
    );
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
    qs.push(gap < 0 ? _mkQ("point", g) : _mkQ("grammar", gap));
  }
  return {
    type: "group",
    qs: [...passageQuestions(i, n), ...shuffled(qs)],
    idx: 0,
    answers: [],
  };
}

export function learnNext(i, ok) {
  const n = nextGroup(i),
    b = groupSession(i);
  const ids = sections[i][n].words;
  if (b.pos >= ids.length) return;
  rememberSection(i);
  trackWord(ids[b.pos], ok);
  scheduleWord(ids[b.pos], ok);
  b.pos++;
  resetLastSpeak();
  b.flip = false;
  stopSound();
  activity();
  _render(false);
}

export function advanceCourse(i) {
  if (db.history[owners.l[i]]?.i === i) delete db.history[owners.l[i]];
  if (LESSONS[i + 1] && !finished(i + 1)) {
    const s = owners.l[i + 1];
    if (!db.history[s]) db.history[s] = { i: i + 1, step: 0 };
    selectStage(s);
  }
}

export function finishSection(i, n) {
  const b = db.groups[i];
  const review = b.passed.includes(n);
  if (!review) b.passed.push(n);
  delete b.sessions[n];
  uiState.browsingSection = null;
  if (b.active === n) delete b.active;
  if (!review && studied(i)) {
    db.history[owners.l[i]] = { i, step: 4 };
    if (finished(i)) advanceCourse(i);
  }
  toast("第 " + (n + 1) + " 节已完成");
}

export function afterGroupAnswer(i) {
  const n = nextGroup(i),
    q = uiState.quiz.qs[uiState.quiz.idx];
  rememberSection(i);
  if (uiState.quiz.answers[uiState.quiz.idx] !== q.ans) {
    uiState.quiz.qs.push({ ...q, opts: shuffled(q.opts) });
  }
  uiState.quiz.idx++;
  resetLastSpeak();
  if (uiState.quiz.idx === uiState.quiz.qs.length) {
    finishSection(i, n);
    uiState.quiz = null;
  }
  stopSound();
  activity();
  _render(false);
}
