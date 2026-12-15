// Story Reader, Blind Listening Player, Grammar Study Views, and Sources View.
import { icon } from "../utils/icons.js";
import {
  $,
  aud,
  back,
  btn,
  esc,
  ext,
  head,
  link,
  mixedText,
  pad,
  passageText,
  plain,
  sourceUrl,
  wordLabel,
} from "../utils/text.js";
import {
  courseWords,
  CUES,
  episodes,
  extensionFor,
  GRAMMAR,
  lessonCover,
  LESSONS,
  lessonWords,
  levelOf,
  localId,
  offsets,
  owners,
  packForStage,
  passageClips,
  passageId,
  PLAN,
  sections,
  storyClipId,
  storyClips,
  storyRef,
  storyWords,
  unitName,
  WORDS,
} from "../stores/courseStore.js";
import {
  platform,
  readerSettings,
  rememberSection,
  rubyModes,
  save,
  star,
  uiState,
} from "../stores/progressStore.js";
import {
  audioState,
  castGroups,
  prepareChapter,
  sceneIds,
  speakerRole,
  stopSound,
} from "../stores/audioStore.js";
import { pager } from "./pagination.js";
import { sentenceHTML } from "./breakdown.js";
import {
  applicationExplanation,
  applicationTitle,
  extensionExample,
  flowState,
  nextButton,
} from "./studyFlow.js";


export const storyNames = ["心羽", "柚叶"];

let _storyFeedback = () => "";
let _explainFocus = () => "";
let _render = () => {};

export function bindReaderHooks({ storyFeedback, explainFocus, render }) {
  if (storyFeedback) _storyFeedback = storyFeedback;
  if (explainFocus) _explainFocus = explainFocus;
  if (render) _render = render;
}

export function listeningCue(i) {
  const [line, expression, hint] = CUES[i];
  return (
    '<details class="phonetics"><summary>口语拆解</summary><p><strong lang="ja">' +
    passageText(expression) +
    "</strong>" +
    aud("l" + i + "-" + line, "重听原句") +
    "</p><p>" +
    mixedText(hint) +
    "</p></details>"
  );
}

export function speakerLabel(story, j) {
  if (story.reading) return pad(j + 1);
  const name = story.roles?.[j] || storyNames[j % 2];
  const avatar = HIYORI_META.avatarFor(name);
  return avatar && !platform.mobile
    ? `<img src="${avatar}" alt="${esc(name)}" title="${esc(name)}">`
    : esc(name);
}

export function storyNav(i, n, listening) {
  return (
    '<div class="story-tabs">' +
    episodes(i)
      .map(({ label }, j) =>
        link(
          label,
          (listening ? "listen" : "lesson") + "/" + i + "/" + j,
          j === n ? "chosen" : "",
        ),
      )
      .join("") +
    "</div>"
  );
}

export function glossary(
  key,
  terms,
  lines,
  extras = [],
  footer = "",
  bookmarks = false,
) {
  const lexicon = terms.map((w) => [...WORDS[w], w]).concat(extras);
  return `<aside class="panel glossary" data-book="gloss-${key}">
    <div class="book-title"><h3>${icon("book")}词句速查 <small>${lexicon.length}</small></h3>${pager()}</div>
    <div class="page-body gloss-list">${lexicon
      .map(([jp, kana, zh, w, clip = w == null ? null : "w" + w]) => {
        const match = lines.findIndex(([, , hits]) => hits?.[w]);
        const line =
          match >= 0
            ? match
            : lines.findIndex(([text]) => plain(text).includes(jp));
        const label = `<span lang="ja"><b>${wordLabel(jp, jp, kana)}</b>${jp === kana ? "" : `<small>${wordLabel(kana, jp, kana)}</small>`}</span><span>${esc(zh)}</span>`;
        return `<div data-line="${line}">${line < 0 ? `<div>${label}</div>` : `<button title="定位原句" data-do="locate:${line}">${label}</button>`}${clip ? aud(clip, "朗读" + esc(jp)) : ""}${bookmarks ? star("w" + w) : ""}</div>`;
      })
      .join("")}</div>${footer}</aside>`;
}

export function spokenPair(i) {
  const [s, j, formal, tip] = N5_SPOKEN[i];
  const [jp, zh] = STORIES[s].lines[j];
  return `<div class="scene-tips spoken-pair"><small>朋友之间 · ${STORIES[s].label}</small><p lang="ja">${passageText(jp)}${aud("s" + s + "-" + j, "听原句")}</p>
 <small>礼貌说法</small><p lang="ja">${passageText(formal)}${aud("s" + s + "-" + (90 + j), "听礼貌说法")}</p>
 <p>${esc(zh)}</p><div class="focus-note">${esc(tip)}</div></div>`;
}

export function replyPractice(n) {
  const scene = storyRef(n)?.story;
  const prompt = scene?.reply;
  if (!prompt) return "";
  const display = (jp) =>
    "<span>" + passageText(jp, [], uiState.showRuby) + "</span>";
  const [j, task] = prompt,
    lines = scene.lines;
  const role = scene.roles?.[j + 1] || storyNames[(j + 1) % 2];
  return `<div class="scene-reply">
    <p>${esc(scene.cue ? "你是" + role + "，" + scene.cue : task)}</p><p lang="ja">${display(lines[j][0])}${aud(storyClipId(n, j), "听对方说")}</p>
    <details><summary>参考回答</summary><p lang="ja">${display(lines[j + 1][0])}${aud(storyClipId(n, j + 1), "听参考回答")}</p><small>${esc(lines[j + 1][1])}</small></details></div>`;
}

export function openStudyTool(tool, n) {
  stopSound();
  const studyDialog = $("#study-dialog");
  if (!studyDialog) return;
  const scene = storyRef(n)?.story,
    title = { spoken: "口语对照", reply: "接话练习", tips: "学习提示" }[tool];
  const content =
    tool === "spoken"
      ? spokenPair(n)
      : tool === "reply"
        ? replyPractice(n)
        : `<div class="scene-tips"><p>${esc(scene.note)}</p><p>${esc(scene.tip)}</p>
      ${n === 0 ? '<div class="source-links">' + ext("《彩》问候练习", sourceUrl + "/assets/data/starter/pdf/X_L01.pdf") + ext("基金会原声", sourceUrl + "/starter/audio/lesson1.html") + "</div>" : ""}</div>`;
  studyDialog.innerHTML = `<div class="tool-window" data-book>
    <div class="voice-title"><h2 id="tool-name">${title}</h2><button class="voice-close" aria-label="关闭" data-do="dismiss-tool">${icon("close")}</button></div>
    ${content}</div>`;
  studyDialog.showModal();
}

export function storyExample(id) {
  const source = storyWords().get(id);
  return source ? _storyFeedback({ source }) : "";
}

export function storyGloss(n) {
  const story = storyRef(n).story;
  const { lines } = story;
  const ids = new Set(
    lines.flatMap(([, , hits]) => Object.keys(hits || {}).map(Number)),
  );
  if (!story.tasks && n >= 6) {
    for (const w of courseWords(Math.floor(n / 6))) {
      const word = WORDS[w][0];
      if (word.length >= 2 && lines.some(([jp]) => plain(jp).includes(word)))
        ids.add(w);
    }
  }
  if (!story.tasks && n >= 6 && ids.size < 6) {
    for (const [w] of storyWords()) {
      const word = WORDS[w][0];
      if (word.length >= 2 && lines.some(([jp]) => plain(jp).includes(word)))
        ids.add(w);
      if (ids.size >= 10) break;
    }
  }
  const known = new Set([...ids].map((w) => WORDS[w][0]));
  const extras =
    (typeof FIRST_GLOSS !== "undefined" ? FIRST_GLOSS : undefined)?.[n] ??
    (typeof STORY_GLOSS !== "undefined" ? STORY_GLOSS : []).filter(
      ([term]) =>
        !known.has(term) && lines.some(([jp]) => plain(jp).includes(term)),
    );
  return glossary(n, [...ids], lines, extras);
}

export function grammarNavigation(i, section) {
  if (section != null) {
    return {
      tabs: "",
      actions:
        btn("回到课文", "section-reading") +
        btn("本节盲听" + icon("arrow"), "section-listen", "primary"),
    };
  }
  const labels = sections[i].map(({ scene, label }) =>
    scene ? applicationTitle(scene) : label,
  );
  const n = uiState.patternIndex;
  const count = PLAN[i].length;
  const tab = (label, index, active) =>
    `<button class="btn${active ? " chosen" : ""}" data-do="pattern:${index}" aria-pressed="${active}">${esc(label)}</button>`;
  const types = [
    tab("情景讲解", n < count ? n : uiState.lastSceneIndex, n < count),
    tab(labels[count], count, n === count),
    tab(labels[count + 1], count + 1, n === count + 1),
  ];
  const topics =
    n < count
      ? `<div class="story-tabs pattern-tabs">${labels
          .slice(0, count)
          .map((label, j) => tab(label, j, n === j))
          .join("")}</div>`
      : "";
  const next =
    n === labels.length - 1
      ? nextButton(i, 3)
      : btn(esc(labels[n + 1]) + icon("arrow"), "pattern:" + (n + 1), "primary");
  return {
    tabs: `<div class="explain-nav" role="group" aria-label="精讲"><div class="explain-types">${types.join("")}</div>${topics}</div>`,
    actions: link("回到课文", "lesson/" + i + "/" + n) + next,
  };
}

export function episodeGrammar(i, section) {
  const n = section ?? uiState.patternIndex,
    story = episodes(i)[n],
    k = passageId(i, n),
    lines = story?.lines ?? PASSAGES[k],
    focus = story?.focus ?? PASSAGE_FOCUS[k];
  const nav = grammarNavigation(i, section);
  const gs = PLAN[i][n][1];
  const examples = gs.flatMap((g, index) => {
    const term = focus[index],
      j = lines.findIndex(([jp]) => plain(jp).includes(term));
    const [jp, zh] = lines[j];
    const clip = story ? storyClips(i * 6 + n)[j] : passageClips(k)[j];
    return [
      [jp, zh, clip, term],
      [GRAMMAR[g][3], GRAMMAR[g][2], "g" + g, ""],
    ];
  });
  return `<div class="narrow wide-study grammar-desk"><div class="rule-column">
 ${nav.tabs}
 <section class="panel rule">${gs.map((g) => `<div class="panel-head"><h2>${mixedText(GRAMMAR[g][0])}</h2>${star("g" + g)}</div><p>${mixedText(GRAMMAR[g][1])}</p>`).join("")}
 ${story?.tip ? `<div class="contrast">${mixedText(story.tip)}</div>` : ""}</section>
 <div class="actions story-next">${nav.actions}</div></div>
 <section class="panel examples" data-book="grammar-${i}-${n}"><div class="book-title"><h3>原句与例句</h3>${pager()}</div>
 <div class="page-body example-deck">${examples.map(([jp, zh, clip, term], j) => `<article><small>${pad(j + 1)}</small><div><div class="jp" lang="ja"><span>${passageText(jp, term ? [term] : [])}</span>${aud(clip, "朗读")}</div><p>${esc(zh)}</p></div></article>`).join("")}</div></section></div>`;
}

export function storyReader(n, sectionAction = "") {
  const i = Math.floor(n / 6),
    local = n % 6;
  const story = storyRef(n).story,
    ids = storyClips(n);
  const nav = sectionAction ? "" : storyNav(i, local, false);
  const actions =
    sectionAction ||
    (local ? link("上一篇", uiState.route + "/" + i + "/" + (local - 1)) : "") +
      (local < 5
        ? link(
            "<span>" + esc(storyRef(n + 1).story.label) + "</span>" + icon("arrow"),
            uiState.route + "/" + i + "/" + (local + 1),
            "btn primary",
          )
        : nextButton(i, 2));
  const rows = story.lines
    .map(
      ([jp, zh], j) => `
    <div class="dialogline turn-${story.reading ? "read" : (story.turns?.[j] ?? j % 2)}">
      <span class="speaker">${speakerLabel(story, j)}</span>
      <div><div class="jp" lang="ja">${sentenceHTML(n, j)}</div>
      ${uiState.showTrans ? `<div class="hint">${esc(zh)}</div>` : ""}</div>
      ${aud(ids[j], "播放第" + (j + 1) + "句")}</div>`,
    )
    .join("");
  const toggle = (action, label, on) =>
    `<button data-do="${action}" title="${on ? "隐藏" : "显示"}${label}" aria-pressed="${on}">${label}</button>`;
  const tools = `<div class="reader-tools">
    ${story.reply ? `<button data-do="reply:${n}">接话练习</button>` : ""}
    ${story.tip ? `<button data-do="tips:${n}">提示</button>` : ""}</div>`;
  return `<div class="narrow reader wide-study">
    ${sectionAction ? "" : `<div class="chapter-bar">${nav}<div class="actions story-next">${actions}</div></div>`}
    <div class="reading-desk">
    <section class="panel story-panel" data-book="story-${n}">
      <div class="story-head">
        <h2 lang="ja">${passageText(story.title, [], uiState.showRuby)}</h2>
        <div class="read-controls">
          ${btn(icon("play") + "连播", "story:" + n, "primary")}${btn("慢速", "story-slow:" + n)}
          <div class="read-switches">${toggle("trans", "译文", uiState.showTrans)}${toggle("ruby", rubyModes[readerSettings.mode], readerSettings.mode !== 3)}</div>
        </div>
      </div>
      ${story.note ? `<p class="scene-intro">${esc(story.note)}</p>` : ""}
      <div class="scene-lines ${readerSettings.mode === 2 ? "hover-kana" : ""}" data-scene="${n}">${rows}</div>
      <div class="story-foot">${tools}${sectionAction}</div>
    </section>${storyGloss(n)}<aside class="panel detail-pane" hidden></aside></div></div>`;
}

export function selectPattern(n) {
  const i = flowState()?.i;
  if (!sections[i]?.[n] || n === uiState.patternIndex) return;
  if (!sections[i][n].scene) uiState.lastSceneIndex = n;
  uiState.patternIndex = n;
  stopSound();
  _render(false);
}

export function firstGrammar(section) {
  const n = section ?? uiState.patternIndex,
    point = FIRST_PATTERNS[n],
    g = PLAN[0][n][1][0];
  const nav = grammarNavigation(0, section);
  return `<div class="narrow wide-study grammar-desk">
    <div class="rule-column">
      ${nav.tabs}
      <section class="panel rule">
        <div class="panel-head"><h2>${point.title}</h2>${star("g" + g)}</div>
        <strong class="pattern-form">${mixedText(point.formula)}</strong><p>${mixedText(point.rule)}</p>
        <div class="contrast">${point.contrast
          .split("　")
          .map((part) => `<p>${mixedText(part)}</p>`)
          .join("")}</div>
      </section>
      <div class="actions story-next">${nav.actions}</div>
    </div>
    <section class="panel examples" data-book="rule-${n}">
      <div class="book-title"><h3>课文例句 <small>${point.examples.length}</small></h3>${pager()}</div>
      <div class="page-body example-deck">
          ${point.examples
            .map(([s, j, hit, why], idx) => {
              const [jp, zh] = STORIES[s].lines[j];
              return `<article><small>${pad(idx + 1)}</small><div><div class="jp" lang="ja"><span>${passageText(jp, [hit])}</span>${aud("s" + s + "-" + j, "播放例句")}</div>
              <p>${zh}</p><p class="hint">${mixedText(why)}</p></div></article>`;
            })
            .join("")}
      </div>
    </section></div>`;
}

export function listenExtras(panel, j) {
  const l = uiState.listening;
  if (!l?.story) return;
  panel.querySelector(".sentence-save").innerHTML = star(l.ids[j]);
  const toggle = panel.querySelector('[data-do="loop-tools"]');
  toggle.setAttribute("aria-expanded", String(!!l.tools));
  const tray = panel.querySelector(".loop-settings");
  tray.hidden = !l.tools;
  const button = (key, txt, active) =>
    `<button data-do="${key}" aria-pressed="${active}">${txt}</button>`;
  tray.innerHTML = `<div>循环 ${[1, 2, 3, 5].map((n) => button("repeat:" + n, n + " 次", l.repeat === n)).join("")}</div>
 <div>留白 ${[0, 1, 2, 4].map((n) => button("pause-gap:" + n, n ? n + " 秒" : "无", l.gap === n)).join("")}</div>
 <div>选段 ${button("loop-a", "A · " + (l.from == null ? "起句" : l.from + 1), l.from != null)}${button("loop-b", "B · " + (l.to == null ? "末句" : l.to + 1), l.to != null)}${button("loop-clear", "清除", false)}</div>`;
  toggle.textContent =
    l.repeat > 1 || l.gap || l.from != null || l.to != null
      ? `${l.repeat} 次 · ${l.gap}s`
      : "精听";
  panel.querySelector('[data-do="chain"]').textContent =
    audioState.activeAudio.includes(",")
      ? "停止"
      : l.from != null || l.to != null
        ? "选段"
        : "连播";
  const target = panel.querySelector(".dictate");
  if (target.dataset.line !== String(j)) {
    target.dataset.line = j;
    target.innerHTML =
      '<form><input aria-label="听写本句" autocomplete="off" placeholder="听写本句，可用假名"><button class="btn">核对</button></form><p aria-live="polite"></p>';
  }
  target.hidden = !l.write;
  panel
    .querySelector('[data-do="write-line"]')
    .setAttribute("aria-pressed", String(!!l.write));
}

export function listeningPlayer(i, n, session) {
  const local = n;
  n += i * 6;
  const story = storyRef(n)?.story;
  const k = session && !story ? passageId(i, local) : null;
  const lines = story?.lines ?? (k != null ? PASSAGES[k] : LESSONS[i][3]);
  const start = session ? session.sentence : +location.hash.split("/")[3];
  if (!uiState.listening && session) uiState.showScript = uiState.showTrans = false;
  uiState.listening ??= {
    lines,
    ids: story ? storyClips(n) : k != null ? passageClips(k) : sceneIds(i),
    session,
    story: !!story,
    repeat: story ? readerSettings.repeat || 1 : 1,
    gap: story ? readerSettings.gap || 0 : 0,
    index: lines[start] ? start : 0,
    slow: false,
  };
  const reply = session && sections[i][local].scene?.reply;
  const next = session
    ? `<div class="actions section-next">${btn("回看精讲", "section-grammar")}${btn((reply ? "接话练习" : "本节测验") + icon("arrow"), reply ? "section-reply" : "start-section", "primary")}</div>`
    : story && local < 5
      ? link(
          "<span>" + esc(storyRef(n + 1).story.label) + "</span>" + icon("arrow"),
          "listen/" + i + "/" + (local + 1),
          "btn primary",
        )
      : nextButton(i, 4);
  return `<div class="narrow listening">
 ${story && !session ? `<div class="chapter-bar">${storyNav(i, local, true)}<div class="actions story-next">${next}</div></div>` : ""}
 <div class="player-space"><section class="panel ear">
 <div class="ear-heading">${lessonCover(i, platform.mobile)}<h2 lang="ja">${passageText(story ? story.title : LESSONS[i][1])}</h2><div class="sentence-save"></div><span aria-live="polite"></span></div>
 <div class="segments">${lines.map((_, j) => `<button data-do="seek:${j}" aria-label="切换到第 ${j + 1} 句"></button>`).join("")}</div>
 <div class="transport">
 <button data-do="seek-prev" aria-label="上一句">${icon("chev")}</button>
 <button data-do="hear"></button>
 <button data-do="seek-next" aria-label="下一句">${icon("chev")}</button>
 </div>
 <div class="ear-controls">
 <button data-do="chain">连播</button><button data-do="pace">慢速</button>
 <button data-do="script">原文</button><button data-do="trans">译文</button>
 ${story ? '<button data-do="loop-tools">精听</button><button data-do="write-line">听写</button>' : ""}</div><div class="loop-settings" hidden></div><div class="dictate" hidden></div>
 ${platform.mobile ? '<button class="btn screen-listen">锁屏连播</button>' : ""}
 <div class="ear-line" aria-live="polite"></div>
 </section>${story && !session ? "" : next}</div></div>`;
}

export function selectSentence(index) {
  if (!uiState.listening || uiState.listening.index === index) return;
  uiState.listening.index = index;
  if (uiState.listening.session) {
    uiState.listening.session.sentence = index;
    rememberSection(+uiState.part);
    save();
  }
  if (!audioState.activeClip) prepareChapter();
  uiState.showScript = uiState.showTrans = false;
}

export function syncListening() {
  const panel = $("#app")?.querySelector(".ear");
  if (!panel || !uiState.listening) return;
  const { ids, lines, slow } = uiState.listening;
  const playing = audioState.activePreview ? -1 : ids.indexOf(audioState.activeClip);
  if (playing >= 0) selectSentence(playing);
  const j = uiState.listening.index;
  const control = (name) => panel.querySelector('[data-do="' + name + '"]');
  panel.querySelector(".ear-heading > span").textContent =
    pad(j + 1) + " / " + pad(lines.length);
  panel.querySelectorAll(".segments button").forEach((b, k) => {
    b.classList.toggle("past", k < j);
    b.setAttribute("aria-current", String(k === j));
  });
  control("seek-prev").disabled = j === 0;
  control("seek-next").disabled = j === lines.length - 1;
  control("hear").innerHTML = playing >= 0 ? "■" : icon("play");
  control("hear").setAttribute("aria-label", playing >= 0 ? "停止" : "播放本句");
  const chain = playing >= 0 && audioState.activeAudio.includes(",");
  control("chain").textContent = chain ? "停止" : "连播";
  for (const [name, on] of Object.entries({
    chain,
    pace: slow,
    script: uiState.showScript,
    trans: uiState.showTrans,
  })) {
    control(name).setAttribute("aria-pressed", String(on));
  }
  listenExtras(panel, j);
  const [jp, zh] = lines[j];
  panel.querySelector(".ear-line").innerHTML =
    (uiState.showScript ? `<div lang="ja">${passageText(jp)}</div>` : "") +
    (uiState.showTrans ? `<div class="hint">${esc(zh)}</div>` : "");
}

export function reader(i, blind) {
  const n = /^[0-5]$/.test(uiState.part) ? +uiState.part : 0;
  if (!blind && episodes(i).length && n >= 4) return N5Study.exercise(i, n);
  if (blind) return listeningPlayer(i, n);
  if (episodes(i).length) return storyReader(6 * i + n);
  const [cn, jp, gi, lines] = LESSONS[i],
    num = pad(localId("l", i) + 1),
    ref = owners.l[i] === 1 ? n4LessonMeta[localId("l", i)][0] : i + 1,
    unit = pad(ref % 100),
    volume = Math.floor(ref / 100),
    series = ["starter", "elementary01", "elementary02"][volume],
    prefix = ["X", "Y", "Z"][volume];
  const sourcesHtml =
    owners.l[i] < 2
      ? '<div class="source-links">' +
        ext(
          "《彩》配套教材",
          sourceUrl +
            "/assets/data/" +
            series +
            "/pdf/" +
            prefix +
            "_L" +
            unit +
            ".pdf",
        ) +
        ext(
          "基金会原声音频",
          sourceUrl + "/" + series + "/audio/lesson" + unit + ".html",
        ) +
        "</div>"
      : "";
  return (
    '<div class="narrow reader wide-study"><div class="reading-desk"><section class="panel story-panel" data-book="lesson-' +
    i +
    '"><div class="panel-head"><div><span class="en">LESSON ' +
    num +
    '</span><h2 lang="ja">' +
    passageText(jp) +
    "</h2></div>" +
    '</div><div class="actions">' +
    btn(icon("play") + "播放对话", "dialog:" + i, "primary") +
    btn("慢速 0.75×", "slow:" + i) +
    btn(uiState.showTrans ? "隐藏译文" : "显示译文", "trans") +
    btn(uiState.showRuby ? "隐藏假名" : "显示假名", "ruby") +
    '</div><div class="scene-lines">' +
    lines
      .map(
        ([s, t], j) =>
          '<div class="dialogline"><span class="speaker">' +
          speakerRole(i, j).toUpperCase() +
          "</span><div>" +
          '<div class="jp" lang="ja">' +
          passageText(s, [], uiState.showRuby) +
          "</div>" +
          (uiState.showTrans ? '<div class="hint">' + t + "</div>" : "") +
          "</div>" +
          aud("l" + i + "-" + j, "播放第" + (j + 1) + "句") +
          "</div>",
      )
      .join("") +
    '</div><div class="story-foot">' +
    link("本课词句", "flash/lesson/" + i) +
    nextButton(i, 2) +
    "</div></section>" +
    glossary(
      "lesson-" + i,
      lessonWords[i],
      lines,
      [],
      listeningCue(i) + sourcesHtml,
      true,
    ) +
    "</div></div>"
  );
}

export function wordScene(id, preferred) {
  const entry = extensionFor(id, preferred);
  if (entry) return extensionExample(entry);
  if (packForStage(owners.w[id])?.stories && storyWords().has(id))
    return storyExample(id);
  const i = lessonWords[preferred]?.includes(id)
    ? preferred
    : lessonWords.findIndex((row) => row.includes(id));
  if (i < 0) return "";
  const lines = LESSONS[i][3],
    [word, reading] = WORDS[id];
  const variants = [word, reading, word.slice(0, -1), reading.slice(0, -1)];
  if (preferred === 8 && word === "休む") variants.unshift("休みます");
  let j = -1;
  for (const v of variants) {
    if (!v) continue;
    j = lines.findIndex(([s]) => plain(s).includes(v));
    if (j >= 0) break;
  }
  if (j < 0) return "";
  const [jp, zh] = lines[j];
  return (
    '<div class="usage"><div lang="ja">' +
    passageText(jp) +
    aud("l" + i + "-" + j, "重听原句") +
    "</div><small>" +
    zh +
    "</small></div>"
  );
}

export function recall(i) {
  if (!(typeof RECALL !== "undefined" ? RECALL : undefined)?.[i]) return "";
  const [previous, note, line = FOCUS[previous][0]] = RECALL[i];
  const g = RECALL[i][3];
  const [jp, zh] =
    g == null ? LESSONS[previous][3][line] : [GRAMMAR[g][3], GRAMMAR[g][2]];
  return (
    '<details class="phonetics recall"><summary>回听 ' +
    unitName(previous) +
    " · " +
    LESSONS[previous][0] +
    '</summary><div class="usage"><div lang="ja">' +
    passageText(jp) +
    aud(g == null ? "l" + previous + "-" + line : "g" + g, "回听旧课") +
    "</div><small>" +
    esc(zh) +
    "</small></div><p>" +
    esc(note) +
    "</p></details>"
  );
}

export function bridge(i) {
  const pair = (typeof PAIRS !== "undefined" ? PAIRS : undefined)?.[i];
  if (!pair) return "";
  const [title, a, b, note, links] = pair;
  return (
    '<div class="compare"><h3>' +
    title +
    '</h3><p lang="ja">' +
    passageText(a) +
    '</p><p lang="ja">' +
    passageText(b) +
    "</p><small>" +
    note +
    "</small></div>" +
    '<details class="phonetics"><summary>相关语法 · ' +
    links.length +
    "</summary>" +
    links
      .map((id) => {
        const g = offsets[owners.l[i]].g + id,
          [pat, desc, zh, jp] = GRAMMAR[g];
        return (
          '<div class="related"><strong>' +
          esc(pat) +
          "</strong><p>" +
          mixedText(desc) +
          '</p><div lang="ja">' +
          passageText(jp) +
          aud("g" + g) +
          "</div><small>" +
          zh +
          "</small></div>"
        );
      })
      .join("") +
    "</details>"
  );
}

export function lessonGrammar(i) {
  if (episodes(i).length) {
    const n = N5Study.section();
    return N5Study.grammar(i, [0, 1, 2, 3].includes(n) ? n : 0);
  }
  const scene = sections[i][uiState.patternIndex]?.scene;
  if (scene)
    return applicationExplanation(
      i * 6 + uiState.patternIndex,
      scene,
      grammarNavigation(i),
    );
  if (i === 0) return firstGrammar();
  const [j, expr] = FOCUS[i],
    [sentence, zh] = LESSONS[i][3][j],
    gi = LESSONS[i][2],
    g = GRAMMAR[gi];
  return (
    '<div class="narrow wide-study grammar-desk"><div class="rule-column"><section class="panel rule"><div class="panel-head"><h2 lang="ja">' +
    mixedText(g[0]) +
    "</h2>" +
    star("g" + gi) +
    '</div><div class="dialogline"><div><div class="jp" lang="ja">' +
    passageText(sentence, [expr], false) +
    '</div><p class="hint">' +
    zh +
    "</p></div>" +
    aud("l" + i + "-" + j) +
    "</div><p>" +
    mixedText(_explainFocus(i)) +
    (_explainFocus(i) === g[1] ? "" : "</p><p>" + esc(g[1])) +
    '</p></section><div class="actions story-next">' +
    btn("练习原句", "try-focus:" + i) +
    nextButton(i, 3) +
    '</div></div><section class="panel grammar-links">' +
    bridge(i) +
    recall(i) +
    '<details class="phonetics"><summary>再看一个例句</summary><p lang="ja">' +
    passageText(g[3]) +
    aud("g" + gi) +
    "</p><p>" +
    esc(g[2]) +
    "</p></details></section></div>"
  );
}

export function verbGuide() {
  const forms = [
    ["買う", "買います", "買わない", "買って", "買った"],
    ["書く", "書きます", "書かない", "書いて", "書いた"],
    ["泳ぐ", "泳ぎます", "泳がない", "泳いで", "泳いだ"],
    ["話す", "話します", "話さない", "話して", "話した"],
    ["待つ", "待ちます", "待たない", "待って", "待った"],
    ["死ぬ", "死にます", "死なない", "死んで", "死んだ"],
    ["遊ぶ", "遊びます", "遊ばない", "遊んで", "遊んだ"],
    ["読む", "読みます", "読まない", "読んで", "読んだ"],
    ["帰る", "帰ります", "帰らない", "帰って", "帰った"],
    ["行く", "行きます", "行かない", "行って", "行った"],
    ["食べる", "食べます", "食べない", "食べて", "食べた"],
    ["見る", "見ます", "見ない", "見て", "見た"],
    ["する", "します", "しない", "して", "した"],
    ["来る", "来ます", "来ない", "来て", "来た"],
  ];
  return (
    '<details class="phonetics"><summary>动词变形速查</summary><p>一类动词按词尾变化。二类动词去掉最后的「る」再接词尾。三类动词「する、来る」要单独记。</p><div class="table-scroll"><table><thead><tr><th>辞书形</th><th>ます形</th><th>ない形</th><th>て形</th><th>た形</th></tr></thead><tbody>' +
    forms
      .map(
        (row, i) =>
          ([0, 10, 12].includes(i)
            ? '<tr><th colspan="5">' +
              (i === 0
                ? "一类 · 五段"
                : i === 10
                  ? "二类 · 一段"
                  : "三类 · 不规则") +
              "</th></tr>"
            : "") +
          "<tr>" +
          row
            .map((word) => '<td lang="ja">' + wordLabel(word, row[0]) + "</td>")
            .join("") +
          "</tr>",
      )
      .join("") +
    "</tbody></table></div><p>「行く」的て形是「行って」。来る读 くる，来ます读 きます，来ない读 こない。</p></details>"
  );
}

export function point(i) {
  const [p, desc, zh, ex] = GRAMMAR[i];
  return (
    '<div class="narrow">' +
    back("语法手册", "grammar") +
    head("语法研习", levelOf("g", i) + " · " + pad(localId("g", i) + 1)) +
    '<div class="panel"><div class="panel-head"><h2>' +
    mixedText(p) +
    "</h2>" +
    star("g" + i, true) +
    "</div><p>" +
    mixedText(desc) +
    '</p><div class="dialogline"><div><div class="jp">' +
    passageText(ex) +
    '</div><p class="hint">' +
    esc(zh) +
    "</p></div>" +
    aud("g" + i) +
    "</div>" +
    (i >= 30 && i <= 56 ? verbGuide() : "") +
    '<div class="above">' +
    link("练习这个语法点" + icon("arrow"), "quiz/point/" + i, "btn primary") +
    "</div></div></div>"
  );
}

export function sources() {
  return (
    '<div class="narrow resources">' +
    back("首页", "home") +
    head("学习资料来源", "SOURCES") +
    '<div class="panel"><h2>词汇与语法</h2><p>' +
    "N5 至 N2 的 " +
    WORDS.length +
    " 个词条（含随课补充词）和 " +
    GRAMMAR.length +
    " 个语法点以 " +
    ext("OpenJLPT", "https://github.com/evanclan/OpenJLPT") +
    " 为基础。N3、N2 的中文释义参考 " +
    ext("Tomoshi", "https://github.com/tomoshi-app/tomoshi-dict-data") +
    "，本站补充讲解及译文。改编数据依 " +
    ext("CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0/") +
    ' 共享。分级采用社区整理的参考范围。</p><p>词表参考 Jonathan Waller 的 JLPT Resources 与 EDRDG 的 JMdict。日中词典的中文释义、用词辨析来自 Tomoshi © Y1Z，含模型辅助翻译，汉字资料来自 EDRDG 的 KANJIDIC2。完整上游署名见 <a href="data/NOTICE.md">数据来源说明</a>。</p><hr class="divider"><h2>课文与听力</h2><p>' +
    LESSONS.length +
    " 课涵盖原创校园动漫社故事（星川アニメ部）、日本国际交流基金《彩》初级主题与原创动画制作故事" +
    '。N4 附教材与原声链接。五十音采用 <a href="https://webjapanese.com/archives/6539">WEB JAPANESE BOOKS《Minimum Japanese》</a> 教材录音（CC BY-SA，已裁剪、调平并转码）。其他站内配音由 VOICEVOX 合成。</p><p lang="ja">' +
    [...castGroups.keys(), "冥鳴ひまり", "玄野武宏"]
      .map((name) => "VOICEVOX:" + wordLabel(name))
      .join("<br>") +
    '</p><p><a href="https://voicevox.hiroshiba.jp/" target="_blank" rel="noopener noreferrer">VOICEVOX ↗</a></p><div class="source-links">' +
    ext("《彩》入门篇", sourceUrl + "/starter/pdf.html") +
    ext("《彩》初级 1", sourceUrl + "/elementary01/pdf.html") +
    ext("《彩》初级 2", sourceUrl + "/elementary02/pdf.html") +
    ext("艾琳学日语", "https://www.erin.jpf.go.jp/en/") +
    '</div><hr class="divider"><h2>假名与学习目标</h2><div class="source-links">' +
    ext("MARUGOTO+ 假名", "https://a1.marugotoweb.jp/en/hiragana.php") +
    ext("JLPT 等级说明", "https://www.jlpt.jp/about/levelsummary.html") +
    "</div></div></div>"
  );
}
