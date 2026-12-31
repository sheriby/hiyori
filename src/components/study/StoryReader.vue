<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import AppIcon from "../AppIcon.vue";
import SentenceBreakdown from "../SentenceBreakdown.vue";
import GlossaryPanel from "./GlossaryPanel.vue";
import ShadowingBar from "./ShadowingBar.vue";
import { icon } from "../../utils/icons.ts";
import { tokenIndexVersion } from "../../utils/tokenLoader.ts";
import { n5ContentVersion } from "../../utils/n5ContentLoader.ts";
import { passageVersion } from "../../utils/passageLoader.ts";
import { isPreviewStage, owners } from "../../stores/courseStore.ts";
import {
  cycleReaderFontScale,
  lastLocation,
  platformMobileRef,
  progressVersion,
  READER_FONT_LABELS,
  readerSettings,
  uiState,
} from "../../stores/useAppStore.ts";
import {
  audioState,
  resetLoopSingleClip,
  setShadowingEnabled,
  shadowingState,
  stopSound,
  toggleAudio,
  updatePlayback,
  voices,
} from "../../stores/useAudioStore.ts";
import { clearLine, inspectLine } from "../../services/breakdown.ts";
import { followLine } from "../../services/pagination.ts";
import { openStudyTool } from "../../services/readerViews.ts";
import { runSectionPhase, togglePreviewReading } from "../../services/studyFlow.ts";
import { groupTest } from "../../features/quiz/quizLogic.ts";
import {
  buildGlossaryData,
  buildRenderedLines,
  isClipPlaying,
  resolveSceneMeta,
  resolveViewMeta,
  type ReaderMode,
  type SectionAction,
} from "./readerHelpers.ts";

const props = withDefaults(
  defineProps<{
    mode: ReaderMode;
    lessonId: number;
    storyIndex?: number;
    sectionIndex?: number;
    sectionAction?: (SectionAction & { primary?: boolean }) | null;
    hideChapterBar?: boolean;
  }>(),
  {
    storyIndex: 0,
    sectionIndex: 0,
    sectionAction: null,
    hideChapterBar: false,
  },
);

const sceneLinesRef = ref<HTMLElement | null>(null);
const storyTabsRef = ref<HTMLElement | null>(null);
const introRef = ref<HTMLElement | null>(null);
const glossSheetOpen = ref(false);
const locatedLine = ref(-1);
const introCollapsible = ref(false);
const introExpanded = ref(false);

const iconSpeaker = icon("speaker");
const isMobile = computed(() => platformMobileRef.value);
const readerFontScale = computed(() => readerSettings.fontScale || 1);
const readerFontLabel = computed(() => READER_FONT_LABELS[readerFontScale.value] || "标准");
const READER_FONT_COMPACT: Record<number, string> = { 0.9: "A−", 1: "Aa", 1.15: "A+", 1.3: "A++" };
const readerFontCompact = computed(() => READER_FONT_COMPACT[readerFontScale.value] || "Aa");
const stageAudioAvailable = computed(
  () => !isPreviewStage(owners.l[props.lessonId] ?? 0),
);
const sceneMeta = computed(() => resolveSceneMeta(props));
const viewMeta = computed(() =>
  resolveViewMeta(props, sceneMeta.value, {
    route: uiState.route,
    showRuby: uiState.showRuby,
    rubyMode: readerSettings.mode,
    isMobile: isMobile.value,
  }),
);
const sceneClips = computed(() =>
  sceneMeta.value.clipsKey ? sceneMeta.value.clipsKey.split(",").filter(Boolean) : [],
);
const isChainActive = computed(
  () =>
    !audioState.activePreview &&
    Boolean(sceneMeta.value.clipsKey) &&
    (audioState.activeAudio === sceneMeta.value.clipsKey ||
      (audioState.activeAudio.includes(",") &&
        sceneClips.value.includes(audioState.activeClip))),
);
const isSlowPlaying = computed(
  () => isChainActive.value && audioState.activeRate === 0.75,
);
const isPlaying = computed(() => isChainActive.value && !isSlowPlaying.value);
const hasBreakdown = computed(
  () =>
    props.mode === "story" &&
    !!uiState.breakdown &&
    uiState.breakdown.s === props.storyIndex,
);

const isLinePlaying = (clip: string) => isClipPlaying(audioState, clip);
const isLineSelected = (j: number) =>
  props.mode === "story" &&
  uiState.chosenLine?.s === props.storyIndex &&
  uiState.chosenLine?.j === j;

const renderedLines = computed(() => {
  void readerSettings.mode;
  void uiState.showRuby;
  void progressVersion.value;
  void tokenIndexVersion.value;
  void n5ContentVersion.value;
  void passageVersion.value;
  return buildRenderedLines({
    mode: props.mode,
    story: sceneMeta.value.story,
    storyIndex: props.storyIndex,
    lessonId: props.lessonId,
    passageK: sceneMeta.value.passageK,
    passageIsDialog: sceneMeta.value.passageIsDialog,
    showRuby: uiState.showRuby,
  });
});

const glossaryData = computed(() =>
  buildGlossaryData({
    mode: props.mode,
    story: sceneMeta.value.story,
    storyIndex: props.storyIndex,
    lessonId: props.lessonId,
    sectionIndex: props.sectionIndex,
    passageK: sceneMeta.value.passageK,
  }),
);

function measureIntro() {
  introExpanded.value = false;
  introCollapsible.value = false;
  if (!isMobile.value || !sceneMeta.value.storyNote) return;
  nextTick(() => {
    const el = introRef.value;
    if (!el) return;
    const lineHeight = parseFloat(getComputedStyle(el).lineHeight) || 19.5;
    introCollapsible.value = el.scrollHeight > lineHeight * 2.4;
  });
}

function toggleIntro() {
  if (!introCollapsible.value) return;
  introExpanded.value = !introExpanded.value;
}

function onIntroKeydown(e: KeyboardEvent) {
  if (!introCollapsible.value) return;
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    toggleIntro();
  }
}

function scrollActiveTabIntoView() {
  const tabs = storyTabsRef.value;
  const active = tabs?.querySelector<HTMLElement>(".chosen");
  if (!tabs || !active || !active.offsetParent) return;
  if (typeof active.scrollIntoView === "function") {
    active.scrollIntoView({ block: "nearest", inline: "center" });
  } else if (tabs.scrollWidth > tabs.clientWidth) {
    tabs.scrollLeft = active.offsetLeft - tabs.offsetLeft - 12;
  }
}

function syncPickedTokens() {
  const list = sceneLinesRef.value;
  if (!list) return;
  list.querySelectorAll(".picked").forEach((el) => el.classList.remove("picked"));
  const bd = uiState.breakdown;
  if (!bd || props.mode !== "story" || bd.s !== props.storyIndex) return;
  const line = list.children[bd.j];
  const chunk = bd.pickedChunk;
  if (!line || !chunk) return;
  for (let idx = chunk.start; idx <= chunk.end; idx++) {
    line
      .querySelectorAll('[data-token="' + idx + '"]')
      .forEach((el) => el.classList.add("picked"));
  }
}

function onLineClick(e: MouseEvent, j: number) {
  if (props.mode !== "story") return;
  const target = e.target as Element | null;
  if (
    e.detail >= 2 ||
    target?.closest?.("button") ||
    window.getSelection?.()?.toString()
  ) {
    return;
  }
  e.stopPropagation();
  const tokenEl = target?.closest?.<HTMLElement>("[data-token]");
  const k = tokenEl?.dataset?.token != null ? +tokenEl.dataset.token : -1;
  locatedLine.value = -1;
  inspectLine(j, k);
}

function openGlossSheet() {
  clearLine();
  glossSheetOpen.value = true;
}

function onChainButtonClick(e: MouseEvent, slow: boolean) {
  if ((slow && isSlowPlaying.value) || (!slow && isPlaying.value)) {
    e.stopPropagation();
    stopSound();
  }
}

function onLineAudioClick(e: MouseEvent, j: number) {
  const clip = sceneClips.value[j];
  if (!clip) return;
  if (shadowingState.enabled && !audioState.loopSingleClip) {
    if (isLinePlaying(clip)) {
      e.stopPropagation();
      stopSound();
      return;
    }
    const tail = sceneClips.value.slice(j);
    if (tail.length > 1) {
      e.stopPropagation();
      const rate = audioState.activeAudio
        ? audioState.activeRate
        : audioState.preferredRate || voices.speed;
      toggleAudio(tail, rate);
    }
  }
}

function resetStoryShadowing() {
  const shouldStop =
    shadowingState.enabled ||
    audioState.loopSingleClip ||
    shadowingState.phase === "gap";
  setShadowingEnabled(false);
  resetLoopSingleClip();
  if (shouldStop) stopSound();
}

function onLocate(lineIndex: number) {
  const box = sceneLinesRef.value;
  stopSound();
  locatedLine.value = lineIndex;
  nextTick(() => {
    const line = box?.children[lineIndex] as HTMLElement | undefined;
    if (box && line) followLine(box, line);
  });
}

function syncSceneState() {
  locatedLine.value = -1;
  glossSheetOpen.value = false;
  measureIntro();
  nextTick(() => {
    scrollActiveTabIntoView();
    const list = sceneLinesRef.value;
    const panel = list?.closest?.(".story-panel");
    if (
      props.mode === "story" &&
      lastLocation?.scene &&
      String(lastLocation.scene) === String(props.storyIndex) &&
      list
    ) {
      const target =
        list.scrollHeight > list.clientHeight + 1 ? list : panel || list;
      target.scrollTop = lastLocation.scroll || 0;
    } else {
      if (list) list.scrollTop = 0;
      if (panel) panel.scrollTop = 0;
    }
    if (
      props.mode === "story" &&
      uiState.chosenLine &&
      uiState.chosenLine.s === props.storyIndex
    ) {
      inspectLine(uiState.chosenLine.j, uiState.chosenLine.k);
    } else if (uiState.chosenLine || uiState.breakdown) {
      clearLine();
    }
    syncPickedTokens();
    updatePlayback();
  });
}

watch(
  () => [props.mode, props.lessonId, props.storyIndex, props.sectionIndex],
  () => {
    resetStoryShadowing();
    syncSceneState();
  },
);
watch(
  () => [
    uiState.showTrans,
    uiState.showRuby,
    readerSettings.mode,
    uiState.breakdown,
  ],
  () =>
    nextTick(() => {
      syncPickedTokens();
      updatePlayback();
    }),
);
watch(
  () => audioState.activeClip,
  (clip) => {
    if (!clip) return;
    locatedLine.value = -1;
    if (sceneClips.value.includes(clip)) {
      nextTick(() => {
        const box = sceneLinesRef.value;
        const active = box?.querySelector<HTMLElement>(".current");
        if (box && active) followLine(box, active, true);
      });
    }
  },
);
watch(hasBreakdown, (open) => {
  if (open) glossSheetOpen.value = false;
});
watch(isMobile, () => measureIntro());
onMounted(() => syncSceneState());
onBeforeUnmount(() => resetStoryShadowing());
</script>

<template>
  <div class="narrow wide-study reader" data-vue-managed="1">
    <div v-if="sceneMeta.showChapterBar" class="chapter-bar">
      <div ref="storyTabsRef" class="story-tabs">
        <a
          v-for="(ep, j) in sceneMeta.episodeList"
          :key="j"
          :href="'#' + viewMeta.storyRoute + '/' + sceneMeta.storyLessonId + '/' + j"
          :class="{ chosen: j === sceneMeta.local }"
          >{{ ep.label }}</a
        >
      </div>
      <div class="actions story-next">
        <a
          v-if="sceneMeta.local > 0"
          class="btn"
          :href="'#' + viewMeta.storyRoute + '/' + sceneMeta.storyLessonId + '/' + (sceneMeta.local - 1)"
          >上一篇</a
        >
        <a v-if="viewMeta.nextChapterLink" class="btn primary" :href="viewMeta.nextChapterLink.href">
          <span v-if="viewMeta.nextChapterLink.isEpisode">{{ viewMeta.nextChapterLink.label }}</span>
          <template v-else>{{ viewMeta.nextChapterLink.label }}</template>
          <AppIcon name="arrow" />
        </a>
      </div>
    </div>

    <div class="reading-desk">
      <section class="panel story-panel" :data-book="sceneMeta.bookKey">
        <template v-if="mode === 'story'">
          <div class="story-head">
            <h2 lang="ja" v-html="viewMeta.titleHtml"></h2>
            <div v-if="isMobile" class="story-actions">
              <div v-if="stageAudioAvailable" class="read-controls">
                <button
                  type="button"
                  class="btn primary"
                  :class="{ playing: isPlaying }"
                  :data-do="'story:' + storyIndex"
                  data-vue-managed="1"
                  :aria-pressed="isPlaying"
                  @click="onChainButtonClick($event, false)"
                >
                  <AppIcon :name="isPlaying ? 'stop' : 'play'" />
                  {{ isPlaying ? "停止" : "连播" }}
                </button>
                <button
                  type="button"
                  class="btn"
                  :class="{ playing: isSlowPlaying }"
                  :data-do="'story-slow:' + storyIndex"
                  data-vue-managed="1"
                  :aria-pressed="isSlowPlaying"
                  @click="onChainButtonClick($event, true)"
                >
                  {{ isSlowPlaying ? "停止" : "慢速" }}
                </button>
              </div>
              <div class="read-switches">
                <button
                  type="button"
                  data-do="trans"
                  :title="(uiState.showTrans ? '隐藏' : '显示') + '译文'"
                  :aria-pressed="uiState.showTrans"
                >译文</button>
                <button
                  type="button"
                  data-do="ruby"
                  :title="(readerSettings.mode !== 3 ? '隐藏' : '显示') + viewMeta.rubyLabel"
                  :aria-pressed="readerSettings.mode !== 3"
                >{{ viewMeta.rubyLabel }}</button>
                <button
                  type="button"
                  class="reader-font-btn"
                  data-reader-font
                  :aria-pressed="readerFontScale !== 1"
                  :title="`切换阅读字号（当前：${readerFontLabel}）`"
                  :aria-label="`阅读字号 ${readerFontLabel}`"
                  @click="cycleReaderFontScale"
                >{{ readerFontCompact }}</button>
              </div>
            </div>
            <div v-else class="read-controls">
              <template v-if="stageAudioAvailable">
                <button
                  type="button"
                  class="btn primary"
                  :class="{ playing: isPlaying }"
                  :data-do="'story:' + storyIndex"
                  data-vue-managed="1"
                  :aria-pressed="isPlaying"
                  @click="onChainButtonClick($event, false)"
                >
                  <template v-if="isPlaying">■ 停止</template>
                  <template v-else><AppIcon name="play" />连播</template>
                </button>
                <button
                  type="button"
                  class="btn"
                  :class="{ playing: isSlowPlaying }"
                  :data-do="'story-slow:' + storyIndex"
                  data-vue-managed="1"
                  :aria-pressed="isSlowPlaying"
                  @click="onChainButtonClick($event, true)"
                >
                  {{ isSlowPlaying ? "■ 停止" : "慢速" }}
                </button>
              </template>
              <div class="read-switches">
                <button
                  type="button"
                  data-do="trans"
                  :title="(uiState.showTrans ? '隐藏' : '显示') + '译文'"
                  :aria-pressed="uiState.showTrans"
                >译文</button>
                <button
                  type="button"
                  data-do="ruby"
                  :title="(readerSettings.mode !== 3 ? '隐藏' : '显示') + viewMeta.rubyLabel"
                  :aria-pressed="readerSettings.mode !== 3"
                >{{ viewMeta.rubyLabel }}</button>
                <button
                  type="button"
                  class="reader-font-btn"
                  data-reader-font
                  :aria-pressed="readerFontScale !== 1"
                  :title="`切换阅读字号（当前：${readerFontLabel}）`"
                  :aria-label="`阅读字号 ${readerFontLabel}`"
                  @click="cycleReaderFontScale"
                >{{ readerFontCompact }}</button>
              </div>
            </div>
          </div>

          <p
            v-if="sceneMeta.storyNote"
            ref="introRef"
            class="scene-intro"
            data-bound="1"
            :class="{ collapsible: introCollapsible, expanded: introExpanded }"
            :role="introCollapsible ? 'button' : undefined"
            :tabindex="introCollapsible ? 0 : undefined"
            :aria-expanded="introCollapsible ? introExpanded : undefined"
            :aria-label="introCollapsible ? (introExpanded ? '收起场景导语' : '展开场景导语') : undefined"
            @click="toggleIntro"
            @keydown="onIntroKeydown"
          >
            {{ sceneMeta.storyNote }}
          </p>
        </template>

        <template v-else-if="mode === 'lesson'">
          <div class="panel-head">
            <div>
              <span class="en">LESSON {{ sceneMeta.lessonNum }}</span>
              <h2 lang="ja" v-html="viewMeta.titleHtml"></h2>
            </div>
          </div>
          <div class="actions">
            <template v-if="stageAudioAvailable">
              <button
                type="button"
                class="btn primary"
                :class="{ playing: isPlaying }"
                :data-do="'dialog:' + lessonId"
                data-vue-managed="1"
                :aria-pressed="isPlaying"
                @click="onChainButtonClick($event, false)"
              >
                <template v-if="isPlaying">■ 停止播放</template>
                <template v-else><AppIcon name="play" />播放对话</template>
              </button>
              <button
                type="button"
                class="btn"
                :class="{ playing: isSlowPlaying }"
                :data-do="'slow:' + lessonId"
                data-vue-managed="1"
                :aria-pressed="isSlowPlaying"
                @click="onChainButtonClick($event, true)"
              >
                {{ isSlowPlaying ? "■ 停止播放" : "慢速 0.75×" }}
              </button>
            </template>
            <button type="button" class="btn" data-do="trans">
              {{ uiState.showTrans ? "隐藏译文" : "显示译文" }}
            </button>
            <button type="button" class="btn" data-do="ruby">
              {{ uiState.showRuby ? "隐藏假名" : "显示假名" }}
            </button>
            <button
              type="button"
              class="btn"
              data-reader-font
              :aria-label="`阅读字号 ${readerFontLabel}`"
              @click="cycleReaderFontScale"
            >字号 · {{ readerFontLabel }}</button>
          </div>
        </template>

        <template v-else>
          <div class="panel-head">
            <h2>{{ sceneMeta.passageIsDialog ? "情景对话" : "短文精读" }}</h2>
            <span class="en">{{ sceneMeta.passageGrammarHeader }}</span>
          </div>
          <div class="actions">
            <template v-if="stageAudioAvailable">
              <button
                type="button"
                class="btn primary"
                :class="{ playing: isPlaying }"
                :data-do="'passage:' + sceneMeta.passageK"
                data-vue-managed="1"
                :aria-pressed="isPlaying"
                @click="onChainButtonClick($event, false)"
              >
                <template v-if="isPlaying">■ 停止播放</template>
                <template v-else><AppIcon name="play" /> 连播</template>
              </button>
              <button
                type="button"
                class="btn"
                :class="{ playing: isSlowPlaying }"
                :data-do="'passage-slow:' + sceneMeta.passageK"
                data-vue-managed="1"
                :aria-pressed="isSlowPlaying"
                @click="onChainButtonClick($event, true)"
              >
                {{ isSlowPlaying ? "■ 停止播放" : "慢速" }}
              </button>
            </template>
            <button type="button" class="btn" data-do="trans">
              {{ uiState.showTrans ? "隐藏译文" : "显示译文" }}
            </button>
            <button type="button" class="btn" data-do="ruby">
              {{ uiState.showRuby ? "隐藏假名" : "显示假名" }}
            </button>
            <button
              type="button"
              class="btn"
              data-reader-font
              :aria-label="`阅读字号 ${readerFontLabel}`"
              @click="cycleReaderFontScale"
            >字号 · {{ readerFontLabel }}</button>
          </div>
        </template>

        <ShadowingBar
          v-if="stageAudioAvailable && sceneClips.length"
          :clips="sceneClips"
          compact
        />

        <div
          ref="sceneLinesRef"
          class="scene-lines"
          :class="{ 'hover-kana': viewMeta.isHoverKana, 'is-scaled': readerFontScale !== 1 }"
          :style="{ '--reader-font-scale': String(readerFontScale) }"
          :data-scene="mode === 'story' ? storyIndex : undefined"
        >
          <div
            v-for="(row, j) in (renderedLines as any[])"
            :key="row.key"
            class="dialogline"
            :class="[
              row.turnClass,
              {
                current: isLinePlaying(row.clip) || locatedLine === j,
                selected: isLineSelected(j),
                'same-speaker': isMobile && row.isChatDialogue && row.sameSpeaker,
              },
            ]"
            @click="onLineClick($event, j)"
          >
            <template v-if="isMobile && row.isChatDialogue">
              <div>
                <div class="jp" lang="ja" v-html="row.jpHtml"></div>
                <div v-if="uiState.showTrans" class="hint" v-html="row.zhHtml"></div>
              </div>
              <button
                v-if="stageAudioAvailable"
                type="button"
                class="linkbtn chat-avatar"
                :class="{ 'guest-avatar': !row.avatar, playing: isLinePlaying(row.clip) }"
                :data-do="'audio:' + row.clip"
                :aria-label="row.speakerName + '，' + row.audioLabel"
                :aria-pressed="isLinePlaying(row.clip)"
                @click="onLineAudioClick($event, j)"
              >
                <img v-if="row.avatar" :src="row.avatar" alt="" />
                <span v-else aria-hidden="true">{{ row.guestInitial }}</span>
              </button>
              <span
                v-else
                class="chat-avatar"
                :class="{ 'guest-avatar': !row.avatar }"
                aria-hidden="true"
              >
                <img v-if="row.avatar" :src="row.avatar" alt="" />
                <span v-else>{{ row.guestInitial }}</span>
              </span>
            </template>
            <template v-else>
              <span class="speaker">
                <img
                  v-if="row.avatar && !isMobile"
                  :src="row.avatar"
                  :alt="row.speakerName"
                  :title="row.speakerName"
                />
                <template v-else>{{ row.speakerName }}</template>
              </span>
              <div>
                <div class="jp" lang="ja" v-html="row.jpHtml"></div>
                <div v-if="uiState.showTrans" class="hint" v-html="row.zhHtml"></div>
              </div>
              <button
                v-if="stageAudioAvailable"
                type="button"
                class="linkbtn"
                :class="{ playing: isLinePlaying(row.clip) }"
                :data-do="'audio:' + row.clip"
                :aria-label="row.audioLabel"
                :aria-pressed="isLinePlaying(row.clip)"
                @click="onLineAudioClick($event, j)"
                v-html="iconSpeaker"
              ></button>
            </template>
          </div>
        </div>

        <div class="story-foot">
          <template v-if="mode === 'story'">
            <div class="reader-tools">
              <button
                v-if="isMobile"
                type="button"
                class="touch-gloss"
                aria-haspopup="dialog"
                :aria-expanded="glossSheetOpen"
                @click="openGlossSheet"
              >速查</button>
              <button v-if="sceneMeta.story?.reply" type="button" :data-do="'reply:' + storyIndex" @click="openStudyTool('reply', storyIndex)">
                接话练习
              </button>
              <button v-if="sceneMeta.story?.tip" type="button" :data-do="'tips:' + storyIndex" @click="openStudyTool('tips', storyIndex)">
                提示
              </button>
            </div>
            <a
              v-if="viewMeta.showPhoneNext && viewMeta.nextChapterLink"
              class="phone-next"
              :href="viewMeta.nextChapterLink.href"
              :aria-label="viewMeta.nextChapterLink.label"
            >
              <AppIcon name="chev" />
            </a>
            <button
              v-if="sectionAction"
              type="button"
              class="btn"
              :class="{ primary: sectionAction.primary }"
              :data-do="sectionAction.action"
              @click="sectionAction.action === 'close-reading' ? togglePreviewReading(false) : runSectionPhase(sectionAction.action, groupTest)"
              v-html="sceneMeta.sectionActionHtml"
            ></button>
          </template>
          <template v-else-if="mode === 'lesson'">
            <div v-if="isMobile" class="reader-tools">
              <button
                type="button"
                class="touch-gloss"
                aria-haspopup="dialog"
                :aria-expanded="glossSheetOpen"
                @click="openGlossSheet"
              >速查</button>
            </div>
            <a class="btn" :href="'#flash/lesson/' + lessonId">本课词句</a>
            <a class="btn primary" :href="sceneMeta.lessonNextLink.href">
              {{ sceneMeta.lessonNextLink.label }}<AppIcon name="arrow" />
            </a>
          </template>
          <template v-else>
            <div v-if="isMobile" class="reader-tools">
              <button
                type="button"
                class="touch-gloss"
                aria-haspopup="dialog"
                :aria-expanded="glossSheetOpen"
                @click="openGlossSheet"
              >速查</button>
            </div>
            <button
              v-if="sectionAction"
              type="button"
              class="btn"
              :class="{ primary: sectionAction.primary }"
              :data-do="sectionAction.action"
              @click="sectionAction.action === 'close-reading' ? togglePreviewReading(false) : runSectionPhase(sectionAction.action, groupTest)"
              v-html="sceneMeta.sectionActionHtml"
            ></button>
          </template>
        </div>
      </section>

      <GlossaryPanel
        v-show="!hasBreakdown"
        :book-key="sceneMeta.glossaryBookKey"
        :items="glossaryData.items"
        :show-bookmarks="mode === 'lesson'"
        :listening-cue-html="glossaryData.cueHtml"
        :footer-html="glossaryData.footerHtml"
        :sheet-open="glossSheetOpen"
        @close-sheet="glossSheetOpen = false"
        @locate="onLocate"
      />

      <aside class="panel detail-pane" :hidden="!hasBreakdown" data-vue-managed="1">
        <SentenceBreakdown v-if="hasBreakdown" inline />
      </aside>
    </div>
  </div>
</template>

<style scoped lang="scss">
.scene-lines.is-scaled {
  :deep(.dialogline .jp) {
    font-size: calc(1em * var(--reader-font-scale));
    line-height: calc(1.9 + (var(--reader-font-scale) - 1) * 0.35);
  }
  :deep(.dialogline .hint) {
    font-size: calc(0.88em * var(--reader-font-scale));
    line-height: 1.6;
  }
}
</style>
