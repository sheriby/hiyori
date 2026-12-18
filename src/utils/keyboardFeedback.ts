// iOS-style zero-latency key click (Web Audio) + native/web haptic feedback for the built-in romaji pad.

export type HapticLevel = "off" | "light" | "medium" | "strong";
export type KeySoundKind = "key" | "delete" | "mod";
export type KeySoundStyle = "ios" | "crisp" | "thock" | "wood";

export interface KeyboardFeedbackPrefs {
  sound: boolean;
  soundStyle: KeySoundStyle;
  soundVolume: number; // 0..100
  haptic: HapticLevel;
}

export const KEYBOARD_PREF_KEY = "hiyori-keyboard";

export const DEFAULT_KEYBOARD_PREFS: Readonly<KeyboardFeedbackPrefs> = {
  sound: true,
  soundStyle: "ios",
  soundVolume: 70,
  haptic: "medium",
};

const HAPTIC_LEVELS: readonly HapticLevel[] = ["off", "light", "medium", "strong"];
const SOUND_STYLES: readonly KeySoundStyle[] = ["ios", "crisp", "thock", "wood"];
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
      if (SOUND_STYLES.includes(raw.soundStyle)) out.soundStyle = raw.soundStyle;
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
        soundStyle: SOUND_STYLES.includes(prefs.soundStyle) ? prefs.soundStyle : "ios",
        soundVolume: Math.max(0, Math.min(100, Math.round(Number(prefs.soundVolume) || 0))),
        haptic: HAPTIC_LEVELS.includes(prefs.haptic) ? prefs.haptic : "medium",
      }),
    );
  } catch {}
}

let audioCtx: AudioContext | null = null;
const clickBuffers: Record<string, AudioBuffer> = {};

const STYLE_PROFILES: Record<
  KeySoundStyle,
  { dur: number; f1: number; q1: number; f2: number; q2: number; w1: number; w2: number; dec: number; excDec: number }
> = {
  // Authentic iOS Tock.caf dry woody-glass click
  ios: { dur: 0.0052, f1: 1180, q1: 2.0, f2: 3400, q2: 1.3, w1: 0.72, w2: 0.58, dec: 820, excDec: 2400 },
  // Snappy tactile mechanical switch click
  crisp: { dur: 0.0042, f1: 1850, q1: 2.6, f2: 4600, q2: 1.6, w1: 0.55, w2: 0.80, dec: 1150, excDec: 3200 },
  // Deep creamy custom mechanical "mahjong thock"
  thock: { dur: 0.0085, f1: 520, q1: 2.4, f2: 1450, q2: 1.5, w1: 0.88, w2: 0.34, dec: 460, excDec: 1500 },
  // Warm muted wooden tap
  wood: { dur: 0.0070, f1: 760, q1: 2.8, f2: 1950, q2: 1.4, w1: 0.82, w2: 0.38, dec: 580, excDec: 1900 },
};

function biquadBandpass(input: Float32Array, sr: number, fc: number, q: number): Float32Array {
  const w0 = (2 * Math.PI * fc) / sr;
  const alpha = Math.sin(w0) / (2 * q);
  const a0 = 1 + alpha;
  const b0 = alpha / a0;
  const b2 = -alpha / a0;
  const a1 = (-2 * Math.cos(w0)) / a0;
  const a2 = (1 - alpha) / a0;
  const out = new Float32Array(input.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < input.length; i++) {
    const x = input[i];
    const y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    out[i] = y;
  }
  return out;
}

function buildKeyClickBuffer(ctx: AudioContext, style: KeySoundStyle, kind: KeySoundKind): AudioBuffer {
  const sr = ctx.sampleRate;
  const p = STYLE_PROFILES[style] || STYLE_PROFILES.ios;
  const pitchMul = kind === "delete" ? 0.72 : kind === "mod" ? 0.86 : 1.0;
  const dur = p.dur * (kind === "delete" ? 1.18 : kind === "mod" ? 1.08 : 1.0);
  const len = Math.max(4, Math.floor(sr * dur));
  const exc = new Float32Array(len);

  let seed = (kind === "key" ? 1337 : kind === "delete" ? 4242 : 9001) + style.charCodeAt(0) * 31;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const rn = seed / 0x80000000 - 1;
    const imp = i === 1 ? 1.4 : i === 2 ? -0.84 : 0;
    exc[i] = imp + rn * Math.exp(-t * p.excDec) * 0.9;
  }

  const b1 = biquadBandpass(exc, sr, p.f1 * pitchMul, p.q1);
  const b2 = biquadBandpass(exc, sr, p.f2 * pitchMul, p.q2);

  const raw = new Float32Array(len);
  let peak = 1e-6;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const v = (b1[i] * p.w1 + b2[i] * p.w2) * Math.exp(-t * p.dec);
    raw[i] = v;
    if (Math.abs(v) > peak) peak = Math.abs(v);
  }

  const buf = ctx.createBuffer(1, len, sr);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = Math.max(-1, Math.min(1, (raw[i] / peak) * 0.78));
  }
  return buf;
}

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
  return audioCtx;
}

export function playIosKeyClick(
  kind: KeySoundKind = "key",
  volumePercent = 70,
  style: KeySoundStyle = "ios",
): void {
  const vol = Math.max(0, Math.min(100, volumePercent)) / 100;
  if (vol <= 0) return;
  const ctx = ensureAudioContext();
  if (!ctx) return;
  const cacheKey = `${style}:${kind}`;
  const buf = (clickBuffers[cacheKey] ||= buildKeyClickBuffer(ctx, style, kind));

  const now = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.setValueAtTime(0.98 + Math.random() * 0.04, now);

  const gain = ctx.createGain();
  const baseGain = kind === "delete" ? 0.58 : kind === "mod" ? 0.52 : 0.50;
  gain.gain.setValueAtTime(baseGain * vol, now);

  src.connect(gain);
  gain.connect(ctx.destination);
  src.start(now);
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
    playIosKeyClick(kind, prefs.soundVolume, prefs.soundStyle);
  }
  if (prefs.haptic !== "off") {
    triggerKeyHaptic(prefs.haptic);
  }
}
