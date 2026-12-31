<script setup lang="ts">
import { computed, watch } from "vue";
import { useRouter } from "vue-router";
import AppIcon from "../../components/AppIcon.vue";
import SessionResult from "../../components/SessionResult.vue";
import QuizQuestionCard from "./QuizQuestionCard.vue";
import { LESSONS, unitName } from "../../stores/courseStore.ts";
import {
  db,
  platform,
  platformMobileRef,
  progressVersion,
  uiState,
} from "../../stores/useAppStore.ts";
import { settings, showSheet, type SheetItemTuple } from "../../stores/useSheetStore.ts";
import {
  flowLabels,
  flowState,
  stepUrl,
  visited,
} from "../../services/studyFlow.ts";
import {
  buildQuizResultActions,
  ensureQuizSession,
  quizNames,
  startQuiz,
} from "./quizLogic.ts";
import { go, syncRouteState, syncViewEffects } from "../../router/routeCoordinator.ts";
import { goBackOr, resolveBackTarget } from "../../router/navHistory";

const router = useRouter();

watch(
  () => [uiState.route, uiState.arg, uiState.part],
  ([route, arg, part]) => {
    if (route !== "quiz") return;
    ensureQuizSession(arg, part);
  },
  { immediate: true, flush: "sync" },
);

const isMobile = computed(() => platformMobileRef.value || platform.mobile);

const quiz = computed(() => uiState.quiz);

const currentQ = computed(() => {
  const z = quiz.value;
  return z?.qs?.[z.idx] || null;
});

const flow = computed(() => {
  void uiState.route;
  void uiState.arg;
  void uiState.part;
  return flowState();
});

const showFlowHead = computed(() => Boolean(flow.value && currentQ.value));

const lessonTitle = computed(() =>
  flow.value ? LESSONS[flow.value.i]?.[0] || "" : "",
);

const isLessonStarred = computed(() => {
  void progressVersion.value;
  return flow.value ? Boolean(db?.stars.includes("l" + flow.value.i)) : false;
});

const flowTabs = computed(() => {
  void progressVersion.value;
  if (!flow.value) return [];
  const { i, step } = flow.value;
  return flowLabels.map((label, j) => ({
    label,
    href: "#" + stepUrl(i, j),
    chosen: j === step,
    badge: visited(i, j) && j !== step ? "✓" : String(j + 1),
  }));
});

const mobileFlowTitle = computed(() => {
  if (!flow.value) return "";
  const label = flowLabels[flow.value.step] || "测验";
  return label + " · " + lessonTitle.value;
});

const headingTitle = computed(() => quizNames[uiState.arg] || "练习");

const headingEn = computed(() => {
  if (currentQ.value) return "PRACTICE";
  return quiz.value?.qs?.length ? "RESULT" : "";
});

const emptyResultTitle = computed(() => {
  if (uiState.arg === "pack" || quiz.value?.type === "pack") {
    return "未找到该词包或暂无可测词汇";
  }
  return uiState.arg === "revisit" ? "没有到期语法" : "当前没有待练习的错题";
});

const resultActions = computed(() => {
  void progressVersion.value;
  return buildQuizResultActions(uiState.arg, uiState.part);
});

function goLessons() {
  router.push("/lessons");
}

const backFallback = computed(() => {
  if (uiState.arg === "pack") {
    return { path: "/vocab", label: "词汇书" };
  }
  if (uiState.arg === "point" && uiState.part !== "") {
    return { path: "/point/" + uiState.part, label: "语法详情" };
  }
  if (uiState.arg === "kana") {
    return { path: "/kana", label: "五十音" };
  }
  if (uiState.arg === "wrong") {
    return { path: "/saved", label: "收藏" };
  }
  return { path: "/practice", label: "练习" };
});

const backTarget = computed(() =>
  resolveBackTarget(backFallback.value.path, backFallback.value.label),
);

function handleBack() {
  goBackOr(router, backFallback.value.path);
}

function onResultAction(actDo: string) {
  if (actDo === "more-review") {
    startQuiz("revisit");
    syncRouteState(true);
  } else if (actDo === "wrong") {
    if (uiState.arg === "wrong") {
      startQuiz("wrong");
      syncViewEffects();
    } else {
      go("quiz/wrong");
    }
  } else if (actDo === "weak-target") {
    if (uiState.arg === "weak-target") {
      startQuiz("weak-target");
      syncViewEffects();
    } else {
      go("quiz/weak-target");
    }
  }
}

function openCourseSheet() {
  if (!flow.value) return;
  const { i, step } = flow.value;
  const stepIcons = ["cards", "book", "grammar", "headphones", "test"];
  const stages: SheetItemTuple[] = flowLabels.map((label, j) => [
    label,
    () => {
      void router.push("/" + stepUrl(i, j));
    },
    stepIcons[j],
    j === step,
  ]);
  showSheet(lessonTitle.value, [["", stages]]);
}

function openMoreSheet() {
  if (!flow.value) return;
  const items: SheetItemTuple[] = [
    ["查词", document.querySelector(".flowhead [data-lookup]"), "search"],
    [
      "收藏本课",
      document.querySelector(".flowhead [data-do^='star:']"),
      "bookmark",
    ],
  ];
  showSheet("更多", [
    ["", items],
    [
      "",
      settings().filter(
        ([label]) => label.startsWith("离线") || label.startsWith("播放"),
      ),
    ],
  ]);
}
</script>

<template>
  <div v-if="showFlowHead && flow" class="flowhead narrow" data-vue-managed="1">
    <div class="panel-head">
      <a class="back" href="#lessons">
        <AppIcon name="arrow" />{{ unitName(flow.i) }}
      </a>
      <strong>{{ lessonTitle }}</strong>
      <button
        type="button"
        class="linkbtn"
        data-lookup=""
        title="查词 · ⌘ K"
        aria-label="查词"
      >
        <AppIcon name="search" />
      </button>
      <button
        type="button"
        class="linkbtn"
        :class="{ on: isLessonStarred }"
        :data-do="'star:l' + flow.i"
        :aria-label="isLessonStarred ? '取消收藏' : '收藏'"
        :aria-pressed="isLessonStarred"
      >
        <AppIcon name="bookmark" />
      </button>
    </div>
    <div class="flowtabs">
      <a
        v-for="(tab, j) in flowTabs"
        :key="j"
        :href="tab.href"
        :class="{ chosen: tab.chosen }"
      >
        <b>{{ tab.badge }}</b>{{ tab.label }}
      </a>
    </div>
    <div v-if="isMobile" class="study-bar" data-no-lookup>
      <button type="button" aria-label="返回课程" @click="goLessons">
        <AppIcon name="chev" />
      </button>
      <button
        type="button"
        class="lesson-picker"
        aria-haspopup="dialog"
        @click="openCourseSheet"
      >
        <span>{{ mobileFlowTitle }}</span>
        <AppIcon name="chev" />
      </button>
      <button type="button" aria-label="更多操作" @click="openMoreSheet">
        <svg
          width="23"
          height="24"
          fill="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <circle cx="5" cy="12" r="2" />
          <circle cx="12" cy="12" r="2" />
          <circle cx="19" cy="12" r="2" />
        </svg>
      </button>
    </div>
  </div>

  <div class="narrow" data-vue-managed="1">
    <template v-if="!showFlowHead">
      <div v-if="isMobile" class="study-bar practice-bar" data-no-lookup>
        <a
          class="back"
          :href="'#' + backTarget.href"
          :aria-label="'返回' + backTarget.label"
          @click.prevent="handleBack"
        >
          <AppIcon name="chev" />
        </a>
        <h1>{{ headingTitle }}</h1>
      </div>
      <template v-else>
        <a
          class="back"
          :href="'#' + backTarget.href"
          :aria-label="'返回' + backTarget.label"
          @click.prevent="handleBack"
        >
          <AppIcon name="arrow" />{{ backTarget.label }}
        </a>
        <div class="titleline">
          <div class="heading">
            <h1>{{ headingTitle }}</h1>
            <span v-if="headingEn" class="en">{{ headingEn }}</span>
          </div>
        </div>
      </template>
    </template>

    <QuizQuestionCard
      v-if="quiz && currentQ"
      :quiz="quiz"
      :arg="uiState.arg"
      :part="uiState.part"
      :heading-title="showFlowHead ? '' : headingTitle"
      :is-mobile="isMobile"
    />

    <SessionResult
      v-else-if="quiz"
      :session="quiz"
      :training="false"
      :empty-title="emptyResultTitle"
      :actions="resultActions"
      @action="onResultAction"
    />
  </div>
</template>
