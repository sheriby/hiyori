<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import AppIcon from "../AppIcon.vue";
import { useDictation } from "../../composables/useDictation.js";
import { sentenceChunkTexts } from "../../services/breakdown.js";
import { esc, pad, passageText } from "../../utils/text.js";
import {
  coverStyle,
  episodes,
  isPreviewStage,
  LESSONS,
  owners,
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
  resetLoopSingleClip,
  sceneIds,
  setMediaSessionHandlers,
  setPlaybackRate,
  setShadowingEnabled,
  setShadowingMultiplier,
  SHADOWING_MULTIPLIERS,
  shadowingState,
  skipShadowingGap,
  speeds,
  stopSound,
  toggleAudio,
  toggleLoopSingleClip,
  toggleShadowingPause,
  voices,
} from "../../stores/useAudioStore.ts";
import { platformAdapter } from "../../platform/adapter.ts";
import { flowLabels, stepUrl } from "../../services/studyFlow.js";

const props = defineProps({
  lessonId: { type: Number, required: true },
  localSection: { type: Number, default: 0 },
  session: { type: Object, default: null },
});

const route = useRoute();
const rootRef = ref(null);
const dictateInputRef = ref(null);

const storyIndex = computed(() => props.lessonId * 6 + props.localSection);
const story = computed(() => storyRef(storyIndex.value)?.story || null);
const hasStory = computed(() => Boolean(story.value));
const sectionEpisodes = computed(() => episodes(props.lessonId));
const stageAudioAvailable = computed(
  () => !isPreviewStage(owners.l[props.lessonId] ?? 0),
);

const currentSpeed = ref(voices.speed);
const formatSpeed = (rate) => (rate === 1 ? "1.0×" : rate + "×");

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
    : Number(route.params.sentence ?? location.hash.split("/")[3]);
  const cur = uiState.listening;
  const same =
    cur &&
    cur.session === props.session &&
    cur.ids?.length === ids.length &&
    cur.ids[0] === ids[0];
  if (!same) {
    resetLoopSingleClip();
    currentSpeed.value = voices.speed;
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
  } else if (!props.session && Number.isInteger(start) && lines[start] && cur.index !== start) {
    resetLoopSingleClip();
    cur.index = start;
    uiState.showScript = false;
    uiState.showTrans = false;
  }
}

watch(
  [
    () => props.lessonId,
    () => props.localSection,
    () => props.session,
    () => route.params.sentence,
    () => uiState.renderTick,
  ],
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

const currentChunkTexts = computed(() => {
  const src = lines.value[idx.value]?.[0];
  if (!hasStory.value || !src || story.value?.lines?.[idx.value]?.[0] !== src) {
    return null;
  }
  return sentenceChunkTexts(storyIndex.value, idx.value);
});

const {
  dictateFocused,
  dictateResult,
  dictateOk,
  dictateDiff,
  dictateSlots,
  activeSlotIndex,
  activeSlotHasValue,
  clearAdvance,
  cleanupDictatePad,
  syncDictatePad,
  selectDictateSlot,
  onSlotMouseDown,
  onSlotClick,
  syncSlotCursor,
  onDictateInput,
  onDictateBlur,
  onDictateKeydown,
  onDictateClearSlot,
  onDictateHintSlot,
  clearDictationFeedback,
  checkDictation,
  bindDictationInput,
  disposeDictation,
} = useDictation({
  rootRef,
  dictateInputRef,
  lines,
  idx,
  storyIndex,
  chunkTexts: currentChunkTexts,
  platform,
  platformMobileRef,
  uiState,
  activity,
  stopSound,
  selectSentence,
  onPlay,
});

onMounted(() => {
  bindDictationInput();
  setMediaSessionHandlers({
    onPrev: () => {
      if (idx.value > 0) onSeek(idx.value - 1);
    },
    onNext: () => {
      if (idx.value < lines.value.length - 1) onSeek(idx.value + 1);
    },
    onTogglePlay: () => onPlay("hear"),
  });
});
onBeforeUnmount(() => {
  setMediaSessionHandlers(null);
  resetLoopSingleClip();
  if (shadowingState.phase === "gap") stopSound();
  disposeDictation();
});

function selectSentence(index, resetLoop = false) {
  const cur = uiState.listening;
  if (!cur || cur.index === index || index < 0 || index >= cur.lines.length) {
    return;
  }
  if (resetLoop) resetLoopSingleClip();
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
  clearDictationFeedback();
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
  if (shadowingState.enabled) {
    return `影读 · ${formatSpeed(shadowingState.gapMultiplier)}`;
  }
  return cur.repeat > 1 || cur.gap || cur.from != null || cur.to != null
    ? `${cur.repeat} 次 · ${cur.gap}s`
    : "精听";
});

const liveSpeed = computed(() =>
  isHearing.value ? audioState.activeRate : currentSpeed.value,
);

const isShadowingGapActive = computed(
  () => isHearing.value && shadowingState.phase === "gap" && shadowingState.gapTotalMs > 0,
);

const gapProgressPct = computed(() => {
  if (!shadowingState.gapTotalMs) return 0;
  return Math.max(
    0,
    Math.min(100, Math.round((shadowingState.gapRemainMs / shadowingState.gapTotalMs) * 100)),
  );
});

const gapRemainLabel = computed(() =>
  (Math.max(0, shadowingState.gapRemainMs) / 1000).toFixed(1) + "s",
);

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
  if (props.localSection < sectionEpisodes.value.length - 1) {
    const nextStory = storyRef(storyIndex.value + 1)?.story;
    if (nextStory) {
      return {
        href: `listen/${props.lessonId}/${props.localSection + 1}`,
        label: nextStory.label || "下一节",
      };
    }
  }
  return {
    href: stepUrl(props.lessonId, 4),
    label: flowLabels[4],
  };
});

function onSeek(targetIdx) {
  resetLoopSingleClip();
  stopSound();
  selectSentence(targetIdx, true);
}

function onPlay(mode) {
  const cur = uiState.listening;
  if (!cur || !stageAudioAvailable.value) return;
  const { ids: clipIds, index, repeat, gap, from, to } = cur;
  const sameModeActive =
    mode === "hear"
      ? isHearing.value && !isChaining.value
      : isChaining.value;
  if (sameModeActive) {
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
  const rate = cur.slow ? 0.75 : currentSpeed.value;
  toggleAudio(
    Array(repeat || 1).fill(slice).flat(),
    rate,
    "",
    false,
    gap || 0,
  );
}

function onTogglePace() {
  if (!uiState.listening) return;
  const nextSlow = !uiState.listening.slow;
  uiState.listening.slow = nextSlow;
  const nextRate = nextSlow ? 0.75 : voices.speed <= 0.75 ? 1 : voices.speed;
  currentSpeed.value = nextRate;
  setPlaybackRate(nextRate);
}

function onSelectSpeed(rate) {
  if (!uiState.listening) return;
  currentSpeed.value = rate;
  uiState.listening.slow = rate <= 0.75;
  setPlaybackRate(rate);
}

function onCycleSpeed() {
  const pos = speeds.indexOf(liveSpeed.value);
  onSelectSpeed(speeds[(pos + 1) % speeds.length]);
}

const onToggleLoopSingle = () => toggleLoopSingleClip();
const onToggleShadowing = () => setShadowingEnabled(!shadowingState.enabled);

function onSelectShadowingMultiplier(mult) {
  if (mult === 0) return setShadowingEnabled(false);
  setShadowingMultiplier(mult);
  setShadowingEnabled(true);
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
  if (!uiState.listening || !stageAudioAvailable.value) return;
  clearAdvance();
  uiState.listening.write = !uiState.listening.write;
  if (!uiState.listening.write) {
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
            v-if="platformMobileRef && stageAudioAvailable"
            type="button"
            class="phone-next ear-next"
            :aria-pressed="String(Boolean(l?.write))"
            @click.stop="onToggleWrite"
          >{{ l?.write ? "盲听" : "听写" }}</button>
        </div>

        <p v-if="!stageAudioAvailable" class="preview-audio-banner" data-no-lookup>
          本等级配音制作中 · 可逐句切换并点选「原文」「译文」进行文本精听演练
        </p>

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
            v-if="stageAudioAvailable"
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
            v-if="stageAudioAvailable"
            type="button"
            data-do="chain"
            data-vue-managed="1"
            :aria-pressed="String(isChaining)"
            @click.stop="onPlay('chain')"
          >{{ chainLabel }}</button>
          <button
            v-if="stageAudioAvailable"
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
          <template v-if="hasStory && stageAudioAvailable">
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

        <div v-if="stageAudioAvailable && !l?.write" class="ear-shadow-strip" data-no-lookup>
          <button
            type="button" class="ear-micro-pill" data-do="loop-single" data-vue-managed="1"
            :aria-pressed="String(audioState.loopSingleClip)" @click.stop="onToggleLoopSingle"
          >{{ audioState.loopSingleClip ? "单句复读 · 开" : "单句复读" }}</button>
          <button
            type="button" class="ear-micro-pill" data-do="shadow-toggle" data-vue-managed="1"
            :aria-pressed="String(shadowingState.enabled)" @click.stop="onToggleShadowing"
          >{{ shadowingState.enabled ? "影读 " + formatSpeed(shadowingState.gapMultiplier) : "影读留白" }}</button>
          <button
            type="button" class="ear-micro-pill" data-do="speed-cycle" data-vue-managed="1"
            :aria-pressed="String(liveSpeed !== 1)"
            :aria-label="'切换语速，当前 ' + formatSpeed(liveSpeed)" @click.stop="onCycleSpeed"
          >倍速 {{ formatSpeed(liveSpeed) }}</button>
        </div>

        <div v-if="isShadowingGapActive" class="shadow-gap-bar" role="status" aria-live="polite" data-no-lookup>
          <div class="shadow-gap-head">
            <span class="shadow-gap-label">
              <i class="shadow-gap-dot" :class="{ paused: shadowingState.paused }" aria-hidden="true"></i>
              {{ shadowingState.paused ? "留白已暂停" : "请开口跟读" }} · {{ gapRemainLabel }}
            </span>
            <div class="shadow-gap-actions">
              <button type="button" class="shadow-gap-btn" @click.stop="toggleShadowingPause">{{ shadowingState.paused ? "继续" : "暂停" }}</button>
              <button type="button" class="shadow-gap-btn primary" @click.stop="skipShadowingGap">跳过</button>
            </div>
          </div>
          <div class="shadow-gap-track" aria-hidden="true"><i :style="{ width: gapProgressPct + '%' }"></i></div>
        </div>

        <div class="loop-settings" :hidden="!l?.tools">
          <template v-if="hasStory && l">
            <div>
              倍速
              <button v-for="v in speeds" :key="v" type="button" :aria-pressed="String(liveSpeed === v)" @click.stop="onSelectSpeed(v)">{{ formatSpeed(v) }}</button>
            </div>
            <div>
              影读
              <button type="button" :aria-pressed="String(!shadowingState.enabled)" @click.stop="onSelectShadowingMultiplier(0)">关</button>
              <button
                v-for="m in SHADOWING_MULTIPLIERS" :key="m" type="button"
                :aria-pressed="String(shadowingState.enabled && shadowingState.gapMultiplier === m)"
                @click.stop="onSelectShadowingMultiplier(m)"
              >{{ formatSpeed(m) }}</button>
            </div>
            <div>
              循环
              <button v-for="n in [1, 2, 3, 5]" :key="n" type="button" :data-do="'repeat:' + n" :aria-pressed="String(l.repeat === n)" @click.stop="onSetRepeat(n)">{{ n }} 次</button>
            </div>
            <div>
              留白
              <button v-for="n in [0, 1, 2, 4]" :key="n" type="button" :data-do="'pause-gap:' + n" :aria-pressed="String(l.gap === n)" @click.stop="onSetGap(n)">{{ n ? n + " 秒" : "无" }}</button>
            </div>
            <div>
              选段
              <button type="button" data-do="loop-a" :aria-pressed="String(l.from != null)" @click.stop="onLoopRange('a')">A · {{ l.from == null ? "起句" : l.from + 1 }}</button>
              <button type="button" data-do="loop-b" :aria-pressed="String(l.to != null)" @click.stop="onLoopRange('b')">B · {{ l.to == null ? "末句" : l.to + 1 }}</button>
              <button type="button" data-do="loop-clear" aria-pressed="false" @click.stop="onLoopRange('clear')">清除</button>
            </div>
          </template>
        </div>

        <div class="dictate" :hidden="!l?.write || !stageAudioAvailable" data-no-lookup>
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
            <div class="dictate-stage" @click="selectDictateSlot(activeSlotIndex)">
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
              <div class="dictate-canvas" @mousedown.prevent @click.stop="selectDictateSlot(activeSlotIndex)">
                <textarea
                  ref="dictateInputRef"
                  rows="1"
                  lang="ja"
                  aria-label="听写本句"
                  autocomplete="off"
                  spellcheck="false"
                  placeholder="听音输入假名"
                  @focus="dictateFocused = true"
                  @blur="onDictateBlur"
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
                  <span
                    v-for="(slot, si) in dictateSlots"
                    :key="si"
                    class="d-slot-wrap"
                  ><span v-if="slot.punctBefore" class="d-punct-before">{{ slot.punctBefore }}</span><div
                      role="textbox"
                      class="d-slot"
                      :class="{ active: slot.isActive, done: slot.isDone, empty: !slot.filled }"
                      :style="{ '--slots': slot.kanaLen }"
                      @mousedown.prevent.stop="onSlotMouseDown(si, $event)"
                      @click.stop="onSlotClick(si, $event)"
                    ><span v-if="slot.caretPos === 0" class="d-caret" aria-hidden="true"></span><template v-for="(ch, ci) in slot.chars" :key="ci"><span
                        class="d-ch"
                      >{{ ch }}</span><span v-if="slot.caretPos === ci + 1" class="d-caret" aria-hidden="true"></span></template></div><span v-if="slot.punct" class="d-punct-mark">{{ slot.punct }}</span></span>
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
          v-if="platformMobileRef && stageAudioAvailable"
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
      <div v-else class="actions section-next">
        <a class="btn primary" :href="'#' + stepUrl(lessonId, 4)">
          {{ flowLabels[4] }}<AppIcon name="arrow" />
        </a>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.preview-audio-banner {
  margin: 0;
  padding: 10px 14px;
  border-radius: var(--radius-md);
  background: var(--accent-soft);
  color: var(--accent-text);
  font-size: 13px;
  line-height: 1.5;
  text-align: center;
}
.ear-shadow-strip {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  margin-top: 8px;
}
.ear-micro-pill {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 0;
  min-height: 34px;
  padding: 6px;
  border-radius: var(--radius-md);
  background: var(--surface-raised);
  color: var(--subtle-text);
  font-size: 12.5px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  line-height: 1.1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: background 0.14s ease, color 0.14s ease, box-shadow 0.14s ease;
  &::after { content: ""; position: absolute; inset: -4px 0; }
  &[aria-pressed="true"] { background: var(--accent-soft); color: var(--accent-text); font-weight: 600; }
  &:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
}
.shadow-gap-bar {
  display: grid;
  gap: 8px;
  margin-top: 10px;
  padding: 10px 12px;
  border-radius: var(--radius-md);
  background: var(--accent-soft);
}
.shadow-gap-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}
.shadow-gap-label {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  font-size: 13px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--accent-text);
  white-space: nowrap;
}
.shadow-gap-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--primary-fill);
  flex: none;
  animation: shadow-pulse 1.1s ease-in-out infinite;
  &.paused { animation: none; opacity: 0.45; }
}
.shadow-gap-actions { display: inline-flex; align-items: center; gap: 6px; flex: none; }
.shadow-gap-btn {
  position: relative;
  padding: 4px 10px;
  border-radius: var(--radius-sm);
  background: var(--control-thumb);
  color: var(--subtle-text);
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
  &::after { content: ""; position: absolute; inset: -6px -2px; }
  &.primary { background: var(--primary-fill); color: var(--text-on-accent); }
}
.shadow-gap-track {
  height: 3px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--accent-text) 18%, transparent);
  overflow: hidden;
  > i { display: block; height: 100%; border-radius: inherit; background: var(--primary-fill); transition: width 55ms linear; }
}
@keyframes shadow-pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.35; transform: scale(0.82); }
}
@media (prefers-reduced-motion: reduce) {
  .shadow-gap-dot { animation: none; }
}
</style>
