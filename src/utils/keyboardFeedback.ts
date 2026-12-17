// iOS-style zero-latency key click (Web Audio) + native/web haptic feedback for the built-in romaji pad.

export type HapticLevel = "off" | "light" | "medium" | "strong";
export type KeySoundKind = "key" | "delete" | "mod";

export interface KeyboardFeedbackPrefs {
  sound: boolean;
  soundVolume: number; // 0..100
  haptic: HapticLevel;
}

export const KEYBOARD_PREF_KEY = "hiyori-keyboard";

export const DEFAULT_KEYBOARD_PREFS: Readonly<KeyboardFeedbackPrefs> = {
  sound: true,
  soundVolume: 70,
  haptic: "medium",
};

const HAPTIC_LEVELS: readonly HapticLevel[] = ["off", "light", "medium", "strong"];
const WEB_VIBRATE_MS: Record<Exclude<HapticLevel, "off">, number> = {
  light: 6,
  medium: 12,
  strong: 20,
};

export function readKeyboardPrefs(): KeyboardFeedbackPrefs {
  const out: KeyboardFeedbackPrefs = { ...DEFAULT_KEYBOARD_PREFS };
  if (typeof localStorage === "undefined") return out;
  try {
    const raw = JSON.parse(localStorage.getItem(KEYBOARD_PREF_KEY) || "null");
    if (raw && typeof raw === "object") {
      if (typeof raw.sound === "boolean") out.sound = raw.sound;
      if (
        typeof raw.soundVolume === "number" &&
        Number.isFinite(raw.soundVolume)
      ) {
        out.soundVolume = Math.max(0, Math.min(100, Math.round(raw.soundVolume)));
      }
      if (HAPTIC_LEVELS.includes(raw.haptic)) out.haptic = raw.haptic;
    }
  } catch {}
  return out;
}

export function saveKeyboardPrefs(prefs: KeyboardFeedbackPrefs): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(
      KEYBOARD_PREF_KEY,
      JSON.stringify({
        sound: Boolean(prefs.sound),
        soundVolume: Math.max(0, Math.min(100, Math.round(Number(prefs.soundVolume) || 0))),
        haptic: HAPTIC_LEVELS.includes(prefs.haptic) ? prefs.haptic : "medium",
      }),
    );
  } catch {}
}

let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;

function ensureAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  if (!noiseBuffer && audioCtx) {
    const len = Math.max(1, Math.floor(audioCtx.sampleRate * 0.018));
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      // Exponentially shaped short noise transient (warm wooden/glass iOS Tock texture)
      const env = Math.exp((-6.5 * i) / len);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    noiseBuffer = buf;
  }
  return audioCtx;
}

export function playIosKeyClick(kind: KeySoundKind = "key", volumePercent = 70): void {
  const vol = Math.max(0, Math.min(100, volumePercent)) / 100;
  if (vol <= 0) return;
  const ctx = ensureAudioContext();
  if (!ctx || !noiseBuffer) return;

  const now = ctx.currentTime;
  const spec =
    kind === "delete"
      ? { bp: 1250, q: 1.4, f0: 1020, f1: 420, dur: 0.015, gain: 0.34 }
      : kind === "mod"
        ? { bp: 1500, q: 1.5, f0: 1220, f1: 520, dur: 0.013, gain: 0.30 }
        : { bp: 1850, q: 1.6, f0: 1480, f1: 640, dur: 0.011, gain: 0.28 };

  const master = ctx.createGain();
  master.gain.setValueAtTime(spec.gain * vol, now);
  master.connect(ctx.destination);

  // 1. Crisp filtered noise click transient
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(spec.bp, now);
  filter.Q.setValueAtTime(spec.q, now);
  const nGain = ctx.createGain();
  nGain.gain.setValueAtTime(0.95, now);
  nGain.gain.exponentialRampToValueAtTime(0.001, now + spec.dur);
  noise.connect(filter);
  filter.connect(nGain);
  nGain.connect(master);
  noise.start(now);
  noise.stop(now + spec.dur + 0.004);

  // 2. Soft damped pitch-drop tap body (classic iOS Tock resonance)
  const osc = ctx.createOscillator();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(spec.f0, now);
  osc.frequency.exponentialRampToValueAtTime(spec.f1, now + spec.dur);
  const oGain = ctx.createGain();
  oGain.gain.setValueAtTime(0.45, now);
  oGain.gain.exponentialRampToValueAtTime(0.001, now + spec.dur);
  osc.connect(oGain);
  oGain.connect(master);
  osc.start(now);
  osc.stop(now + spec.dur + 0.004);
}

export function triggerKeyHaptic(level: HapticLevel): void {
  if (level === "off" || typeof window === "undefined") return;
  const native = (window as unknown as { mobileFeedback?: { pulse?: (kind: string) => void } })
    .mobileFeedback;
  if (native?.pulse) {
    native.pulse("key-" + level);
    return;
  }
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(WEB_VIBRATE_MS[level]);
    }
  } catch {}
}

export function triggerKeyFeedback(
  kind: KeySoundKind = "key",
  override?: Partial<KeyboardFeedbackPrefs>,
): void {
  const prefs = override ? { ...readKeyboardPrefs(), ...override } : readKeyboardPrefs();
  if (prefs.sound && prefs.soundVolume > 0) {
    playIosKeyClick(kind, prefs.soundVolume);
  }
  if (prefs.haptic !== "off") {
    triggerKeyHaptic(prefs.haptic);
  }
}
