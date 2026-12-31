<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  watch,
} from "vue";
import { useRouter } from "vue-router";
import AppIcon from "../components/AppIcon.vue";
import TopicsList from "../components/TopicsList.vue";
import { goBackOr, resolveBackTarget } from "../router/navHistory";
import { mixedText, pad, passageText, ruby } from "../utils/text.ts";
import {
  audioKey,
  cleanPageTitle,
  renderTopicBlocks,
  shortTopicTab,
} from "../utils/studyPackFormat.ts";
import { isPreviewStage, offsets, packForStage, STAGES } from "../stores/courseStore.ts";
import {
  activity,
  db,
  platformMobileRef,
  save,
  stageRef,
  toast,
  uiState,
} from "../stores/useAppStore.ts";
import { stopSound, updatePlayback } from "../stores/useAudioStore.ts";
import { pruneSliders, syncSlider } from "../composables/useSegmentedSlider.ts";

const resolved = computed(() => {
  const explicitStage = STAGES.indexOf(String(uiState.arg || "").toUpperCase());
  const reqStage = explicitStage >= 0 ? explicitStage : stageRef.value;
  const idx = explicitStage >= 0 ? +uiState.part || 0 : +uiState.arg || 0;
  const pack = packForStage(reqStage) || packForStage(0);
  const stage = pack?.stage ?? reqStage;
  return { stage, reqStage, idx, pack };
});

const theme = computed(
  () => resolved.value.pack?.themes?.[resolved.value.idx] || null,
);

const topicState = reactive({
  stage: resolved.value.stage,
  idx: resolved.value.idx,
  page: 0,
  answers: [] as Array<number | undefined>,
  submitted: false,
});

watch(
  () => [resolved.value.stage, resolved.value.idx],
  ([s, i]) => {
    if (topicState.stage !== s || topicState.idx !== i) {
      stopSound();
      topicState.stage = s;
      topicState.idx = i;
      topicState.page = 0;
      topicState.answers = [];
      topicState.submitted = false;
      nextTick(() => {
        if (bodyRef.value) {
          bodyRef.value.scrollTop = 0;
          bodyRef.value.querySelector(".topic-page-body")?.scrollTo?.(0, 0);
          bodyRef.value.querySelector(".topic-clips")?.scrollTo?.(0, 0);
        }
      });
    }
  },
);

const stageAudioAvailable = computed(() => !isPreviewStage(topicState.stage));

const sliderRef = ref<HTMLElement | null>(null);
const bodyRef = ref<HTMLElement | null>(null);

const pages = computed(() => theme.value?.pages || []);
const totalPages = computed(() => pages.value.length);
const quizList = computed(() => theme.value?.quiz || []);
const hasQuiz = computed(() => quizList.value.length > 0);
const isQuiz = computed(() => hasQuiz.value && topicState.page >= totalPages.value);
const stepTotal = computed(() => totalPages.value + (hasQuiz.value ? 1 : 0));

const currentPage = computed(() =>
  !isQuiz.value ? pages.value[topicState.page] || null : null,
);

const unitLabel = computed(() => {
  const t = theme.value;
  if (!t) return "";
  const unitName = resolved.value.pack?.units?.[t.unit] || "";
  return `第 ${pad(t.unit + 1)} 单元${unitName ? " · " + unitName : ""}`;
});

const pageTitleHtml = computed(() =>
  currentPage.value ? mixedText(cleanPageTitle(currentPage.value.title)) : "",
);

const blocksHtml = computed(() =>
  currentPage.value ? renderTopicBlocks(currentPage.value) : "",
);

const uniqueClips = computed(() => {
  const p = currentPage.value;
  if (!p || !stageAudioAvailable.value) return [];
  const audioMap = p.audioMap || {};
  return (p.clips || []).filter((c: any) => {
    const plain = String(c.jp || "")
      .replace(/\{([^|]+)\|[^}]+\}/g, "$1")
      .trim();
    return !audioMap[audioKey(plain)];
  });
});

const hasClips = computed(() => !isQuiz.value && uniqueClips.value.length > 0);

const quizScore = computed(() =>
  topicState.submitted
    ? quizList.value.filter((q: any, k: number) => topicState.answers[k] === q.answer).length
    : 0,
);

const allPicked = computed(
  () =>
    quizList.value.length > 0 &&
    quizList.value.every((_: any, k: number) => topicState.answers[k] != null),
);

const unitLessonHref = computed(() => {
  const t = theme.value;
  if (!t) return "#lessons";
  const off = offsets[topicState.stage]?.l || 0;
  return "#flash/lesson/" + (off + t.unit * 3);
});

function shortTab(title: string, i: number) {
  return shortTopicTab(title, i);
}

function markTopicDone() {
  const t = theme.value;
  if (!t || !db) return;
  db.topics ??= [];
  const key = t.storageId || t.id;
  if (!db.topics.includes(key)) {
    db.topics.push(key);
    activity();
    save();
  }
}

function goPage(pi: number) {
  const maxPage = hasQuiz.value ? totalPages.value : Math.max(0, totalPages.value - 1);
  const next = Math.max(0, Math.min(maxPage, Number(pi) || 0));
  stopSound();
  topicState.page = next;
  nextTick(() => {
    if (bodyRef.value) {
      bodyRef.value.scrollTop = 0;
      bodyRef.value.querySelector(".topic-page-body")?.scrollTo?.(0, 0);
      bodyRef.value.querySelector(".topic-clips")?.scrollTo?.(0, 0);
    }
    updatePlayback();
  });
}

function pickAnswer(qIdx: number, oIdx: number) {
  if (topicState.submitted) return;
  stopSound();
  topicState.answers[qIdx] = oIdx;
}

function submitQuiz() {
  if (!theme.value || !allPicked.value) {
    toast(`请先完成全部 ${quizList.value.length || 6} 道速练题`);
    return;
  }
  stopSound();
  topicState.submitted = true;
  markTopicDone();
  nextTick(() => {
    if (bodyRef.value) {
      bodyRef.value.scrollTo?.({ top: 0, behavior: "smooth" });
      bodyRef.value.querySelector(".topic-quiz")?.scrollTo?.({ top: 0, behavior: "smooth" });
    }
    updatePlayback();
  });
}

function resetQuiz() {
  stopSound();
  topicState.answers = [];
  topicState.submitted = false;
  nextTick(() => {
    if (bodyRef.value) {
      bodyRef.value.scrollTop = 0;
      bodyRef.value.querySelector(".topic-quiz")?.scrollTo?.(0, 0);
    }
    updatePlayback();
  });
}

function choiceClass(q: any, qIdx: number, oIdx: number) {
  if (!topicState.submitted) return "";
  if (oIdx === q.answer) return "correct";
  if (oIdx === topicState.answers[qIdx]) return "incorrect";
  return "";
}

function updateSlider() {
  const el = sliderRef.value;
  if (!el) return;
  const sKey = "topic:" + (location.hash || `${topicState.stage}:${topicState.idx}`);
  syncSlider(
    el,
    "button",
    '[aria-pressed="true"]',
    sKey,
    bodyRef.value ? [bodyRef.value] : [],
  );
}

watch(
  [
    () => topicState.page,
    () => topicState.idx,
    () => topicState.stage,
    platformMobileRef,
  ],
  () => {
    updateSlider();
    updatePlayback();
  },
  { flush: "post" },
);

onMounted(() => {
  updateSlider();
  updatePlayback();
  window.addEventListener("resize", updateSlider);
});

const router = useRouter();
const backTarget = computed(() => resolveBackTarget("/topics", "专题列表"));
function handleBack() {
  goBackOr(router, "/topics");
}

onBeforeUnmount(() => {
  window.removeEventListener("resize", updateSlider);
  pruneSliders((k) => k.startsWith("topic:"));
});
</script>

<template>
  <div
    v-if="theme"
    class="narrow lesson-sheet topic-sheet"
    :class="{ 'has-clips': hasClips }"
    :data-study-title="'专题 ' + pad(topicState.idx + 1)"
    data-vue-managed="1"
  >
    <div class="topic-topbar">
      <a
        :href="'#' + backTarget.href"
        class="topic-back"
        :aria-label="'返回' + backTarget.label"
        @click.prevent="handleBack"
      >
        <AppIcon name="chev" />
      </a>
      <div class="topic-top-title">
        <span class="topic-top-sub" data-no-lookup>
          专题 {{ pad(topicState.idx + 1) }} · {{ unitLabel }}
        </span>
        <h1 v-html="mixedText(theme.title)"></h1>
      </div>
      <span class="topic-step" aria-label="当前页">
        {{ topicState.page + 1 }} / {{ stepTotal }}
      </span>
    </div>

    <div
      ref="sliderRef"
      class="rule-slider topic-tabs"
      role="group"
      aria-label="专题分页"
    >
      <button
        v-for="(p, pi) in pages"
        :key="pi"
        type="button"
        :data-do="'topic-page:' + pi"
        data-no-lookup
        :aria-pressed="topicState.page === Number(pi)"
        @click.stop="goPage(Number(pi))"
      >
        {{ shortTab(p.title, Number(pi)) }}
      </button>
      <button
        v-if="hasQuiz"
        type="button"
        :data-do="'topic-page:' + totalPages"
        data-no-lookup
        :aria-pressed="isQuiz"
        @click.stop="goPage(totalPages)"
      >
        速练
      </button>
    </div>

    <div ref="bodyRef" class="sheet-body topic-body">
      <template v-if="!isQuiz && currentPage">
        <div class="topic-page-body">
          <h2 v-html="pageTitleHtml"></h2>
          <div style="display: contents" v-html="blocksHtml"></div>
        </div>
        <aside v-if="hasClips" class="topic-clips">
          <h3>例句听音</h3>
          <div class="topic-clip-grid">
            <div v-for="c in uniqueClips" :key="c.id" class="rule-example">
              <div lang="ja" v-html="passageText(c.jp)"></div>
              <button
                type="button"
                class="linkbtn"
                :data-do="'audio:' + c.id"
                aria-label="听读"
              >
                <AppIcon name="speaker" />
              </button>
              <small v-if="c.zh" v-html="mixedText(c.zh)"></small>
            </div>
          </div>
        </aside>
      </template>

      <div v-else class="topic-quiz">
        <div v-if="topicState.submitted" class="reading-summary">
          <strong>速练得分：{{ quizScore }} / {{ quizList.length }}</strong>{{
            quizScore === quizList.length
              ? "　全部掌握，可以直接进入本单元课文！"
              : "　对照解析巩固薄弱项，随时可重刷。"
          }}
        </div>

        <section
          v-for="(q, qIdx) in (quizList as any[])"
          :key="qIdx"
          class="lesson-rule"
        >
          <h3 v-html="pad(qIdx + 1) + '　' + mixedText(q.ask)"></h3>
          <div class="sheet-choices">
            <button
              v-for="(opt, oIdx) in (q.options as string[])"
              :key="oIdx"
              type="button"
              class="choice"
              :class="choiceClass(q, qIdx, oIdx)"
              :data-do="'topic-pick:' + qIdx + '-' + oIdx"
              :disabled="topicState.submitted"
              :aria-pressed="topicState.answers[qIdx] === oIdx"
              @click.stop="pickAnswer(qIdx, oIdx)"
            >
              <b>{{ "ABCD"[oIdx] }}</b>
              <span data-no-lookup v-html="ruby(opt)"></span>
            </button>
          </div>
          <p
            v-if="topicState.submitted"
            class="reading-detail"
            v-html="'<b>解析：</b>' + mixedText(q.why)"
          ></p>
        </section>

        <div v-if="!topicState.submitted" class="actions">
          <button
            type="button"
            class="btn primary"
            :class="{ muted: !allPicked }"
            data-do="topic-submit"
            @click.stop="submitQuiz"
          >
            提交速练并看解析
          </button>
        </div>
      </div>
    </div>

    <div class="actions sheet-footer">
      <button
        v-if="topicState.page > 0"
        type="button"
        class="btn"
        :data-do="'topic-page:' + (topicState.page - 1)"
        @click.stop="goPage(topicState.page - 1)"
      >
        上一页
      </button>
      <a v-else class="btn" href="#topics">全部专题</a>

      <button
        v-if="!isQuiz && (hasQuiz || topicState.page < totalPages - 1)"
        type="button"
        class="btn primary"
        :data-do="'topic-page:' + (topicState.page + 1)"
        @click.stop="goPage(topicState.page + 1)"
      >
        {{
          hasQuiz && topicState.page === totalPages - 1
            ? "开始即时速练"
            : "下一页"
        }}<AppIcon name="arrow" />
      </button>
      <template v-else-if="topicState.submitted || !hasQuiz">
        <button
          v-if="hasQuiz"
          type="button"
          class="btn"
          data-do="topic-reset"
          @click.stop="resetQuiz"
        >
          重刷速练
        </button>
        <a
          class="btn primary"
          :href="unitLessonHref"
          @click="markTopicDone"
        >
          进入第 {{ pad(theme.unit + 1) }} 单元<AppIcon name="arrow" />
        </a>
      </template>
    </div>
  </div>

  <TopicsList v-else :stage="resolved.reqStage" />
</template>
