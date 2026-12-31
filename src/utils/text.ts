import { icon } from "./icons.ts";
import { Hiyori } from "../domain/study.ts";

export type HighlightTerm = string | { at: number; len: number };
export type RubyPredicate = boolean | ((token: any) => boolean);

const ESC_MAP: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export const $ = (s: string): Element | null => document.querySelector(s);

export const esc = (v: unknown): string =>
  String(v).replace(/[&<>"']/g, (c) => ESC_MAP[c] || c);

export const plain = (s: unknown): string =>
  String(s || "").replace(/\{([^|{}]+)\|[^{}]+\}/g, "$1");

export const ruby = (s: unknown): string =>
  esc(s).replace(/\{([^|{}]+)\|([^{}]+)\}/g, "<ruby>$1<rt>$2</rt></ruby>");

export const pad = (n: number | string): string => String(n).padStart(2, "0");

export const day = (d: Date): string =>
  [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-");

export const today = (): string => day(new Date());

export const indexDay = (): number =>
  Math.floor(Date.parse(today() + "T00:00:00Z") / 86400000);

export const range = (n: number): number[] =>
  Array.from({ length: n }, (_, i) => i);

export function shuffled<T>(a: readonly T[], r: () => number = Math.random): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

export const pickOne = <T>(a: readonly T[]): T =>
  a[Math.floor(Math.random() * a.length)];

export const btn = (label: string, act: string, kind = ""): string =>
  '<button class="btn ' +
  kind +
  '" data-do="' +
  act +
  '">' +
  label +
  "</button>";

export const link = (label: string, url: string, cls = "btn"): string =>
  '<a class="' + cls + '" href="#' + url + '">' + label + "</a>";

export const head = (name: string, en: string, right = ""): string =>
  '<div class="titleline"><div class="heading"><h1>' +
  name +
  '</h1><span class="en">' +
  en +
  "</span></div>" +
  right +
  "</div>";

export const back = (label: string, route: string): string =>
  link(icon("arrow") + label, route, "back");

export const sourceUrl = "https://www.irodori.jpf.go.jp";

export const ext = (label: string, url: string): string =>
  '<a href="' +
  url +
  '" target="_blank" rel="noopener noreferrer">' +
  label +
  " ↗</a>";

export const aud = (id: string, label = "播放发音"): string =>
  '<button class="linkbtn" data-do="audio:' +
  id +
  '" aria-label="' +
  label +
  '">' +
  icon("speaker") +
  "</button>";

export function wordLabel(
  label: string,
  word: string = label,
  reading = "",
  entry = "",
): string {
  if (!label) return "";
  return `<bdi data-word="${esc(word)}"${reading ? ' data-reading="' + esc(reading) + '"' : ""}${entry ? ' data-entry="' + esc(entry) + '"' : ""}>${esc(label)}</bdi>`;
}

let _studyTokens: ((text: string) => any[]) | null = null;
let _studyTokensFromIndex = false;
let _vocabHas: (text: string) => boolean = () => false;
const EMPTY_TOKEN_INDEX = { tokens: [], lines: [], extra: [] };

export function bindVocabLookup(fn: (text: string) => boolean): void {
  _vocabHas = fn;
  _studyTokens = null;
  _studyTokensFromIndex = false;
}

export function resetTokenizerCache(): void {
  _studyTokens = null;
  _studyTokensFromIndex = false;
}

export function getStudyTokens(): (text: string) => any[] {
  const hasGlobal = typeof TOKEN_INDEX !== "undefined" && Boolean(TOKEN_INDEX);
  if (!_studyTokens || (hasGlobal && !_studyTokensFromIndex)) {
    _studyTokensFromIndex = hasGlobal;
    _studyTokens = Hiyori.createTokenizer(
      hasGlobal ? TOKEN_INDEX : EMPTY_TOKEN_INDEX,
      (text: string) => _vocabHas(text),
    );
  }
  return _studyTokens!;
}

export function passageText(
  jp: string,
  terms: readonly HighlightTerm[] = [],
  withRuby: RubyPredicate = true,
  sceneTokens?: any[],
): string {
  if (!jp) return "";
  const text = plain(jp);
  const tokens = sceneTokens ?? getStudyTokens()(text);
  const ranges = terms
    .map((t): [number, number] =>
      t && typeof t === "object"
        ? [t.at, t.len]
        : [text.indexOf(t), String(t).length],
    )
    .filter(([i, len]) => i >= 0 && len > 0);
  const marked = ({ offset, text: pieceText }: { offset: number; text: string }) =>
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

export function mixedText(text: unknown): string {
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

export function annotateJapanese(root: Node | null | undefined): void {
  if (!root || (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.TEXT_NODE))
    return;
  const hostEl =
    root.nodeType === Node.TEXT_NODE
      ? (root as Text).parentElement
      : (root as Element);
  if (!root.isConnected || hostEl?.closest(skipLookup)) return;
  const nodes: Text[] = [];
  if (root.nodeType === Node.TEXT_NODE) nodes.push(root as Text);
  else {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) nodes.push(walker.currentNode as Text);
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

export function chunkRubyHTML(
  jp: string,
  chunks: ReadonlyArray<{ text: string }>,
  showRuby = true,
): string[] {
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
