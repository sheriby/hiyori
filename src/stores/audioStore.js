// Audio Playback, Voice Casting, Warming, and Preview-Stage Graceful Fallback Store.
import { reactive } from "vue";
import { icon } from "../utils/icons.js";
import { $, esc, wordLabel } from "../utils/text.js";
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
} from "./courseStore.js";
import {
  nextGroup,
  platform,
  readJSON,
  resumeClip,
  setResumeClip,
  stageRef,
  stored,
  studyInteraction,
  toast,
  uiState,
} from "./progressStore.js";


export const cast = VOICE_STYLES || [];
export const voiceDefaults =
  typeof HIYORI_META !== "undefined"
    ? { ...HIYORI_META.voiceDefaults }
    : { reader: 2, a: 8, b: 10, speed: 1, volume: 100 };
export const speeds = [0.85, 0.9, 1, 1.1, 1.2];

export function preferences() {
  const prefs = { ...voiceDefaults };
  const saved = readJSON("hiyori-voices");
  for (const role of ["reader", "a", "b"]) {
    if (cast.some((actor) => actor.id === saved?.[role]))
      prefs[role] = saved[role];
  }
  if (speeds.includes(saved?.speed)) prefs.speed = saved.speed;
  if (
    Number.isInteger(saved?.volume) &&
    saved.volume >= 0 &&
    saved.volume <= 100
  )
    prefs.volume = saved.volume;
  return prefs;
}

export let voices = preferences();
export function setVoices(next) {
  voices = next;
}

export const audio = new Audio();
audio.volume = voices.volume / 100;

export const audioState = reactive({
  activeAudio: "",
  activeRate: 1,
  activeClip: "",
  activePreview: "",
  autoRead: stored("hiyori-auto") !== "off",
  blocked: false,
});

let playToken = 0;
let lastSpeak = "";
let loadingAudio;
let gapTimer;
let warmTimer;
let warmQueue = [];
let warming = false;
const prepared = new Set();

export function resetLastSpeak() {
  lastSpeak = "";
}
export function clearAudioCaches() {
  clearTimeout(warmTimer);
  warmQueue = [];
  prepared.clear();
}

export const sceneIds = (i) => LESSONS[i][3].map((_, j) => "l" + i + "-" + j);
export const previewClips = (i) =>
  episodes(i).length ? storyClips(i * 6) : sceneIds(i);

export function speakerRole(lesson, line) {
  if (owners.l[lesson] === 0 && line === 2 && [3, 6, 8, 17].includes(lesson))
    return "b";
  return line % 2 === 0 ? "a" : "b";
}

export function packRecording(clip) {
  const match = /^([pl])(\d+)-(\d+)$/.exec(clip);
  if (match) {
    const [, type, k, j] = match;
    if (type === "p" && (typeof MAIN_SCENES !== "undefined" ? MAIN_SCENES : undefined)?.[k])
      clip = "s" + (Math.floor(k / 4) * 6 + (k % 4)) + "-" + j;
    if (type === "l") {
      const lp = packForLesson(+k);
      if (lp)
        clip = (lp.prefix || "") + "s" + packLocalLesson(+k) * 6 + "-" + j;
    }
  }
  for (const p of Object.values(coursePacks())) {
    if (p?.audio?.[clip]) return p.audio[clip];
  }
  return typeof N5_AUDIO !== "undefined" ? N5_AUDIO[clip] : undefined;
}

export function voiceFor(clip, prefs = voices) {
  const recording = packRecording(clip);
  if (recording) return prefs[recording[1]] ?? recording[1];
  if (clip.startsWith("p")) {
    const [k, j] = clip.slice(1).split("-").map(Number);
    return isDialogue(k) ? prefs[j % 2 ? "b" : "a"] : prefs.reader;
  }
  if (!clip.startsWith("l")) return prefs.reader;
  const [lesson, line] = clip.slice(1).split("-").map(Number);
  return prefs[speakerRole(lesson, line)];
}

export function voiceSource(clip, actor) {
  if (clip.startsWith("k")) actor = 0;
  const recording = packRecording(clip);
  const mainLen = MAIN_SCENES ? MAIN_SCENES.length : 0;
  clip = recording
    ? recording[0]
    : clip.replace(/^p(\d+)-/, (_, k) => "p" + (+k - mainLen + 72) + "-");
  clip = clip.replace(/^([glw])(\d+)/, (_, k, i) => {
    if (k === "w" && extraVoices.has(+i)) return "w" + extraVoices.get(+i);
    const off = offsets[owners[k][i]];
    return k + (Number(i) - off[k] + off.voice);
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

// Detect whether a clip belongs to a preview stage without bundled VOICEVOX audio
export function isPreviewClip(clip) {
  if (!clip) return false;
  if (clip === "demo" || clip.startsWith("k") || clip.startsWith("x"))
    return false;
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

export function autoButton() {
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

export function blockedAudio() {
  audioState.blocked = true;
  $("#app")
    ?.querySelectorAll(".autoread")
    .forEach((b) => (b.innerHTML = icon("speaker") + " 开启声音"));
  toast("浏览器需要一次点击才能开启声音");
}

let _followLine = () => {};
let _syncListening = () => {};
let _renderFn = () => {};

export function bindAudioHooks({ followLine, syncListening, render }) {
  if (followLine) _followLine = followLine;
  if (syncListening) _syncListening = syncListening;
  if (render) _renderFn = render;
}

export function updatePlayback() {
  const appEl = $("#app");
  document.querySelectorAll("[data-do]").forEach((button) => {
    const [action, id] = button.dataset.do.split(":");
    let playing = false;
    if (action === "audition") {
      playing = audioState.activePreview === "style-" + id;
      if (playing !== button.classList.contains("playing")) {
        const iconNode = button.querySelector("i");
        if (iconNode) iconNode.innerHTML = playing ? "■" : icon("play");
      }
    } else if (action === "preview") {
      playing = audioState.activePreview === id;
      button.innerHTML = playing
        ? "■ 停止试听"
        : icon("headphones") + "试听对话";
    } else if (action === "passage" || action === "passage-slow") {
      playing =
        audioState.activeAudio === passageClips(+id).join(",") &&
        audioState.activeRate === (action === "passage" ? voices.speed : 0.75);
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
      [
        "dialog",
        "slow",
        "passage",
        "passage-slow",
        "story",
        "story-slow",
      ].includes(action)
    ) {
      if (platform.mobile && action === "story") {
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
  document.querySelectorAll(".dialogline").forEach((line) => {
    line.classList.toggle(
      "current",
      !audioState.activePreview &&
        !!audioState.activeClip &&
        !!line.querySelector('[data-do="audio:' + audioState.activeClip + '"]'),
    );
  });
  if (appEl) {
    const box = appEl.querySelector(".scene-lines");
    const active = box?.querySelector(".current");
    for (const entry of appEl.querySelectorAll(".gloss-list [data-line]")) {
      entry.classList.toggle(
        "linked",
        !!active && box.children[+entry.dataset.line] === active,
      );
    }
    if (active) _followLine(box, active, audioState.activeAudio.includes(","));
  }
  _syncListening();
}

export async function warmClips(ids) {
  if (platform.mobile) return;
  if (location.protocol === "file:") return;
  if (ids.length && isPreviewClip(ids[0])) return;
  warmQueue = ids
    .map((id) => voiceSource(id, voiceFor(id)))
    .filter((src) => !prepared.has(src));
  if (warming) return;
  warming = true;
  try {
    while (warmQueue.length && !document.hidden) {
      const src = warmQueue.shift();
      if (prepared.has(src)) continue;
      const result = await fetch(src, { method: "HEAD", priority: "low" });
      if (!result.ok) break;
      prepared.add(src);
    }
  } catch {
  } finally {
    warming = false;
  }
}

export function prepareChapter() {
  clearTimeout(warmTimer);
  warmQueue = [];
  const appEl = $("#app");
  if (!appEl) return;
  const story = appEl.querySelector("[data-do^='story:']");
  const ids = story
    ? storyClips(+story.dataset.do.split(":")[1])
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
      () => warmClips(ids.slice(uiState.listening?.index || 0)),
      350,
    );
  }
}

export function stopSound() {
  if (typeof draftAudio !== "undefined") draftAudio.stop();
  clearTimeout(gapTimer);
  clearTimeout(loadingAudio);
  audio.onplaying = null;
  playToken++;
  audio.onended = audio.onerror = null;
  audio.pause();
  audioState.activeAudio = "";
  audioState.activeClip = "";
  audioState.activePreview = "";
  updatePlayback();
}

export function playCurrent(force = false) {
  const key = $("#app")?.querySelector("[data-speak]")?.dataset.speak || "";
  const changed = key !== lastSpeak;
  lastSpeak = key;
  if (!audioState.autoRead || document.hidden || !key || (!changed && !force))
    return;
  if (
    audioState.blocked &&
    !force &&
    !navigator.userActivation?.hasBeenActive
  )
    return;
  toggleAudio(key.split(","), voices.speed, "", true);
}

export function toggleAudio(
  ids,
  rate = voices.speed,
  preview = "",
  automatic = false,
  gap = 0,
) {
  const key = ids.join(",");
  platform.stop();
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

  async function next() {
    if (token !== playToken) return;
    if (index >= ids.length) {
      stopSound();
      return;
    }
    const id = ids[index++];
    audioState.activeClip = id;
    updatePlayback();
    const speaker =
      id === "demo" ? Number(preview.slice(6)) : voiceFor(id, prefs);

    function fail(e) {
      if (token !== playToken || audioState.activeClip !== id) return;
      stopSound();
      if (automatic && e?.name === "NotAllowedError") {
        blockedAudio();
        return;
      }
      if (isPreviewClip(id)) {
        if (!automatic) toast("该预览课程暂未内置配音");
        return;
      }
      toast(
        location.protocol === "file:"
          ? "请从本地网站打开扩展词库音频"
          : "播放失败，请重新点击试听",
      );
    }

    audio.onended = () => {
      if (token !== playToken) return;
      if (gap && index < ids.length) gapTimer = setTimeout(next, gap * 1000);
      else next();
    };
    audio.onerror = fail;
    loadingAudio = setTimeout(() => {
      if (token === playToken && audioState.activeClip === id && !isPreviewClip(id))
        toast("正在准备发音…");
    }, 1100);
    audio.onplaying = () => {
      if (!preview) studyInteraction();
      clearTimeout(loadingAudio);
      if (audioState.blocked) {
        audioState.blocked = false;
        $("#app")
          ?.querySelectorAll(".autoread")
          .forEach(
            (b) =>
              (b.innerHTML =
                icon("speaker") +
                (audioState.autoRead ? "自动朗读" : "自动朗读关")),
          );
      }
    };
    if (typeof draftAudio !== "undefined" && draftAudio.play(id, rate, audio))
      return;
    if (isPreviewClip(id)) {
      stopSound();
      if (!automatic) toast("该预览课程暂未内置配音");
      return;
    }
    const url = voiceSource(id, speaker);
    let src = platform.source(url);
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
            ? "词典扩展发音需在电脑播放"
            : isPreviewClip(id)
              ? "该预览课程暂未内置配音"
              : "请先下载当前声线的课程音频",
        );
      }
      return;
    }
    audio.src = src;
    const position =
      resumeClip?.id === id && resumeClip.actor === speaker ? resumeClip.at : 0;
    if (!preview) setResumeClip(null);
    if (position > 0) audio.currentTime = position;
    audio.playbackRate = rate;
    audio.play().catch(fail);
    if (!preview && /^[pls]/.test(id)) {
      clearTimeout(warmTimer);
      let track = ids;
      if (uiState.listening) track = uiState.listening.ids;
      else if (ids.length === 1) {
        const sm = /^((?:n\d+-)?)s(\d+)-/.exec(id);
        if (sm) {
          const p = Object.values(coursePacks()).find(
            (pk) => (pk.prefix || "") === sm[1],
          );
          const st = p?.stories?.[+sm[2]];
          if (st) track = st.lines.map((_, j) => sm[1] + "s" + sm[2] + "-" + j);
        }
      }
      const pos = track?.indexOf(id) ?? -1;
      if (pos >= 0 && track.length > 1) warmClips(track.slice(pos + 1));
    }
  }
  next();
}

// Voice audition & settings dialog
const toneNames = {
  ノーマル: "标准",
  あまあま: "甜美",
  ツンツン: "傲娇",
  セクシー: "性感",
  ささやき: "耳语",
  ヒソヒソ: "低语",
};
const roles = { reader: "领读", a: "对话 A", b: "对话 B" };
const styleById = new Map(cast.map((v) => [v.id, v]));
export const castGroups = new Map();
for (const style of cast) {
  if (!castGroups.has(style.name)) castGroups.set(style.name, []);
  castGroups.get(style.name).push(style);
}
const toneLabel = (v) => toneNames[v.tone] || v.tone;

function choices(name, label, options, format) {
  return (
    "<fieldset><legend>" +
    label +
    '</legend><div class="speeds">' +
    options
      .map(
        (value) =>
          '<label><input type="radio" name="' +
          name +
          '" value="' +
          value +
          '" ' +
          (voices[name] === value ? "checked" : "") +
          "><span>" +
          format(value) +
          "</span></label>",
      )
      .join("") +
    "</div></fieldset>"
  );
}

let draftCast;

export function draftVoices() {
  return {
    volume: $("#voice-volume")?.valueAsNumber ?? voices.volume,
    ...draftCast,
    speed: +($('#voice-form [name="speed"]:checked')?.value ?? voices.speed),
  };
}

export function showVoices() {
  const voiceDialog = $("#voice-dialog");
  if (!voiceDialog || voiceDialog.open) return;
  stopSound();
  draftCast = { reader: voices.reader, a: voices.a, b: voices.b };
  let role = "reader";
  const picks = new Map();
  function selectCast() {
    picks.clear();
    for (const id of Object.values(draftCast).reverse())
      picks.set(styleById.get(id).name, id);
  }
  selectCast();
  voiceDialog.innerHTML = `<form id="voice-form">
    <div class="voice-title"><div><span>VOICEVOX</span><h2>声线试听</h2></div>
    <button type="button" class="voice-close" data-do="close-voices" aria-label="关闭">${icon("close")}</button></div>
    <div class="voice-roles">${Object.entries(roles)
      .map(
        ([key, label]) => `
      <button type="button" data-role="${key}"><small>${label}</small><strong></strong><span></span></button>`,
      )
      .join("")}</div>
    <div class="voice-tools">
      <button type="button" class="reset-voices">恢复默认声线</button>
      <button type="button" aria-expanded="false">播放设置</button>
    </div>
    <div class="voice-options" hidden>
      ${choices("speed", "常用语速", speeds, (value) => value + "×")}
    </div>
    <div class="voice-grid"></div>
    <div class="volume-row">
      <label for="voice-volume">音量</label>
      <button type="button" class="volume-mute" aria-label="静音">${icon("speaker")}</button>
      <input id="voice-volume" type="range" min="0" max="100" value="${voices.volume}">
      <output for="voice-volume"></output>
    </div>
    <div class="voice-actions"><button type="button" class="section-link" data-do="preview:dialog">${icon("headphones")}试听对话</button>
      <button class="btn primary" type="submit">保存设置</button></div>
  </form>`;
  const grid = voiceDialog.querySelector(".voice-grid");
  const groups = [...castGroups.entries()];
  grid.innerHTML = groups
    .map(
      ([name, variants], index) => `
    <section><div><strong lang="ja">${wordLabel(name)}</strong><button type="button" data-use="${index}"></button></div>
    <div class="voice-tones">${variants.map((v) => `<button type="button" data-do="audition:${v.id}" title="${esc(name + " · " + v.tone)}" aria-label="试听 ${esc(name + " " + toneLabel(v))}"><i>${icon("play")}</i>${esc(toneLabel(v))}</button>`).join("")}</div></section>`,
    )
    .join("");
  voiceDialog.querySelector(".reset-voices").onclick = () => {
    stopSound();
    for (const key of Object.keys(roles)) draftCast[key] = voiceDefaults[key];
    selectCast();
    refreshRoles();
  };
  voiceDialog.querySelector(".voice-tools [aria-expanded]").onclick = (e) => {
    const options = voiceDialog.querySelector(".voice-options");
    options.hidden = !options.hidden;
    e.currentTarget.setAttribute("aria-expanded", String(!options.hidden));
    grid.hidden = !options.hidden;
    e.currentTarget.textContent = options.hidden ? "播放设置" : "返回试听";
  };
  function refreshRoles() {
    for (const button of voiceDialog.querySelectorAll("[data-role]")) {
      const key = button.dataset.role,
        v = styleById.get(draftCast[key]);
      button.setAttribute("aria-pressed", String(role === key));
      button.title = v.name + " · " + toneLabel(v);
      button.querySelector("strong").innerHTML = wordLabel(v.name);
      button.querySelector(":scope > span").textContent = toneLabel(v);
    }
    groups.forEach(([name, variants], index) => {
      const id = picks.get(name) ?? variants[0].id;
      const card = grid.children[index],
        use = card.querySelector("[data-use]");
      const assigned = draftCast[role] === id;
      use.textContent = assigned ? "已选用" : "选用";
      use.disabled = assigned;
      use.setAttribute(
        "aria-label",
        use.textContent +
          " " +
          name +
          " " +
          toneLabel(styleById.get(id)) +
          " · " +
          roles[role],
      );
      for (const button of card.querySelectorAll("[data-do]"))
        button.classList.toggle(
          "chosen",
          button.dataset.do === "audition:" + id,
        );
    });
  }
  voiceDialog.querySelector(".voice-roles").onclick = (e) => {
    const button = e.target.closest("[data-role]");
    if (!button) return;
    role = button.dataset.role;
    const v = styleById.get(draftCast[role]);
    picks.set(v.name, v.id);
    refreshRoles();
  };
  grid.onclick = (e) => {
    const button = e.target.closest("button");
    if (!button) return;
    if (button.dataset.do) {
      const v = styleById.get(Number(button.dataset.do.split(":")[1]));
      picks.set(v.name, v.id);
    } else {
      const [name, variants] = groups[button.dataset.use];
      draftCast[role] = picks.get(name) ?? variants[0].id;
      if (audioState.activePreview === "dialog") stopSound();
    }
    refreshRoles();
  };
  refreshRoles();
  const slider = $("#voice-volume");
  const mute = voiceDialog.querySelector(".volume-mute");
  let previous = voices.volume || 100;
  function adjustVolume() {
    const value = slider.valueAsNumber;
    if (value) previous = value;
    audio.volume = value / 100;
    slider.style.setProperty("--level", value + "%");
    slider.setAttribute("aria-valuetext", value + "%");
    voiceDialog.querySelector(".volume-row output").value = value + "%";
    mute.setAttribute("aria-pressed", String(value === 0));
    mute.title = value ? "静音" : "恢复音量";
  }
  slider.addEventListener("input", adjustVolume);
  mute.addEventListener("click", () => {
    slider.value = slider.valueAsNumber ? 0 : previous;
    adjustVolume();
  });
  adjustVolume();
  voiceDialog.showModal();
  voiceDialog.querySelector(".voice-roles button")?.focus({ preventScroll: true });
}

export function bindVoiceDialog() {
  const voiceDialog = $("#voice-dialog");
  if (!voiceDialog) return;
  voiceDialog.addEventListener("submit", (e) => {
    e.preventDefault();
    voices = draftVoices();
    try {
      localStorage.setItem("hiyori-voices", JSON.stringify(voices));
    } catch {}
    voiceDialog.close();
    _renderFn(false);
    toast("声线设置已保存");
  });
  voiceDialog.addEventListener("close", () => {
    if (audioState.activePreview) stopSound();
    if (location.hash === "#voices") history.replaceState(null, "", "#home");
    audio.volume = voices.volume / 100;
    voiceDialog.replaceChildren();
  });
  voiceDialog.addEventListener("change", (e) => {
    if (e.target.type === "radio") stopSound();
  });
  voiceDialog.addEventListener("click", (e) => {
    if (e.target === voiceDialog) voiceDialog.close();
  });
  window.addEventListener("storage", (event) => {
    if (event.key !== "hiyori-voices" || voiceDialog.open) return;
    voices = preferences();
    audio.volume = voices.volume / 100;
    prepareChapter();
  });
}
