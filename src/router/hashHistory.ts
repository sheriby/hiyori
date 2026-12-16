import type { HistoryState, RouterHistory } from "vue-router";

type NavigationCallback = Parameters<RouterHistory["listen"]>[0];
type NavigationInformation = Parameters<NavigationCallback>[2];
type ScrollPosition = { left: number; top: number };

export interface SlashlessHashHistory extends RouterHistory {
  syncFromLocation(): void;
}

interface InternalHistoryState extends HistoryState {
  back: string | null;
  current: string;
  forward: string | null;
  position: number;
  replaced: boolean;
  scroll: ScrollPosition | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function fromHash(): string {
  const raw = window.location.hash.replace(/^#/, "").replace(/^\/+/, "");
  return raw ? "/" + raw : "/";
}

function toUrl(to: string): string {
  const clean = to.replace(/^\/+/, "");
  return window.location.pathname + window.location.search + (clean ? "#" + clean : "");
}

function createHref(to: string): string {
  const clean = to.replace(/^\/+/, "");
  return "#" + (clean || "home");
}

function buildState(
  back: string | null,
  current: string,
  forward: string | null,
  replaced = false,
  position = Math.max(0, window.history.length - 1),
): InternalHistoryState {
  return { back, current, forward, position, replaced, scroll: null };
}

export function createSlashlessHashHistory(): SlashlessHashHistory {
  let currentLocation = fromHash();
  let historyState: InternalHistoryState;
  let listeners: NavigationCallback[] = [];
  let teardowns: Array<() => void> = [];
  let pauseState: string | null = null;

  function changeLocation(to: string, state: InternalHistoryState, isReplace: boolean): void {
    const url = toUrl(to);
    try {
      window.history[isReplace ? "replaceState" : "pushState"](state, "", url);
      historyState = state;
    } catch {
      window.location[isReplace ? "replace" : "assign"](url);
    }
  }

  const existingRaw = window.history.state;
  if (isRecord(existingRaw) && typeof existingRaw.position === "number") {
    historyState = {
      ...buildState(null, currentLocation, null, true, existingRaw.position),
      ...(existingRaw as HistoryState),
      current: currentLocation,
    };
  } else {
    historyState = buildState(null, currentLocation, null, true);
    changeLocation(currentLocation, historyState, true);
  }

  function replace(to: string, data?: HistoryState): void {
    const existing = isRecord(window.history.state) ? (window.history.state as HistoryState) : {};
    const state: InternalHistoryState = {
      ...existing,
      ...buildState(historyState.back, to, historyState.forward, true, historyState.position),
      ...data,
      position: historyState.position,
    };
    changeLocation(to, state, true);
    currentLocation = to;
  }

  function push(to: string, data?: HistoryState): void {
    const existing = isRecord(window.history.state) ? (window.history.state as HistoryState) : {};
    const currentState: InternalHistoryState = {
      ...historyState,
      ...existing,
      current: currentLocation,
      forward: to,
      scroll: { left: window.scrollX, top: window.scrollY },
    };
    changeLocation(currentLocation, currentState, true);
    const nextState: InternalHistoryState = {
      ...buildState(currentLocation, to, null, false, currentState.position + 1),
      ...data,
    };
    changeLocation(to, nextState, false);
    currentLocation = to;
  }

  function onPopState(event: PopStateEvent): void {
    const to = fromHash();
    const from = currentLocation;
    const fromState = historyState;
    const raw = event.state;
    let delta = 0;

    if (isRecord(raw) && typeof raw.position === "number") {
      currentLocation = to;
      historyState = {
        ...buildState(null, to, null, false, raw.position),
        ...(raw as HistoryState),
        current: to,
      };
      delta = raw.position - fromState.position;
    } else {
      // External hash navigation (e.g. location.hash = "words"): do not rewrite location.hash.
      currentLocation = to;
      historyState = buildState(from, to, null, false, fromState.position + 1);
    }

    if (pauseState !== null && pauseState === from) {
      pauseState = null;
      return;
    }

    const info: NavigationInformation = {
      delta,
      type: "pop" as NavigationInformation["type"],
      direction: (delta ? (delta > 0 ? "forward" : "back") : "") as NavigationInformation["direction"],
    };
    for (const listener of [...listeners]) {
      listener(currentLocation, from, info);
    }
  }

  function go(delta: number, triggerListeners = true): void {
    if (!triggerListeners) pauseState = currentLocation;
    window.history.go(delta);
  }

  function listen(callback: NavigationCallback): () => void {
    listeners.push(callback);
    const teardown = () => {
      const idx = listeners.indexOf(callback);
      if (idx > -1) listeners.splice(idx, 1);
    };
    teardowns.push(teardown);
    return teardown;
  }

  function destroy(): void {
    for (const teardown of teardowns) teardown();
    teardowns = [];
    listeners = [];
    window.removeEventListener("popstate", onPopState);
  }

  function syncFromLocation(): void {
    const next = fromHash();
    currentLocation = next;
    historyState = { ...historyState, current: next };
  }

  window.addEventListener("popstate", onPopState);

  return {
    base: "#",
    get location() {
      return currentLocation;
    },
    get state() {
      return historyState;
    },
    push,
    replace,
    go,
    listen,
    createHref,
    destroy,
    syncFromLocation,
  };
}
