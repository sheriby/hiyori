// Story Reader, Blind Listening Player, Grammar Study Views, and Sources View.
import { icon } from "../utils/icons.js";
import {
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
  stopSound,
} from "../stores/audioStore.js";
import { pager } from "./pagination.js";
import { sentenceHTML } from "./breakdown.js";
import {
  applicationTitle,
  extensionExample,
  flowState,
  nextButton,
} from "./studyFlow.js";


export const storyNames = ["心羽", "柚叶"];

let _storyFeedback = () => "";
let _render = () => {};

export function bindReaderHooks({ storyFeedback, render }) {
  if (storyFeedback) _storyFeedback = storyFeedback;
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
  uiState.studyDialog = { tool, n };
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
  if (!uiState.listening) return;
  const { ids } = uiState.listening;
  const playing = audioState.activePreview ? -1 : ids.indexOf(audioState.activeClip);
  if (playing >= 0) selectSentence(playing);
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
