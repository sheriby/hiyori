<script setup lang="ts">
import { computed, ref, watch } from "vue";
import AppIcon from "../../components/AppIcon.vue";
import ConjugationStrip from "../../components/ConjugationStrip.vue";
import PitchAccent from "../../components/PitchAccent.vue";
import { lookupPitch } from "../../utils/pitch.ts";
import { Review } from "../../domain/review.ts";
import {
  classifyWord,
  conjugateAdj,
  conjugateVerb,
  hasWordGuide,
  verbDictForm,
  type AdjSubKind,
  type VerbSubKind,
} from "../../domain/wordGuide.ts";
import { esc, passageText, wordLabel } from "../../utils/text.ts";
import { levelOf, localId, owners, WORDS } from "../../stores/courseStore.ts";
import {
  cardClip,
  db,
  platform,
  platformMobileRef,
  progressVersion,
  uiState,
} from "../../stores/useAppStore.ts";
import { audioState, isPreviewClip } from "../../stores/useAudioStore.ts";
import { grade, gradeRating } from "../../services/flashcards.ts";
import { learnNext, revealSectionCard } from "../../services/studyFlow.ts";
import { syncViewEffects } from "../../router/routeCoordinator.ts";
import { extraQueue, lexiconCard } from "../dictionary/dictionaryData.ts";

const props = withDefaults(
  defineProps<{
    wordId: number | string;
    revealed?: boolean;
    action?: string;
    lessonId?: number;
    sectionIndex?: number;
    exampleHtml?: string;
    extension?: Record<string, any> | null;
    mobile?: boolean;
    cardMode?: string;
  }>(),
  {
    revealed: false,
    action: "grade",
    lessonId: undefined,
    sectionIndex: undefined,
    exampleHtml: "",
    extension: null,
    mobile: undefined,
    cardMode: "normal",
  },
);

const isMobile = computed(() => {
  if (props.mobile !== undefined) return props.mobile;
  return platformMobileRef.value || platform.mobile;
});

const clip = computed(() => cardClip(props.wordId));
const isExternal = computed(() => clip.value.startsWith("x"));
const entryId = computed(() => (isExternal.value ? clip.value.slice(1) : ""));

const entry = computed(() => {
  void progressVersion.value;
  return (
    (isExternal.value
      ? lexiconCard(db, String(props.wordId))
      : WORDS[Number(props.wordId)]) || ["", "", ""]
  );
});

const word = computed(() => entry.value[0] || "");
const reading = computed(() => entry.value[1] || "");
const meaning = computed(() => entry.value[2] || "");

const hasPitch = computed(() => lookupPitch(word.value, reading.value) != null);

const showReading = computed(
  () => Boolean(reading.value) && word.value !== reading.value,
);

const levelLabel = computed(() =>
  isExternal.value ? "词典" : levelOf("w", Number(props.wordId)),
);

const wordHtml = computed(() =>
  wordLabel(word.value, word.value, reading.value, entryId.value),
);

const readingHtml = computed(() =>
  showReading.value
    ? wordLabel(reading.value, word.value, reading.value, entryId.value)
    : "",
);

const extensionLabelHtml = computed(() =>
  props.extension ? "扩展词 · " + esc(props.extension.scene) : "",
);

const meaningHtml = computed(() => esc(meaning.value));

const isStarred = computed(() => {
  void progressVersion.value;
  return Boolean(db?.stars?.includes(clip.value));
});

const isAudioPlaying = computed(
  () =>
    !audioState.activePreview &&
    Boolean(clip.value) &&
    (audioState.activeClip === clip.value ||
      audioState.activeAudio === clip.value),
);

const currentReview = computed(() => {
  void progressVersion.value;
  if (!db) return null;
  return isExternal.value ? extraQueue(db)?.[entryId.value] : db.review?.[props.wordId];
});

const isCardKnown = computed(() => Review.isKnown(currentReview.value));

const CLIP_ID_RE = /^[a-z0-9_-]{1,32}$/i;
const contextKey = computed(() =>
  isExternal.value ? String(entryId.value) : "w" + props.wordId,
);

const miningContext = computed(() => {
  void progressVersion.value;
  const raw = db?.lexicon?.contexts?.[contextKey.value];
  if (!raw || typeof raw !== "object" || typeof raw.jp !== "string") return null;
  const jp = raw.jp.trim();
  if (!jp) return null;
  const zh = typeof raw.zh === "string" ? raw.zh.trim() : "";
  const source = typeof raw.source === "string" ? raw.source.trim() : "";
  const clipId =
    typeof raw.clip === "string" && CLIP_ID_RE.test(raw.clip.trim())
      ? raw.clip.trim()
      : "";
  const canPlay = Boolean(clipId) && !isPreviewClip(clipId);
  return {
    jpHtml: passageText(jp),
    zh,
    source,
    clip: clipId,
    canPlay,
  };
});

const isMiningAudioPlaying = computed(
  () =>
    Boolean(miningContext.value?.canPlay) &&
    !audioState.activePreview &&
    (audioState.activeClip === miningContext.value?.clip ||
      audioState.activeAudio === miningContext.value?.clip),
);

const useRate4 = computed(() => props.revealed && props.action === "grade");

const intervalPreviews = computed(() => {
  void progressVersion.value;
  void props.wordId;
  if (!useRate4.value) return null;
  return Review.previewIntervals(currentReview.value);
});

const rateButtons = computed(() => {
  const previews = intervalPreviews.value;
  if (!previews) return [];
  return [
    { rating: 1, label: "再练", key: "1", cls: "is-again", hint: previews[1].label },
    { rating: 2, label: "模糊", key: "2", cls: "is-hard", hint: previews[2].label },
    { rating: 3, label: "记住", key: "3", cls: "is-good", hint: previews[3].label },
    { rating: 4, label: "简单", key: "4", cls: "is-easy", hint: previews[4].label },
  ];
});

function onRate(rating: number) {
  gradeRating(rating);
}

function onLeftAction() {
  const act = leftAction.value;
  const targetLesson = props.lessonId ?? +uiState.part;
  if (act === "flip") {
    if (!uiState.flash) return;
    uiState.flash.flip = true;
    syncViewEffects();
  } else if (act === "reveal") {
    revealSectionCard(props.lessonId, props.sectionIndex);
  } else if (act === "grade:0") {
    if (uiState.flash) grade(0);
  } else if (act === "learn:0") {
    learnNext(targetLesson, 0, props.sectionIndex);
  }
}

function onGradeAction(outcome: number) {
  const targetLesson = props.lessonId ?? +uiState.part;
  if (props.action === "learn") learnNext(targetLesson, outcome, props.sectionIndex);
  else if (uiState.flash) grade(outcome);
}

const showSkillTimes = computed(() => Boolean(db && props.wordId !== undefined));

const conjItems = computed(() => {
  if (!props.revealed || isExternal.value || typeof props.wordId !== "number") return [];
  const ownerStage = owners.w[props.wordId];
  if (!hasWordGuide(ownerStage)) return [];
  const jp = word.value;
  const kanaStr = reading.value;
  const cls = classifyWord(ownerStage, localId("w", props.wordId), entry.value);
  if (cls.pos === "verb" && cls.sub) {
    const verbSub = cls.sub as VerbSubKind;
    const f = conjugateVerb(jp, kanaStr, verbSub);
    const first = jp.endsWith("ます")
      ? { key: "辞书", value: verbDictForm(jp, verbSub) }
      : { key: "ます", value: f.masu };
    return [
      first,
      { key: "て", value: f.te },
      { key: "ない", value: f.nai },
      { key: "た", value: f.ta },
    ];
  }
  if (cls.pos === "adj" && cls.sub) {
    const f = conjugateAdj(jp, kanaStr, cls.sub as AdjSubKind);
    return [
      { key: "否定", value: f.neg },
      { key: "过去", value: f.past },
      { key: "修饰", value: f.mod },
    ];
  }
  return [];
});

const skillTimeParts = computed(() => {
  void progressVersion.value;
  if (!showSkillTimes.value || !db) return [];
  if (isExternal.value) {
    return [`复习 ${Review.clock(currentReview.value)}`];
  }
  const id = props.wordId;
  if (typeof id === "number" && owners.w[id] === 0) {
    return [
      `认词 ${Review.clock(db.review?.[id])}`,
      `听写 ${Review.clock(db.skills?.hear?.[id])}`,
      `回忆 ${Review.clock(db.skills?.recall?.[id])}`,
    ];
  }
  const parts = [`复习 ${Review.clock(db.review?.[id])}`];
  if (db.skills?.hear?.[id]) parts.push(`听写 ${Review.clock(db.skills.hear[id])}`);
  if (db.skills?.recall?.[id]) parts.push(`回忆 ${Review.clock(db.skills.recall[id])}`);
  return parts;
});

const leftAction = computed(() =>
  props.revealed
    ? `${props.action}:0`
    : props.action === "learn"
      ? "reveal"
      : "flip",
);

const leftLabel = computed(() =>
  props.revealed
    ? "还不熟"
    : props.cardMode === "reverse"
      ? "查看日语"
      : props.cardMode === "listen"
        ? "查看词卡"
        : "查看释义",
);

const hideFrontWord = computed(
  () => !props.revealed && (props.cardMode === "reverse" || props.cardMode === "listen"),
);

// Horizontal swipe gesture when card is revealed in FSRS grade mode:
// Swipe right (>= 72px) -> Good (3), Swipe left (<= -72px) -> Again (1).
const SWIPE_THRESHOLD = 72;
const swipeX = ref(0);
const swipeTracking = ref(false);
let swipeStartX = 0;
let swipeStartY = 0;
let swipeLocked = false;
let swipePointerId: number | null = null;

watch(() => [props.wordId, props.revealed], () => {
  swipeX.value = 0;
  swipeTracking.value = false;
  swipeLocked = false;
  swipePointerId = null;
});

function onCardPointerDown(e: PointerEvent) {
  const target = e.target as Element | null;
  if (!useRate4.value || e.button > 0) return;
  if (e.clientX < 32 || e.clientX > window.innerWidth - 32) return;
  if (target?.closest?.("button, a, input, textarea, details, summary")) return;
  swipePointerId = e.pointerId;
  swipeStartX = e.clientX;
  swipeStartY = e.clientY;
  swipeLocked = false;
  swipeTracking.value = true;
  swipeX.value = 0;
}

function onCardPointerMove(e: PointerEvent) {
  if (!swipeTracking.value || e.pointerId !== swipePointerId) return;
  const dx = e.clientX - swipeStartX;
  const dy = e.clientY - swipeStartY;
  if (!swipeLocked) {
    if (Math.abs(dy) > 14 && Math.abs(dy) >= Math.abs(dx)) {
      swipeTracking.value = false;
      swipeX.value = 0;
      return;
    }
    if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      swipeLocked = true;
    } else {
      return;
    }
  }
  swipeX.value = Math.max(-120, Math.min(120, dx));
}

function finishSwipe(e: PointerEvent) {
  if (!swipeTracking.value || (e && e.pointerId !== swipePointerId)) return;
  const dx = swipeX.value;
  swipeTracking.value = false;
  swipeLocked = false;
  swipePointerId = null;
  swipeX.value = 0;
  if (!useRate4.value) return;
  if (dx >= SWIPE_THRESHOLD) {
    gradeRating(3);
  } else if (dx <= -SWIPE_THRESHOLD) {
    gradeRating(1);
  }
}

const swipeHint = computed(() => {
  if (swipeX.value >= 28) return { dir: "right", label: "记住 →" };
  if (swipeX.value <= -28) return { dir: "left", label: "← 再练" };
  return null;
});

const swipeCardStyle = computed(() =>
  swipeX.value
    ? {
        transform: `translateX(${swipeX.value}px) rotate(${(swipeX.value * 0.025).toFixed(2)}deg)`,
        transition: "none",
      }
    : undefined,
);
</script>

<template>
  <div class="panel-head" :data-speak="clip">
    <span class="en">{{ levelLabel }} VOCABULARY</span>
    <button
      v-if="!isMobile"
      type="button"
      class="round"
      :class="{ on: isStarred }"
      :data-do="'star:' + clip"
      :aria-label="isStarred ? '取消收藏' : '收藏'"
      :aria-pressed="isStarred"
    ><AppIcon name="bookmark" /></button>
  </div>
  <div
    class="studybox word-card"
    :class="{ 'extension-card': Boolean(extension), 'is-swiping': Boolean(swipeX) }"
    :style="swipeCardStyle"
    data-vue-managed="1"
    @pointerdown="onCardPointerDown"
    @pointermove="onCardPointerMove"
    @pointerup="finishSwipe"
    @pointercancel="finishSwipe"
  >
    <span
      v-if="swipeHint"
      class="swipe-badge"
      :class="'is-' + swipeHint.dir"
      aria-hidden="true"
    >{{ swipeHint.label }}</span>
    <div class="word-body">
      <div class="word-copy">
        <template v-if="hideFrontWord && cardMode === 'reverse'">
          <div class="big reverse-prompt">{{ meaning }}</div>
          <p class="reverse-hint">想一想对应的日语词形与读音</p>
        </template>

        <template v-else-if="hideFrontWord && cardMode === 'listen'">
          <button
            type="button"
            class="listen-prompt-btn"
            :class="{ playing: isAudioPlaying }"
            :data-do="'audio:' + clip"
            data-vue-managed="1"
            aria-label="播放发音听辨词卡"
            :aria-pressed="isAudioPlaying"
          >
            <AppIcon name="speaker" />
            <span>{{ isAudioPlaying ? "正在朗读…" : "点击听读音" }}</span>
          </button>
          <p class="reverse-hint">先听读音，在脑中回忆词形与释义</p>
        </template>

        <template v-else>
          <div class="big" lang="ja">
            <PitchAccent
              v-if="!showReading && hasPitch"
              :word="word"
              :reading="reading || word"
              headword
            />
            <span v-else style="display: contents" v-html="wordHtml"></span>
            <button
              v-if="!isMobile && !showReading && hasPitch"
              type="button"
              class="linkbtn big-audio-btn"
              :class="{ playing: isAudioPlaying }"
              :data-do="'audio:' + clip"
              data-vue-managed="1"
              aria-label="播放发音"
              :aria-pressed="isAudioPlaying"
            ><AppIcon name="speaker" /></button>
          </div>

          <template v-if="!isMobile">
            <div v-if="showReading || !hasPitch" class="sub">
              <template v-if="showReading">
                <PitchAccent
                  v-if="hasPitch"
                  :word="word"
                  :reading="reading || word"
                />
                <span
                  v-else
                  style="display: contents"
                  v-html="readingHtml"
                ></span>
                {{ " " }}
              </template>
              <button
                type="button"
                class="linkbtn"
                :class="{ playing: isAudioPlaying }"
                :data-do="'audio:' + clip"
                data-vue-managed="1"
                aria-label="播放发音"
                :aria-pressed="isAudioPlaying"
              ><AppIcon name="speaker" /></button>
            </div>
          </template>

          <template v-else>
            <div v-if="showReading && hasPitch" class="sub">
              <PitchAccent :word="word" :reading="reading || word" />
            </div>
            <div v-else-if="showReading" class="sub" v-html="readingHtml"></div>
            <div class="card-tools">
              <button
                type="button"
                class="linkbtn"
                :class="{ playing: isAudioPlaying }"
                :data-do="'audio:' + clip"
                data-vue-managed="1"
                aria-label="播放发音"
                :aria-pressed="isAudioPlaying"
              ><AppIcon name="speaker" /></button>
              <button
                type="button"
                class="round"
                :class="{ on: isStarred }"
                :data-do="'star:' + clip"
                :aria-label="isStarred ? '取消收藏' : '收藏'"
                :aria-pressed="isStarred"
              ><AppIcon name="bookmark" /></button>
            </div>
          </template>
        </template>

        <template v-if="revealed">
          <small
            v-if="extension"
            class="extension-label"
            v-html="extensionLabelHtml"
          ></small>
          <div class="meaning" v-html="meaningHtml"></div>
          <ConjugationStrip
            v-if="conjItems.length"
            :items="conjItems"
            class="card-conj"
          />
          <div v-if="miningContext" class="mining-quote">
            <div class="mining-quote-jp" lang="ja">
              <span style="display: contents" v-html="miningContext.jpHtml"></span>
              <button
                v-if="miningContext.canPlay"
                type="button"
                class="linkbtn mining-quote-audio"
                :class="{ playing: isMiningAudioPlaying }"
                :data-do="'audio:' + miningContext.clip"
                data-vue-managed="1"
                aria-label="播放采词原句"
                :aria-pressed="isMiningAudioPlaying"
              ><AppIcon name="speaker" /></button>
            </div>
            <small v-if="miningContext.zh">{{ miningContext.zh }}</small>
            <small v-if="miningContext.source" class="mining-quote-src">{{ miningContext.source }}</small>
          </div>
          <div
            v-if="exampleHtml"
            style="display: contents"
            v-html="exampleHtml"
          ></div>
          <small v-if="showSkillTimes" class="skill-time">
            <template v-if="isMobile">
              <span v-for="(part, idx) in skillTimeParts" :key="idx">{{ part }}</span>
            </template>
            <template v-else>{{ skillTimeParts.join("　") }}</template>
          </small>
        </template>
      </div>
    </div>

    <div
      v-if="useRate4"
      class="rate4-bar"
      role="group"
      aria-label="回忆熟练度评分"
    >
      <button
        v-for="item in rateButtons"
        :key="item.rating"
        type="button"
        :class="item.cls"
        :data-do="'rate:' + item.rating"
        :title="isMobile ? undefined : `${item.label}（快捷键 ${item.key}）`"
        @click="onRate(item.rating)"
      >
        <kbd v-if="!isMobile" aria-hidden="true">{{ item.key }}</kbd>
        <span>{{ item.label }}</span>
        <small class="rate-iv">{{ item.hint }}</small>
      </button>
    </div>
    <div v-else class="actions center">
      <button
        type="button"
        class="btn"
        :data-do="leftAction"
        @click="onLeftAction"
      >{{ leftLabel }}</button>
      <button
        type="button"
        class="btn primary"
        :data-do="action + ':1'"
        @click="onGradeAction(1)"
      ><AppIcon name="check" />记住了</button>
    </div>
    <button
      v-if="!isCardKnown"
      type="button"
      class="card-known-btn"
      :data-do="action + ':2'"
      @click="onGradeAction(2)"
    >很熟悉，不再复习</button>
    <span v-else class="card-known-status">已设为熟记 · 点「{{ useRate4 ? "再练" : "还不熟" }}」可恢复复习</span>
  </div>
</template>

<style scoped lang="scss">
.card-conj {
  margin: 12px auto 0;
  max-width: 340px;
  text-align: left;
}
.mining-quote {
  max-width: 480px;
  margin-inline: auto;
}
.mining-quote-jp {
  display: flex;
  align-items: baseline;
  gap: 6px;
}
.mining-quote-audio {
  flex: none;
}
.mining-quote-src {
  color: var(--dim);
}
.rate4-bar {
  max-width: 480px;
  margin-inline: auto;
  flex: none;
}
.card-known-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  align-self: center;
  margin: 6px auto 0;
  min-height: 36px;
  padding: 6px 14px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--muted-dark);
  font-size: var(--font-size-caption);
  font-weight: 500;
  cursor: pointer;
  transition: color 0.14s ease, background 0.14s ease;
}
.card-known-btn:hover {
  color: var(--accent-text);
  background: var(--surface-subtle);
}
.card-known-status {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  align-self: center;
  margin: 6px auto 0;
  min-height: 36px;
  padding: 6px 14px;
  color: var(--muted-dark);
  font-size: var(--font-size-caption);
  font-weight: 500;
}
.word-card {
  position: relative;
  touch-action: pan-y;
  transition: transform var(--dur-fast) var(--ease-standard);
}
.swipe-badge {
  position: absolute;
  top: 12px;
  padding: 4px 12px;
  border-radius: var(--radius-full);
  font-size: 12px;
  font-weight: 650;
  pointer-events: none;
  z-index: 2;

  &.is-right {
    left: 14px;
    background: var(--positive-soft);
    color: var(--positive);
    border: 1px solid var(--positive-border);
  }
  &.is-left {
    right: 14px;
    background: var(--negative-soft);
    color: var(--negative);
    border: 1px solid var(--negative-border);
  }
}
.word-card .big-audio-btn {
  margin-left: 10px;
  vertical-align: middle;
}
.reverse-prompt {
  font-size: 24px;
  line-height: 1.45;
  color: var(--text-primary);
}
.reverse-hint {
  margin: 10px 0 0;
  font-size: 13px;
  color: var(--text-muted);
}
.listen-prompt-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 48px;
  padding: 0 22px;
  border: 1px solid var(--border-accent);
  border-radius: var(--radius-full);
  background: var(--accent-soft);
  color: var(--accent-text);
  font-family: inherit;
  font-size: 15px;
  font-weight: 620;
  cursor: pointer;

  &.playing {
    background: var(--primary-fill);
    color: var(--text-on-accent);
  }
}
</style>
