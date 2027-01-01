<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import AppIcon from "../../components/AppIcon.vue";
import { mixedText, pad, passageText } from "../../utils/text.ts";
import { renderMaterials } from "../../utils/studyPackFormat.ts";
import { LESSONS } from "../../stores/courseStore.ts";
import { progressVersion, uiState } from "../../stores/useAppStore.ts";
import {
  audioState,
  playCurrent,
  sceneIds,
  voices,
} from "../../stores/useAudioStore.ts";
import { afterGroupAnswer, answerExplanation, passageExample } from "../../services/studyFlow.ts";
import { wordScene } from "../../services/readerViews.ts";
import {
  advanceQuiz,
  formatOptionHtml,
  formatQuizReading,
  quizNextLabel,
  quizProgressLabel,
  recordAnswer,
  storyFeedbackData,
} from "./quizLogic.ts";

const props = withDefaults(
  defineProps<{
    quiz: Record<string, any>;
    arg?: string;
    part?: string;
    sectionIndex?: number;
    headingTitle?: string;
    isMobile?: boolean;
  }>(),
  {
    arg: "",
    part: "",
    sectionIndex: undefined,
    headingTitle: "",
    isMobile: false,
  },
);

const feedbackRef = ref<HTMLElement | null>(null);
const nextDesktopRef = ref<HTMLElement | null>(null);
const nextMobileRef = ref<HTMLElement | null>(null);

const currentQ = computed(() => props.quiz?.qs?.[props.quiz.idx] || null);

const currentAnswer = computed(() => props.quiz?.answers?.[props.quiz.idx]);

const answered = computed(() => currentAnswer.value !== undefined);

const isCorrect = computed(
  () => answered.value && currentAnswer.value === currentQ.value?.ans,
);

const progressLabel = computed(() => {
  void progressVersion.value;
  return quizProgressLabel(props.quiz, props.part, props.headingTitle);
});

const progressPercent = computed(() => {
  const total = props.quiz?.qs?.length || 0;
  return total ? (100 * props.quiz.idx) / total : 0;
});

const nextLabel = computed(() => quizNextLabel(props.quiz, isCorrect.value));

const autoReadLabel = computed(() =>
  audioState.blocked && audioState.autoRead
    ? "开启声音"
    : audioState.autoRead
      ? "自动朗读"
      : "自动朗读关",
);

const materialsHtml = computed(() => {
  const q = currentQ.value;
  if (!q?.blocks) return "";
  return renderMaterials(q.blocks, uiState.showRuby);
});

const readingHtml = computed(() => {
  const q = currentQ.value;
  if (!q || q.type === "word" || !q.reading) return "";
  return formatQuizReading(q.reading);
});

const stemHtml = computed(() => {
  const s = currentQ.value?.stem || "";
  return /\{[^|{}]+\|[^{}]+\}/.test(s) ? passageText(s) : mixedText(s);
});

const askZhHtml = computed(() =>
  currentQ.value?.askZh ? mixedText(currentQ.value.askZh) : "",
);

const wrongAnswerHtml = computed(() => {
  const q = currentQ.value;
  if (!q) return "";
  const ans = String(q.ans || "");
  const rendered = /\{[^|{}]+\|[^{}]+\}/.test(ans)
    ? passageText(ans)
    : mixedText(ans);
  return "正确答案为「" + rendered + "」";
});

const explanationHtml = computed(() => {
  const q = currentQ.value;
  if (!q || !answered.value) return "";
  return mixedText(q.reasons?.[currentAnswer.value] || answerExplanation(q));
});

const focusClip = computed(() => {
  const q = currentQ.value;
  if (!q || q.type !== "focus") return "";
  if (typeof FOCUS === "undefined" || !FOCUS[q.i]) return "";
  return "l" + q.i + "-" + FOCUS[q.i][0];
});

const storyData = computed(() => {
  const q = currentQ.value;
  if (!q || q.type !== "story" || !answered.value) {
    return { transcript: [], sourceLine: null };
  }
  return storyFeedbackData(q);
});

const wordUsageHtml = computed(() => {
  const q = currentQ.value;
  if (!q || q.type !== "word" || !answered.value) return "";
  return (
    (q.passage != null && passageExample(q.passage, q.i)) ||
    wordScene(q.i, q.lesson) ||
    ""
  );
});

const mediaLines = computed(() => {
  const q = currentQ.value;
  if (!q || q.media == null) return [];
  return LESSONS[q.media]?.[3] || [];
});

function optionClass(opt: string) {
  if (!answered.value) return "";
  if (opt === currentQ.value?.ans) return "good";
  if (opt === currentAnswer.value) return "bad";
  return "";
}

function isClipPlaying(clip: string) {
  return (
    !audioState.activePreview &&
    Boolean(clip) &&
    (audioState.activeClip === clip || audioState.activeAudio === clip)
  );
}

function isDialogPlaying(media: number | null, slow = false) {
  if (media == null) return false;
  return (
    !audioState.activePreview &&
    audioState.activeAudio === sceneIds(media).join(",") &&
    audioState.activeRate === (slow ? 0.75 : voices.speed)
  );
}

watch(
  [() => props.quiz?.idx, () => props.quiz?.qs],
  () => {
    playCurrent();
  },
  { immediate: true, flush: "post" },
);

watch(
  answered,
  async (isNowAnswered) => {
    if (!isNowAnswered) return;
    await nextTick();
    const reduced =
      typeof matchMedia === "function" &&
      matchMedia("(prefers-reduced-motion: reduce)").matches;
    const behavior = reduced ? "auto" : "smooth";
    const target = props.isMobile
      ? nextMobileRef.value || feedbackRef.value
      : nextDesktopRef.value;
    target?.scrollIntoView?.({ block: "nearest", behavior });
    // Ensure the mobile "next" button clears any floating bottom #nav bar.
    if (props.isMobile && nextMobileRef.value && typeof document !== "undefined") {
      const nav = document.querySelector("#nav");
      const navTop = nav?.getBoundingClientRect?.().top ?? 0;
      if (navTop > 0) {
        const btnBottom = nextMobileRef.value.getBoundingClientRect().bottom;
        const delta = btnBottom - (navTop - 12);
        if (delta > 0) {
          const scroller =
            nextMobileRef.value.closest("#app") || document.scrollingElement;
          scroller?.scrollBy?.({ top: delta, behavior });
        }
      }
    }
  },
  { flush: "post" },
);
function onAdvance() {
  advanceQuiz((lessonId) => afterGroupAnswer(lessonId, props.sectionIndex), props.arg === "lesson" && props.part ? +props.part : undefined);
}
</script>

<template>
  <template v-if="currentQ">
    <div class="progresslabel">
      <span>{{ progressLabel }}</span>
      <span>{{ pad(quiz.idx + 1) }} / {{ pad(quiz.qs.length) }}</span>
    </div>
    <div class="progressbar">
      <i :style="{ width: progressPercent + '%' }"></i>
    </div>
    <div class="panel above">
      <div
        v-if="currentQ.clip"
        class="section-tools"
        :data-speak="currentQ.clip"
      >
        <button
          type="button"
          class="btn"
          data-vue-managed="1"
          :class="{ playing: isClipPlaying(currentQ.clip) }"
          :aria-pressed="isClipPlaying(currentQ.clip)"
          :data-do="'audio:' + currentQ.clip"
        >
          <AppIcon name="speaker" /> 重听原句
        </button>
        <button
          type="button"
          class="btn autoread"
          title="自动朗读"
          data-do="auto-read"
          data-vue-managed="1"
          :aria-pressed="audioState.autoRead"
        >
          <AppIcon name="speaker" />{{ autoReadLabel }}
        </button>
      </div>

      <div v-if="currentQ.media != null" class="actions">
        <button
          type="button"
          class="btn"
          data-vue-managed="1"
          :class="{ playing: isDialogPlaying(currentQ.media, false) }"
          :aria-pressed="isDialogPlaying(currentQ.media, false)"
          :data-do="'dialog:' + currentQ.media"
        >
          <template v-if="isDialogPlaying(currentQ.media, false)">
            <AppIcon name="stop" />停止播放
          </template>
          <template v-else>
            <AppIcon name="headphones" />播放对话
          </template>
        </button>
        <button
          type="button"
          class="btn"
          data-vue-managed="1"
          :class="{ playing: isDialogPlaying(currentQ.media, true) }"
          :aria-pressed="isDialogPlaying(currentQ.media, true)"
          :data-do="'slow:' + currentQ.media"
        >
          <template v-if="isDialogPlaying(currentQ.media, true)">
            <AppIcon name="stop" />停止播放
          </template>
          <template v-else>慢速 0.75×</template>
        </button>
      </div>

      <div
        v-if="currentQ.blocks"
        class="lesson-sheet quiz-sources"
        v-html="materialsHtml"
      ></div>

      <div
        v-if="currentQ.type !== 'word' && currentQ.reading"
        class="quiz-media"
        lang="ja"
        v-html="readingHtml"
      ></div>

      <h2 class="quiz-stem" v-html="stemHtml"></h2>

      <details v-if="currentQ.askZh" :key="'ask-' + (currentQ.id || quiz.idx)">
        <summary>查看题意</summary>
        <span v-html="askZhHtml"></span>
      </details>

      <details
        v-if="currentQ.oral && !answered"
        :key="'oral-' + (currentQ.id || quiz.idx)"
        class="oral-options"
      >
        <summary>先用日语回答，再查看选项</summary>
        <div class="options">
          <button
            v-for="(opt, j) in (currentQ.opts as string[])"
            :key="j"
            type="button"
            class="option"
            :class="optionClass(opt)"
            :data-do="'answer:' + j"
            :aria-disabled="answered ? 'true' : undefined"
          >
            <b>{{ String.fromCharCode(65 + j) }}</b>
            <span v-html="formatOptionHtml(currentQ, opt)"></span>
          </button>
        </div>
      </details>
      <div v-else class="options">
        <button
          v-for="(opt, j) in (currentQ.opts as string[])"
          :key="j"
          type="button"
          class="option"
          :class="optionClass(opt)"
          :data-do="'answer:' + j"
          :aria-disabled="answered ? 'true' : undefined"
          @click="!answered && recordAnswer(j)"
        >
          <b>{{ String.fromCharCode(65 + j) }}</b>
          <span v-html="formatOptionHtml(currentQ, opt)"></span>
        </button>
      </div>

      <div
        v-if="answered"
        ref="feedbackRef"
        class="feedback"
        :data-correct="String(isCorrect)"
      >
        <b v-if="isCorrect">回答正确</b>
        <b v-else v-html="wrongAnswerHtml"></b>
        <p>
          <span v-html="explanationHtml"></span>
          <button
            v-if="focusClip"
            type="button"
            class="linkbtn"
            data-vue-managed="1"
            :class="{ playing: isClipPlaying(focusClip) }"
            :aria-pressed="isClipPlaying(focusClip)"
            :data-do="'audio:' + focusClip"
            aria-label="重听原句"
          >
            <AppIcon name="speaker" />
          </button>
        </p>

        <template v-if="currentQ.type === 'story'">
          <div
            v-for="(line, ti) in storyData.transcript"
            :key="ti"
            class="usage"
          >
            <div lang="ja" v-html="passageText(line.jp)"></div>
            <small v-html="mixedText(line.zh)"></small>
          </div>
          <div v-if="storyData.sourceLine" class="usage">
            <div lang="ja">
              <span v-html="passageText(storyData.sourceLine.jp)"></span>
              <button
                type="button"
                class="linkbtn"
                data-vue-managed="1"
                :class="{ playing: isClipPlaying(storyData.sourceLine.clip) }"
                :aria-pressed="isClipPlaying(storyData.sourceLine.clip)"
                :data-do="'audio:' + storyData.sourceLine.clip"
                aria-label="重听原句"
              >
                <AppIcon name="speaker" />
              </button>
            </div>
            <small v-html="mixedText(storyData.sourceLine.zh)"></small>
          </div>
        </template>

        <div
          v-if="currentQ.type === 'word' && wordUsageHtml"
          style="display: contents"
          v-html="wordUsageHtml"
        ></div>

        <details v-if="currentQ.media != null && mediaLines.length">
          <summary>逐句对照</summary>
          <template v-for="([jp, zh], line) in mediaLines" :key="line">
            <p lang="ja">
              <span v-html="passageText(jp)"></span>
              <button
                type="button"
                class="linkbtn"
                data-vue-managed="1"
                :class="{ playing: isClipPlaying('l' + currentQ.media + '-' + line) }"
                :aria-pressed="isClipPlaying('l' + currentQ.media + '-' + line)"
                :data-do="'audio:l' + currentQ.media + '-' + line"
                aria-label="重听原句"
              >
                <AppIcon name="speaker" />
              </button>
            </p>
            <p class="hint" v-html="mixedText(zh)"></p>
          </template>
        </details>
      </div>

      <button
        v-if="!isMobile && answered"
        ref="nextDesktopRef"
        type="button"
        class="btn primary"
        data-do="next"
        @click="onAdvance"
      >
        {{ nextLabel }}
      </button>
    </div>

    <button
      v-if="isMobile && answered"
      ref="nextMobileRef"
      type="button"
      class="btn primary practice-actions"
      data-do="next"
      @click="onAdvance"
    >
      {{ nextLabel }}
    </button>
  </template>
</template>

<style scoped lang="scss">
[data-do="next"] {
  scroll-margin-bottom: calc(96px + env(safe-area-inset-bottom, 0px));
}
</style>
