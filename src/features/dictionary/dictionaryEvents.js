// Global Dictionary Interaction Listeners (Touch Tap, Double-Click, [data-lookup], Cmd/Ctrl+K).
import { openLexicon, quickLookup } from "./dictionaryController.js";

const fromTouch = (e) =>
  e.pointerType === "touch" || e.sourceCapabilities?.firesTouchEvents;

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

export function selectionText() {
  const s = window.getSelection();
  if (!s || !s.rangeCount || s.isCollapsed) return "";
  const frag = s.getRangeAt(0).cloneContents();
  frag.querySelectorAll("rt,button").forEach((n) => n.remove());
  return frag.textContent.trim().slice(0, 64);
}

let bound = false;

export function bindDictionaryEvents() {
  if (bound) return;
  bound = true;

  // Desktop single clicks pass straight through with zero delay.
  // Only touch taps on running dialogue/reading/example text trigger lookup.
  document.addEventListener(
    "click",
    (e) => {
      if (!e.detail || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if (!fromTouch(e)) return;
      const word = e.target?.closest?.("[data-word]");
      if (
        !word?.closest(touchText) ||
        e.target.closest(interactiveControl) ||
        word.closest(".scene-lines[data-scene] .dialogline")
      ) {
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      const { entry, reading } = word.dataset;
      openLexicon(word.dataset.word, Number(entry) || undefined, reading);
    },
    true,
  );

  document.addEventListener("dblclick", (e) => {
    if (fromTouch(e)) return;
    const token = e.target?.closest?.("[data-word]");
    if (!token || e.target.closest(interactiveControl) || !token.closest(lookupText)) {
      return;
    }
    e.preventDefault();
    window.getSelection()?.removeAllRanges();
    const { word, entry, reading } = token.dataset;
    openLexicon(word, Number(entry) || undefined, reading);
  });

  document.addEventListener("click", (e) => {
    if (e.defaultPrevented) return;
    const dictLink = e.target?.closest?.(".dict-link");
    if (dictLink) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      quickLookup();
      return;
    }
    const lookup = e.target?.closest?.("[data-lookup]");
    if (!lookup) return;
    openLexicon(lookup.dataset.lookup, Number(lookup.dataset.entry) || undefined);
  });

  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.code === "KeyK" && !e.isComposing) {
      e.preventDefault();
      quickLookup(selectionText());
    }
  });
}
