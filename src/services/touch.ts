// Mobile touch swipe navigation & reader tab auto-centering.
import { selectPattern } from "./readerViews.ts";
import { uiState } from "../stores/useAppStore.ts";
import { platformAdapter } from "../platform/adapter.ts";
import { selectSectionGroup } from "./studyFlow.ts";

interface TouchGesture {
  card: HTMLElement | null;
  selected: Element | null;
  x: number;
  y: number;
  axis: "x" | "y" | null;
}

const EDGE_GUARD_PX = 32;
const BLOCKED_ANCESTORS =
  "input,textarea,select,dialog,.glossary,.detail-pane,.loop-settings,.topic-matrix-wrap,.romaji-pad,.cmp-table,.catalog-search,.dojo-stage,.kana-lab,.welcome-card,.rate4-bar,.saved-tools";

let bound = false;

function isTouchEligible(): boolean {
  return (
    platformAdapter.mobile ||
    matchMedia("(pointer: coarse), (max-width: 760px)").matches
  );
}

function canDragCard(): boolean {
  return (
    platformAdapter.mobile ||
    platformAdapter.hasMobileAudio ||
    matchMedia("(pointer: coarse)").matches
  );
}

function insideHorizontalScroller(target: Element): boolean {
  const scroller = target.closest<HTMLElement>(
    ".story-tabs, .groupbar, .topic-matrix-wrap, .cmp-table",
  );
  return Boolean(scroller && scroller.scrollWidth > scroller.clientWidth + 2);
}

export function initTouch(): void {
  if (bound) return;
  const main = document.querySelector("main");
  if (!main) return;
  bound = true;

  let gesture: TouchGesture | null = null;
  const canAnimate = matchMedia("(prefers-reduced-motion: no-preference)");

  function reset(): void {
    if (gesture?.card) {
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
    const outline = target
      .closest(".reader, .listening, .lesson-sheet")
      ?.parentElement?.querySelector(".lesson-tools .groupbar .chosen");
    if (outline) return outline;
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
    if (!isTouchEligible() || e.touches.length !== 1) return;
    const startX = e.touches[0].clientX;
    // Leave Android/iOS system edge-back gesture zones untouched.
    if (startX < EDGE_GUARD_PX || startX > window.innerWidth - EDGE_GUARD_PX) {
      return;
    }
    const target =
      e.target instanceof Element
        ? e.target
        : e.target instanceof Node
          ? e.target.parentElement
          : null;
    if (!target) return;
    if (target.closest(BLOCKED_ANCESTORS) || insideHorizontalScroller(target)) {
      return;
    }
    const selected = swipeSelection(target);
    if (!selected && target.closest("button,a")) return;
    const card = selected
      ? null
      : (target.closest(".panel")?.querySelector<HTMLElement>(".word-card") ??
        null);
    if (card?.hasAttribute("data-vue-managed") && card.querySelector(".rate4-bar")) {
      return;
    }
    if (card || selected) {
      gesture = {
        card,
        selected,
        x: startX,
        y: e.touches[0].clientY,
        axis: null,
      };
    }
  });

  main.addEventListener("touchcancel", reset);
  window.addEventListener("hashchange", reset);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) reset();
  });

  main.addEventListener(
    "touchmove",
    (e: TouchEvent) => {
      if (!gesture || e.touches.length !== 1) return;
      const { card, x, y } = gesture;
      const dx = e.touches[0].clientX - x;
      const dy = e.touches[0].clientY - y;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);
      if (!gesture.axis) {
        if (absX < 8 && absY < 8) return;
        gesture.axis = absX >= 2 * absY ? "x" : "y";
      }
      if (gesture.axis !== "x") return;
      // Claim horizontal drags before Chromium starts a fling that can
      // consume the next tap. Leave vertical scrolling and pinching alone.
      if (absX > 8 && e.cancelable) e.preventDefault();
      if (!card || !canDragCard() || !canAnimate.matches) return;
      const shift = Math.max(-70, Math.min(70, dx * 0.45));
      card.classList.add("dragging");
      card.style.translate = shift + "px";
      card.style.rotate = shift / 22 + "deg";
    },
    { passive: false },
  );

  main.addEventListener("touchend", (e: TouchEvent) => {
    if (!gesture) return;
    const { card, selected, x, y, axis } = gesture;
    reset();
    if (axis === "y") return;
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
      if (selected.matches(".lesson-tools .groupbar .chosen")) {
        const groupBar = selected.closest(".groupbar");
        const groupBtns = groupBar
          ? [...groupBar.querySelectorAll<HTMLElement>('[data-do^="group:"]')]
          : [];
        const curIdx = groupBtns.indexOf(selected as HTMLElement);
        const targetBtn =
          curIdx >= 0 ? groupBtns[curIdx + (dx < 0 ? 1 : -1)] : undefined;
        if (targetBtn && targetBtn.isConnected) {
          const m = /^group:(\d+)$/.exec(targetBtn.dataset.do || "");
          if (m) {
            const keepStep =
              uiState.route === "listen" || uiState.sectionStep === "listen"
                ? "listen"
                : uiState.route === "lesson" &&
                    (!uiState.sectionStep || uiState.sectionStep === "read")
                  ? "read"
                  : uiState.route === "point" || uiState.sectionStep === "grammar"
                    ? "grammar"
                    : undefined;
            selectSectionGroup(+m[1], keepStep ? { keepStep } : undefined);
            return;
          }
        }
        return;
      }
      const next =
        dx < 0 ? selected.nextElementSibling : selected.previousElementSibling;
      if (
        next instanceof HTMLElement &&
        next.isConnected &&
        next.matches("a,button")
      ) {
        next.click();
      }
      return;
    }
    if (!card) return;
    const actions =
      dx > 0
        ? ["learn:1", "grade:1", "rate:3"]
        : ["learn:0", "grade:0", "rate:1", "reveal", "flip"];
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

  let syncScheduled = false;
  function scheduleSyncReader(): void {
    if (syncScheduled || !main!.querySelector(".story-tabs")) return;
    syncScheduled = true;
    requestAnimationFrame(() => {
      syncScheduled = false;
      syncReader();
    });
  }

  // Direct lesson links can render before this script loads.
  syncReader();
  new MutationObserver(scheduleSyncReader).observe(main, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["class"],
  });
}
