<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import AppIcon from "../AppIcon.vue";
import { Drills } from "../../domain/drills.ts";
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

function onDictateInput(event) {
  dictateText.value = event.target.value;
  resizeDictate();
}

function onDictateKeydown(event) {
  if (event.isComposing || event.shiftKey) return;
  event.preventDefault();
  checkDictation();
}

onMounted(() => {
  const input = dictateInputRef.value;
  if (input) {
    bindRomajiInput(input, false, (val) => {
      dictateText.value = val;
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
  dictateResult.value = "";
  dictateOk.value = null;
  dictateDiff.value = [];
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
  const raw = dictateInputRef.value?.value ?? dictateText.value;
  const converted = convertRomaji(raw, false);
  dictateText.value = converted;
  if (dictateInputRef.value && dictateInputRef.value.value !== converted) {
    dictateInputRef.value.value = converted;
  }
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
          <a
            v-if="platformMobileRef && nextTarget"
            class="phone-next ear-next"
            :href="'#' + nextTarget.href"
            :aria-label="nextTarget.label"
          ><span>下一节</span><AppIcon name="chev" /></a>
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
          <form @submit.prevent.stop="checkDictation">
            <textarea
              ref="dictateInputRef"
              rows="1"
              :value="dictateText"
              lang="ja"
              aria-label="听写本句"
              autocomplete="off"
              spellcheck="false"
              placeholder="听写本句（罗马音转假名，, . 转 、。）"
              @input="onDictateInput"
              @keydown.enter="onDictateKeydown"
            ></textarea>
            <button type="submit" class="btn">核对</button>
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
        <button type="button" class="btn" data-do="section-grammar">回看精讲</button>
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
