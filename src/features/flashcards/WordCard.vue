<script setup>
import { computed } from "vue";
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
} from "../../domain/wordGuide.ts";
import { esc, passageText, wordLabel } from "../../utils/text.js";
import { levelOf, localId, owners, WORDS } from "../../stores/courseStore.js";
import {
  cardClip,
  db,
  platform,
  platformMobileRef,
  progressVersion,
  uiState,
} from "../../stores/useAppStore.ts";
import { audioState, isPreviewClip } from "../../stores/useAudioStore.ts";
import { gradeRating } from "../../services/flashcards.js";
import { extraQueue, lexiconCard } from "../dictionary/dictionaryData.js";

const props = defineProps({
  wordId: {
    type: [Number, String],
    required: true,
  },
  revealed: {
    type: Boolean,
    default: false,
  },
  action: {
    type: String,
    default: "grade",
  },
  exampleHtml: {
    type: String,
    default: "",
  },
  extension: {
    type: Object,
    default: null,
  },
  mobile: {
    type: Boolean,
    default: undefined,
  },
});

const isMobile = computed(() => {
  if (props.mobile !== undefined) return props.mobile;
  void uiState.renderTick;
  return platformMobileRef.value || platform.mobile;
});

const clip = computed(() => cardClip(props.wordId));
const isExternal = computed(() => clip.value.startsWith("x"));
const entryId = computed(() => (isExternal.value ? clip.value.slice(1) : ""));

const entry = computed(() => {
  void progressVersion.value;
  return (
    (isExternal.value ? lexiconCard(db, props.wordId) : WORDS[props.wordId]) ||
    ["", "", ""]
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
  isExternal.value ? "词典" : levelOf("w", props.wordId),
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
    (audioState.activeClip === miningContext.value.clip ||
      audioState.activeAudio === miningContext.value.clip),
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

function onRate(rating) {
  gradeRating(rating);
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
    const f = conjugateVerb(jp, kanaStr, cls.sub);
    const first = jp.endsWith("ます")
      ? { key: "辞书", value: verbDictForm(jp, cls.sub) }
      : { key: "ます", value: f.masu };
    return [
      first,
      { key: "て", value: f.te },
      { key: "ない", value: f.nai },
      { key: "た", value: f.ta },
    ];
  }
  if (cls.pos === "adj" && cls.sub) {
    const f = conjugateAdj(jp, kanaStr, cls.sub);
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

const leftLabel = computed(() => (props.revealed ? "还不熟" : "查看释义"));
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
      :aria-pressed="String(isStarred)"
    ><AppIcon name="bookmark" /></button>
  </div>
  <div
    class="studybox word-card"
    :class="{ 'extension-card': Boolean(extension) }"
    data-vue-managed="1"
  >
    <div class="word-body">
      <div class="word-copy">
        <div class="big" lang="ja" v-html="wordHtml"></div>

        <template v-if="!isMobile">
          <div class="sub">
            <PitchAccent
              v-if="hasPitch"
              :word="word"
              :reading="reading || word"
            />
            <span
              v-else-if="showReading"
              style="display: contents"
              v-html="readingHtml"
            ></span>
            <template v-if="hasPitch || showReading">{{ " " }}</template>
            <button
              type="button"
              class="linkbtn"
              :class="{ playing: isAudioPlaying }"
              :data-do="'audio:' + clip"
              data-vue-managed="1"
              aria-label="播放发音"
              :aria-pressed="String(isAudioPlaying)"
            ><AppIcon name="speaker" /></button>
          </div>
        </template>

        <template v-else>
          <div v-if="hasPitch" class="sub">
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
              :aria-pressed="String(isAudioPlaying)"
            ><AppIcon name="speaker" /></button>
            <button
              type="button"
              class="round"
              :class="{ on: isStarred }"
              :data-do="'star:' + clip"
              :aria-label="isStarred ? '取消收藏' : '收藏'"
              :aria-pressed="String(isStarred)"
            ><AppIcon name="bookmark" /></button>
          </div>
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
                :aria-pressed="String(isMiningAudioPlaying)"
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
      >{{ leftLabel }}</button>
      <button
        type="button"
        class="btn primary"
        :data-do="action + ':1'"
      ><AppIcon name="check" />记住了</button>
    </div>
    <button
      v-if="!isCardKnown"
      type="button"
      class="card-known-btn"
      :data-do="action + ':2'"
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
</style>
