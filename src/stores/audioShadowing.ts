// Shadowing 2.0 adaptive gap state machine, live speed presets, and MediaSession helpers.
import { reactive } from "vue";
import { stampPrefsUpdated } from "./companionSync.ts";

export type ShadowingGapMultiplier = 1.0 | 1.2 | 1.5;
export type ShadowingPhase = "idle" | "playing" | "gap";

export interface ShadowingState {
  enabled: boolean;
  gapMultiplier: ShadowingGapMultiplier;
  phase: ShadowingPhase;
  gapTotalMs: number;
  gapRemainMs: number;
  paused: boolean;
}

export interface MediaSessionHandlers {
  onPrev?: (() => void) | null;
  onNext?: (() => void) | null;
  onTogglePlay?: (() => void) | null;
}

export interface ShadowingRuntimeBridge {
  getPlayToken(): number;
  hasActiveClip(): boolean;
  isAudioPaused(): boolean;
  resumeAudio(): void;
  pauseAudio(): void;
  stopAll(): void;
  getListeningState(): { ids?: string[]; lines?: Array<readonly unknown[] | Record<string, unknown>> } | null;
  getVoiceDefaults(): Record<"reader" | "a" | "b", number>;
  readShadowGap?(key: string): string | null;
  persistShadowGap?(key: string, value: string): void;
}

export const speeds: readonly number[] = [0.75, 0.9, 1, 1.15, 1.25];

export const SHADOWING_MULTIPLIERS: readonly ShadowingGapMultiplier[] = [
  1.0, 1.2, 1.5,
];

export const SHADOW_GAP_STORAGE_KEY = "hiyori-shadow-gap";
export const DEFAULT_SHADOW_GAP: ShadowingGapMultiplier = 1.2;

export const SHADOWING_MIN_GAP_MS = 1200;
export const SHADOWING_MAX_GAP_MS = 9000;
const DEFAULT_CLIP_DURATION_SEC = 2.2;

export function normalizeShadowGap(raw: unknown): ShadowingGapMultiplier {
  const num =
    typeof raw === "string"
      ? Number(raw.trim())
      : typeof raw === "number"
        ? raw
        : NaN;
  if (num === 1 || num === 1.2 || num === 1.5) return num;
  return DEFAULT_SHADOW_GAP;
}

export function readSavedShadowGap(): ShadowingGapMultiplier {
  try {
    const fromRuntime = runtime.readShadowGap?.(SHADOW_GAP_STORAGE_KEY);
    if (fromRuntime != null) return normalizeShadowGap(fromRuntime);
  } catch {}
  try {
    const fromLocal =
      typeof localStorage !== "undefined"
        ? localStorage.getItem(SHADOW_GAP_STORAGE_KEY)
        : null;
    if (fromLocal != null) return normalizeShadowGap(fromLocal);
  } catch {}
  return DEFAULT_SHADOW_GAP;
}

export function normalizeSavedSpeed(candidate: unknown): number | null {
  if (typeof candidate !== "number" || !Number.isFinite(candidate)) return null;
  if (speeds.includes(candidate)) return candidate;
  // Smoothly migrate legacy Wave 1/2 saved speed presets (0.85, 1.1, 1.2)
  const legacyMap: Record<number, number> = {
    0.85: 0.9,
    1.1: 1.15,
    1.2: 1.25,
  };
  return legacyMap[candidate] ?? null;
}

export function dispatchNativePlaybackRate(rate: number): void {
  if (typeof window === "undefined" || typeof CustomEvent === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent("hiyori-speed", { detail: { speed: rate } }));
  } catch {}
}

export function computeShadowingGapMs(
  durationSec: number,
  rate: number,
  multiplier: ShadowingGapMultiplier,
): number {
  const safeDuration =
    Number.isFinite(durationSec) && durationSec > 0
      ? durationSec
      : DEFAULT_CLIP_DURATION_SEC;
  const safeRate = Number.isFinite(rate) && rate > 0 ? Math.max(0.5, rate) : 1;
  const rawMs = (safeDuration / safeRate) * 1000 * multiplier;
  return Math.round(
    Math.max(SHADOWING_MIN_GAP_MS, Math.min(SHADOWING_MAX_GAP_MS, rawMs)),
  );
}

let runtime: ShadowingRuntimeBridge = {
  getPlayToken: () => 0,
  hasActiveClip: () => false,
  isAudioPaused: () => true,
  resumeAudio() {},
  pauseAudio() {},
  stopAll() {},
  getListeningState: () => null,
  getVoiceDefaults: () => ({ reader: 2, a: 8, b: 10 }),
};

export const shadowingState: ShadowingState = reactive<ShadowingState>({
  enabled: false,
  gapMultiplier: readSavedShadowGap(),
  phase: "idle",
  gapTotalMs: 0,
  gapRemainMs: 0,
  paused: false,
});

export function connectShadowingRuntime(bridge: ShadowingRuntimeBridge): void {
  runtime = bridge;
  try {
    const saved = bridge.readShadowGap?.(SHADOW_GAP_STORAGE_KEY);
    if (saved != null) {
      shadowingState.gapMultiplier = normalizeShadowGap(saved);
    }
  } catch {}
}

let shadowGapSyncBound = false;
export function bindShadowGapStorageSync(): void {
  if (
    shadowGapSyncBound ||
    typeof window === "undefined" ||
    typeof window.addEventListener !== "function"
  ) {
    return;
  }
  shadowGapSyncBound = true;
  window.addEventListener("storage", (event: StorageEvent) => {
    if (event.key === null) {
      shadowingState.gapMultiplier = DEFAULT_SHADOW_GAP;
      return;
    }
    if (event.key !== SHADOW_GAP_STORAGE_KEY) return;
    shadowingState.gapMultiplier = normalizeShadowGap(event.newValue);
  });
}
bindShadowGapStorageSync();

let gapTimer: ReturnType<typeof setTimeout> | undefined;
let gapTickTimer: ReturnType<typeof setInterval> | undefined;
let gapDeadline = 0;
let gapOnDone: (() => void) | null = null;
let mediaHandlers: MediaSessionHandlers = {};
let mediaSessionBound = false;

export function clearGapCountdown(): void {
  clearTimeout(gapTimer);
  gapTimer = undefined;
  clearInterval(gapTickTimer);
  gapTickTimer = undefined;
  gapDeadline = 0;
  gapOnDone = null;
  shadowingState.gapTotalMs = 0;
  shadowingState.gapRemainMs = 0;
  shadowingState.paused = false;
}

function scheduleGapWindow(remainMs: number, token: number): void {
  gapDeadline = Date.now() + remainMs;
  clearTimeout(gapTimer);
  clearInterval(gapTickTimer);
  gapTickTimer = setInterval(() => {
    if (token !== runtime.getPlayToken() || shadowingState.paused) return;
    shadowingState.gapRemainMs = Math.max(0, gapDeadline - Date.now());
  }, 50);
  gapTimer = setTimeout(() => {
    if (token !== runtime.getPlayToken()) return;
    const done = gapOnDone;
    clearGapCountdown();
    shadowingState.phase = "playing";
    done?.();
  }, remainMs);
}

export function startGapCountdown(
  totalMs: number,
  token: number,
  onDone: () => void,
): void {
  clearGapCountdown();
  const safeTotal = Math.max(100, Math.round(totalMs));
  shadowingState.phase = "gap";
  shadowingState.gapTotalMs = safeTotal;
  shadowingState.gapRemainMs = safeTotal;
  shadowingState.paused = false;
  gapOnDone = onDone;
  scheduleGapWindow(safeTotal, token);
}

export function setShadowingEnabled(enabled: boolean): void {
  shadowingState.enabled = Boolean(enabled);
  if (!shadowingState.enabled && shadowingState.phase === "gap") {
    skipShadowingGap();
  }
}

export function setShadowingMultiplier(
  multiplier: ShadowingGapMultiplier | number | string,
): ShadowingGapMultiplier {
  const valid = normalizeShadowGap(multiplier);
  shadowingState.gapMultiplier = valid;
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(SHADOW_GAP_STORAGE_KEY, String(valid));
    }
  } catch {}
  try {
    runtime.persistShadowGap?.(SHADOW_GAP_STORAGE_KEY, String(valid));
  } catch {}
  stampPrefsUpdated();
  return valid;
}

export const setShadowingGap = setShadowingMultiplier;

export function pauseShadowingGap(): void {
  if (shadowingState.phase !== "gap" || shadowingState.paused) return;
  shadowingState.gapRemainMs = Math.max(0, gapDeadline - Date.now());
  shadowingState.paused = true;
  clearTimeout(gapTimer);
  gapTimer = undefined;
  clearInterval(gapTickTimer);
  gapTickTimer = undefined;
  syncMediaSessionPlaybackState("paused");
}

export function resumeShadowingGap(): void {
  if (shadowingState.phase !== "gap" || !shadowingState.paused || !gapOnDone) return;
  const remain = Math.max(50, shadowingState.gapRemainMs);
  shadowingState.paused = false;
  scheduleGapWindow(remain, runtime.getPlayToken());
  syncMediaSessionPlaybackState("playing");
}

export function toggleShadowingPause(): void {
  if (shadowingState.phase !== "gap") return;
  if (shadowingState.paused) resumeShadowingGap();
  else pauseShadowingGap();
}

export function skipShadowingGap(): void {
  if (shadowingState.phase !== "gap") return;
  const done = gapOnDone;
  clearGapCountdown();
  if (done) {
    shadowingState.phase = "playing";
    done();
  } else {
    shadowingState.phase = "idle";
  }
}

function resolveActorMeta(actor: number): { name: string; avatar: string } {
  const metaCast =
    typeof HIYORI_META !== "undefined" && HIYORI_META?.cast
      ? HIYORI_META.cast
      : null;
  if (metaCast) {
    const defaults = runtime.getVoiceDefaults();
    for (const info of Object.values(metaCast) as Array<{
      name: string;
      avatar: string;
      voice: "reader" | "a" | "b" | number;
    }>) {
      const resolved =
        info.voice === "a" || info.voice === "b" || info.voice === "reader"
          ? defaults[info.voice]
          : Number(info.voice);
      if (resolved === actor) {
        return { name: info.name, avatar: info.avatar };
      }
    }
  }
  return { name: "Hiyori 日和", avatar: "assets/avatar-kohane.jpg" };
}

export function syncMediaSessionPlaybackState(
  state: "none" | "paused" | "playing",
): void {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
  try {
    navigator.mediaSession.playbackState = state;
  } catch {}
}

function ensureMediaSessionHandlers(): void {
  if (
    mediaSessionBound ||
    typeof navigator === "undefined" ||
    !("mediaSession" in navigator)
  ) {
    return;
  }
  mediaSessionBound = true;
  const ms = navigator.mediaSession;
  const safeSet = (
    action: MediaSessionAction,
    handler: MediaSessionActionHandler | null,
  ) => {
    try {
      ms.setActionHandler(action, handler);
    } catch {}
  };
  safeSet("play", () => {
    if (shadowingState.phase === "gap" && shadowingState.paused) {
      resumeShadowingGap();
      return;
    }
    if (runtime.hasActiveClip() && runtime.isAudioPaused()) {
      runtime.resumeAudio();
      syncMediaSessionPlaybackState("playing");
      return;
    }
    mediaHandlers.onTogglePlay?.();
  });
  safeSet("pause", () => {
    if (shadowingState.phase === "gap" && !shadowingState.paused) {
      pauseShadowingGap();
      return;
    }
    if (!runtime.isAudioPaused()) {
      runtime.pauseAudio();
      syncMediaSessionPlaybackState("paused");
    }
  });
  safeSet("stop", () => runtime.stopAll());
  safeSet("previoustrack", () => mediaHandlers.onPrev?.());
  safeSet("nexttrack", () => {
    if (shadowingState.phase === "gap") {
      skipShadowingGap();
      return;
    }
    mediaHandlers.onNext?.();
  });
}

export function setMediaSessionHandlers(
  handlers: MediaSessionHandlers | null,
): void {
  mediaHandlers = handlers ? { ...handlers } : {};
  ensureMediaSessionHandlers();
}

export function syncMediaSessionMetadata(clipId: string, speaker: number): void {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
  ensureMediaSessionHandlers();
  try {
    const actorMeta = resolveActorMeta(speaker);
    let title = "Hiyori · 日语精听";
    let artist = actorMeta.name;
    const listening = runtime.getListeningState();
    if (listening && listening.ids?.length) {
      const pos = listening.ids.indexOf(clipId);
      const entry = pos >= 0 ? listening.lines?.[pos] : null;
      const rawLine = Array.isArray(entry) ? entry[0] : "";
      if (rawLine) {
        title = String(rawLine).replace(/\{([^|{}]+)\|[^{}]+\}/g, "$1");
      }
      if (pos >= 0) {
        artist = `${actorMeta.name} · ${pos + 1} / ${listening.ids.length}`;
      }
    }
    const artwork: MediaImage[] = [];
    if (actorMeta.avatar && typeof location !== "undefined") {
      try {
        artwork.push({
          src: new URL(actorMeta.avatar, location.href).href,
          sizes: "512x512",
          type: "image/jpeg",
        });
      } catch {}
    }
    if (typeof MediaMetadata !== "undefined") {
      navigator.mediaSession.metadata = new MediaMetadata({
        title,
        artist,
        album: "Hiyori 日和",
        artwork,
      });
    }
    navigator.mediaSession.playbackState = "playing";
  } catch {}
}
