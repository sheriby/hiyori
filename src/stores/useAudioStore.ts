// Audio Playback, Voice Casting, Warming, and Preview-Stage Graceful Fallback Pinia Store.
import { markRaw, reactive, ref } from "vue";
import type { Ref } from "vue";
import { defineStore } from "pinia";
import { platformAdapter } from "../platform/adapter.ts";
import { followLine } from "../utils/dom.ts";
import {
  DEFAULT_KEYBOARD_PREFS,
  playIosKeyClick,
  readKeyboardPrefs,
  saveKeyboardPrefs,
  triggerKeyHaptic,
} from "../utils/keyboardFeedback.ts";
import type { HapticLevel, KeyboardFeedbackPrefs, KeySoundStyle } from "../utils/keyboardFeedback.ts";
// @ts-ignore Pure JS icon helper without TypeScript declarations.
import { icon } from "../utils/icons.js";
import { ensurePinia } from "./pinia.ts";
import {
  nextGroup,
  readJSON,
  requestRender,
  resumeClip,
  selectListeningSentence,
  setResumeClip,
  stored,
  studyInteraction,
  toast,
  uiState,
} from "./useAppStore.ts";
import {
  coursePacks,
  episodes,
  extraVoices,
  isDialogue,
  isPreviewStage,
  LESSONS,
  offsets,
  owners,
  packForLesson,
  packLocalLesson,
  passageClips,
  stagePassageBase,
  storyClips,
} from "./useCourseStore.ts";
import * as sh from "./audioShadowing.ts";
export {
  bindShadowGapStorageSync, computeShadowingGapMs, DEFAULT_SHADOW_GAP, normalizeShadowGap,
  pauseShadowingGap, readSavedShadowGap, resumeShadowingGap, setMediaSessionHandlers,
  setShadowingGap, setShadowingMultiplier, SHADOW_GAP_STORAGE_KEY, SHADOWING_MAX_GAP_MS,
  SHADOWING_MIN_GAP_MS, SHADOWING_MULTIPLIERS, shadowingState, skipShadowingGap, speeds,
  toggleShadowingPause,
} from "./audioShadowing.ts";
export type {
  MediaSessionHandlers, ShadowingGapMultiplier, ShadowingPhase, ShadowingState,
} from "./audioShadowing.ts";

export type VoiceRole = "reader" | "a" | "b";
export type SpeakerRole = "a" | "b";
export type PackRecordingEntry = readonly [clipId: string, role: VoiceRole | number];

export interface AudioState {
  activeAudio: string;
  activeRate: number;
  preferredRate: number;
  activeClip: string;
  activePreview: string;
  autoRead: boolean;
  blocked: boolean;
  loopSingleClip: boolean;
}

export interface VoiceDialogState {
  open: boolean;
  draft: VoicePreferences;
  draftAutoRead: boolean;
  draftKeyboard: KeyboardFeedbackPrefs;
  previousVolume: number;
}

const VOICE_ROLES: readonly VoiceRole[] = ["reader", "a", "b"];

export const cast: VoiceStyleItem[] =
  typeof VOICE_STYLES !== "undefined" && Array.isArray(VOICE_STYLES) ? VOICE_STYLES : [];

export const voiceDefaults: VoicePreferences =
  typeof HIYORI_META !== "undefined" && HIYORI_META?.voiceDefaults
    ? { ...(HIYORI_META.voiceDefaults as VoicePreferences) }
    : { reader: 2, a: 8, b: 10, speed: 1, volume: 100 };

export function preferences(): VoicePreferences {
  const prefs: VoicePreferences = { ...voiceDefaults };
  const saved = readJSON<Partial<VoicePreferences>>("hiyori-voices");
  for (const role of VOICE_ROLES) {
    const candidate = saved?.[role];
    if (typeof candidate === "number" && cast.some((actor) => actor.id === candidate)) {
      prefs[role] = candidate;
    }
  }
  const normalizedSpeed = sh.normalizeSavedSpeed(saved?.speed);
  if (normalizedSpeed != null) prefs.speed = normalizedSpeed;
  if (
    typeof saved?.volume === "number" &&
    Number.isInteger(saved.volume) &&
    saved.volume >= 0 &&
    saved.volume <= 100
  ) {
    prefs.volume = saved.volume;
  }
  return prefs;
}

export let voices: VoicePreferences = preferences();
const voicesRef: Ref<VoicePreferences> = ref(voices);

export function setVoices(next: VoicePreferences): void {
  voices = next;
  voicesRef.value = next;
}

function createAudioElement(): HTMLAudioElement {
  if (typeof Audio !== "undefined") {
    const el = new Audio();
    try {
      (el as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true;
    } catch {}
    return el;
  }
  return {
    src: "",
    volume: 1,
    currentTime: 0,
    duration: NaN,
    readyState: 0,
    paused: true,
    defaultPlaybackRate: 1,
    playbackRate: 1,
    preservesPitch: true,
    onloadedmetadata: null,
    onplaying: null,
    onended: null,
    onerror: null,
    pause() {},
    play: () => Promise.resolve(),
  } as unknown as HTMLAudioElement;
}

export const audio: HTMLAudioElement = createAudioElement();
audio.volume = voices.volume / 100;

export const audioState: AudioState = reactive<AudioState>({
  activeAudio: "",
  activeRate: voices.speed,
  preferredRate: voices.speed,
  activeClip: "",
  activePreview: "",
  autoRead: stored("hiyori-auto") !== "off",
  blocked: false,
  loopSingleClip: false,
});

const activeShadowingScopes = new Map<symbol, ReadonlySet<string>>();

export function registerShadowingScope(clips: readonly string[]): () => void {
  const key = Symbol("shadowing-scope");
  activeShadowingScopes.set(key, new Set(clips.filter(Boolean)));
  return () => {
    activeShadowingScopes.delete(key);
  };
}

export function isClipInShadowingScope(clipId: string): boolean {
  if (!clipId) return false;
  if (uiState.listening?.ids?.includes(clipId)) return true;
  for (const scope of activeShadowingScopes.values()) {
    if (scope.has(clipId)) return true;
  }
  return false;
}

function persistAudioPref(key: string, value: string): void {
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(key, value);
  } catch {}
  try {
    const store = platformAdapter.getStudyStorage();
    if (store && (typeof localStorage === "undefined" || store !== localStorage)) {
      store.setItem?.(key, value);
    }
  } catch {}
}

export function setShadowingEnabled(enabled: boolean): void {
  const next = Boolean(enabled);
  sh.setShadowingEnabled(next);
  if (typeof window !== "undefined" && typeof CustomEvent !== "undefined") {
    try {
      window.dispatchEvent(new CustomEvent("hiyori-shadowing", { detail: { enabled: next } }));
    } catch {}
  }
}

let playToken = 0;
let lastSpeak = "";
let loadingAudio: ReturnType<typeof setTimeout> | undefined;
let warmTimer: ReturnType<typeof setTimeout> | undefined;
let warmQueue: string[] = [];
let warming = false;
const prepared = new Set<string>();
let currentLoadedSrc = "";

sh.connectShadowingRuntime({
  getPlayToken: () => playToken,
  hasActiveClip: () => Boolean(audioState.activeClip && audio.src),
  isAudioPaused: () => audio.paused,
  resumeAudio: () => { audio.play().catch(() => {}); },
  pauseAudio: () => audio.pause(),
  stopAll: () => stopSound(),
  getListeningState: () => uiState.listening,
  getVoiceDefaults: () => voiceDefaults,
  readShadowGap: (key) => {
    try { return platformAdapter.getStudyStorage().getItem(key); } catch { return null; }
  },
  persistShadowGap: (key, value) => {
    try {
      const store = platformAdapter.getStudyStorage();
      if (store && (typeof localStorage === "undefined" || store !== localStorage)) {
        store.setItem?.(key, value);
      }
    } catch {}
  },
});

export function resetLastSpeak(): void {
  lastSpeak = "";
}

export function clearAudioCaches(): void {
  clearTimeout(warmTimer);
  warmQueue = [];
  prepared.clear();
}

export const sceneIds = (i: number): string[] =>
  ((LESSONS?.[i]?.[3] as unknown[] | undefined) || []).map((_, j) => "l" + i + "-" + j);

export const previewClips = (i: number): string[] =>
  (episodes(i) || []).length ? (storyClips(i * 6) || []) : sceneIds(i);

export function speakerRole(lesson: number, line: number): SpeakerRole {
  if (owners?.l?.[lesson] === 0 && line === 2 && [3, 6, 8, 17].includes(lesson)) return "b";
  return line % 2 === 0 ? "a" : "b";
}

export function packRecording(clip: string): PackRecordingEntry | undefined {
  const match = /^([pl])(\d+)-(\d+)$/.exec(clip);
  if (match) {
    const [, type, k, j] = match;
    const kNum = Number(k);
    if (type === "p" && (typeof MAIN_SCENES !== "undefined" ? MAIN_SCENES : undefined)?.[kNum]) {
      clip = "s" + (Math.floor(kNum / 4) * 6 + (kNum % 4)) + "-" + j;
    }
    if (type === "l") {
      const lp = packForLesson(kNum);
      if (lp) clip = (lp.prefix || "") + "s" + packLocalLesson(kNum) * 6 + "-" + j;
    }
  }
  for (const p of Object.values(coursePacks() || {})) {
    if (p?.audio?.[clip]) return p.audio[clip] as PackRecordingEntry;
  }
  return typeof N5_AUDIO !== "undefined" && N5_AUDIO
    ? (N5_AUDIO[clip] as PackRecordingEntry | undefined)
    : undefined;
}

export function voiceFor(clip: string, prefs: VoicePreferences = voices): number {
  const recording = packRecording(clip);
  if (recording) {
    const roleOrActor = recording[1];
    if (roleOrActor === "reader" || roleOrActor === "a" || roleOrActor === "b") {
      return prefs[roleOrActor];
    }
    return Number(roleOrActor);
  }
  if (clip.startsWith("p")) {
    const [k, j] = clip.slice(1).split("-").map(Number);
    if (!Number.isFinite(k) || !Number.isFinite(j)) return prefs.reader;
    return isDialogue(k) ? prefs[j % 2 ? "b" : "a"] : prefs.reader;
  }
  if (!clip.startsWith("l")) return prefs.reader;
  const [lesson, line] = clip.slice(1).split("-").map(Number);
  if (!Number.isFinite(lesson) || !Number.isFinite(line)) return prefs.reader;
  return prefs[speakerRole(lesson, line)];
}

export function voiceSource(clip: string, actor: number): string {
  if (clip.startsWith("k")) actor = 0;
  const recording = packRecording(clip);
  const mainLen = typeof MAIN_SCENES !== "undefined" && MAIN_SCENES ? MAIN_SCENES.length : 0;
  clip = recording
    ? recording[0]
    : clip.replace(/^p(\d+)-/, (_, k: string) => "p" + (+k - mainLen + 72) + "-");
  clip = clip.replace(/^([glw])(\d+)/, (match, k: string, i: string) => {
    const idx = Number(i);
    if (k === "w" && extraVoices.has(idx)) return "w" + extraVoices.get(idx);
    const owner = owners?.[k]?.[idx];
    const off = owner != null ? offsets?.[owner] : undefined;
    if (!off || off[k] == null || off.voice == null) return match;
    return k + (idx - off[k] + off.voice);
  });
  return `assets/voices/${actor}/${clip}.mp3${/^[sgpld]/.test(clip) ? "?intonation=1" : ""}`;
}

export function hasStageAudio(stage: number): boolean {
  return !isPreviewStage(stage);
}

export function hasAudioForClip(clip: string): boolean {
  if (!clip || clip.startsWith("x")) return false;
  if (clip === "demo" || clip.startsWith("k")) return true;
  return !isPreviewClip(clip);
}

// Detect whether a clip belongs to a preview stage without bundled Style-Bert-VITS2 audio
export function isPreviewClip(clip: string): boolean {
  if (!clip || clip === "demo" || clip.startsWith("k") || clip.startsWith("x")) return false;
  if (/^n([234])-/.test(clip)) return isPreviewStage("N" + clip[1]);
  const m = /^([glw])(\d+)/.exec(clip);
  if (m) {
    const s = owners?.[m[1]]?.[+m[2]];
    return s != null ? isPreviewStage(s) : false;
  }
  if (/^(?:s\d+-\d+|t\d+-\d+|e\d+-\d+-\d+|d\d+|extra-\d+)$/.test(clip)) {
    return isPreviewStage(0);
  }
  const pm = /^p(\d+)-/.exec(clip);
  if (pm) {
    const k = +pm[1];
    let s = 0;
    for (let idx = stagePassageBase.length - 1; idx >= 0; idx--) {
      if (k >= stagePassageBase[idx]) {
        s = idx;
        break;
      }
    }
    return isPreviewStage(s);
  }
  return false;
}

export function autoButton(): string {
  const label =
    audioState.blocked && audioState.autoRead
      ? "开启声音"
      : audioState.autoRead
        ? "自动朗读"
        : "自动朗读关";
  return `<button class="btn autoread" title="自动朗读" data-do="auto-read" aria-pressed="${audioState.autoRead}">${icon("speaker")}${label}</button>`;
}

function syncAutoReadButtons(label: string): void {
  if (typeof document === "undefined") return;
  document
    .querySelector("#app")
    ?.querySelectorAll<HTMLElement>(".autoread")
    .forEach((b) => {
      if (!b.dataset.vueManaged) b.innerHTML = icon("speaker") + label;
    });
}

export function blockedAudio(): void {
  audioState.blocked = true;
  syncAutoReadButtons(" 开启声音");
  toast("浏览器需要一次点击才能开启声音");
}

function syncListening(): void {
  if (!uiState.listening) return;
  const playing = audioState.activePreview
    ? -1
    : uiState.listening.ids.indexOf(audioState.activeClip);
  if (playing >= 0) selectListeningSentence(playing, prepareChapter);
}

export function updatePlayback(): void {
  if (typeof document !== "undefined") {
    const appEl = document.querySelector<HTMLElement>("#app");
    document.querySelectorAll<HTMLElement>("[data-do]").forEach((button) => {
      if (button.dataset.vueManaged) return;
      const [action, id] = (button.dataset.do || "").split(":");
      let playing = false;
      if (action === "audition" || action === "preview") return;
      if (action === "passage" || action === "passage-slow") {
        playing =
          Boolean(audioState.activeAudio) &&
          audioState.activeAudio === (passageClips(+id) || []).join(",") &&
          audioState.activeRate === (action === "passage" ? voices.speed : 0.75);
      } else if (action === "story" || action === "story-slow") {
        playing =
          Boolean(audioState.activeAudio) &&
          audioState.activeAudio === (storyClips(+id) || []).join(",") &&
          audioState.activeRate === (action === "story" ? voices.speed : 0.75);
      } else if (action === "scene-audio") {
        playing =
          !audioState.activePreview &&
          Boolean(audioState.activeAudio) &&
          audioState.activeAudio === previewClips(uiState.scene).join(",");
      } else if (action === "dialog" || action === "slow") {
        playing =
          !audioState.activePreview &&
          Boolean(audioState.activeAudio) &&
          audioState.activeAudio === sceneIds(+id).join(",") &&
          audioState.activeRate === (action === "slow" ? 0.75 : voices.speed);
      } else if (action === "audio" || action === "kana") {
        playing =
          !audioState.activePreview &&
          Boolean(id) &&
          (audioState.activeClip === id || audioState.activeAudio === id);
      } else return;

      button.classList.toggle("playing", playing);
      button.setAttribute("aria-pressed", String(playing));
      if (
        action === "dialog" ||
        action === "slow" ||
        action === "passage" ||
        action === "passage-slow" ||
        action === "story" ||
        action === "story-slow"
      ) {
        if (platformAdapter.mobile && action === "story") {
          button.innerHTML = playing ? icon("stop") + "停止连播" : icon("play") + "连播";
          return;
        }
        button.dataset.idle ||= button.innerHTML;
        button.innerHTML = playing
          ? action.startsWith("story") ? "■ 停止" : "■ 停止播放"
          : button.dataset.idle;
      }
    });
    document.querySelectorAll<HTMLElement>(".dialogline").forEach((line) => {
      line.classList.toggle(
        "current",
        !audioState.activePreview &&
          Boolean(audioState.activeClip) &&
          Boolean(line.querySelector('[data-do="audio:' + audioState.activeClip + '"]')),
      );
    });
    if (appEl) {
      const box = appEl.querySelector<HTMLElement>(".scene-lines");
      const active = box?.querySelector<HTMLElement>(".current") ?? null;
      for (const entry of appEl.querySelectorAll<HTMLElement>(".gloss-list [data-line]")) {
        const lineIdx = Number(entry.dataset.line);
        entry.classList.toggle("linked", Boolean(active) && box?.children[lineIdx] === active);
      }
      if (active) followLine(box, active, audioState.activeAudio.includes(","));
    }
  }
  syncListening();
}

export async function warmClips(ids: readonly string[]): Promise<void> {
  if (platformAdapter.mobile) return;
  if (typeof location !== "undefined" && location.protocol === "file:") return;
  if (typeof fetch === "undefined") return;
  if (ids.length && isPreviewClip(ids[0])) return;
  warmQueue = ids
    .map((id) => voiceSource(id, voiceFor(id)))
    .filter((src) => !prepared.has(src));
  if (warming) return;
  warming = true;
  try {
    while (warmQueue.length && !(typeof document !== "undefined" && document.hidden)) {
      const src = warmQueue.shift();
      if (!src || prepared.has(src)) continue;
      const resolvedSrc = await platformAdapter.source(src);
      if (!resolvedSrc) continue;
      const result = await fetch(resolvedSrc, { method: "HEAD", priority: "low" } as RequestInit);
      if (!result.ok) break;
      prepared.add(src);
    }
  } catch {
  } finally {
    warming = false;
  }
}

export function prepareChapter(): void {
  clearTimeout(warmTimer);
  warmQueue = [];
  if (typeof document === "undefined") return;
  const appEl = document.querySelector<HTMLElement>("#app");
  if (!appEl) return;
  const storyDo = appEl.querySelector<HTMLElement>("[data-do^='story:']")?.dataset.do;
  const ids = storyDo
    ? storyClips(+storyDo.split(":")[1])
    : uiState.listening
      ? uiState.listening.ids
      : uiState.route === "lesson"
        ? sceneIds(+uiState.arg)
        : uiState.route === "flash" &&
            uiState.arg === "lesson" &&
            appEl.querySelector(".word-card") &&
            episodes(+uiState.part).length
          ? storyClips(6 * +uiState.part + nextGroup(+uiState.part))
          : null;
  if (ids) {
    warmTimer = setTimeout(() => void warmClips(ids.slice(uiState.listening?.index || 0)), 350);
  }
}

export function setLoopSingleClip(enabled: boolean): void {
  audioState.loopSingleClip = Boolean(enabled);
}

export function toggleLoopSingleClip(): boolean {
  audioState.loopSingleClip = !audioState.loopSingleClip;
  return audioState.loopSingleClip;
}

export function resetLoopSingleClip(): void {
  audioState.loopSingleClip = false;
}

export function setPlaybackRate(rate: number, persist = false): void {
  const next =
    Number.isFinite(rate) && rate > 0
      ? Math.max(0.5, Math.min(2, Math.round(rate * 100) / 100))
      : voices.speed;
  audio.defaultPlaybackRate = next;
  audio.playbackRate = next;
  sh.dispatchNativePlaybackRate(next);
  if (!voiceDialogState.open) {
    audioState.preferredRate = next;
  }
  if (persist) {
    setVoices({ ...voices, speed: next });
    audioState.preferredRate = next;
    persistAudioPref("hiyori-voices", JSON.stringify(voices));
  }
  if (audioState.activeAudio || audioState.activeClip) {
    audioState.activeRate = next;
    updatePlayback();
  }
}

export function stopSound(keepNative = false): void {
  if (!keepNative) platformAdapter.stopAudio();
  sh.clearGapCountdown();
  sh.shadowingState.phase = "idle";
  clearTimeout(loadingAudio);
  audio.onloadedmetadata = audio.onplaying = audio.onended = audio.onerror = null;
  playToken++;
  audio.pause();
  audioState.activeAudio = audioState.activeClip = audioState.activePreview = "";
  sh.syncMediaSessionPlaybackState("none");
  updatePlayback();
}

export function playCurrent(force = false): void {
  if (typeof document === "undefined") return;
  const key = document.querySelector("#app")?.querySelector<HTMLElement>("[data-speak]")?.dataset.speak || "";
  const changed = key !== lastSpeak;
  lastSpeak = key;
  if (!audioState.autoRead || document.hidden || !key || (!changed && !force)) return;
  const hasBeenActive =
    typeof navigator !== "undefined" && Boolean(navigator.userActivation?.hasBeenActive);
  if (audioState.blocked && !force && !hasBeenActive) return;
  toggleAudio(key.split(","), voices.speed, "", true);
}

export function toggleAudio(
  ids: readonly string[],
  rate: number = voices.speed,
  preview = "",
  automatic = false,
  gap = 0,
): void {
  const effectiveRate =
    !preview &&
    rate === voices.speed &&
    ids.length > 0 &&
    isClipInShadowingScope(ids[0])
      ? audioState.preferredRate
      : rate;
  const key = ids.join(",");
  const replay = ids.length === 1 && /^[wkx]/.test(key);
  if (
    !replay &&
    audioState.activeAudio === key &&
    audioState.activeRate === effectiveRate &&
    audioState.activePreview === preview
  ) {
    stopSound();
    return;
  }
  stopSound();
  const token = playToken;
  const prefs = preview ? draftVoices() : voices;
  audioState.activePreview = preview;
  audioState.activeRate = effectiveRate;
  audioState.activeAudio = key;
  rate = effectiveRate;
  let index = 0;

  async function next(): Promise<void> {
    if (token !== playToken) return;
    clearTimeout(loadingAudio);
    sh.clearGapCountdown();
    audio.onloadedmetadata = null;
    if (index >= ids.length) return stopSound();
    const id = ids[index++];
    audioState.activeClip = id;
    sh.shadowingState.phase = "playing";
    updatePlayback();
    const speaker =
      id === "demo"
        ? Number(preview.slice(6))
        : voiceFor(id, preview.startsWith("cast-") ? voiceDefaults : prefs);

    function fail(e?: unknown): void {
      if (token !== playToken || audioState.activeClip !== id) return;
      stopSound();
      const errName = e && typeof e === "object" && "name" in e ? String((e as { name?: unknown }).name) : "";
      if (automatic && errName === "NotAllowedError") return blockedAudio();
      if (isPreviewClip(id)) return void (!automatic && toast("该预览课程暂未内置配音"));
      if (id.startsWith("x")) return void (!automatic && toast("词典扩展词暂未内置配音"));
      toast(
        typeof location !== "undefined" && location.protocol === "file:"
          ? "请从本地网站打开扩展词库音频"
          : "播放失败，请重新点击试听",
      );
    }

    audio.onended = () => {
      if (token !== playToken) return;
      clearTimeout(loadingAudio);
      const inScope = isClipInShadowingScope(id);
      const shouldLoopCurrent = !preview && inScope && audioState.loopSingleClip;
      if (!shouldLoopCurrent && index >= ids.length) return stopSound();
      const proceed = () => {
        if (token !== playToken) return;
        if (shouldLoopCurrent && index > 0) index--;
        void next();
      };
      const adaptiveGapMs =
        !preview && inScope && sh.shadowingState.enabled
          ? sh.computeShadowingGapMs(audio.duration, audioState.activeRate || rate, sh.shadowingState.gapMultiplier)
          : 0;
      const waitMs = adaptiveGapMs || (gap > 0 ? Math.round(gap * 1000) : 0);
      if (waitMs > 0) sh.startGapCountdown(waitMs, token, proceed);
      else proceed();
    };
    audio.onerror = fail;
    loadingAudio = setTimeout(() => {
      if (token === playToken && audioState.activeClip === id && !isPreviewClip(id)) {
        toast("正在准备发音…");
      }
    }, 1100);
    audio.onplaying = () => {
      if (token !== playToken || audioState.activeClip !== id) return;
      sh.shadowingState.phase = "playing";
      if (!preview) {
        studyInteraction();
        sh.syncMediaSessionMetadata(id, speaker);
      }
      clearTimeout(loadingAudio);
      const targetRate = audioState.activeRate || rate;
      if (audio.playbackRate !== targetRate) {
        audio.defaultPlaybackRate = targetRate;
        audio.playbackRate = targetRate;
      }
      if (audioState.blocked) {
        audioState.blocked = false;
        syncAutoReadButtons(audioState.autoRead ? "自动朗读" : "自动朗读关");
      }
    };
    if (isPreviewClip(id)) {
      stopSound();
      if (!automatic) toast("该预览课程暂未内置配音");
      return;
    }
    let src = platformAdapter.source(voiceSource(id, speaker));
    if (src instanceof Promise) {
      try { src = await src; } catch (error) { return fail(error); }
      if (token !== playToken) return;
    }
    if (!src) {
      stopSound();
      if (!automatic) {
        toast(
          id.startsWith("x")
            ? "词典扩展词暂未内置配音"
            : isPreviewClip(id) ? "该预览课程暂未内置配音" : "请先下载当前声线的课程音频",
        );
      }
      return;
    }
    const targetRate = audioState.activeRate || rate;
    audio.defaultPlaybackRate = targetRate;
    audio.playbackRate = targetRate;
    const position = resumeClip?.id === id && resumeClip.actor === speaker ? resumeClip.at : 0;
    if (!preview) setResumeClip(null);
    const applySeek = () => {
      if (token !== playToken || audioState.activeClip !== id) return;
      const limit = Number.isFinite(audio.duration) ? Math.max(0, audio.duration - 0.05) : position;
      if (position > 0) audio.currentTime = Math.min(position, limit);
      const liveRate = audioState.activeRate || rate;
      audio.defaultPlaybackRate = liveRate;
      audio.playbackRate = liveRate;
    };
    if (currentLoadedSrc === src && audio.readyState >= 1) {
      audio.currentTime = position > 0 ? position : 0;
      applySeek();
    } else {
      currentLoadedSrc = src;
      audio.onloadedmetadata = () => {
        audio.onloadedmetadata = null;
        applySeek();
      };
      audio.src = src;
      if (audio.readyState >= 1) {
        audio.onloadedmetadata = null;
        applySeek();
      }
    }
    audio.play().catch(fail);
    if (!preview && /^[pls]/.test(id)) {
      clearTimeout(warmTimer);
      let track: readonly string[] = ids;
      if (uiState.listening) track = uiState.listening.ids;
      else if (ids.length === 1) {
        const sm = /^((?:n\d+-)?)s(\d+)-/.exec(id);
        if (sm) {
          const p = Object.values(coursePacks() || {}).find((pk: any) => (pk?.prefix || "") === sm[1]);
          const st = p?.stories?.[+sm[2]];
          if (st?.lines?.length) track = st.lines.map((_: unknown, j: number) => `${sm[1]}s${sm[2]}-${j}`);
        }
      }
      const pos = track?.indexOf(id) ?? -1;
      if (pos >= 0 && track.length > 1) void warmClips(track.slice(pos + 1));
    }
  }
  void next();
}

// Voice audition & settings dialog (declarative state consumed by VoiceDialog.vue)
export const voiceDialogState: VoiceDialogState = reactive<VoiceDialogState>({
  open: false,
  draft: { ...voices },
  draftAutoRead: audioState.autoRead,
  draftKeyboard: readKeyboardPrefs(),
  previousVolume: voices.volume || 100,
});

export function draftVoices(): VoicePreferences {
  const { volume, reader, a, b, speed } = voiceDialogState.draft;
  return { volume, reader, a, b, speed };
}

export function showVoices(): void {
  if (voiceDialogState.open) return;
  stopSound();
  Object.assign(voiceDialogState.draft, voices);
  voiceDialogState.draftAutoRead = audioState.autoRead;
  Object.assign(voiceDialogState.draftKeyboard, readKeyboardPrefs());
  voiceDialogState.previousVolume = voices.volume || 100;
  audio.volume = voiceDialogState.draft.volume / 100;
  voiceDialogState.open = true;
}

export function resetDraftVoices(): void {
  stopSound();
  Object.assign(voiceDialogState.draft, voiceDefaults);
  voiceDialogState.draftAutoRead = true;
  Object.assign(voiceDialogState.draftKeyboard, DEFAULT_KEYBOARD_PREFS);
  voiceDialogState.previousVolume = voiceDefaults.volume;
  audio.volume = voiceDefaults.volume / 100;
}

export function toggleAutoReadDraft(): void {
  voiceDialogState.draftAutoRead = !voiceDialogState.draftAutoRead;
}

export function toggleKeyboardSoundDraft(): void {
  voiceDialogState.draftKeyboard.sound = !voiceDialogState.draftKeyboard.sound;
  if (voiceDialogState.draftKeyboard.sound && voiceDialogState.draftKeyboard.soundVolume > 0) {
    playIosKeyClick("key", voiceDialogState.draftKeyboard.soundVolume, voiceDialogState.draftKeyboard.soundStyle);
  }
}

export function setKeyboardSoundStyleDraft(style: KeySoundStyle): void {
  voiceDialogState.draftKeyboard.soundStyle = style;
  if (voiceDialogState.draftKeyboard.sound && voiceDialogState.draftKeyboard.soundVolume > 0) {
    const vol = voiceDialogState.draftKeyboard.soundVolume;
    playIosKeyClick("key", vol, style);
    setTimeout(() => playIosKeyClick("key", vol, style), 120);
  }
}

export function setKeyboardSoundVolumeDraft(value: number | string): void {
  voiceDialogState.draftKeyboard.soundVolume = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
}

export function previewKeyboardSoundDraft(): void {
  if (voiceDialogState.draftKeyboard.sound && voiceDialogState.draftKeyboard.soundVolume > 0) {
    playIosKeyClick("key", voiceDialogState.draftKeyboard.soundVolume, voiceDialogState.draftKeyboard.soundStyle);
  }
}

export function setKeyboardHapticDraft(level: HapticLevel): void {
  voiceDialogState.draftKeyboard.haptic = level;
  if (level !== "off") triggerKeyHaptic(level);
}

export function previewCastClip(clipId: string, key: string): void {
  audio.volume = voiceDialogState.draft.volume / 100;
  toggleAudio([clipId], voiceDialogState.draft.speed, "cast-" + key);
}

export function setDraftVolume(value: number | string): void {
  const next = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
  voiceDialogState.draft.volume = next;
  if (next) voiceDialogState.previousVolume = next;
  audio.volume = next / 100;
}

export function toggleMuteDraft(): void {
  setDraftVolume(voiceDialogState.draft.volume ? 0 : voiceDialogState.previousVolume || 100);
}

function dismissVoiceHash(): void {
  if (typeof location !== "undefined" && typeof history !== "undefined" && location.hash === "#voices") {
    history.replaceState(history.state, "", "#home");
  }
}

export function saveVoices(): void {
  const next = { ...draftVoices(), reader: voiceDefaults.reader, a: voiceDefaults.a, b: voiceDefaults.b };
  setVoices(next);
  audioState.preferredRate = next.speed;
  audioState.autoRead = voiceDialogState.draftAutoRead;
  saveKeyboardPrefs(voiceDialogState.draftKeyboard);
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem("hiyori-voices", JSON.stringify(voices));
      localStorage.setItem("hiyori-auto", audioState.autoRead ? "on" : "off");
    } catch {}
  }
  voiceDialogState.open = false;
  if (audioState.activePreview) stopSound();
  dismissVoiceHash();
  audio.volume = voices.volume / 100;
  requestRender(false);
  toast("播放设置已保存");
}

export function closeVoiceDialog(): void {
  voiceDialogState.open = false;
  if (audioState.activePreview) stopSound();
  dismissVoiceHash();
  audio.volume = voices.volume / 100;
}

let storageSyncBound = false;
export function bindVoiceStorageSync(): void {
  sh.bindShadowGapStorageSync();
  if (storageSyncBound || typeof window === "undefined") return;
  storageSyncBound = true;
  window.addEventListener("storage", (event: StorageEvent) => {
    if (event.key !== "hiyori-voices" || voiceDialogState.open) return;
    setVoices(preferences());
    audioState.preferredRate = voices.speed;
    audio.volume = voices.volume / 100;
    prepareChapter();
  });
  window.addEventListener("hashchange", () => resetLoopSingleClip());
}

export const useAudioStore = defineStore("audio", () => ({
  cast: markRaw(cast),
  voiceDefaults: markRaw(voiceDefaults),
  speeds: markRaw(sh.speeds),
  shadowingMultipliers: markRaw(sh.SHADOWING_MULTIPLIERS),
  audio: markRaw(audio),
  voices: voicesRef,
  audioState,
  shadowingState: sh.shadowingState,
  voiceDialogState,
  preferences, setVoices, resetLastSpeak, clearAudioCaches,
  sceneIds, previewClips, speakerRole, packRecording, voiceFor, voiceSource,
  isPreviewClip, hasStageAudio, hasAudioForClip, autoButton, blockedAudio, updatePlayback,
  setPlaybackRate, setLoopSingleClip, toggleLoopSingleClip, resetLoopSingleClip,
  computeShadowingGapMs: sh.computeShadowingGapMs,
  setShadowingEnabled,
  setShadowingMultiplier: sh.setShadowingMultiplier,
  setShadowingGap: sh.setShadowingGap,
  normalizeShadowGap: sh.normalizeShadowGap,
  readSavedShadowGap: sh.readSavedShadowGap,
  bindShadowGapStorageSync: sh.bindShadowGapStorageSync,
  registerShadowingScope,
  isClipInShadowingScope,
  pauseShadowingGap: sh.pauseShadowingGap,
  resumeShadowingGap: sh.resumeShadowingGap,
  toggleShadowingPause: sh.toggleShadowingPause,
  skipShadowingGap: sh.skipShadowingGap,
  setMediaSessionHandlers: sh.setMediaSessionHandlers,
  stopSound, playCurrent, warmClips, prepareChapter, toggleAudio,
  draftVoices, showVoices, resetDraftVoices, setDraftVolume, toggleMuteDraft,
  saveVoices, closeVoiceDialog, bindVoiceStorageSync,
}));

export function getAudioStore() {
  return useAudioStore(ensurePinia());
}
