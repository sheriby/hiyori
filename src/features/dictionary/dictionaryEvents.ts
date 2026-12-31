// Global Dictionary Interaction Listeners (Touch Tap, Double-Click, [data-lookup], Cmd/Ctrl+K).
import { openLexicon, quickLookup } from "./dictionaryController.ts";
import { sanitizeContext, type MinedContext } from "./dictionaryData.ts";
import { plain } from "../../utils/text.ts";

const fromTouch = (e: MouseEvent): boolean =>
  (e as any).pointerType === "touch" || Boolean((e as any).sourceCapabilities?.firesTouchEvents);

const interactiveControl =
  'a,button,summary,label,input,textarea,select,[contenteditable=true],' +
  '[role=button],[role=link],[role=tab],[role=option],[data-do],[data-lookup],[data-lex]';

const touchText = [
  ".dialogline .jp",
  ".ear-line",
  ".turn-prompt .turn-text",
  "[data-reading-source] [lang=ja]",
  ".cloze-text",
  ".rule-example > [lang=ja]",
  ".gp-jp",
  ".gp-jp-sm",
  ".gp-q-stem",
  ".example-deck .jp",
  ".usage > [lang=ja]",
  ".extension-example",
  ".cmp-table td",
  '.grammar-links .phonetics > p[lang="ja"]',
  '.lex-example > [lang="ja"]',
].join(",");

const lookupText = [
  // Dialogue, listening & speaking lines
  ".scene-lines .dialogline .jp",
  ".dialogline .jp",
  ".ear-line",
  ".turn-prompt .turn-text",
  ".daily-phrase .quotejp",
  // Reading, cloze & quiz stems
  "[data-reading-source]",
  ".sheet-sources",
  ".source-note",
  ".cloze-text",
  ".quiz-sources",
  ".quiz-stem",
  ".gp-q-stem",
  // Non-clickable example sentences
  '.rule-example > [lang="ja"]',
  ".gp-jp",
  ".gp-jp-sm",
  ".example-deck .jp",
  ".usage",
  ".extension-example",
  ".cmp-table td",
  '.grammar-links .phonetics > p[lang="ja"]',
  '.grammar-links .related [lang="ja"]',
  '.grammar-links .compare [lang="ja"]',
  '.lex-example > [lang="ja"]',
  '.speak-drill details p[lang="ja"]',
].join(",");

const SKIP_TEXT_SEL = "button,svg,.icon,.gp-pair-mark,.gp-ex-tag,.gp-demo-label,.speaker,rp";

function extractNodeRubyText(node: Node | null): string {
  if (!node) return "";
  if (node.nodeType === 3) return node.nodeValue || "";
  if (node.nodeType !== 1) return "";
  const el = node as Element;
  if (el.matches?.(SKIP_TEXT_SEL)) return "";
  if (el.tagName === "RUBY") {
    let base = "";
    let rt = "";
    for (const child of el.childNodes) {
      if (child.nodeType === 1 && (child as Element).tagName === "RT") {
        rt += child.textContent || "";
      } else if (child.nodeType === 1 && (child as Element).tagName === "RP") {
        continue;
      } else {
        base += extractNodeRubyText(child);
      }
    }
    base = base.trim();
    rt = rt.trim();
    return base && rt ? `{${base}|${rt}}` : base;
  }
  if (el.tagName === "BR") return " ";
  let out = "";
  for (const child of el.childNodes) {
    out += extractNodeRubyText(child);
  }
  return out;
}

function cleanNodePlain(node: Element | null): string {
  if (!node) return "";
  const copy = node.cloneNode(true) as Element;
  copy.querySelectorAll?.("rt,rp,button,svg").forEach((n) => n.remove());
  return (copy.textContent || "").replace(/\s+/g, " ").trim();
}

function pickSentenceContaining(rubyText: string, word = ""): string {
  const normalized = String(rubyText || "").replace(/\s+/g, " ").trim();
  if (!normalized) return "";
  if (normalized.length <= 90) return normalized;
  const parts = normalized
    .split(/(?<=[。！？\n])\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length > 1 && word) {
    const hit = parts.find((seg) => plain(seg).includes(word) || seg.includes(word));
    if (hit) return hit.slice(0, 240);
  }
  return (parts[0] || normalized).slice(0, 240);
}

function clipFromContainer(el: Element | null): string {
  if (!el) return "";
  const htmlEl = el as HTMLElement;
  if (htmlEl.dataset?.clip) return htmlEl.dataset.clip;
  const audioBtn = el.querySelector<HTMLElement>('[data-do^="audio:"]');
  if (audioBtn?.dataset?.do) return audioBtn.dataset.do.slice(6);
  const starBtn = el.querySelector<HTMLElement>('[data-do^="star:"]');
  const starId = starBtn?.dataset?.do?.slice(5) || "";
  if (/^(?:(?:n\d+-)?s\d+-\d+|[lp]\d+-\d+)$/.test(starId)) return starId;
  return "";
}

function pageSourceLabel(): string {
  const candidates = [
    ".story-head h2",
    ".ear-heading h2",
    ".gp-title",
    ".panel-head h2",
    ".flowhead .study-bar-title",
    ".titleline h1",
  ];
  for (const sel of candidates) {
    const el = document.querySelector(sel);
    if (!el || el.closest("#lex-dialog")) continue;
    const text = cleanNodePlain(el);
    if (text) return text.slice(0, 48);
  }
  return "";
}

export function extractLookupContext(targetEl: Element | null, word = ""): MinedContext | null {
  if (!targetEl || typeof targetEl.closest !== "function") return null;
  if (
    targetEl.closest(".lex-list, .lex-title, .lex-picks, .lex-reading, .lex-kanji, .saved-row-head")
  ) {
    return null;
  }

  const explicit = targetEl.closest<HTMLElement>("[data-jp]");
  if (explicit) {
    return sanitizeContext({
      jp: explicit.dataset.jp,
      zh: explicit.dataset.zh || "",
      clip: explicit.dataset.clip || clipFromContainer(explicit),
      source: explicit.dataset.source || pageSourceLabel(),
    });
  }

  const lexEx = targetEl.closest(".lex-example");
  if (lexEx) {
    const jpEl = lexEx.querySelector('[lang="ja"]');
    const zhEl = lexEx.querySelector("small");
    const srcEl = lexEx.querySelector("a");
    return sanitizeContext({
      jp: extractNodeRubyText(jpEl),
      zh: cleanNodePlain(zhEl),
      clip: clipFromContainer(lexEx),
      source: cleanNodePlain(srcEl).replace(/\s*↗\s*$/, ""),
    });
  }

  const detailPane = targetEl.closest(".detail-pane");
  if (detailPane) {
    const selectedJp = document.querySelector(".scene-lines .dialogline.selected .jp");
    const jp = selectedJp
      ? extractNodeRubyText(selectedJp)
      : [...detailPane.querySelectorAll(".chunk-jp")]
          .map((el) => extractNodeRubyText(el))
          .join("");
    const zh = cleanNodePlain(detailPane.querySelector(".line-meaning"));
    return sanitizeContext({
      jp,
      zh,
      clip: clipFromContainer(detailPane),
      source: pageSourceLabel(),
    });
  }

  const line = targetEl.closest(".dialogline, .line");
  if (line) {
    const jpEl = line.querySelector(".jp") || line;
    const zhEl = line.querySelector(".hint, .zh");
    return sanitizeContext({
      jp: extractNodeRubyText(jpEl),
      zh: cleanNodePlain(zhEl),
      clip: clipFromContainer(line),
      source: pageSourceLabel(),
    });
  }

  const gpBox = targetEl.closest(
    ".gp-ex-item, .gp-demo, .gp-pair-line, .rule-example, .example-deck article",
  );
  if (gpBox) {
    const jpEl = gpBox.querySelector(".gp-jp, .gp-jp-sm, .jp, [lang='ja']");
    const zhEl = gpBox.querySelector(".gp-zh, small, p:not(.hint)");
    return sanitizeContext({
      jp: extractNodeRubyText(jpEl),
      zh: cleanNodePlain(zhEl),
      clip: clipFromContainer(gpBox),
      source: pageSourceLabel(),
    });
  }

  const ear = targetEl.closest(".ear");
  if (ear) {
    const jpEl = ear.querySelector(".ear-line");
    const zhEl = ear.querySelector(".ear-zh, .hint");
    return sanitizeContext({
      jp: extractNodeRubyText(jpEl),
      zh: cleanNodePlain(zhEl),
      clip: clipFromContainer(ear),
      source: pageSourceLabel(),
    });
  }

  const turn = targetEl.closest(".turn-prompt");
  if (turn) {
    const jpEl = turn.querySelector(".turn-text");
    return sanitizeContext({
      jp: extractNodeRubyText(jpEl),
      clip: clipFromContainer(turn),
      source: pageSourceLabel(),
    });
  }

  const block = targetEl.closest(
    ".cloze-text, .cmp-table td, .quiz-stem, .gp-q-stem, .usage, .extension-example, [data-reading-source] p, [data-reading-source] li, [data-reading-source], .speak-drill details p",
  );
  if (block) {
    const rawJp = extractNodeRubyText(block);
    const zhEl = block.classList.contains("usage") ? block.querySelector("small") : null;
    return sanitizeContext({
      jp: pickSentenceContaining(rawJp, word),
      zh: cleanNodePlain(zhEl),
      clip: clipFromContainer(block),
      source: pageSourceLabel(),
    });
  }

  return null;
}

export function selectionText(): string {
  const s = window.getSelection();
  if (!s || !s.rangeCount || s.isCollapsed) return "";
  const frag = s.getRangeAt(0).cloneContents();
  frag.querySelectorAll("rt,button").forEach((n) => n.remove());
  return (frag.textContent || "").trim().slice(0, 64);
}

let bound = false;

export function bindDictionaryEvents(): void {
  if (bound) return;
  bound = true;

  // Desktop single clicks pass straight through with zero delay.
  // Only touch taps on running dialogue/reading/example text trigger lookup.
  document.addEventListener(
    "click",
    (e) => {
      if (!e.detail || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if (!fromTouch(e)) return;
      const target = e.target as Element | null;
      const word = target?.closest?.<HTMLElement>("[data-word]");
      if (
        !word?.closest(touchText) ||
        target?.closest(interactiveControl) ||
        word.closest(".scene-lines[data-scene] .dialogline")
      ) {
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      const { entry, reading } = word.dataset;
      openLexicon(
        word.dataset.word,
        Number(entry) || undefined,
        reading,
        extractLookupContext(word, word.dataset.word),
      );
    },
    true,
  );

  document.addEventListener("dblclick", (e) => {
    if (fromTouch(e)) return;
    const target = e.target as Element | null;
    const token = target?.closest?.<HTMLElement>("[data-word]");
    if (!token || target?.closest(interactiveControl) || !token.closest(lookupText)) {
      return;
    }
    e.preventDefault();
    window.getSelection()?.removeAllRanges();
    const { word, entry, reading } = token.dataset;
    openLexicon(
      word,
      Number(entry) || undefined,
      reading,
      extractLookupContext(token, word),
    );
  });

  document.addEventListener("click", (e) => {
    if (e.defaultPrevented) return;
    const target = e.target as Element | null;
    const dictLink = target?.closest?.(".dict-link");
    if (dictLink) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      quickLookup();
      return;
    }
    const lookup = target?.closest?.<HTMLElement>("[data-lookup]");
    if (!lookup) return;
    openLexicon(
      lookup.dataset.lookup,
      Number(lookup.dataset.entry) || undefined,
      lookup.dataset.reading || undefined,
      extractLookupContext(lookup, lookup.dataset.lookup),
    );
  });

  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.code === "KeyK" && !e.isComposing) {
      e.preventDefault();
      quickLookup(selectionText());
    }
  });
}
