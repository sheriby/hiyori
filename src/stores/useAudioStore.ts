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

export type VoiceRole = "reader" | "a" | "b";
export type SpeakerRole = "a" | "b";
export type PackRecordingEntry = readonly [
  clipId: string,
  role: VoiceRole | number,
];

export interface AudioState {
  activeAudio: string;
  activeRate: number;
  activeClip: string;
  activePreview: string;
  autoRead: boolean;
  blocked: boolean;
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
  typeof VOICE_STYLES !== "undefined" && Array.isArray(VOICE_STYLES)
    ? VOICE_STYLES
    : [];

export const voiceDefaults: VoicePreferences =
  typeof HIYORI_META !== "undefined" && HIYORI_META?.voiceDefaults
    ? { ...(HIYORI_META.voiceDefaults as VoicePreferences) }
    : { reader: 2, a: 8, b: 10, speed: 1, volume: 100 };

export const speeds: readonly number[] = [0.85, 0.9, 1, 1.1, 1.2];

export function preferences(): VoicePreferences {
  const prefs: VoicePreferences = { ...voiceDefaults };
  const saved = readJSON<Partial<VoicePreferences>>("hiyori-voices");
  for (const role of VOICE_ROLES) {
    const candidate = saved?.[role];
    if (
      typeof candidate === "number" &&
      cast.some((actor) => actor.id === candidate)
    ) {
      prefs[role] = candidate;
    }
  }
  if (typeof saved?.speed === "number" && speeds.includes(saved.speed)) {
    prefs.speed = saved.speed;
  }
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
  const stub = {
    src: "",
    volume: 1,
    currentTime: 0,
    duration: NaN,
    readyState: 0,
    defaultPlaybackRate: 1,
    playbackRate: 1,
    preservesPitch: true,
    onloadedmetadata: null,
    onplaying: null,
    onended: null,
    onerror: null,
    pause() {},
    play() {
      return Promise.resolve();
    },
  };
  return stub as unknown as HTMLAudioElement;
}

export const audio: HTMLAudioElement = createAudioElement();
audio.volume = voices.volume / 100;

export const audioState: AudioState = reactive<AudioState>({
  activeAudio: "",
  activeRate: 1,
  activeClip: "",
  activePreview: "",
  autoRead: stored("hiyori-auto") !== "off",
  blocked: false,
});

let playToken = 0;
let lastSpeak = "";
let loadingAudio: ReturnType<typeof setTimeout> | undefined;
let gapTimer: ReturnType<typeof setTimeout> | undefined;
let warmTimer: ReturnType<typeof setTimeout> | undefined;
let warmQueue: string[] = [];
let warming = false;
const prepared = new Set<string>();

export function resetLastSpeak(): void {
  lastSpeak = "";
}

export function clearAudioCaches(): void {
  clearTimeout(warmTimer);
  warmQueue = [];
  prepared.clear();
}

export const sceneIds = (i: number): string[] =>
  (LESSONS[i][3] as unknown[]).map((_, j) => "l" + i + "-" + j);

export const previewClips = (i: number): string[] =>
  episodes(i).length ? storyClips(i * 6) : sceneIds(i);

export function speakerRole(lesson: number, line: number): SpeakerRole {
  if (owners.l[lesson] === 0 && line === 2 && [3, 6, 8, 17].includes(lesson)) {
    return "b";
  }
  return line % 2 === 0 ? "a" : "b";
}

export function packRecording(clip: string): PackRecordingEntry | undefined {
  const match = /^([pl])(\d+)-(\d+)$/.exec(clip);
  if (match) {
    const [, type, k, j] = match;
    const kNum = Number(k);
    if (
      type === "p" &&
      (typeof MAIN_SCENES !== "undefined" ? MAIN_SCENES : undefined)?.[kNum]
    ) {
      clip = "s" + (Math.floor(kNum / 4) * 6 + (kNum % 4)) + "-" + j;
    }
    if (type === "l") {
      const lp = packForLesson(kNum);
      if (lp) {
        clip = (lp.prefix || "") + "s" + packLocalLesson(kNum) * 6 + "-" + j;
      }
    }
  }
  for (const p of Object.values(coursePacks())) {
    if (p?.audio?.[clip]) return p.audio[clip] as PackRecordingEntry;
  }
  return typeof N5_AUDIO !== "undefined"
    ? (N5_AUDIO[clip] as PackRecordingEntry | undefined)
    : undefined;
}

export function voiceFor(
  clip: string,
  prefs: VoicePreferences = voices,
): number {
  const recording = packRecording(clip);
  if (recording) {
    const roleOrActor = recording[1];
    if (
      roleOrActor === "reader" ||
      roleOrActor === "a" ||
      roleOrActor === "b"
    ) {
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
  const mainLen =
    typeof MAIN_SCENES !== "undefined" && MAIN_SCENES ? MAIN_SCENES.length : 0;
  clip = recording
    ? recording[0]
    : clip.replace(/^p(\d+)-/, (_, k: string) => "p" + (+k - mainLen + 72) + "-");
  clip = clip.replace(/^([glw])(\d+)/, (match, k: string, i: string) => {
    const idx = Number(i);
    if (k === "w" && extraVoices.has(idx)) return "w" + extraVoices.get(idx);
    const owner = owners[k]?.[idx];
    const off = owner != null ? offsets[owner] : undefined;
    if (!off || off[k] == null || off.voice == null) return match;
    return k + (idx - off[k] + off.voice);
  });
  return (
    "assets/voices/" +
    actor +
    "/" +
    clip +
    ".mp3" +
    (/^[sgpld]/.test(clip) ? "?intonation=1" : "")
  );
}

export function hasStageAudio(stage: number): boolean {
  return !isPreviewStage(stage);
}

export function hasAudioForClip(clip: string): boolean {
  if (!clip) return false;
  if (clip.startsWith("x")) return false;
  if (clip === "demo" || clip.startsWith("k")) return true;
  return !isPreviewClip(clip);
}

// Detect whether a clip belongs to a preview stage without bundled Style-Bert-VITS2 audio
export function isPreviewClip(clip: string): boolean {
  if (!clip) return false;
  if (clip === "demo" || clip.startsWith("k") || clip.startsWith("x")) {
    return false;
  }
  if (/^n([234])-/.test(clip)) {
    return isPreviewStage("N" + clip[1]);
  }
  const m = /^([glw])(\d+)/.exec(clip);
  if (m) {
    const s = owners[m[1]]?.[+m[2]];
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
  return (
    '<button class="btn autoread" title="自动朗读" data-do="auto-read" aria-pressed="' +
    audioState.autoRead +
    '">' +
    icon("speaker") +
    (audioState.blocked && audioState.autoRead
      ? "开启声音"
      : audioState.autoRead
        ? "自动朗读"
        : "自动朗读关") +
    "</button>"
  );
}

export function blockedAudio(): void {
  audioState.blocked = true;
  if (typeof document !== "undefined") {
    document
      .querySelector("#app")
      ?.querySelectorAll<HTMLElement>(".autoread")
      .forEach((b) => {
        if (!b.dataset.vueManaged) b.innerHTML = icon("speaker") + " 开启声音";
      });
  }
  toast("浏览器需要一次点击才能开启声音");
}

function syncListening(): void {
  if (!uiState.listening) return;
  const { ids } = uiState.listening;
  const playing = audioState.activePreview
    ? -1
    : ids.indexOf(audioState.activeClip);
  if (playing >= 0) {
    selectListeningSentence(playing, prepareChapter);
  }
}

export function updatePlayback(): void {
  if (typeof document !== "undefined") {
    const appEl = document.querySelector<HTMLElement>("#app");
    document.querySelectorAll<HTMLElement>("[data-do]").forEach((button) => {
      if (button.dataset.vueManaged) return;
      const doAttr = button.dataset.do || "";
      const [action, id] = doAttr.split(":");
      let playing = false;
      if (action === "audition" || action === "preview") {
        // Managed declaratively by VoiceDialog.vue via audioState.activePreview
        return;
      } else if (action === "passage" || action === "passage-slow") {
        playing =
          audioState.activeAudio === passageClips(+id).join(",") &&
          audioState.activeRate ===
            (action === "passage" ? voices.speed : 0.75);
      } else if (action === "story" || action === "story-slow") {
        playing =
          audioState.activeAudio === storyClips(+id).join(",") &&
          audioState.activeRate === (action === "story" ? voices.speed : 0.75);
      } else if (action === "scene-audio") {
        playing =
          !audioState.activePreview &&
          audioState.activeAudio === previewClips(uiState.scene).join(",");
      } else if (action === "dialog" || action === "slow") {
        playing =
          !audioState.activePreview &&
          audioState.activeAudio === sceneIds(+id).join(",") &&
          audioState.activeRate === (action === "slow" ? 0.75 : voices.speed);
      } else if (action === "audio" || action === "kana") {
        playing =
          !audioState.activePreview &&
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
          button.innerHTML = playing
            ? icon("stop") + "停止连播"
            : icon("play") + "连播";
          return;
        }
        button.dataset.idle ||= button.innerHTML;
        button.innerHTML = playing
          ? action.startsWith("story")
            ? "■ 停止"
            : "■ 停止播放"
          : button.dataset.idle;
      }
    });
    document.querySelectorAll<HTMLElement>(".dialogline").forEach((line) => {
      line.classList.toggle(
        "current",
        !audioState.activePreview &&
          Boolean(audioState.activeClip) &&
          Boolean(
            line.querySelector(
              '[data-do="audio:' + audioState.activeClip + '"]',
            ),
          ),
      );
    });
    if (appEl) {
      const box = appEl.querySelector<HTMLElement>(".scene-lines");
      const active = box?.querySelector<HTMLElement>(".current") ?? null;
      for (const entry of appEl.querySelectorAll<HTMLElement>(
        ".gloss-list [data-line]",
      )) {
        const lineIdx = Number(entry.dataset.line);
        entry.classList.toggle(
          "linked",
          Boolean(active) && box?.children[lineIdx] === active,
        );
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
    while (
      warmQueue.length &&
      !(typeof document !== "undefined" && document.hidden)
    ) {
      const src = warmQueue.shift();
      if (!src || prepared.has(src)) continue;
      const resolvedSrc = await platformAdapter.source(src);
      if (!resolvedSrc) continue;
      const result = await fetch(resolvedSrc, {
        method: "HEAD",
        priority: "low",
      } as RequestInit);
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
  const story = appEl.querySelector<HTMLElement>("[data-do^='story:']");
  const storyDo = story?.dataset.do;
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
    warmTimer = setTimeout(
      () => void warmClips(ids.slice(uiState.listening?.index || 0)),
      350,
    );
  }
}

let currentLoadedSrc = "";

export function setPlaybackRate(rate: number): void {
  const next = Number.isFinite(rate) && rate > 0 ? rate : voices.speed;
  audio.defaultPlaybackRate = next;
  audio.playbackRate = next;
  if (audioState.activeAudio || audioState.activeClip) {
    audioState.activeRate = next;
    updatePlayback();
  }
}

export function stopSound(keepNative = false): void {
  if (!keepNative) platformAdapter.stopAudio();
  clearTimeout(gapTimer);
  clearTimeout(loadingAudio);
  audio.onloadedmetadata = null;
  audio.onplaying = null;
  playToken++;
  audio.onended = audio.onerror = null;
  audio.pause();
  audioState.activeAudio = "";
  audioState.activeClip = "";
  audioState.activePreview = "";
  updatePlayback();
}

export function playCurrent(force = false): void {
  if (typeof document === "undefined") return;
  const speakEl = document
    .querySelector("#app")
    ?.querySelector<HTMLElement>("[data-speak]");
  const key = speakEl?.dataset.speak || "";
  const changed = key !== lastSpeak;
  lastSpeak = key;
  if (!audioState.autoRead || document.hidden || !key || (!changed && !force)) {
    return;
  }
  const hasBeenActive =
    typeof navigator !== "undefined" &&
    Boolean(navigator.userActivation?.hasBeenActive);
  if (audioState.blocked && !force && !hasBeenActive) {
    return;
  }
  toggleAudio(key.split(","), voices.speed, "", true);
}

export function toggleAudio(
  ids: readonly string[],
  rate: number = voices.speed,
  preview = "",
  automatic = false,
  gap = 0,
): void {
  const key = ids.join(",");
  const replay = ids.length === 1 && /^[wkx]/.test(key);
  if (
    !replay &&
    audioState.activeAudio === key &&
    audioState.activeRate === rate &&
    audioState.activePreview === preview
  ) {
    stopSound();
    return;
  }
  stopSound();
  const token = playToken;
  const prefs = preview ? draftVoices() : voices;
  audioState.activePreview = preview;
  audioState.activeRate = rate;
  audioState.activeAudio = key;
  let index = 0;

  async function next(): Promise<void> {
    if (token !== playToken) return;
    clearTimeout(loadingAudio);
    clearTimeout(gapTimer);
    audio.onloadedmetadata = null;
    if (index >= ids.length) {
      stopSound();
      return;
    }
    const id = ids[index++];
    audioState.activeClip = id;
    updatePlayback();
    const speaker =
      id === "demo"
        ? Number(preview.slice(6))
        : voiceFor(id, preview.startsWith("cast-") ? voiceDefaults : prefs);

    function fail(e?: unknown): void {
      if (token !== playToken || audioState.activeClip !== id) return;
      stopSound();
      const errName =
        e && typeof e === "object" && "name" in e
          ? String((e as { name?: unknown }).name)
          : "";
      if (automatic && errName === "NotAllowedError") {
        blockedAudio();
        return;
      }
      if (isPreviewClip(id)) {
        if (!automatic) toast("该预览课程暂未内置配音");
        return;
      }
      if (id.startsWith("x")) {
        if (!automatic) toast("词典扩展词暂未内置配音");
        return;
      }
      toast(
        typeof location !== "undefined" && location.protocol === "file:"
          ? "请从本地网站打开扩展词库音频"
          : "播放失败，请重新点击试听",
      );
    }

    audio.onended = () => {
      if (token !== playToken) return;
      clearTimeout(loadingAudio);
      if (gap && index < ids.length) {
        gapTimer = setTimeout(() => void next(), gap * 1000);
      } else {
        void next();
      }
    };
    audio.onerror = fail;
    loadingAudio = setTimeout(() => {
      if (
        token === playToken &&
        audioState.activeClip === id &&
        !isPreviewClip(id)
      ) {
        toast("正在准备发音…");
      }
    }, 1100);
    audio.onplaying = () => {
      if (token !== playToken || audioState.activeClip !== id) return;
      if (!preview) studyInteraction();
      clearTimeout(loadingAudio);
      const targetRate = audioState.activeRate || rate;
      if (audio.playbackRate !== targetRate) {
        audio.defaultPlaybackRate = targetRate;
        audio.playbackRate = targetRate;
      }
      if (audioState.blocked) {
        audioState.blocked = false;
        if (typeof document !== "undefined") {
          document
            .querySelector("#app")
            ?.querySelectorAll<HTMLElement>(".autoread")
            .forEach((b) => {
              if (!b.dataset.vueManaged) {
                b.innerHTML =
                  icon("speaker") +
                  (audioState.autoRead ? "自动朗读" : "自动朗读关");
              }
            });
        }
      }
    };
    if (isPreviewClip(id)) {
      stopSound();
      if (!automatic) toast("该预览课程暂未内置配音");
      return;
    }
    const url = voiceSource(id, speaker);
    let src = platformAdapter.source(url);
    if (src instanceof Promise) {
      try {
        src = await src;
      } catch (error) {
        return fail(error);
      }
      if (token !== playToken) return;
    }
    if (!src) {
      stopSound();
      if (!automatic) {
        toast(
          id.startsWith("x")
            ? "词典扩展词暂未内置配音"
            : isPreviewClip(id)
              ? "该预览课程暂未内置配音"
              : "请先下载当前声线的课程音频",
        );
      }
      return;
    }
    const targetRate = audioState.activeRate || rate;
    audio.defaultPlaybackRate = targetRate;
    audio.playbackRate = targetRate;
    const position =
      resumeClip?.id === id && resumeClip.actor === speaker ? resumeClip.at : 0;
    if (!preview) setResumeClip(null);
    const applySeek = () => {
      if (token !== playToken || audioState.activeClip !== id) return;
      const limit = Number.isFinite(audio.duration)
        ? Math.max(0, audio.duration - 0.05)
        : position;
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
          const p = Object.values(coursePacks()).find(
            (pk: any) => (pk?.prefix || "") === sm[1],
          );
          const st = p?.stories?.[+sm[2]];
          if (st) {
            track = st.lines.map(
              (_: unknown, j: number) => sm[1] + "s" + sm[2] + "-" + j,
            );
          }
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
  return {
    volume: voiceDialogState.draft.volume,
    reader: voiceDialogState.draft.reader,
    a: voiceDialogState.draft.a,
    b: voiceDialogState.draft.b,
    speed: voiceDialogState.draft.speed,
  };
}

export function showVoices(): void {
  if (voiceDialogState.open) return;
  stopSound();
  voiceDialogState.draft.reader = voices.reader;
  voiceDialogState.draft.a = voices.a;
  voiceDialogState.draft.b = voices.b;
  voiceDialogState.draft.speed = voices.speed;
  voiceDialogState.draft.volume = voices.volume;
  voiceDialogState.draftAutoRead = audioState.autoRead;
  const kb = readKeyboardPrefs();
  voiceDialogState.draftKeyboard.sound = kb.sound;
  voiceDialogState.draftKeyboard.soundStyle = kb.soundStyle;
  voiceDialogState.draftKeyboard.soundVolume = kb.soundVolume;
  voiceDialogState.draftKeyboard.haptic = kb.haptic;
  voiceDialogState.previousVolume = voices.volume || 100;
  audio.volume = voiceDialogState.draft.volume / 100;
  voiceDialogState.open = true;
}

export function resetDraftVoices(): void {
  stopSound();
  voiceDialogState.draft.reader = voiceDefaults.reader;
  voiceDialogState.draft.a = voiceDefaults.a;
  voiceDialogState.draft.b = voiceDefaults.b;
  voiceDialogState.draft.speed = voiceDefaults.speed;
  voiceDialogState.draft.volume = voiceDefaults.volume;
  voiceDialogState.draftAutoRead = true;
  voiceDialogState.draftKeyboard.sound = DEFAULT_KEYBOARD_PREFS.sound;
  voiceDialogState.draftKeyboard.soundStyle = DEFAULT_KEYBOARD_PREFS.soundStyle;
  voiceDialogState.draftKeyboard.soundVolume = DEFAULT_KEYBOARD_PREFS.soundVolume;
  voiceDialogState.draftKeyboard.haptic = DEFAULT_KEYBOARD_PREFS.haptic;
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
  const next = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
  voiceDialogState.draftKeyboard.soundVolume = next;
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
  setDraftVolume(
    voiceDialogState.draft.volume ? 0 : voiceDialogState.previousVolume || 100,
  );
}

export function saveVoices(): void {
  const next = draftVoices();
  next.reader = voiceDefaults.reader;
  next.a = voiceDefaults.a;
  next.b = voiceDefaults.b;
  setVoices(next);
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
  if (
    typeof location !== "undefined" &&
    typeof history !== "undefined" &&
    location.hash === "#voices"
  ) {
    history.replaceState(history.state, "", "#home");
  }
  audio.volume = voices.volume / 100;
  requestRender(false);
  toast("播放设置已保存");
}

export function closeVoiceDialog(): void {
  voiceDialogState.open = false;
  if (audioState.activePreview) stopSound();
  if (
    typeof location !== "undefined" &&
    typeof history !== "undefined" &&
    location.hash === "#voices"
  ) {
    history.replaceState(history.state, "", "#home");
  }
  audio.volume = voices.volume / 100;
}

let storageSyncBound = false;
export function bindVoiceStorageSync(): void {
  if (storageSyncBound || typeof window === "undefined") return;
  storageSyncBound = true;
  window.addEventListener("storage", (event: StorageEvent) => {
    if (event.key !== "hiyori-voices" || voiceDialogState.open) return;
    setVoices(preferences());
    audio.volume = voices.volume / 100;
    prepareChapter();
  });
}

export const useAudioStore = defineStore("audio", () => ({
  cast: markRaw(cast),
  voiceDefaults: markRaw(voiceDefaults),
  speeds: markRaw(speeds),
  audio: markRaw(audio),
  voices: voicesRef,
  audioState,
  voiceDialogState,
  preferences,
  setVoices,
  resetLastSpeak,
  clearAudioCaches,
  sceneIds,
  previewClips,
  speakerRole,
  packRecording,
  voiceFor,
  voiceSource,
  isPreviewClip,
  hasStageAudio,
  hasAudioForClip,
  autoButton,
  blockedAudio,
  updatePlayback,
  setPlaybackRate,
  stopSound,
  playCurrent,
  warmClips,
  prepareChapter,
  toggleAudio,
  draftVoices,
  showVoices,
  resetDraftVoices,
  setDraftVolume,
  toggleMuteDraft,
  saveVoices,
  closeVoiceDialog,
  bindVoiceStorageSync,
}));

export function getAudioStore() {
  return useAudioStore(ensurePinia());
}
