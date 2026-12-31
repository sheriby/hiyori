// Global Study & Browse Keyboard Shortcut Coordinator.
// @ts-ignore Pure JS text helper migrated in Phase 6.
import { $ } from "../utils/text.js";
import { uiState } from "../stores/useAppStore.ts";
import { audioState, stopSound } from "../stores/useAudioStore.ts";
// @ts-ignore Pure JS services migrated in Phase 6.
import { turnPage } from "./pagination.js";
// @ts-ignore Pure JS services migrated in Phase 6.
import { clearLine, inspectLine } from "./breakdown.js";

const SEARCH_INPUT_SELECTOR =
  ".catalog-search input, .vb-search-input, .saved-search input, .lex-top input, .wg-search input";

function isVisibleEl(el: HTMLElement | null): boolean {
  if (!el || el.hidden) return false;
  if (el.style?.display === "none") return false;
  return el.offsetParent !== null || getComputedStyle(el).display !== "none";
}

function findVisible(root: ParentNode, selector: string): HTMLElement | null {
  for (const el of root.querySelectorAll<HTMLElement>(selector)) {
    if (isVisibleEl(el)) return el;
  }
  return null;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== "object") return false;
  const el = target as HTMLElement;
  const tag = String(el.tagName || "").toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (el.isContentEditable) return true;
  return Boolean(el.closest?.("input,textarea,select,[contenteditable]"));
}

export function findVisibleSearchInput(root: ParentNode | null): HTMLInputElement | null {
  if (!root?.querySelectorAll) return null;
  for (const el of root.querySelectorAll<HTMLInputElement>(SEARCH_INPUT_SELECTOR)) {
    if (
      el &&
      !el.disabled &&
      !el.hidden &&
      el.offsetParent !== null &&
      typeof el.getBoundingClientRect === "function" &&
      el.getBoundingClientRect().width > 0
    ) {
      return el;
    }
  }
  return null;
}

export function readerKeys(e: KeyboardEvent): void {
  if (e.defaultPrevented) return;
  const appEl = $("#app") as HTMLElement | null;
  if (!appEl) return;
  const targetEl = e.target as HTMLElement | null;

  // Global Backspace browser-back guard outside editable fields.
  if (
    e.key === "Backspace" &&
    !e.isComposing &&
    !e.altKey &&
    !e.ctrlKey &&
    !e.metaKey &&
    !isEditableTarget(e.target)
  ) {
    e.preventDefault();
    return;
  }

  // Drill route Enter shortcut (works even when focus rests on order tiles or disabled buttons).
  if (
    uiState.route === "train" &&
    e.code === "Enter" &&
    e.keyCode !== 229 &&
    !e.isComposing &&
    !e.repeat &&
    !document.querySelector("dialog[open]") &&
    (!targetEl?.closest?.("button,a") ||
      targetEl?.closest?.('[data-do^="tile-"], [aria-disabled="true"]'))
  ) {
    e.preventDefault();
    appEl
      .querySelector<HTMLElement>('[data-do="drill-check"],[data-do="drill-next"]')
      ?.click();
    return;
  }

  if (
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    e.isComposing ||
    e.keyCode === 229 ||
    e.repeat ||
    isEditableTarget(e.target) ||
    document.querySelector("dialog[open]")
  )
    return;

  // Global "/" instant search focus across catalog, vocab book, saved, and dictionary pages.
  if (e.key === "/") {
    const searchInput = findVisibleSearchInput(appEl);
    if (searchInput) {
      e.preventDefault();
      searchInput.focus();
      searchInput.select?.();
    }
    return;
  }

  // Paged example-deck / glossary horizontal navigation (also works outside study surfaces).
  if (
    !appEl.classList.contains("study") &&
    (e.code === "ArrowLeft" || e.code === "ArrowRight") &&
    (appEl.querySelector(".example-deck") || targetEl?.closest?.(".glossary"))
  ) {
    e.preventDefault();
    turnPage(e.code === "ArrowLeft" ? -1 : 1, targetEl);
    return;
  }

  if (!appEl.classList.contains("study")) return;

  if (e.key === "?") {
    uiState.studyDialog = { tool: "keys" };
    e.preventDefault();
    return;
  }

  // KanaLabView owns its own 1-4 / Enter / Space / R quiz keyboard controls.
  if (uiState.route === "kana-lab") return;

  const code = e.code;
  const list = appEl.querySelector<HTMLElement>(".scene-lines[data-scene]");
  const index =
    (uiState.chosenLine as any)?.j ??
    (list
      ? [...list.children].findIndex(
          (row) =>
            row.getBoundingClientRect().bottom >
            list.getBoundingClientRect().top + 8,
        )
      : 0);
  const find = (sel: string) => appEl.querySelector<HTMLElement>(sel);
  const act = (id: string) => find('[data-do="' + id + '"]');
  let target: HTMLElement | null = null;

  if (code === "Escape") {
    if (uiState.chosenLine) clearLine();
    else if (act("close-reading")) act("close-reading")?.click();
    else if (find(".flowhead .back")) find(".flowhead .back")?.click();
    else if (find(".narrow > .back")) find(".narrow > .back")?.click();
    else return;
  } else if (code === "KeyS") {
    target =
      find(
        ".sentence-save button,.detail-pane:not([hidden]) .detail-actions [data-do^='star:']",
      ) ||
      (find(".word-card")
        ? find(
            '.word-card .round[data-do^="star:"], .panel-head .round[data-do^="star:"]',
          )
        : find('.flowhead [data-do^="star:"]'));
  } else if (code === "KeyF") {
    target = act("flip") || act("reveal") || act("script");
  } else if (code === "KeyR") {
    target = act("ruby");
  } else if (code === "KeyT") {
    target = act("trans");
  } else if (code === "KeyG") {
    target = findVisible(
      appEl,
      '[data-shortcut="shadow-toggle"]:not(:disabled)',
    );
    if (!target) return;
  } else if (code === "KeyL") {
    target = findVisible(appEl, '[data-shortcut="loop-toggle"]:not(:disabled)');
    if (!target) return;
  } else if (code === "Space") {
    if (uiState.route === "flash" && !targetEl?.closest?.("button,a")) {
      const flipBtn = act("reveal") || act("flip");
      if (flipBtn) {
        flipBtn.click();
        e.preventDefault();
        return;
      }
    }
    if (audioState.activeAudio) stopSound();
    else if (list)
      target =
        list.children[Math.max(0, index)]?.querySelector<HTMLElement>(
          '[data-do^="audio:"]',
        ) || null;
    else
      target =
        act("hear") ||
        find('.word-card [data-do^="audio:"],.panel [data-do^="audio:"]');
  } else if (code === "Enter") {
    if (uiState.route === "dojo") return;
    if (
      targetEl?.closest?.("a,button,summary") &&
      targetEl?.matches?.(":focus-visible")
    )
      return;
    // Priority 1: in-page Check / Cloze / Quiz next buttons (never eject from embedded check).
    target =
      findVisible(
        appEl,
        '.gp-next-q, .cloze-next-row .primary, [data-do="next"]',
      ) ||
      act("learn:1") ||
      act("grade:1") ||
      act("rate:3") ||
      act("start-section") ||
      act("section-listen") ||
      act("section-reply") ||
      act("section-grammar") ||
      act("hear") ||
      find(".story-next .primary");
  } else if (/^Digit[1-4]$/.test(code)) {
    const digit = Number(code.slice(-1));
    const rateBtn = find(".word-card")
      ? findVisible(appEl, `[data-do="rate:${digit}"]:not(:disabled)`)
      : null;
    if (rateBtn && rateBtn.getAttribute("aria-disabled") !== "true") {
      target = rateBtn;
    } else {
      const choiceIdx = digit - 1;
      let opt = act("answer:" + choiceIdx) as HTMLButtonElement | null;
      if (!opt) {
        const embedded = appEl.querySelectorAll<HTMLButtonElement>(
          ".gp-q-opts .gp-opt:not(:disabled), .sheet-choices .choice:not(:disabled)",
        );
        opt = embedded[choiceIdx] || null;
      }
      if (opt) {
        const closedOral = opt.closest<HTMLDetailsElement>(
          "details.oral-options:not([open])",
        );
        if (closedOral) {
          closedOral.open = true;
          e.preventDefault();
          return;
        }
        if (!opt.disabled && opt.getAttribute("aria-disabled") !== "true") {
          target = opt;
        }
      }
    }
  } else if (code === "ArrowLeft" || code === "ArrowRight") {
    const right = code === "ArrowRight";
    if (uiState.route === "flash" && find(".word-card")) {
      target = right
        ? act("learn:1") || act("grade:1") || act("rate:3")
        : act("learn:0") ||
          act("grade:0") ||
          act("rate:1") ||
          act("reveal") ||
          act("flip");
      if (!target) return;
    } else if (list && !targetEl?.closest?.(".glossary")) {
      stopSound();
      inspectLine(
        Math.max(
          0,
          Math.min(list.children.length - 1, index + (right ? 1 : -1)),
        ),
      );
    } else if (act("hear")) {
      target = act(right ? "seek-next" : "seek-prev");
    } else if (
      appEl.querySelector(".example-deck") ||
      targetEl?.closest?.(".glossary")
    ) {
      e.preventDefault();
      turnPage(right ? 1 : -1, targetEl);
      return;
    } else return;
  } else return;

  if (target) target.click();
  e.preventDefault();
}
