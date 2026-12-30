import { onBeforeUnmount, type Ref } from "vue";

export interface UseDialogFocusOptions {
  /** Comma-separated CSS selectors checked in priority order for initial focus. */
  initialFocusSelector?: string;
}

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "area[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "summary",
  "iframe",
  "audio[controls]",
  "video[controls]",
  "[contenteditable]:not([contenteditable='false'])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

function isElementVisible(el: HTMLElement): boolean {
  if (el.hasAttribute("hidden") || el.getAttribute("aria-hidden") === "true") {
    return false;
  }
  if (el.closest("[hidden], [inert]")) return false;
  const closedDetails = el.closest("details:not([open])");
  if (closedDetails) {
    const directSummary = closedDetails.querySelector(":scope > summary");
    if (!directSummary || !directSummary.contains(el)) return false;
  }
  const style = window.getComputedStyle(el);
  if (style.display === "none" || style.visibility === "hidden") return false;
  if (el.offsetParent === null && style.position !== "fixed") return false;
  return true;
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const candidates = Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
  ).filter(isElementVisible);

  // Respect native radio-group tabbing: only the checked radio (or first if none
  // checked) is a Tab stop inside a named radio group.
  const checkedRadios = new Map<string, HTMLInputElement>();
  const firstRadios = new Map<string, HTMLInputElement>();
  for (const el of candidates) {
    if (el instanceof HTMLInputElement && el.type === "radio" && el.name) {
      if (!firstRadios.has(el.name)) firstRadios.set(el.name, el);
      if (el.checked) checkedRadios.set(el.name, el);
    }
  }

  return candidates.filter((el) => {
    if (el instanceof HTMLInputElement && el.type === "radio" && el.name) {
      const target = checkedRadios.get(el.name) || firstRadios.get(el.name);
      return el === target;
    }
    return true;
  });
}

function pickInitialTarget(
  dialog: HTMLDialogElement,
  selector?: string,
): HTMLElement | null {
  if (selector) {
    for (const part of selector.split(",")) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const matches = dialog.querySelectorAll<HTMLElement>(trimmed);
      for (const el of matches) {
        if (!el.hasAttribute("disabled") && isElementVisible(el)) {
          return el;
        }
      }
    }
  }
  return getFocusableElements(dialog)[0] || null;
}

export function useDialogFocus(
  dialogRef: Ref<HTMLDialogElement | null>,
  options: UseDialogFocusOptions = {},
) {
  let triggerEl: HTMLElement | null = null;

  function captureTrigger() {
    const active = document.activeElement;
    if (!(active instanceof HTMLElement)) return;
    if (active === document.body || active === document.documentElement) return;
    if (dialogRef.value?.contains(active)) return;
    triggerEl = active;
  }

  function clearTrigger() {
    triggerEl = null;
  }

  function focusInitial(overrideSelector?: string) {
    const dialog = dialogRef.value;
    if (!dialog || !dialog.open) return;
    const target = pickInitialTarget(
      dialog,
      overrideSelector ?? options.initialFocusSelector,
    );
    if (target) {
      target.focus({ preventScroll: true });
      return;
    }
    if (!dialog.hasAttribute("tabindex")) {
      dialog.setAttribute("tabindex", "-1");
    }
    dialog.focus({ preventScroll: true });
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.key !== "Tab") return;
    const dialog = dialogRef.value;
    if (!dialog || !dialog.open) return;
    const focusables = getFocusableElements(dialog);
    if (!focusables.length) {
      e.preventDefault();
      if (!dialog.hasAttribute("tabindex")) {
        dialog.setAttribute("tabindex", "-1");
      }
      dialog.focus({ preventScroll: true });
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement as HTMLElement | null;

    if (e.shiftKey) {
      if (!active || active === first || !dialog.contains(active)) {
        e.preventDefault();
        last.focus({ preventScroll: true });
      }
    } else if (!active || active === last || !dialog.contains(active)) {
      e.preventDefault();
      first.focus({ preventScroll: true });
    }
  }

  function restoreFocus() {
    const target = triggerEl;
    triggerEl = null;
    if (!target || !target.isConnected) return;
    if (dialogRef.value?.open) return;
    // Do not steal focus if another modal dialog was immediately opened.
    const otherOpen = document.querySelector("dialog[open]");
    if (otherOpen && otherOpen !== dialogRef.value) return;
    target.focus({ preventScroll: true });
  }

  onBeforeUnmount(() => {
    triggerEl = null;
  });

  return {
    captureTrigger,
    clearTrigger,
    focusInitial,
    onKeydown,
    restoreFocus,
  };
}
