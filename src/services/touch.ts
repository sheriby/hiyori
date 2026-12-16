// Mobile touch swipe navigation & reader tab auto-centering.
import { selectPattern } from "./readerViews.js";
import { uiState } from "../stores/useAppStore.ts";
import { platformAdapter } from "../platform/adapter.ts";

interface TouchGesture {
  card: HTMLElement | null;
  selected: Element | null;
  x: number;
  y: number;
}

let bound = false;

export function initTouch(): void {
  if (bound) return;
  const main = document.querySelector("main");
  if (!main) return;
  bound = true;
  if (!matchMedia("(pointer: coarse), (max-width: 760px)").matches) return;

  let gesture: TouchGesture | null = null;
  const canAnimate = matchMedia("(prefers-reduced-motion: no-preference)");

  function reset(): void {
    if (gesture?.card && platformAdapter.hasMobileAudio) {
      gesture.card.classList.remove("dragging");
      gesture.card.style.removeProperty("translate");
      gesture.card.style.removeProperty("rotate");
    }
    gesture = null;
  }

  function swipeSelection(target: Element): Element | null {
    const rule = target
      .closest(".lesson-sheet")
      ?.querySelector('.rule-slider [aria-pressed="true"]');
    if (rule) return rule;
    const filters = target.closest(".filters");
    if (filters) return filters.querySelector(".tab.active");
    const ear = target.closest(".ear");
    if (ear && ear.querySelector(".dictate:not([hidden])")) return null;
    if (target.closest(".segments, .transport"))
      return ear?.querySelector(".segments [aria-current=true]") ?? null;
    const chapter = target
      .closest(".reader, .listening, .lesson-sheet")
      ?.querySelector(".chapter-bar .story-tabs .chosen");
    if (chapter) return chapter;
    if (ear) return ear.querySelector(".segments [aria-current=true]");
    const explainTypes = target.closest(".explain-types");
    if (explainTypes) return explainTypes.querySelector(".chosen");
    return (
      target.closest(".grammar-desk")?.querySelector(".explain-nav") ??
      main!.querySelector(
        ".tabbar .tab.active, .saved-filters [aria-pressed=true]",
      )
    );
  }

  main.addEventListener("touchstart", (e: TouchEvent) => {
    reset();
    if (e.touches.length !== 1) return;
    const target =
      e.target instanceof Element
        ? e.target
        : e.target instanceof Node
          ? e.target.parentElement
          : null;
    if (!target) return;
    if (
      target.closest(
        "input,textarea,select,.glossary,.detail-pane,.loop-settings",
      )
    )
      return;
    const selected = swipeSelection(target);
    if (!selected && target.closest("button,a")) return;
    const card = selected
      ? null
      : (target.closest(".panel")?.querySelector<HTMLElement>(".word-card") ??
        null);
    if (card || selected) {
      gesture = {
        card,
        selected,
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
      };
    }
  });

  main.addEventListener("touchcancel", reset);

  main.addEventListener(
    "touchmove",
    (e: TouchEvent) => {
      if (!gesture || e.touches.length !== 1) return;
      const { card, x, y } = gesture;
      const dx = e.touches[0].clientX - x;
      if (Math.abs(dx) < 2 * Math.abs(e.touches[0].clientY - y)) return;
      // Claim horizontal drags before Chromium starts a fling that can
      // consume the next tap. Leave vertical scrolling and pinching alone.
      if (Math.abs(dx) > 8 && e.cancelable) e.preventDefault();
      if (!card || !platformAdapter.hasMobileAudio || !canAnimate.matches)
        return;
      const shift = Math.max(-70, Math.min(70, dx * 0.45));
      card.classList.add("dragging");
      card.style.translate = shift + "px";
      card.style.rotate = shift / 22 + "deg";
    },
    { passive: false },
  );

  main.addEventListener("touchend", (e: TouchEvent) => {
    if (!gesture) return;
    const { card, selected, x, y } = gesture;
    reset();
    const touch = e.changedTouches[0];
    const dx = touch.clientX - x;
    if (Math.abs(dx) < 65 || Math.abs(dx) < 2 * Math.abs(touch.clientY - y))
      return;
    if (e.cancelable) e.preventDefault();
    if (selected?.matches(".explain-nav")) {
      if (selected.isConnected)
        selectPattern(uiState.patternIndex + (dx < 0 ? 1 : -1));
      return;
    }
    if (selected) {
      const next =
        dx < 0 ? selected.nextElementSibling : selected.previousElementSibling;
      if (
        next instanceof HTMLElement &&
        next.isConnected &&
        next.matches("a,button")
      )
        next.click();
      return;
    }
    if (!card) return;
    const actions =
      dx > 0
        ? ["learn:1", "grade:1"]
        : ["learn:0", "grade:0", "reveal", "flip"];
    card
      .querySelector<HTMLElement>(
        actions.map((a) => '[data-do="' + a + '"]').join(","),
      )
      ?.click();
  });

  function syncReader(): void {
    const active = main!.querySelector<HTMLElement>(".story-tabs .chosen");
    const parent = active?.parentElement;
    if (
      active &&
      parent &&
      active.offsetParent &&
      parent.scrollWidth > parent.clientWidth
    ) {
      parent.scrollLeft = active.offsetLeft - parent.offsetLeft - 12;
    }
  }

  // Direct lesson links can render before this script loads.
  syncReader();
  new MutationObserver(syncReader).observe(main, { childList: true });
}
