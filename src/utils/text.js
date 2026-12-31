import { icon } from "./icons.js";
import { Hiyori } from "../domain/study.ts";

export const $ = (s) => document.querySelector(s);

export const esc = (v) =>
  String(v).replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c],
  );

export const plain = (s) => String(s || "").replace(/\{([^|{}]+)\|[^{}]+\}/g, "$1");

export const ruby = (s) =>
  esc(s).replace(/\{([^|{}]+)\|([^{}]+)\}/g, "<ruby>$1<rt>$2</rt></ruby>");

export const pad = (n) => String(n).padStart(2, "0");

export const day = (d) =>
  [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-");

export const today = () => day(new Date());

export const indexDay = () => Math.floor(Date.parse(today() + "T00:00:00Z") / 86400000);

export const range = (n) => Array.from({ length: n }, (_, i) => i);

export function shuffled(a, r = Math.random) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

export const pickOne = (a) => a[Math.floor(Math.random() * a.length)];

export const btn = (label, act, kind = "") =>
  '<button class="btn ' +
  kind +
  '" data-do="' +
  act +
  '">' +
  label +
  "</button>";

export const link = (label, url, cls = "btn") =>
  '<a class="' + cls + '" href="#' + url + '">' + label + "</a>";

export const head = (name, en, right = "") =>
  '<div class="titleline"><div class="heading"><h1>' +
  name +
  '</h1><span class="en">' +
  en +
  "</span></div>" +
  right +
  "</div>";

export const back = (label, route) => link(icon("arrow") + label, route, "back");

export const sourceUrl = "https://www.irodori.jpf.go.jp";

export const ext = (label, url) =>
  '<a href="' +
  url +
  '" target="_blank" rel="noopener noreferrer">' +
  label +
  " ↗</a>";

export const aud = (id, label = "播放发音") =>
  '<button class="linkbtn" data-do="audio:' +
  id +
  '" aria-label="' +
  label +
  '">' +
  icon("speaker") +
  "</button>";

export function wordLabel(label, word = label, reading = "", entry = "") {
  if (!label) return "";
  return `<bdi data-word="${esc(word)}"${reading ? ' data-reading="' + esc(reading) + '"' : ""}${entry ? ' data-entry="' + esc(entry) + '"' : ""}>${esc(label)}</bdi>`;
}

let _studyTokens = null;
let _studyTokensFromIndex = false;
let _vocabHas = () => false;
const EMPTY_TOKEN_INDEX = { tokens: [], lines: [], extra: [] };

export function bindVocabLookup(fn) {
  _vocabHas = fn;
  _studyTokens = null;
  _studyTokensFromIndex = false;
}

export function resetTokenizerCache() {
  _studyTokens = null;
  _studyTokensFromIndex = false;
}

export function getStudyTokens() {
  const hasGlobal = typeof TOKEN_INDEX !== "undefined" && Boolean(TOKEN_INDEX);
  if (!_studyTokens || (hasGlobal && !_studyTokensFromIndex)) {
    _studyTokensFromIndex = hasGlobal;
    _studyTokens = Hiyori.createTokenizer(
      hasGlobal ? TOKEN_INDEX : EMPTY_TOKEN_INDEX,
      (text) => _vocabHas(text),
    );
  }
  return _studyTokens;
}

export function passageText(jp, terms = [], withRuby = true, sceneTokens) {
  if (!jp) return "";
  const text = plain(jp);
  const tokens = sceneTokens ?? getStudyTokens()(text);
  const ranges = terms
    .map((t) =>
      t && typeof t === "object"
        ? [t.at, t.len]
        : [text.indexOf(t), String(t).length],
    )
    .filter(([i, len]) => i >= 0 && len > 0);
  const marked = ({ offset, text: pieceText }) =>
    ranges.some(([at, len]) => offset < at + len && offset + pieceText.length > at);
  let out = "",
    active = false;
  for (const { index, query, pieces } of Hiyori.readingWords(jp, tokens)) {
    const show =
      typeof withRuby === "function" ? withRuby(tokens[index]) : withRuby;
    const whole = pieces.every(marked);
    if (whole !== active) out += whole ? "<mark>" : "</mark>";
    active = whole;
    if (query)
      out += `<span ${sceneTokens ? 'data-token="' + index + '" ' : ""}data-word="${esc(query)}">`;
    let partial = false;
    for (const piece of pieces) {
      const selected = !whole && marked(piece);
      if (selected !== partial) out += selected ? "<mark>" : "</mark>";
      partial = selected;
      out += show ? ruby(piece.src) : esc(piece.text);
    }
    if (partial) out += "</mark>";
    if (query) out += "</span>";
  }
  return out + (active ? "</mark>" : "");
}

export function mixedText(text) {
  const clean = String(text ?? "")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "\u0001$1\u0002")
    .replace(/(^|[\s（(「])\*([^*\s][^*]*?)\*(?=[\s）)」。，、；：]|$)/g, "$1$2");
  return clean
    .split(/(\u0001[^\u0002]+\u0002)/g)
    .map((part) => {
      const bold = part.startsWith("\u0001") && part.endsWith("\u0002");
      const inner = bold ? part.slice(1, -1) : part;
      const html = inner
        .split(/((?:\{[^|{}]+\|[^{}]+\}|[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}ー々])+)/u)
        .map((s, i) =>
          i % 2 && (/\{[^|{}]+\|[^{}]+\}/.test(s) || /[ぁ-ヿ]/u.test(s) || _vocabHas(s))
            ? passageText(s)
            : esc(s),
        )
        .join("");
      return bold ? "<strong>" + html + "</strong>" : html;
    })
    .join("");
}

const skipLookup =
  'script,style,svg,textarea,input,select,option,[contenteditable],ruby,[data-word],[data-no-lookup],a,button,summary,label,[role="button"],[role="link"],[role="tab"],[role="option"],[data-do],[data-lookup],[data-lex]';

export function annotateJapanese(root) {
  if (!root || (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.TEXT_NODE))
    return;
  if (
    !root.isConnected ||
    (root.nodeType === 3 ? root.parentElement : root)?.closest(skipLookup)
  )
    return;
  const nodes = [];
  if (root.nodeType === 3) nodes.push(root);
  else {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) nodes.push(walker.currentNode);
  }
  for (const node of nodes) {
    if (!/[ぁ-ゖァ-ヶ]/u.test(node.data) || node.parentElement?.closest(skipLookup))
      continue;
    const html = mixedText(node.data);
    if (!html.includes("data-word=")) continue;
    const fragment = document.createElement("template");
    fragment.innerHTML = html;
    node.replaceWith(fragment.content);
  }
}

export function chunkRubyHTML(jp, chunks, showRuby = true) {
  const units = [...jp.matchAll(/\{([^|{}]+)\|([^{}]+)\}|./gu)].map(
    ([src, base, kana]) => ({ src, text: base ?? src, kana }),
  );
  let ui = 0,
    used = 0;
  return chunks.map((chunk) => {
    let need = chunk.text.length,
      out = "";
    while (need > 0 && ui < units.length) {
      const u = units[ui];
      const rem = u.text.length - used;
      if (used === 0 && rem <= need) {
        out +=
          u.kana && showRuby
            ? `<ruby>${esc(u.text)}<rt>${esc(u.kana)}</rt></ruby>`
            : esc(u.text);
        need -= rem;
        ui++;
      } else if (rem <= need) {
        out += esc(u.text.slice(used));
        need -= rem;
        ui++;
        used = 0;
      } else {
        out += esc(u.text.slice(used, used + need));
        used += need;
        need = 0;
      }
    }
    return out;
  });
}
