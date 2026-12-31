// Playback speed presets and MediaSession metadata/action helpers.

export interface MediaSessionHandlers {
  onPrev?: (() => void) | null;
  onNext?: (() => void) | null;
  onTogglePlay?: (() => void) | null;
}

export interface AudioMediaBridge {
  hasActiveClip(): boolean;
  isAudioPaused(): boolean;
  resumeAudio(): void;
  pauseAudio(): void;
  stopAll(): void;
  getListeningState(): {
    ids?: string[];
    lines?: Array<readonly unknown[] | Record<string, unknown>>;
  } | null;
  getVoiceDefaults(): Record<"reader" | "a" | "b", number>;
}

export const speeds: readonly number[] = [0.75, 0.9, 1, 1.15, 1.25];

export function normalizeSavedSpeed(candidate: unknown): number | null {
  if (typeof candidate !== "number" || !Number.isFinite(candidate)) return null;
  if (speeds.includes(candidate)) return candidate;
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

let runtime: AudioMediaBridge = {
  hasActiveClip: () => false,
  isAudioPaused: () => true,
  resumeAudio() {},
  pauseAudio() {},
  stopAll() {},
  getListeningState: () => null,
  getVoiceDefaults: () => ({ reader: 2, a: 8, b: 10 }),
};

let mediaHandlers: MediaSessionHandlers = {};
let mediaSessionBound = false;

export function connectAudioMediaRuntime(bridge: AudioMediaBridge): void {
  runtime = bridge;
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
    if (runtime.hasActiveClip() && runtime.isAudioPaused()) {
      runtime.resumeAudio();
      syncMediaSessionPlaybackState("playing");
      return;
    }
    mediaHandlers.onTogglePlay?.();
  });
  safeSet("pause", () => {
    if (!runtime.isAudioPaused()) {
      runtime.pauseAudio();
      syncMediaSessionPlaybackState("paused");
    }
  });
  safeSet("stop", () => runtime.stopAll());
  safeSet("previoustrack", () => mediaHandlers.onPrev?.());
  safeSet("nexttrack", () => mediaHandlers.onNext?.());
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
    syncMediaSessionPlaybackState("playing");
  } catch {}
}
