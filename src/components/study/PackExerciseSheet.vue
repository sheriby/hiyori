<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from "vue";
import AppIcon from "../AppIcon.vue";
import ClozeSheet from "./ClozeSheet.vue";
import { esc, mixedText, pad, passageText, ruby } from "../../utils/text.ts";
import { renderMaterials } from "../../utils/studyPackFormat.ts";
import {
  episodes,
  isPreviewStage,
  packForLesson,
  packLocalLesson,
} from "../../stores/courseStore.ts";
import {
  activity,
  ensureSectionSession,
  platformMobileRef,
  rememberSectionFor,
  uiState,
} from "../../stores/useAppStore.ts";
import { audioState, stopSound } from "../../stores/useAudioStore.ts";
import { finishSection } from "../../services/studyFlow.ts";
import { syncViewEffects } from "../../router/routeCoordinator.ts";

const props = withDefaults(
  defineProps<{
    lessonId: number;
    section: number;
    session?: Record<string, any> | null;
    hideChapterBar?: boolean;
  }>(),
  {
    session: null,
    hideChapterBar: false,
  },
);

const sheetBodyRef = ref<HTMLElement | null>(null);
const feedbackRef = ref<HTMLElement | null>(null);
const clozeRef = ref<{ resetAll?: () => void } | null>(null);
const readingTab = ref("cloze");

const work = reactive({
  step: 0,
  answers: [] as Array<number | undefined>,
  picks: [] as Array<number | undefined>,
  open: false,
  ruby: undefined as boolean | undefined,
  clozeAnswers: {} as Record<string, number>,
  tabs: {} as Record<string, { step: number; answers: Array<number | undefined> }>,
});

function syncFromSource() {
  const src = props.session?.work;
  if (src) {
    readingTab.value = src.readingTab || "cloze";
    work.step = Number(src.step) || 0;
    work.answers = Array.isArray(src.answers) ? [...src.answers] : [];
    work.picks = Array.isArray(src.picks) ? [...src.picks] : [];
    work.open = Boolean(src.open);
    work.ruby = src.ruby;
    work.clozeAnswers =
      src.clozeAnswers && typeof src.clozeAnswers === "object"
        ? { ...src.clozeAnswers }
        : {};
    work.tabs =
      src.tabs && typeof src.tabs === "object"
        ? JSON.parse(JSON.stringify(src.tabs))
        : {};
  } else {
    readingTab.value = "cloze";
    work.step = 0;
    work.answers = [];
    work.picks = [];
    work.open = false;
    work.ruby = undefined;
    work.clozeAnswers = {};
    work.tabs = {};
  }
}

watch(
  [() => props.lessonId, () => props.section, () => props.session],
  () => {
    syncFromSource();
    scrollBodyTop();
  },
  { immediate: true, flush: "sync" },
);

const sectionEpisodes = computed(() => episodes(props.lessonId));
const story = computed(() => sectionEpisodes.value[props.section] || null);
const hasClozeMode = computed(() => Boolean(story.value?.reading && story.value?.cloze));
const readPassages = computed(() => (Array.isArray(story.value?.passages) ? story.value.passages : []));
const clozeDone = computed(() => {
  if (!hasClozeMode.value) return true;
  const total = story.value?.cloze?.blanks?.length || 0;
  return total > 0 && Object.keys(work.clozeAnswers || {}).length >= total;
});
function passageTabState(p: any) {
  if (!p) return { step: 0, answers: [] as Array<number | undefined> };
  if (readingTab.value === p.id) return { step: work.step, answers: work.answers };
  const saved = work.tabs?.[p.id];
  return saved && typeof saved === "object"
    ? { step: Number(saved.step) || 0, answers: Array.isArray(saved.answers) ? saved.answers : [] }
    : { step: 0, answers: [] };
}
function isPassageDone(p: any) {
  const st = passageTabState(p);
  const count = p?.tasks?.length || 0;
  return (
    count > 0 &&
    st.step > count &&
    Array.from({ length: count }, (_, idx) => st.answers[idx]).every((v) => v != null)
  );
}
const nextIncompleteReadingTab = computed(() => {
  if (!hasClozeMode.value) return null;
  if (!clozeDone.value) return { id: "cloze", label: "文章文法 5 空" };
  for (const p of readPassages.value) {
    if (!isPassageDone(p)) return { id: p.id as string, label: p.tabLabel as string };
  }
  return null;
});
const allReadingTabsDone = computed(
  () => !hasClozeMode.value || nextIncompleteReadingTab.value === null,
);
const activePassage = computed(() => {
  if (!hasClozeMode.value) return story.value;
  return readPassages.value.find((p: any) => p.id === readingTab.value) || readPassages.value[0] || story.value;
});
const tasks = computed<any[]>(() => activePassage.value?.tasks || []);
const isReading = computed(() => Boolean(story.value?.reading));
const isDesktopSplit = computed(() => !platformMobileRef.value && isReading.value);
const readingDisplayStep = computed(() =>
  isDesktopSplit.value && work.step === 0 ? 1 : work.step,
);

const pack = computed(() => packForLesson(props.lessonId));
const stageAudioAvailable = computed(() => !isPreviewStage(pack.value?.stage ?? 0));
const localLesson = computed(() => packLocalLesson(props.lessonId));
const prefix = computed(() => pack.value?.prefix || "");

const firstUnansweredReadingIdx = computed(() =>
  tasks.value.findIndex((_, idx) => work.answers[idx] == null),
);
const allCurrentReadingAnswered = computed(
  () => tasks.value.length > 0 && firstUnansweredReadingIdx.value === -1,
);

const showRubyNow = computed(() => work.ruby ?? uiState.showRuby);

const readingBlocks = computed(() => {
  const s = activePassage.value;
  if (!isReading.value || !s?.sources) return [];
  return s.sources.map(({ start, headings }: { start: number; headings?: string[] }, j: number) => ({
    headings,
    lines: s.lines
      .slice(start, s.sources[j + 1]?.start)
      .map((row: any[]) => row[0]),
  }));
});

const originalHtml = computed(() =>
  isReading.value && activePassage.value
    ? renderMaterials(readingBlocks.value, showRubyNow.value, activePassage.value.gloss)
    : "",
);

const currentReadingTask = computed(() =>
  isReading.value && readingDisplayStep.value >= 1 && readingDisplayStep.value <= tasks.value.length
    ? tasks.value[readingDisplayStep.value - 1]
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

function storyLineClip(lineIdx: number) {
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

function isClipPlaying(clipId: string) {
  return (
    !audioState.activePreview &&
    Boolean(clipId) &&
    (audioState.activeClip === clipId || audioState.activeAudio === clipId)
  );
}

function readingTextHtml(text: unknown) {
  const s = String(text || "");
  return s.includes("{") ? passageText(s, [], showRubyNow.value) : mixedText(s);
}

function readingOptionHtml(task: any, label: string, k: number) {
  const annotated = task?.optionsAnnotated?.[k];
  if (annotated) return showRubyNow.value ? ruby(annotated) : esc(label);
  return String(label || "").includes("{")
    ? passageText(label, [], showRubyNow.value)
    : esc(label);
}

function speakOptionHtml(label: string, k: number) {
  const annotated = speakTask.value?.optionsAnnotated?.[k];
  return annotated ? ruby(annotated) : esc(label);
}

function speakChoiceClass(k: number) {
  if (!speakAnswered.value || !speakTask.value) return "";
  if (k === speakTask.value.answer) return "correct";
  if (k === speakPick.value) return "incorrect";
  return "is-dimmed";
}

function persistSession() {
  const sess = props.session || ensureSectionSession(props.lessonId, props.section);
  if (!sess) return;
  if (hasClozeMode.value && readingTab.value !== "cloze") {
    work.tabs[readingTab.value] = {
      step: work.step,
      answers: [...work.answers],
    };
  }
  sess.work = {
    step: work.step,
    answers: [...work.answers],
    picks: [...work.picks],
    open: work.open,
    ...(hasClozeMode.value
      ? {
          readingTab: readingTab.value,
          clozeAnswers: { ...work.clozeAnswers },
          tabs: JSON.parse(JSON.stringify(work.tabs)),
        }
      : {}),
    ...(work.ruby !== undefined ? { ruby: work.ruby } : {}),
  };
  sess.phase = !isReading.value
    ? "reply"
    : !work.step
      ? "reading"
      : work.step > tasks.value.length
        ? "grammar"
        : "comprehension";
  rememberSectionFor(props.lessonId, props.section);
  activity();
}

function onUpdateClozeAnswers(next: Record<string, number> | null | undefined) {
  work.clozeAnswers = { ...(next || {}) };
  persistSession();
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

function onSwitchReadingTab(tab: string) {
  if (tab === readingTab.value) {
    if (tab !== "cloze" && firstUnansweredReadingIdx.value >= 0) {
      work.step = firstUnansweredReadingIdx.value + 1;
      persistSession();
      scrollBodyTop();
    }
    return;
  }
  stopSound();
  if (hasClozeMode.value && readingTab.value !== "cloze") {
    work.tabs[readingTab.value] = {
      step: work.step,
      answers: [...work.answers],
    };
  }
  readingTab.value = tab;
  if (tab !== "cloze") {
    const saved = work.tabs[tab];
    const defaultStep = !platformMobileRef.value ? 1 : 0;
    work.step = saved ? Number(saved.step) || defaultStep : defaultStep;
    work.answers = saved && Array.isArray(saved.answers) ? [...saved.answers] : [];
  }
  persistSession();
  scrollBodyTop();
}

function onReset() {
  stopSound();
  if (hasClozeMode.value && readingTab.value === "cloze") {
    clozeRef.value?.resetAll?.();
    return;
  }
  work.step = isDesktopSplit.value ? 1 : 0;
  work.answers = [];
  work.picks = [];
  work.open = false;
  persistSession();
  scrollBodyTop();
}

function onPickReading(k: number) {
  stopSound();
  const step = readingDisplayStep.value;
  if (work.step === 0 && isDesktopSplit.value) work.step = 1;
  work.answers[step - 1] = k;
  persistSession();
}

function onJumpReading(stepNum: number) {
  stopSound();
  work.step = stepNum;
  persistSession();
}

function onPickSpeak(k: number) {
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
  } else if (isDesktopSplit.value && work.step === 0) {
    work.step = work.answers[0] != null ? 2 : 1;
    if (work.step === 1) {
      nextTick(() => {
        sheetBodyRef.value?.querySelector<HTMLElement>(".sheet-task .choice")?.focus?.({ preventScroll: true });
      });
    }
  } else if (
    isReading.value &&
    readingDisplayStep.value === tasks.value.length &&
    !allCurrentReadingAnswered.value &&
    firstUnansweredReadingIdx.value >= 0
  ) {
    work.step = firstUnansweredReadingIdx.value + 1;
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
  syncViewEffects();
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
    <div v-if="!session && !hideChapterBar" class="chapter-bar">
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

    <div v-if="hasClozeMode" class="rule-slider" data-no-lookup>
      <button
        type="button"
        :aria-pressed="readingTab === 'cloze'"
        @click.stop="onSwitchReadingTab('cloze')"
      >文章文法 5 空</button>
      <button
        v-for="p in readPassages"
        :key="p.id"
        type="button"
        :aria-pressed="readingTab === p.id"
        @click.stop="onSwitchReadingTab(p.id)"
      >{{ p.tabLabel }}</button>
    </div>

    <div
      v-if="hasClozeMode && readingTab === 'cloze'"
      ref="sheetBodyRef"
      class="sheet-body"
    >
      <ClozeSheet
        ref="clozeRef"
        :key="lessonId + '-' + section"
        :cloze="story.cloze"
        :saved-answers="work.clozeAnswers"
        @update:saved-answers="onUpdateClozeAnswers"
      />
    </div>

    <div
      v-else-if="isReading && !isDesktopSplit && work.step === 0"
      ref="sheetBodyRef"
      class="sheet-body"
      v-html="originalHtml"
    ></div>

    <div v-else-if="isReading" ref="sheetBodyRef" class="sheet-body">
      <div class="sheet-reference">
        <details class="sheet-ref"><summary>查看原文</summary></details>
        <div v-if="isDesktopSplit" class="sheet-ref-head" data-no-lookup>
          <span>原文材料</span>
          <button
            type="button"
            class="ref-ruby-btn"
            data-do="sheet-ruby"
            @click.stop="onToggleRuby"
          >{{ showRubyNow ? "隐藏假名" : "显示假名" }}</button>
        </div>
        <div class="sheet-sources" v-html="originalHtml"></div>
      </div>

      <div v-if="currentReadingTask" class="sheet-task">
        <div class="reading-task-head" data-no-lookup>
          <p class="sheet-count">阅读理解　{{ readingDisplayStep }} / {{ tasks.length }}</p>
          <div v-if="isDesktopSplit && tasks.length > 1" class="reading-dots">
            <button
              v-for="n in tasks.length"
              :key="n"
              type="button"
              class="reading-dot"
              :class="{
                'is-active': readingDisplayStep === n,
                'is-done': work.answers[n - 1] != null,
              }"
              @click.stop="onJumpReading(n)"
            >{{ n }}</button>
          </div>
        </div>
        <h2 v-html="readingTextHtml(currentReadingTask.ask)"></h2>
        <details v-if="currentReadingTask.askZh">
          <summary>查看题意</summary>
          <span v-html="esc(currentReadingTask.askZh)"></span>
        </details>
        <div class="sheet-choices">
          <button
            v-for="(label, k) in (currentReadingTask.options as string[])"
            :key="k"
            type="button"
            class="choice"
            :data-do="'sheet-pick:' + k"
            :aria-pressed="work.answers[readingDisplayStep - 1] === k"
            @click.stop="onPickReading(k)"
          >
            <b>{{ "ABCD"[k] }}</b>
            <span lang="ja" data-no-lookup v-html="readingOptionHtml(currentReadingTask, label, k)"></span>
          </button>
        </div>
      </div>

      <div v-else class="sheet-task">
        <div class="reading-summary">
          <strong>答对 {{ readingScore }} / {{ tasks.length }} 题</strong>
          <div v-if="activePassage.translation" class="unlocked-translation">
            <h3>原文对照译文（已解锁）</h3>
            <p v-html="esc(activePassage.translation)"></p>
          </div>
        </div>
        <section v-for="(q, k) in tasks" :key="k" class="lesson-rule">
          <h3 v-html="pad(k + 1) + '　' + readingTextHtml(q.ask)"></h3>
          <p
            :class="q.answer === work.answers[k] ? 'sheet-right' : 'sheet-wrong'"
            v-html="
              q.answer === work.answers[k]
                ? '答对了'
                : '你的选择　' + (work.answers[k] != null ? readingOptionHtml(q, q.options[work.answers[k]], work.answers[k]) : '未作答')
            "
          ></p>
          <p><strong v-html="'正确答案　' + readingOptionHtml(q, q.options[q.answer], q.answer)"></strong></p>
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
                v-if="stageAudioAvailable"
                type="button"
                class="linkbtn"
                :class="{ playing: isClipPlaying(promptClip) }"
                :data-do="'audio:' + promptClip"
                data-vue-managed="1"
                :aria-label="'听' + speakTask.role"
                :aria-pressed="isClipPlaying(promptClip)"
              ><AppIcon name="speaker" /></button>
            </div>
            <div class="turn-text" lang="ja" v-html="promptTextHtml"></div>
          </div>
        </div>
        <p class="turn-mission" v-html="'<b>事实与任务：</b>' + esc(speakTask.task)"></p>
        <p v-if="isSpeakIntro" class="turn-hint">先想好如何用日语回应，准备好后查看选项</p>
      </div>

      <div v-if="!isSpeakIntro" class="sheet-task">
        <h2>{{ speakAnswered ? "选后精讲与换词练" : "选出最恰当的日语回应" }}</h2>
        <div class="sheet-choices" :class="{ 'is-answered': speakAnswered }">
          <button
            v-for="(label, k) in ((speakTask.options || []) as string[])"
            :key="k"
            type="button"
            class="choice"
            :class="speakChoiceClass(k)"
            :data-do="'sheet-speak:' + k"
            :disabled="speakAnswered"
            :aria-pressed="speakPick === k"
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
                ? stageAudioAvailable
                  ? "选对了！试着跟着参考音频大声说一遍："
                  : "选对了！试着大声朗读参考答法一遍："
                : "再对照一下更自然的说法："
            }}
          </p>
          <div class="turn-prompt">
            <div class="turn-body">
              <div class="turn-head">
                <strong>参考答法</strong>
                <button
                  v-if="stageAudioAvailable"
                  type="button"
                  class="linkbtn"
                  :class="{ playing: isClipPlaying(refClip) }"
                  :data-do="'audio:' + refClip"
                  data-vue-managed="1"
                  aria-label="听参考答法"
                  :aria-pressed="isClipPlaying(refClip)"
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
      <template v-if="hasClozeMode && readingTab === 'cloze'">
        <button
          type="button"
          class="btn"
          data-do="sheet-reset"
          @click.stop="onReset"
        >重新练习</button>
        <button
          type="button"
          class="btn primary"
          @click.stop="onSwitchReadingTab(readPassages[0]?.id || 'cloze')"
        >{{ readPassages[0]?.tabLabel || "继续阅读" }}<AppIcon name="arrow" /></button>
      </template>

      <template v-else-if="isReading && !isDesktopSplit && work.step === 0">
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
          v-if="!isDesktopSplit || readingDisplayStep > 1"
          type="button"
          class="btn"
          data-do="sheet-back"
          @click.stop="onBack"
        >{{ readingDisplayStep === 1 ? "阅读课文" : "上一题" }}</button>
        <span v-else></span>
        <button
          v-if="work.answers[readingDisplayStep - 1] != null"
          type="button"
          class="btn primary"
          data-do="sheet-next"
          @click.stop="onNext"
        >{{
          readingDisplayStep === tasks.length
            ? allCurrentReadingAnswered
              ? "提交并看精讲"
              : "补答第 " + (firstUnansweredReadingIdx + 1) + " 题"
            : "下一题"
        }}<AppIcon name="arrow" /></button>
      </template>

      <template v-else-if="isReading">
        <button
          type="button"
          class="btn"
          data-do="sheet-reset"
          @click.stop="onReset"
        >重新练习</button>
        <button
          v-if="hasClozeMode && !allReadingTabsDone && nextIncompleteReadingTab"
          type="button"
          class="btn primary"
          @click.stop="onSwitchReadingTab(nextIncompleteReadingTab.id)"
        >{{ nextIncompleteReadingTab.label }}<AppIcon name="arrow" /></button>
        <button
          v-else-if="session"
          type="button"
          class="btn primary"
          data-do="sheet-done"
          @click.stop="onDone"
        >完成本节</button>
        <a
          v-else
          class="btn primary"
          :href="'#lesson/' + lessonId + '/' + (section + 1)"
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
        <a
          v-if="work.step === tasks.length - 1 && session && section === sectionEpisodes.length - 1"
          class="btn"
          :href="'#quiz/read/' + lessonId"
        >整课测验</a>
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

<style scoped lang="scss">
@media (min-width: 761px) {
  .sheet-ref-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 12px;
    padding-bottom: 10px;
    border-bottom: 1px solid var(--sheet-line, var(--border));
    font-size: 13px;
    font-weight: 600;
    color: var(--text-secondary);
  }

  .ref-ruby-btn {
    position: relative;
    min-height: 30px;
    padding: 4px 12px;
    border-radius: var(--radius-full);
    background: var(--sheet-neutral, var(--surface-raised));
    color: var(--accent-text);
    font-size: 12px;
    font-weight: 600;

    &::after {
      content: "";
      position: absolute;
      inset: -5px -4px;
    }

    &:hover {
      background: var(--sheet-note, var(--accent-soft));
    }
  }

  .reading-task-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 14px;

    .sheet-count {
      margin: 0;
    }
  }

  .reading-dots {
    display: flex;
    gap: 8px;
  }

  .reading-dot {
    position: relative;
    width: 30px;
    height: 30px;
    min-height: 0;
    min-width: 0;
    padding: 0;
    border-radius: 50%;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text-secondary);
    font-size: 13px;
    font-weight: 600;

    &::after {
      content: "";
      position: absolute;
      inset: -5px;
    }

    &.is-done {
      border-color: var(--border-accent);
      background: var(--surface-raised);
      color: var(--accent-text);
    }

    &.is-active {
      border-color: var(--accent);
      background: var(--sheet-note, var(--accent-soft));
      color: var(--sheet-blue, var(--accent-text));
    }
  }
}
</style>
