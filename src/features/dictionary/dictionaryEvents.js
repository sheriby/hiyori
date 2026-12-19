// Global Dictionary Interaction Listeners (Touch Tap, Double-Click, [data-lookup], Cmd/Ctrl+K).
import { openLexicon, quickLookup } from "./dictionaryController.js";

const fromTouch = (e) =>
  e.pointerType === "touch" || e.sourceCapabilities?.firesTouchEvents;

const touchControl =
  "a,button,summary,label,input,textarea,select,[contenteditable=true]," +
  "[role=button],[role=link],[role=tab],[role=option],[data-do],[data-lookup],[data-lex]";

const touchText = [
  ".dialogline .jp",
  "[data-reading-source] [lang=ja]",
  ".rule-example > [lang=ja]",
  ".gp-jp",
  ".gp-jp-sm",
  ".example-deck .jp",
  ".usage > [lang=ja]",
  ".grammar-links .phonetics > p[lang=ja]",
  ".lex-example > [lang=ja]",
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

  // A double click must not run the link/button's first click. Keyboard
  // activation and clicks outside a word still run immediately.
  let pending = null;
  function finishClick() {
    if (!pending) return;
    const { control, timer } = pending;
    clearTimeout(timer);
    pending = null;
    if (control.isConnected && !control.closest("dialog:not([open])")) {
      control.click();
    }
  }

  document.addEventListener(
    "click",
    (e) => {
      if (!e.detail || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      let control = e.target?.closest?.("a,button,summary");
      const word = e.target?.closest?.("[data-word]");
      if (fromTouch(e)) {
        // Only running text is tappable. Controls and inspectable dialogue lines never misfire lookup.
        if (
          !word?.closest(touchText) ||
          e.target.closest(touchControl) ||
          word.closest(".scene-lines[data-scene] .dialogline")
        ) {
          return;
        }
        e.preventDefault();
        e.stopImmediatePropagation();
        const { entry, reading } = word.dataset;
        openLexicon(word.dataset.word, Number(entry) || undefined, reading);
        return;
      }
      if (pending) {
        if (control === pending.control && e.detail > 1) {
          clearTimeout(pending.timer);
          pending = null;
          e.preventDefault();
          e.stopImmediatePropagation();
          return;
        }
        const action = control?.dataset.do;
        finishClick();
        if (control && !control.isConnected) {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (!/^(tile-|drill-)/.test(action)) return;
          const appEl = document.querySelector("#app");
          control = appEl?.querySelector(
            '[data-do="' + CSS.escape(action) + '"]',
          );
          if (!control) return;
          if (!word) {
            control.click();
            return;
          }
        }
      }
      if (!word || !control || control.matches(".detail-pane .chunk")) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (control.getAttribute("aria-disabled") !== "true") {
        pending = { control, timer: setTimeout(finishClick, 380) };
      }
    },
    true,
  );

  document.addEventListener("dblclick", (e) => {
    if (fromTouch(e)) return;
    const token = e.target?.closest?.("[data-word]");
    if (!token) return;
    e.preventDefault();
    clearTimeout(pending?.timer);
    pending = null;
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
