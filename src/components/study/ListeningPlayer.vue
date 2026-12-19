<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import AppIcon from "../AppIcon.vue";
import { Drills } from "../../domain/drills.ts";
import { clean } from "../../domain/study.ts";
import { convertRomaji } from "../../domain/romaji.ts";
import { bindRomajiInput } from "../../utils/romajiInput.ts";
import { esc, pad, passageText } from "../../utils/text.js";
import {
  coverStyle,
  episodes,
  LESSONS,
  packForLesson,
  packLocalLesson,
  passageClips,
  passageId,
  sections,
  storyClips,
  storyRef,
} from "../../stores/courseStore.js";
import {
  activity,
  db,
  platform,
  platformMobileRef,
  progressVersion,
  readerSettings,
  rememberReading,
  rememberSection,
  save,
  uiState,
} from "../../stores/useAppStore.ts";
import {
  audioState,
  prepareChapter,
  sceneIds,
  stopSound,
  toggleAudio,
  voices,
} from "../../stores/useAudioStore.ts";
import { platformAdapter } from "../../platform/adapter.ts";
import { flowLabels, stepUrl } from "../../services/studyFlow.js";

const props = defineProps({
  lessonId: {
    type: Number,
    required: true,
  },
  localSection: {
    type: Number,
    default: 0,
  },
  session: {
    type: Object,
    default: null,
  },
});

const rootRef = ref(null);
const dictateInputRef = ref(null);
const dictateText = ref("");
const dictateSlotValues = ref([]);
const activeSlotIndex = ref(0);
const activeSlotCursor = ref(0);
const dictateResult = ref("");
const dictateOk = ref(null);
const dictateDiff = ref([]);
let advanceTimer = null;

function clearAdvance() {
  if (advanceTimer != null) {
    clearTimeout(advanceTimer);
    advanceTimer = null;
  }
}

function cleanupDictatePad() {
  const root = rootRef.value;
  if (!root) return;
  for (const el of root.querySelectorAll(".romaji-pad, .romaji-switch")) {
    el.remove();
  }
  const input = dictateInputRef.value;
  if (input) input.inputMode = "";
}

function syncDictatePad() {
  cleanupDictatePad();
  const input = dictateInputRef.value;
  if (!platformMobileRef.value || !uiState.listening?.write || !input) return;
  platform.setupRomajiPad(input);
  const root = rootRef.value;
  if (root) {
    const pad = root.querySelector(".romaji-pad");
    if (pad && pad.parentElement !== root) {
      root.append(pad);
    }
  }
}

function resizeDictate() {
  const el = dictateInputRef.value;
  if (!el) return;
  if (!el.value) {
    el.style.height = "";
    el.style.overflowY = "hidden";
    return;
  }
  el.style.overflowY = "hidden";
  el.style.height = "auto";
  const cs = getComputedStyle(el);
  const borderY =
    (parseFloat(cs.borderTopWidth) || 0) +
    (parseFloat(cs.borderBottomWidth) || 0);
  const needed = Math.ceil(el.scrollHeight + borderY);
  const maxH = platformMobileRef.value ? 156 : 240;
  el.style.height = Math.min(needed, maxH) + "px";
  el.style.overflowY = needed > maxH ? "auto" : "hidden";
}

function currentRawSlots() {
  const src = lines.value[idx.value]?.[0] || "";
  return src ? Drills.dictationWordSlots(src) : [];
}
function ensureSlotValues(count) {
  if (dictateSlotValues.value.length !== count) {
    dictateSlotValues.value = Array.from({ length: count }, (_, i) => dictateSlotValues.value[i] || "");
  }
  if (activeSlotIndex.value >= count) activeSlotIndex.value = Math.max(0, count - 1);
}
function syncJoinedDictateText() {
  dictateText.value = dictateSlotValues.value.join("");
}
function focusSlotInput(val, pos = val.length) {
  const el = dictateInputRef.value;
  const clampedPos = Math.max(0, Math.min(val.length, pos));
  activeSlotCursor.value = clampedPos;
  if (!el) return;
  if (el.value !== val) el.value = val;
  el.setSelectionRange(clampedPos, clampedPos);
  el.focus({ preventScroll: true });
}
function selectDictateSlot(si, charPos) {
  const rawSlots = currentRawSlots();
  if (!rawSlots.length) return;
  ensureSlotValues(rawSlots.length);
  const clamped = Math.max(0, Math.min(rawSlots.length - 1, si));
  activeSlotIndex.value = clamped;
  const val = dictateSlotValues.value[clamped] || "";
  focusSlotInput(val, typeof charPos === "number" ? charPos : val.length);
}
function syncSlotCursor() {
  const el = dictateInputRef.value;
  if (!el) return;
  const val = dictateSlotValues.value[activeSlotIndex.value] || "";
  activeSlotCursor.value = Math.max(0, Math.min(val.length, el.selectionStart ?? val.length));
}
function applySlotInput(rawVal) {
  const rawSlots = currentRawSlots();
  if (!rawSlots.length) { dictateText.value = rawVal; return; }
  ensureSlotValues(rawSlots.length);
  let si = activeSlotIndex.value;
  if (/\s$/.test(rawVal) && rawVal.trim().length > 0 && si < rawSlots.length - 1) {
    dictateSlotValues.value[si] = rawVal.trim();
    activeSlotIndex.value = si + 1;
    syncJoinedDictateText();
    focusSlotInput(dictateSlotValues.value[si + 1] || "");
    return;
  }
  const trimmed = rawVal.replace(/\s+/g, "");
  const chars = [...trimmed];
  const slotLen = rawSlots[si].kanaLen;
  const hasTrailingAscii = /[a-zA-Z]$/.test(trimmed);
  if (!hasTrailingAscii && chars.length > slotLen && si < rawSlots.length - 1) {
    let rest = chars;
    while (rest.length > 0 && si < rawSlots.length) {
      const cap = rawSlots[si].kanaLen;
      if (si === rawSlots.length - 1) { dictateSlotValues.value[si] = rest.join(""); break; }
      dictateSlotValues.value[si] = rest.slice(0, cap).join("");
      rest = rest.slice(cap);
      if (rest.length > 0) si++;
    }
    activeSlotIndex.value = si;
    syncJoinedDictateText();
    focusSlotInput(dictateSlotValues.value[si] || "");
    return;
  }
  dictateSlotValues.value[si] = trimmed;
  syncJoinedDictateText();
  const el = dictateInputRef.value;
  const cursorPos = el && el.value === trimmed ? (el.selectionStart ?? trimmed.length) : trimmed.length;
  activeSlotCursor.value = Math.max(0, Math.min(trimmed.length, cursorPos));
  if (!hasTrailingAscii && cursorPos >= trimmed.length && chars.length === slotLen && si < rawSlots.length - 1 && !dictateSlotValues.value[si + 1]) {
    activeSlotIndex.value = si + 1;
    focusSlotInput("", 0);
  }
}

function onDictateInput(event) {
  applySlotInput(event.target.value);
  resizeDictate();
}

function onDictateKeydown(event) {
  if (event.isComposing) return;
  if (event.key === "Backspace") {
    const cur = dictateSlotValues.value[activeSlotIndex.value] || "";
    const pos = dictateInputRef.value?.selectionStart ?? cur.length;
    if ((!cur || pos === 0) && activeSlotIndex.value > 0) {
      event.preventDefault();
      const prevIdx = activeSlotIndex.value - 1;
      const prevChars = [...(dictateSlotValues.value[prevIdx] || "")];
      if (prevChars.length) prevChars.pop();
      const nextVal = prevChars.join("");
      dictateSlotValues.value[prevIdx] = nextVal;
      activeSlotIndex.value = prevIdx;
      syncJoinedDictateText();
      focusSlotInput(nextVal, nextVal.length);
    }
    return;
  }
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    checkDictation();
    return;
  }
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    requestAnimationFrame(syncSlotCursor);
  }
}

function onDictateClearSlot() {
  const rawSlots = currentRawSlots();
  if (!rawSlots.length) return;
  ensureSlotValues(rawSlots.length);
  const si = activeSlotIndex.value;
  dictateSlotValues.value[si] = "";
  dictateResult.value = "";
  dictateOk.value = null;
  dictateDiff.value = [];
  syncJoinedDictateText();
  focusSlotInput("");
}

function onDictateHintSlot() {
  const rawSlots = currentRawSlots();
  if (!rawSlots.length) return;
  ensureSlotValues(rawSlots.length);
  const si = activeSlotIndex.value;
  dictateSlotValues.value[si] = rawSlots[si].kana;
  dictateResult.value = "";
  dictateOk.value = null;
  dictateDiff.value = [];
  syncJoinedDictateText();
  const nextEmpty = dictateSlotValues.value.findIndex((v, i) => i > si && !v);
  if (nextEmpty >= 0) {
    activeSlotIndex.value = nextEmpty;
    focusSlotInput("");
  } else {
    focusSlotInput(dictateSlotValues.value[si]);
  }
}

onMounted(() => {
  const input = dictateInputRef.value;
  if (input) {
    bindRomajiInput(input, false, (val) => {
      applySlotInput(val);
      resizeDictate();
    });
  }
  syncDictatePad();
});

onBeforeUnmount(() => {
  clearAdvance();
  cleanupDictatePad();
});

const storyIndex = computed(() => props.lessonId * 6 + props.localSection);
const story = computed(() => storyRef(storyIndex.value)?.story || null);
const hasStory = computed(() => Boolean(story.value));
const sectionEpisodes = computed(() => episodes(props.lessonId));

function initListening() {
  const i = props.lessonId;
  const local = props.localSection;
  const n = i * 6 + local;
  const st = storyRef(n)?.story || null;
  const k = props.session && !st ? passageId(i, local) : null;
  const lines = st?.lines ?? (k != null ? PASSAGES[k] : LESSONS[i]?.[3] || []);
  const ids = st ? storyClips(n) : k != null ? passageClips(k) : sceneIds(i);
  const start = props.session
    ? props.session.sentence
    : Number(location.hash.split("/")[3]);
  const cur = uiState.listening;
  const same =
    cur &&
    cur.session === props.session &&
    cur.ids?.length === ids.length &&
    cur.ids[0] === ids[0];
  if (!same) {
    if (props.session) {
      uiState.showScript = false;
      uiState.showTrans = false;
    }
    uiState.listening = {
      lines,
      ids,
      session: props.session,
      story: Boolean(st),
      repeat: st ? readerSettings.repeat || 1 : 1,
      gap: st ? readerSettings.gap || 0 : 0,
      index: lines[start] ? start : 0,
      slow: false,
      tools: false,
      write: false,
      from: null,
      to: null,
    };
  }
}

watch(
  [() => props.lessonId, () => props.localSection, () => props.session],
  initListening,
  { immediate: true, flush: "sync" },
);

const l = computed(() => uiState.listening);
const lines = computed(() => l.value?.lines || []);
const ids = computed(() => l.value?.ids || []);
const idx = computed(() => {
  const cur = l.value?.index ?? 0;
  return lines.value[cur] ? cur : 0;
});
const currentClip = computed(() => ids.value[idx.value] || "");

function selectSentence(index) {
  const cur = uiState.listening;
  if (!cur || cur.index === index || index < 0 || index >= cur.lines.length) {
    return;
  }
  clearAdvance();
  cur.index = index;
  if (cur.session) {
    cur.session.sentence = index;
    rememberSection(props.lessonId);
    save();
  }
  if (!audioState.activeClip) prepareChapter();
  uiState.showScript = false;
  uiState.showTrans = false;
  dictateText.value = "";
  dictateResult.value = "";
  dictateOk.value = null;
  dictateDiff.value = [];
}

watch(
  () => [Boolean(uiState.listening?.write), platformMobileRef.value],
  () => {
    clearAdvance();
    syncDictatePad();
    if (uiState.listening?.write) {
      dictateInputRef.value?.focus({ preventScroll: true });
    }
  },
  { flush: "post" },
);

watch(
  () => [audioState.activeClip, audioState.activePreview],
  ([clip, preview]) => {
    const cur = uiState.listening;
    if (!cur || preview || !clip) return;
    const playing = cur.ids.indexOf(clip);
    if (playing >= 0) selectSentence(playing);
  },
);

watch([idx, storyIndex], () => {
  dictateText.value = "";
  dictateSlotValues.value = [];
  activeSlotIndex.value = 0;
  dictateResult.value = "";
  dictateOk.value = null;
  dictateDiff.value = [];
  if (dictateInputRef.value) dictateInputRef.value.value = "";
  nextTick(resizeDictate);
});

const playingIndex = computed(() => {
  if (audioState.activePreview || !audioState.activeClip) return -1;
  return ids.value.indexOf(audioState.activeClip);
});
const isHearing = computed(() => playingIndex.value >= 0);
const isChaining = computed(
  () => isHearing.value && audioState.activeAudio.includes(","),
);

const chainLabel = computed(() => {
  if (isChaining.value) return "停止";
  if (hasStory.value && (l.value?.from != null || l.value?.to != null)) {
    return "选段";
  }
  return "连播";
});

const loopToolsLabel = computed(() => {
  const cur = l.value;
  if (!cur) return "精听";
  return cur.repeat > 1 || cur.gap || cur.from != null || cur.to != null
    ? `${cur.repeat} 次 · ${cur.gap}s`
    : "精听";
});

const isStarred = computed(() => {
  void progressVersion.value;
  return Boolean(currentClip.value && db?.stars?.includes(currentClip.value));
});

const headingHtml = computed(() =>
  passageText(story.value ? story.value.title : LESSONS[props.lessonId]?.[1] || ""),
);

const earLineHtml = computed(() => {
  const pair = lines.value[idx.value];
  if (!pair || (!uiState.showScript && !uiState.showTrans)) return "";
  const [jp, zh] = pair;
  return (
    (uiState.showScript ? `<div lang="ja">${passageText(jp)}</div>` : "") +
    (uiState.showTrans ? `<div class="hint">${esc(zh)}</div>` : "")
  );
});

const dictateSlots = computed(() => {
  const src = lines.value[idx.value]?.[0] || "";
  if (!src) return [];
  const rawSlots = Drills.dictationWordSlots(src);
  if (!rawSlots.length) return [];
  const vals = dictateSlotValues.value;
  const curIdx = Math.max(0, Math.min(rawSlots.length - 1, activeSlotIndex.value));
  return rawSlots.map((slot, si) => {
    const filled = vals[si] || "";
    const chars = [...filled];
    const isActive = si === curIdx;
    const caretPos = isActive ? Math.max(0, Math.min(chars.length, activeSlotCursor.value)) : -1;
    const isDone = !isActive && [...clean(convertRomaji(filled, false))].length >= slot.kanaLen;
    return {
      kanaLen: slot.kanaLen,
      filled,
      chars,
      caretPos,
      punct: slot.punctAfter,
      isActive,
      isDone,
    };
  });
});

const activeSlotHasValue = computed(() => Boolean(dictateSlotValues.value[activeSlotIndex.value]));

const desktopCoverStyle = computed(() => {
  if (platformMobileRef.value) return "";
  const covers = packForLesson(props.lessonId)?.covers;
  if (!covers) return "";
  const id = covers.lessons[packLocalLesson(props.lessonId)];
  return id == null ? "" : coverStyle(id, covers);
});

const albumMeta = computed(() => {
  const lesson = props.lessonId;
  const art = lesson % 5;
  const pack = packForLesson(lesson);
  const isAndroidArt = typeof ANDROID_ART !== "undefined" && ANDROID_ART;
  if (pack?.covers) {
    const id = pack.covers.lessons[packLocalLesson(lesson)];
    let coverAttr;
    let style;
    if (isAndroidArt && pack.stage === 0 && id < 27) coverAttr = String(id);
    else if (isAndroidArt && pack.stage === 1 && id < 27) coverAttr = "s1-" + id;
    else style = coverStyle(id, pack.covers);
    return { classes: ["n5-cover"], coverAttr, style };
  }
  if (art) {
    const pos = ["", "right top", "left bottom", "left top", "right bottom"][art];
    return {
      classes: ["illustrated"],
      coverAttr: undefined,
      style: { backgroundPosition: pos },
    };
  }
  return { classes: [], coverAttr: undefined, style: undefined };
});

const hasReply = computed(() =>
  Boolean(props.session && sections[props.lessonId]?.[props.localSection]?.scene?.reply),
);

const nextTarget = computed(() => {
  if (!hasStory.value || props.session) return null;
  if (props.localSection < 5) {
    const nextStory = storyRef(storyIndex.value + 1)?.story;
    return {
      href: `listen/${props.lessonId}/${props.localSection + 1}`,
      label: nextStory?.label || "下一节",
    };
  }
  return {
    href: stepUrl(props.lessonId, 4),
    label: flowLabels[4],
  };
});

function onSeek(targetIdx) {
  stopSound();
  selectSentence(targetIdx);
}

function onPlay(mode) {
  const cur = uiState.listening;
  if (!cur) return;
  const { ids: clipIds, index, slow, repeat, gap, from, to } = cur;
  if (clipIds.includes(audioState.activeClip)) {
    stopSound();
    return;
  }
  const slice =
    mode === "hear"
      ? [clipIds[index]]
      : clipIds.slice(
          from ?? (to == null ? index : 0),
          to == null ? clipIds.length : to + 1,
        );
  toggleAudio(
    Array(repeat || 1).fill(slice).flat(),
    slow ? 0.75 : voices.speed,
    "",
    false,
    gap || 0,
  );
}

function onTogglePace() {
  if (!uiState.listening) return;
  stopSound();
  uiState.listening.slow = !uiState.listening.slow;
}

function onToggleScript() {
  uiState.showScript = !uiState.showScript;
}

function onToggleTrans() {
  uiState.showTrans = !uiState.showTrans;
}

function onToggleTools() {
  if (!uiState.listening) return;
  uiState.listening.tools = !uiState.listening.tools;
}

function onToggleWrite() {
  if (!uiState.listening) return;
  clearAdvance();
  uiState.listening.write = !uiState.listening.write;
  if (uiState.listening.write) {
    nextTick(() => {
      syncDictatePad();
      dictateInputRef.value?.focus({ preventScroll: true });
    });
  } else {
    cleanupDictatePad();
  }
}

function onSetRepeat(n) {
  if (!uiState.listening) return;
  stopSound();
  readerSettings.repeat = uiState.listening.repeat = n;
  rememberReading();
}

function onSetGap(n) {
  if (!uiState.listening) return;
  stopSound();
  readerSettings.gap = uiState.listening.gap = n;
  rememberReading();
}

function onLoopRange(which) {
  const cur = uiState.listening;
  if (!cur) return;
  stopSound();
  if (which === "a") {
    cur.from = cur.index;
    if (cur.to != null && cur.to < cur.index) cur.to = null;
  } else if (which === "b") {
    cur.to = cur.index;
    if (cur.from != null && cur.from > cur.index) cur.from = null;
  } else {
    cur.from = null;
    cur.to = null;
  }
}

function checkDictation() {
  const cur = uiState.listening;
  if (!cur || !cur.lines[cur.index]) return;
  clearAdvance();
  const joined = dictateSlotValues.value.length
    ? dictateSlotValues.value.join("")
    : (dictateInputRef.value?.value ?? dictateText.value);
  const converted = convertRomaji(joined, false);
  dictateText.value = converted;
  resizeDictate();
  const src = cur.lines[cur.index][0];
  const diff = Drills.diffDictation(src, converted);
  const ok = diff.ok;
  dictateOk.value = ok;
  dictateDiff.value = ok ? [] : diff.chunks;
  if (!ok) {
    dictateResult.value = diff.chunks.length
      ? `匹配 ${diff.percent}% · 红字有误，＿ 处漏字（标点不计）`
      : "和原句有差异，可重听或查看原文（标点可加可不加）。";
    return;
  }
  activity();
  const isLast = cur.index >= cur.lines.length - 1;
  if (isLast) {
    dictateResult.value = "正确，本节已全部听写完成！";
    return;
  }
  dictateResult.value = "正确，进入下一句…";
  const fromIdx = cur.index;
  const nextIdx = fromIdx + 1;
  advanceTimer = setTimeout(() => {
    advanceTimer = null;
    if (!uiState.listening?.write || uiState.listening.index !== fromIdx) return;
    stopSound();
    selectSentence(nextIdx);
    nextTick(() => {
      dictateInputRef.value?.focus({ preventScroll: true });
      onPlay("hear");
    });
  }, 550);
}

function onScreenListen() {
  if (platformAdapter.hasMobileAudio) return;
  onPlay("chain");
}
</script>

<template>
  <div ref="rootRef" class="narrow listening" data-vue-managed="1">
    <div v-if="hasStory && !session" class="chapter-bar">
      <div class="story-tabs">
        <a
          v-for="(ep, j) in sectionEpisodes"
          :key="j"
          :class="{ chosen: j === localSection }"
          :href="'#listen/' + lessonId + '/' + j"
          v-html="esc(ep.label)"
        ></a>
      </div>
      <div v-if="nextTarget" class="actions story-next">
        <a class="btn primary" :href="'#' + nextTarget.href">
          <span v-html="esc(nextTarget.label)"></span><AppIcon name="arrow" />
        </a>
      </div>
    </div>

    <div class="player-space">
      <section class="panel ear">
        <div
          v-if="platformMobileRef"
          class="album"
          :class="albumMeta.classes"
          :data-cover="albumMeta.coverAttr"
          :style="albumMeta.style"
          aria-hidden="true"
        ></div>

        <div class="ear-heading">
          <i
            v-if="desktopCoverStyle"
            aria-hidden="true"
            class="lesson-cover"
            :style="desktopCoverStyle"
          ></i>
          <h2 lang="ja" v-html="headingHtml"></h2>
          <div class="sentence-save">
            <button
              v-if="hasStory && currentClip"
              type="button"
              class="linkbtn"
              :class="{ on: isStarred }"
              :data-do="'star:' + currentClip"
              :aria-label="isStarred ? '取消收藏' : '收藏'"
              :aria-pressed="String(isStarred)"
            ><AppIcon name="bookmark" /></button>
          </div>
          <span aria-live="polite">{{ pad(idx + 1) }} / {{ pad(lines.length) }}</span>
          <button
            v-if="platformMobileRef"
            type="button"
            class="phone-next ear-next"
            :aria-pressed="String(Boolean(l?.write))"
            @click.stop="onToggleWrite"
          >{{ l?.write ? "盲听" : "听写" }}</button>
        </div>

        <div class="segments">
          <button
            v-for="(_, k) in lines"
            :key="k"
            type="button"
            :data-do="'seek:' + k"
            :class="{ past: k < idx }"
            :aria-current="k === idx ? 'true' : undefined"
            :aria-label="'第 ' + (k + 1) + ' 句'"
            @click.stop="onSeek(k)"
          ></button>
        </div>

        <div class="transport">
          <button
            type="button"
            data-do="seek-prev"
            aria-label="上一句"
            :disabled="idx === 0"
            @click.stop="onSeek(idx - 1)"
          ><AppIcon name="chev" /></button>
          <button
            type="button"
            data-do="hear"
            data-vue-managed="1"
            :aria-label="isHearing ? '停止' : '播放本句'"
            @click.stop="onPlay('hear')"
          >
            <template v-if="isHearing">■</template>
            <AppIcon v-else name="play" />
          </button>
          <button
            type="button"
            data-do="seek-next"
            aria-label="下一句"
            :disabled="idx >= lines.length - 1"
            @click.stop="onSeek(idx + 1)"
          ><AppIcon name="chev" /></button>
        </div>

        <div class="ear-controls">
          <button
            type="button"
            data-do="chain"
            data-vue-managed="1"
            :aria-pressed="String(isChaining)"
            @click.stop="onPlay('chain')"
          >{{ chainLabel }}</button>
          <button
            type="button"
            data-do="pace"
            :aria-pressed="String(Boolean(l?.slow))"
            @click.stop="onTogglePace"
          >慢速</button>
          <button
            type="button"
            data-do="script"
            :aria-pressed="String(uiState.showScript)"
            @click.stop="onToggleScript"
          >原文</button>
          <button
            type="button"
            data-do="trans"
            :aria-pressed="String(uiState.showTrans)"
            @click.stop="onToggleTrans"
          >译文</button>
          <template v-if="hasStory">
            <button
              type="button"
              data-do="loop-tools"
              :aria-expanded="String(Boolean(l?.tools))"
              @click.stop="onToggleTools"
            >{{ loopToolsLabel }}</button>
            <button
              type="button"
              data-do="write-line"
              :aria-pressed="String(Boolean(l?.write))"
              @click.stop="onToggleWrite"
            >听写</button>
          </template>
        </div>

        <div class="loop-settings" :hidden="!l?.tools">
          <template v-if="hasStory && l">
            <div>
              循环
              <button
                v-for="n in [1, 2, 3, 5]"
                :key="n"
                type="button"
                :data-do="'repeat:' + n"
                :aria-pressed="String(l.repeat === n)"
                @click.stop="onSetRepeat(n)"
              >{{ n }} 次</button>
            </div>
            <div>
              留白
              <button
                v-for="n in [0, 1, 2, 4]"
                :key="n"
                type="button"
                :data-do="'pause-gap:' + n"
                :aria-pressed="String(l.gap === n)"
                @click.stop="onSetGap(n)"
              >{{ n ? n + " 秒" : "无" }}</button>
            </div>
            <div>
              选段
              <button
                type="button"
                data-do="loop-a"
                :aria-pressed="String(l.from != null)"
                @click.stop="onLoopRange('a')"
              >A · {{ l.from == null ? "起句" : l.from + 1 }}</button>
              <button
                type="button"
                data-do="loop-b"
                :aria-pressed="String(l.to != null)"
                @click.stop="onLoopRange('b')"
              >B · {{ l.to == null ? "末句" : l.to + 1 }}</button>
              <button
                type="button"
                data-do="loop-clear"
                aria-pressed="false"
                @click.stop="onLoopRange('clear')"
              >清除</button>
            </div>
          </template>
        </div>

        <div class="dictate" :hidden="!l?.write">
          <div class="dictate-toolbar">
            <div class="dictate-nav">
              <button
                type="button"
                class="d-icon-btn d-prev"
                aria-label="上一句"
                :disabled="idx === 0"
                @click.stop="onSeek(idx - 1)"
              ><AppIcon name="chev" /></button>
              <button
                type="button"
                class="d-icon-btn d-play"
                :aria-label="isHearing ? '停止' : '重听本句'"
                @click.stop="onPlay('hear')"
              >
                <template v-if="isHearing">■</template>
                <AppIcon v-else name="play" />
              </button>
              <button
                type="button"
                class="d-icon-btn"
                aria-label="下一句"
                :disabled="idx >= lines.length - 1"
                @click.stop="onSeek(idx + 1)"
              ><AppIcon name="chev" /></button>
            </div>
            <div class="dictate-toggles">
              <button
                type="button"
                class="d-text-btn"
                :aria-pressed="String(Boolean(l?.slow))"
                @click.stop="onTogglePace"
              >慢速</button>
              <button
                type="button"
                class="d-text-btn"
                :aria-pressed="String(uiState.showScript)"
                @click.stop="onToggleScript"
              >原文</button>
              <button
                type="button"
                class="d-text-btn"
                :aria-pressed="String(uiState.showTrans)"
                @click.stop="onToggleTrans"
              >译文</button>
            </div>
          </div>
          <form @submit.prevent.stop="checkDictation">
            <div class="dictate-stage">
              <div class="dictate-card-head">
                <span class="d-card-label"><i class="d-bars" aria-hidden="true"><b></b><b></b><b></b></i>听音练习</span>
                <div class="d-card-actions">
                  <button type="button" class="d-hint-btn" @click.stop="onDictateHintSlot">提示</button>
                  <span class="d-vsep" aria-hidden="true"></span>
                  <button
                    type="button"
                    class="d-clear-btn"
                    :disabled="!activeSlotHasValue"
                    @click.stop="onDictateClearSlot"
                  >清空</button>
                </div>
              </div>
              <div class="dictate-canvas" @click="selectDictateSlot(activeSlotIndex)">
                <textarea
                  ref="dictateInputRef"
                  rows="1"
                  lang="ja"
                  aria-label="听写本句"
                  autocomplete="off"
                  spellcheck="false"
                  placeholder="听音输入假名"
                  @input="onDictateInput"
                  @keydown="onDictateKeydown"
                  @keyup="syncSlotCursor"
                ></textarea>
                <div
                  v-if="dictateSlots.length"
                  class="dictate-guide"
                  lang="ja"
                  aria-label="句子分词听写区"
                >
                  <template v-for="(slot, si) in dictateSlots" :key="si">
                    <div
                      role="textbox"
                      tabindex="-1"
                      class="d-slot"
                      :class="{ active: slot.isActive, done: slot.isDone, empty: !slot.filled }"
                      :style="{ '--slots': slot.kanaLen }"
                      @click.stop="selectDictateSlot(si, slot.chars.length)"
                    ><span v-if="slot.caretPos === 0" class="d-caret" aria-hidden="true"></span><template v-for="(ch, ci) in slot.chars" :key="ci"><span
                        class="d-ch"
                        @click.stop="selectDictateSlot(si, ci + 1)"
                      >{{ ch }}</span><span v-if="slot.caretPos === ci + 1" class="d-caret" aria-hidden="true"></span></template></div><span v-if="slot.punct" class="d-punct-mark">{{ slot.punct }}</span>
                  </template>
                </div>
              </div>
            </div>
            <button type="submit" class="btn dictate-submit">核对</button>
          </form>
          <p
            v-if="dictateResult"
            aria-live="polite"
            :data-correct="dictateOk == null ? undefined : String(dictateOk)"
            :class="{ ok: dictateOk === true, wrong: dictateOk === false }"
          >{{ dictateResult }}</p>
          <div
            v-if="dictateDiff.length"
            class="dictate-diff"
            lang="ja"
            aria-label="听写逐字核对"
          >
            <span
              v-for="(part, k) in dictateDiff"
              :key="k"
              :class="'d-' + part.kind"
            >{{ part.text }}</span>
          </div>
        </div>

        <button
          v-if="platformMobileRef"
          type="button"
          class="btn screen-listen"
          @click="onScreenListen"
        >锁屏连播</button>

        <div class="ear-line" aria-live="polite" v-html="earLineHtml"></div>
      </section>

      <div v-if="session" class="actions section-next">
        <button type="button" class="btn" data-do="section-grammar">回看文法</button>
        <button
          type="button"
          class="btn primary"
          :data-do="hasReply ? 'section-reply' : 'start-section'"
        >{{ hasReply ? "接话练习" : "本节测验" }}<AppIcon name="arrow" /></button>
      </div>
      <div v-else-if="!hasStory" class="actions section-next">
        <a class="btn primary" :href="'#' + stepUrl(lessonId, 4)">
          {{ flowLabels[4] }}<AppIcon name="arrow" />
        </a>
      </div>
    </div>
  </div>
</template>
