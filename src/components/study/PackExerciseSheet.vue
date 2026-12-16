<script setup>
import { computed, nextTick, reactive, ref, watch } from "vue";
import AppIcon from "../AppIcon.vue";
import { esc, mixedText, pad, passageText, ruby } from "../../utils/text.js";
import { renderMaterials } from "../../utils/studyPackFormat.ts";
import {
  episodes,
  packForLesson,
  packLocalLesson,
} from "../../stores/courseStore.js";
import {
  activity,
  rememberSection,
  uiState,
} from "../../stores/useAppStore.ts";
import { audioState, stopSound } from "../../stores/useAudioStore.ts";
import { finishSection } from "../../services/studyFlow.js";
import { render } from "../../services/renderer.js";

const props = defineProps({
  lessonId: {
    type: Number,
    required: true,
  },
  section: {
    type: Number,
    required: true,
  },
  session: {
    type: Object,
    default: null,
  },
});

const sheetBodyRef = ref(null);
const feedbackRef = ref(null);

const work = reactive({
  step: 0,
  answers: [],
  picks: [],
  open: false,
  ruby: undefined,
});

function syncFromSource() {
  const src = props.session?.work;
  if (src) {
    work.step = Number(src.step) || 0;
    work.answers = Array.isArray(src.answers) ? [...src.answers] : [];
    work.picks = Array.isArray(src.picks) ? [...src.picks] : [];
    work.open = Boolean(src.open);
    work.ruby = src.ruby;
  } else {
    work.step = 0;
    work.answers = [];
    work.picks = [];
    work.open = false;
    work.ruby = undefined;
  }
}

watch(
  [() => props.lessonId, () => props.section, () => props.session],
  syncFromSource,
  { immediate: true, flush: "sync" },
);

const sectionEpisodes = computed(() => episodes(props.lessonId));
const story = computed(() => sectionEpisodes.value[props.section] || null);
const tasks = computed(() => story.value?.tasks || []);
const isReading = computed(() => props.section === 4);

const pack = computed(() => packForLesson(props.lessonId));
const localLesson = computed(() => packLocalLesson(props.lessonId));
const prefix = computed(() => pack.value?.prefix || "");

const showRubyNow = computed(() => work.ruby ?? uiState.showRuby);

const readingBlocks = computed(() => {
  const s = story.value;
  if (!isReading.value || !s?.sources) return [];
  return s.sources.map(({ start, headings }, j) => ({
    headings,
    lines: s.lines
      .slice(start, s.sources[j + 1]?.start)
      .map((row) => row[0]),
  }));
});

const originalHtml = computed(() =>
  isReading.value && story.value
    ? renderMaterials(readingBlocks.value, showRubyNow.value, story.value.gloss)
    : "",
);

const currentReadingTask = computed(() =>
  isReading.value && work.step >= 1 && work.step <= tasks.value.length
    ? tasks.value[work.step - 1]
    : null,
);

const readingScore = computed(() =>
  tasks.value.filter((q, k) => q.answer === work.answers[k]).length,
);

const speakTask = computed(() =>
  !isReading.value ? tasks.value[work.step] || null : null,
);
const speakLineIndex = computed(() => work.step * 2);
const speakPick = computed(() => work.picks[work.step]);
const speakAnswered = computed(() => speakPick.value != null);
const isSpeakIntro = computed(
  () => !isReading.value && !work.open && !speakAnswered.value,
);

const promptAvatar = computed(() =>
  speakTask.value && typeof HIYORI_META !== "undefined"
    ? HIYORI_META.avatarFor(speakTask.value.role)
    : null,
);

function storyLineClip(lineIdx) {
  return `${prefix.value}s${6 * localLesson.value + props.section}-${lineIdx}`;
}

const promptClip = computed(() => storyLineClip(speakLineIndex.value));
const refClip = computed(() => storyLineClip(speakLineIndex.value + 1));

const promptTextHtml = computed(() =>
  passageText(story.value?.lines?.[speakLineIndex.value]?.[0] || ""),
);
const refTextHtml = computed(() =>
  passageText(story.value?.lines?.[speakLineIndex.value + 1]?.[0] || ""),
);

const studyTitle = computed(() => {
  if (!isReading.value) return "口语接话";
  if (work.step === 0) return "阅读课文";
  if (work.step > tasks.value.length) return "阅读精讲";
  return "阅读理解";
});

function isClipPlaying(clipId) {
  return (
    !audioState.activePreview &&
    Boolean(clipId) &&
    (audioState.activeClip === clipId || audioState.activeAudio === clipId)
  );
}

function speakOptionHtml(label, k) {
  const annotated = speakTask.value?.optionsAnnotated?.[k];
  return annotated ? ruby(annotated) : esc(label);
}

function speakChoiceClass(k) {
  if (!speakAnswered.value || !speakTask.value) return "";
  if (k === speakTask.value.answer) return "correct";
  if (k === speakPick.value) return "incorrect";
  return "is-dimmed";
}

function persistSession() {
  if (!props.session) return;
  props.session.work = {
    step: work.step,
    answers: [...work.answers],
    picks: [...work.picks],
    open: work.open,
    ...(work.ruby !== undefined ? { ruby: work.ruby } : {}),
  };
  props.session.phase = !isReading.value
    ? "reply"
    : !work.step
      ? "reading"
      : work.step > tasks.value.length
        ? "grammar"
        : "comprehension";
  rememberSection(props.lessonId);
  activity();
}

function scrollBodyTop() {
  nextTick(() => {
    sheetBodyRef.value?.scrollTo?.(0, 0);
  });
}

function onToggleRuby() {
  stopSound();
  work.ruby = !showRubyNow.value;
  persistSession();
}

function onReset() {
  stopSound();
  work.step = 0;
  work.answers = [];
  work.picks = [];
  work.open = false;
  persistSession();
  scrollBodyTop();
}

function onPickReading(k) {
  stopSound();
  work.answers[work.step - 1] = k;
  persistSession();
}

function onPickSpeak(k) {
  if (speakAnswered.value) return;
  stopSound();
  work.picks[work.step] = k;
  work.open = true;
  persistSession();
  nextTick(() => {
    feedbackRef.value?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  });
}

function onRetry() {
  stopSound();
  work.open = false;
  work.picks[work.step] = undefined;
  persistSession();
}

function onBack() {
  stopSound();
  if (work.step > 0) work.step--;
  persistSession();
  scrollBodyTop();
}

function onNext() {
  stopSound();
  if (!isReading.value && !work.open && !speakAnswered.value) {
    work.open = true;
  } else {
    work.step++;
    work.open = false;
    scrollBodyTop();
  }
  persistSession();
}

function onDone() {
  stopSound();
  finishSection(props.lessonId, props.section);
  activity();
  render(false);
}
</script>

<template>
  <div
    v-if="story"
    class="narrow lesson-sheet"
    :class="{ 'speak-intro': isSpeakIntro }"
    :data-study-title="studyTitle"
    data-vue-managed="1"
  >
    <div v-if="!session" class="chapter-bar">
      <div class="story-tabs">
        <a
          v-for="(ep, k) in sectionEpisodes"
          :key="k"
          :class="{ chosen: section === k }"
          :href="'#lesson/' + lessonId + '/' + k"
          v-html="esc(ep.label)"
        ></a>
      </div>
    </div>

    <div
      v-if="isReading && work.step === 0"
      ref="sheetBodyRef"
      class="sheet-body"
      v-html="originalHtml"
    ></div>

    <div v-else-if="isReading" ref="sheetBodyRef" class="sheet-body">
      <div class="sheet-reference">
        <details class="sheet-ref"><summary>查看原文</summary></details>
        <div class="sheet-sources" v-html="originalHtml"></div>
      </div>

      <div v-if="currentReadingTask" class="sheet-task">
        <p class="sheet-count">阅读理解　{{ work.step }} / {{ tasks.length }}</p>
        <h2 v-html="mixedText(currentReadingTask.ask)"></h2>
        <details v-if="currentReadingTask.askZh">
          <summary>查看题意</summary>
          <span v-html="esc(currentReadingTask.askZh)"></span>
        </details>
        <div class="sheet-choices">
          <button
            v-for="(label, k) in currentReadingTask.options"
            :key="k"
            type="button"
            class="choice"
            :data-do="'sheet-pick:' + k"
            :aria-pressed="String(work.answers[work.step - 1] === k)"
            @click.stop="onPickReading(k)"
          >
            <b>{{ "ABCD"[k] }}</b>
            <span data-no-lookup>{{ label }}</span>
          </button>
        </div>
      </div>

      <div v-else class="sheet-task">
        <div class="reading-summary">
          <strong>答对 {{ readingScore }} / {{ tasks.length }} 题</strong>
          <div v-if="story.translation" class="unlocked-translation">
            <h3>原文对照译文（已解锁）</h3>
            <p v-html="esc(story.translation)"></p>
          </div>
        </div>
        <section v-for="(q, k) in tasks" :key="k" class="lesson-rule">
          <h3 v-html="pad(k + 1) + '　' + mixedText(q.ask)"></h3>
          <p
            :class="q.answer === work.answers[k] ? 'sheet-right' : 'sheet-wrong'"
            v-html="
              q.answer === work.answers[k]
                ? '答对了'
                : '你的选择　' + esc(q.options[work.answers[k]] ?? '未作答')
            "
          ></p>
          <p><strong v-html="'正确答案　' + esc(q.options[q.answer])"></strong></p>
          <p
            v-if="q.breakdown"
            class="reading-detail"
            v-html="'<b>证据与拆解：</b>' + mixedText(q.breakdown)"
          ></p>
          <p
            v-if="q.distractors"
            class="reading-detail"
            v-html="'<b>排错：</b>' + mixedText(q.distractors)"
          ></p>
          <p v-else-if="!q.breakdown" v-html="mixedText(q.why)"></p>
        </section>
      </div>
    </div>

    <div v-else-if="speakTask" ref="sheetBodyRef" class="sheet-body">
      <div class="turn-context">
        <p class="sheet-count">口语接话　{{ work.step + 1 }} / {{ tasks.length }}</p>
        <div class="turn-prompt">
          <img
            v-if="promptAvatar"
            class="turn-avatar"
            :src="promptAvatar"
            :alt="speakTask.role"
          />
          <div class="turn-body">
            <div class="turn-head">
              <strong>{{ speakTask.role }}</strong>
              <button
                type="button"
                class="linkbtn"
                :class="{ playing: isClipPlaying(promptClip) }"
                :data-do="'audio:' + promptClip"
                data-vue-managed="1"
                :aria-label="'听' + speakTask.role"
                :aria-pressed="String(isClipPlaying(promptClip))"
              ><AppIcon name="speaker" /></button>
            </div>
            <div class="turn-text" lang="ja" v-html="promptTextHtml"></div>
          </div>
        </div>
        <p class="turn-mission" v-html="'<b>事实与任务：</b>' + esc(speakTask.task)"></p>
        <p v-if="isSpeakIntro" class="turn-hint">先用日语开口试说，准备好后查看选项</p>
      </div>

      <div v-if="!isSpeakIntro" class="sheet-task">
        <h2>{{ speakAnswered ? "选后精讲与换词练" : "选出最恰当的日语回应" }}</h2>
        <div class="sheet-choices" :class="{ 'is-answered': speakAnswered }">
          <button
            v-for="(label, k) in speakTask.options || []"
            :key="k"
            type="button"
            class="choice"
            :class="speakChoiceClass(k)"
            :data-do="'sheet-speak:' + k"
            :disabled="speakAnswered"
            :aria-pressed="String(speakPick === k)"
            @click.stop="onPickSpeak(k)"
          >
            <b>{{ "ABCD"[k] }}</b>
            <span lang="ja" data-no-lookup v-html="speakOptionHtml(label, k)"></span>
          </button>
        </div>

        <div
          v-if="speakAnswered"
          ref="feedbackRef"
          class="speak-feedback"
          :class="speakPick === speakTask.answer ? 'is-right' : 'is-wrong'"
        >
          <p :class="speakPick === speakTask.answer ? 'sheet-right' : 'sheet-wrong'">
            {{
              speakPick === speakTask.answer
                ? "选对了！试着跟着参考音频大声说一遍："
                : "再对照一下更自然的说法："
            }}
          </p>
          <div class="turn-prompt">
            <div class="turn-body">
              <div class="turn-head">
                <strong>参考答法</strong>
                <button
                  type="button"
                  class="linkbtn"
                  :class="{ playing: isClipPlaying(refClip) }"
                  :data-do="'audio:' + refClip"
                  data-vue-managed="1"
                  aria-label="听参考答法"
                  :aria-pressed="String(isClipPlaying(refClip))"
                ><AppIcon name="speaker" /></button>
              </div>
              <div class="turn-text" lang="ja" v-html="refTextHtml"></div>
            </div>
          </div>
          <p
            v-if="speakTask.alt"
            class="reading-detail"
            v-html="'<b>等价答法：</b>' + mixedText(speakTask.alt)"
          ></p>
          <p
            v-if="speakTask.tip"
            class="reading-detail"
            v-html="'<b>要点：</b>' + mixedText(speakTask.tip)"
          ></p>
          <div v-if="speakTask.drill" class="speak-drill">
            <p v-html="'<b>换词口练：</b>' + mixedText(speakTask.drill)"></p>
            <details v-if="speakTask.drillAnswer">
              <summary>查看换词练参考</summary>
              <p
                lang="ja"
                v-html="passageText(speakTask.drillAnswerAnnotated || speakTask.drillAnswer)"
              ></p>
            </details>
          </div>
        </div>
      </div>
    </div>

    <div class="actions sheet-footer">
      <template v-if="isReading && work.step === 0">
        <button
          type="button"
          class="btn"
          data-do="sheet-ruby"
          @click.stop="onToggleRuby"
        >{{ showRubyNow ? "隐藏假名" : "显示假名" }}</button>
        <button
          type="button"
          class="btn primary"
          data-do="sheet-next"
          @click.stop="onNext"
        >阅读理解<AppIcon name="arrow" /></button>
      </template>

      <template v-else-if="isReading && currentReadingTask">
        <button
          type="button"
          class="btn"
          data-do="sheet-back"
          @click.stop="onBack"
        >{{ work.step === 1 ? "阅读课文" : "上一题" }}</button>
        <button
          v-if="work.answers[work.step - 1] != null"
          type="button"
          class="btn primary"
          data-do="sheet-next"
          @click.stop="onNext"
        >{{ work.step === tasks.length ? "提交并看精讲" : "下一题" }}<AppIcon name="arrow" /></button>
      </template>

      <template v-else-if="isReading">
        <button
          type="button"
          class="btn"
          data-do="sheet-reset"
          @click.stop="onReset"
        >重新练习</button>
        <button
          v-if="session"
          type="button"
          class="btn primary"
          data-do="sheet-done"
          @click.stop="onDone"
        >完成本节</button>
        <a
          v-else
          class="btn primary"
          :href="'#lesson/' + lessonId + '/5'"
        >口语接话<AppIcon name="arrow" /></a>
      </template>

      <template v-else-if="isSpeakIntro">
        <button
          type="button"
          class="btn primary"
          data-do="sheet-next"
          @click.stop="onNext"
        >查看选项<AppIcon name="arrow" /></button>
      </template>

      <template v-else-if="!speakAnswered">
        <button
          type="button"
          class="btn"
          data-do="sheet-retry"
          @click.stop="onRetry"
        >收起选项</button>
      </template>

      <template v-else>
        <button
          type="button"
          class="btn"
          data-do="sheet-retry"
          @click.stop="onRetry"
        >重做本轮</button>
        <button
          v-if="work.step === tasks.length - 1 && session"
          type="button"
          class="btn primary"
          data-do="sheet-done"
          @click.stop="onDone"
        >完成本节</button>
        <a
          v-else-if="work.step === tasks.length - 1"
          class="btn primary"
          :href="'#quiz/read/' + lessonId"
        >整课测验</a>
        <button
          v-else
          type="button"
          class="btn primary"
          data-do="sheet-next"
          @click.stop="onNext"
        >下一轮<AppIcon name="arrow" /></button>
      </template>
    </div>
  </div>
</template>
