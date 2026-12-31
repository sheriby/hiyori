// Sentence Parsing & Single-Bunsetsu Breakdown Service.
// Computes structured breakdown data for SentenceBreakdown.vue AND synchronizes dialogue highlights.
import { nextTick } from "vue";
import { Hiyori } from "../domain/study.ts";
import { extractDialogueHighlights } from "../domain/lessonGrammarMap.ts";
import { extractGrammarHighlights } from "../domain/grammarHighlight.ts";
import {
  $,
  aud,
  chunkRubyHTML,
  esc,
  getStudyTokens,
  pad,
  passageText,
  plain,
  wordLabel,
} from "../utils/text.js";
import { icon } from "../utils/icons.js";
import { updatePlayback } from "../stores/useAudioStore.ts";
import {
  extrasMap,
  levelOf,
  localId,
  owners,
  storyClipId,
  storyRef,
  vocabMap,
  WORDS,
  wordSection,
} from "../stores/courseStore.js";
import { db, readerSettings, star, uiState } from "../stores/useAppStore.ts";
import { followLine } from "../utils/dom.ts";


export function parseLine(s, j) {
  const ref = storyRef(s);
  const story = ref.story;
  const hasTokens = typeof TOKEN_INDEX !== "undefined" && Boolean(TOKEN_INDEX);
  const useIndex = hasTokens && ref.pack?.stage === 0 && !story.tasks && Array.isArray(TOKEN_INDEX.lines[s]?.[j]);
  const tokens = useIndex
    ? TOKEN_INDEX.lines[s][j].map((key) => TOKEN_INDEX.tokens[key])
    : getStudyTokens()(plain(story.lines[j][0])).map(({ t, b, p }) => [t, b, p]);
  const hits = story.lines[j][2] || {};
  return tokens.map(([t, b, p], k) => {
    const note = Hiyori.explain(tokens, k);
    const id = Object.keys(hits).find((w) => hits[w] === t);
    const w =
      id !== undefined
        ? +id
        : ["助词", "助动", "标点", "前缀", "语气"].includes(p) ||
            Hiyori.speech[t] ||
            [
              "心羽",
              "柚葉",
              "美織",
              "七瀬",
              "星野",
              "木下",
              "ほしぞら",
              "コハネ",
              "ユズハ",
              "ナナセ",
              "ちゃん",
              "さん",
              "先生",
              "先輩",
            ].includes(t)
          ? undefined
          : vocabMap.get(b);
    const [lesson, group] = wordSection(w) || [];
    const timing =
      lesson == null
        ? ""
        : lesson > Math.floor(s / 6) ||
            (lesson === Math.floor(s / 6) && group > s % 6)
          ? "预习"
          : lesson === Math.floor(s / 6) && group === s % 6
            ? "本节"
            : "回顾";
    const next = tokens[k + 1]?.[0] || "";
    const change =
      p === "意向"
        ? "意向形"
        : t === b
          ? ""
          : p === "动词" || p === "形容"
            ? /^([てで]|た|だ)/.test(next)
              ? "接续 " + next
              : /^ま/.test(next)
                ? "礼貌形词干"
                : /^な/.test(next)
                  ? "否定词干"
                  : "活用"
            : "";
    return {
      t,
      b,
      p,
      change,
      w,
      timing,
      lesson,
      note: note || extrasMap.get(b) || WORDS[w]?.[2] || p || "",
    };
  });
}

function lineHighlightTerms(s, j, story, ref, plainJp) {
  return s >= 0 && s < 144 && s % 6 < 4
    ? extractDialogueHighlights(Math.floor(s / 6), s % 6, j, plainJp, 0)
    : ref.pack?.stage >= 1 && Array.isArray(story.grammar)
      ? story.grammar.flatMap((g) => extractGrammarHighlights(localId("g", g), plainJp, ref.pack.stage))
      : [story.focus || []].flat();
}

export function sentenceHTML(s, j) {
  const ref = storyRef(s);
  const story = ref.story;
  const plainJp = plain(story.lines[j][0]);
  const terms = lineHighlightTerms(s, j, story, ref, plainJp);
  return passageText(
    story.lines[j][0],
    terms,
    (token) =>
      readerSettings.mode !== 3 &&
      (readerSettings.mode !== 1 || (db.review[token.w]?.level || 0) < 2),
    parseLine(s, j),
  );
}

export function buildAuthoredChunks(authored, parsed) {
  const ranges = [];
  let pos = 0;
  for (let i = 0; i < parsed.length; i++) {
    const len = parsed[i].t.length;
    ranges.push([pos, pos + len, i]);
    pos += len;
  }
  let cur = 0;
  return authored.map(([text, role, label, note]) => {
    const cStart = cur;
    const cEnd = cur + text.length;
    cur = cEnd;
    const matched = ranges
      .filter(([s, e]) => e > cStart && s < cEnd)
      .map(([, , idx]) => ({ ...parsed[idx], idx }));
    const start = matched.length ? matched[0].idx : 0;
    const end = matched.length ? matched[matched.length - 1].idx : start;
    return {
      text,
      role,
      label,
      note,
      start,
      end,
      tokens: matched,
      authored: true,
    };
  });
}

export function sentenceChunkTexts(s, j) {
  const ref = storyRef(s);
  const story = ref?.story;
  if (!story?.lines?.[j]) return null;
  if (Array.isArray(story.chunks?.[j]) && story.chunks[j].length) {
    return story.chunks[j].map((c) => c[0]);
  }
  return Hiyori.chunkTokens(parseLine(s, j)).map((c) => c.text);
}

export function computeBreakdown(s, j, k = -1) {
  const ref = storyRef(s);
  if (!ref?.story?.lines?.[j]) return null;
  const story = ref.story;
  const parsed = parseLine(s, j);
  const chunks = Array.isArray(story.chunks?.[j])
    ? buildAuthoredChunks(story.chunks[j], parsed)
    : Hiyori.chunkTokens(parsed);
  let activeIdx =
    k >= 0 ? chunks.findIndex((c) => k >= c.start && k <= c.end) : 0;
  if (activeIdx < 0) activeIdx = 0;
  const pickedChunk = chunks[activeIdx];
  const [jp, zh] = story.lines[j];
  const clip = storyClipId(s, j);
  const chunkHtmlList = chunkRubyHTML(jp, chunks, uiState.showRuby);
  const rawTokens = pickedChunk?.tokens || [];
  const activeTokens = (
    pickedChunk?.authored
      ? rawTokens.filter(
          ({ p, w }) =>
            p !== "标点" &&
            (w != null || !["助词", "助动", "语气"].includes(p)),
        )
      : rawTokens
  ).filter(({ p }) => p !== "标点");
  const plainJp = plain(jp);
  const focus =
    s >= 0 && s < 144 && s % 6 < 4
      ? extractDialogueHighlights(Math.floor(s / 6), s % 6, j, plainJp, 0).length > 0
      : ref.pack?.stage >= 1 && Array.isArray(story.grammar)
        ? lineHighlightTerms(s, j, story, ref, plainJp).length > 0
        : [story.focus || []].flat().some((t) => plainJp.includes(t));
  return {
    s,
    j,
    total: story.lines.length,
    clip,
    jp,
    zh,
    focus,
    tip: story.tip || "",
    activeIdx,
    chunks: chunks.map((c, ci) => ({
      ...c,
      rubyHtml: chunkHtmlList[ci],
    })),
    pickedChunk,
    terms: activeTokens.map(
      ({ t, b, p, w, note, lesson, timing, change, idx }) => {
        const meta =
          w != null && lesson != null && lesson >= 0 && owners.l[lesson] != null
            ? `${timing} · ${levelOf("w", w)} 第 ${localId("l", lesson) + 1} 课`
            : w != null && owners.w[w] != null
              ? `${timing ? timing + " · " : ""}${levelOf("w", w)} 专题/拓展词`
              : "";
        return {
          idx,
          t,
          b,
          p,
          w,
          change,
          desc: note && note !== p ? note : "",
          meta,
        };
      },
    ),
  };
}

export function renderBreakdownHTML(data) {
  if (!data) return "";
  const flowHTML = data.chunks
    .map(
      (c, ci) =>
        `<button type="button" class="chunk role-${c.role}${ci === data.activeIdx ? " active" : ""}" data-chunk="${ci}" role="tab" aria-selected="${ci === data.activeIdx}"><span class="chunk-jp" lang="ja">${c.rubyHtml}</span><span class="chunk-bar" aria-hidden="true"></span><span class="chunk-tag">${esc(c.label)}</span></button>`,
    )
    .join("");
  const rows = data.terms
    .map(
      ({ t, b, p, w, desc, meta, change, idx }) =>
        `<div class="term" data-term="${idx}"><div class="term-head"><b lang="ja">${wordLabel(t, b)}</b>${p ? `<small class="term-pos">${esc(p)}</small>` : ""}<span class="term-actions"><button class="linkbtn" data-lookup="${esc(b)}" aria-label="查词 ${esc(b)}">${icon("search")}</button>${w != null ? aud("w" + w) + star("w" + w) : ""}</span></div>
 ${change ? `<small class="term-change">${wordLabel(b)} → ${wordLabel(t, b)} · ${esc(change)}</small>` : ""}
 ${desc ? `<p>${esc(desc)}</p>` : ""}${meta ? `<small class="term-meta">${esc(meta)}</small>` : ""}</div>`,
    )
    .join("");
  const chunkNoteHTML = data.pickedChunk?.note
    ? `<p class="chunk-note">${esc(data.pickedChunk.note)}</p>`
    : "";
  return `<div class="book-title"><h3>句子解析 <small>${pad(data.j + 1)} / ${data.total}</small></h3><div class="detail-actions">${aud(data.clip, "朗读本句")}${star(data.clip)}<button type="button" class="detail-close" data-do="clear-line" aria-label="关闭句子解析"><span class="detail-close-text">词句速查</span><span class="detail-close-icon" aria-hidden="true">${icon("close")}</span></button></div></div>
 <div class="term-list"><div class="chunk-flow" role="tablist" aria-label="句子分段">${flowHTML}</div><div class="line-meaning">${esc(data.zh)}</div>${data.focus ? '<div class="focus-note">' + esc(data.tip) + "</div>" : ""}<div class="chunk-detail"><div class="chunk-detail-head"><span>分段详解 · ${esc(data.pickedChunk?.text || "")}</span></div>${chunkNoteHTML}${rows}</div></div>`;
}

export function inspectLine(j, k = -1) {
  const appEl = $("#app");
  const list = appEl?.querySelector(".scene-lines[data-scene]");
  if (!list?.children[j]) return;
  const s = +list.dataset.scene;
  const line = list.children[j];
  const panel = appEl.querySelector(".detail-pane");
  const gloss = appEl.querySelector(".glossary");
  const data = computeBreakdown(s, j, k);
  if (!data) return;

  uiState.chosenLine = {
    s,
    j,
    k: k >= 0 ? k : (data.pickedChunk?.start ?? -1),
  };
  uiState.breakdown = data;
  if (panel && !panel.dataset.vueManaged) {
    if (gloss) gloss.hidden = true;
    panel.hidden = false;
    panel.innerHTML = renderBreakdownHTML(data);
  }
  list
    .querySelectorAll(".selected,.picked")
    .forEach((x) => x.classList.remove("selected", "picked"));
  line.classList.add("selected");
  const pickedChunk = data.pickedChunk;
  if (pickedChunk) {
    for (let idx = pickedChunk.start; idx <= pickedChunk.end; idx++) {
      line
        .querySelectorAll('[data-token="' + idx + '"]')
        .forEach((x) => x.classList.add("picked"));
    }
  }
  followLine(list, line);
  nextTick(updatePlayback);
}

export function selectBreakdownChunk(ci) {
  if (!uiState.chosenLine || !uiState.breakdown) return;
  const chunk = uiState.breakdown.chunks[ci];
  if (chunk) inspectLine(uiState.chosenLine.j, chunk.start);
}

export function clearLine() {
  uiState.chosenLine = null;
  uiState.breakdown = null;
  const appEl = $("#app");
  const pane = appEl?.querySelector(".detail-pane");
  if (!pane) return;
  if (!pane.dataset.vueManaged) {
    pane.hidden = true;
    const gloss = appEl.querySelector(".glossary");
    if (gloss) gloss.hidden = false;
  }
  appEl
    .querySelectorAll(".scene-lines .selected,.scene-lines .picked")
    .forEach((x) => x.classList.remove("selected", "picked"));
}
