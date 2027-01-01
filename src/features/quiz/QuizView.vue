<script setup lang="ts">
import { computed, watch } from "vue";
import { useRouter } from "vue-router";
import AppIcon from "../../components/AppIcon.vue";
import FlowHeader from "../../components/study/FlowHeader.vue";
import SessionResult from "../../components/SessionResult.vue";
import QuizQuestionCard from "./QuizQuestionCard.vue";
import { LESSONS } from "../../stores/courseStore.ts";
import {
  platform,
  platformMobileRef,
  progressVersion,
  uiState,
} from "../../stores/useAppStore.ts";
import {
  flowState,
  lessonOutlineGroups,
  selectSectionGroup,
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

const mobileFlowTitle = computed(() => {
  if (!flow.value) return "";
  return "整课测验 · " + lessonTitle.value;
});

const examOutlineGroups = computed(() => {
  void progressVersion.value;
  if (!flow.value) return [];
  const i = flow.value.i;
  return lessonOutlineGroups(
    i,
    -1,
    true,
    (sec) => selectSectionGroup(sec, { lessonId: i }),
    () => {},
  );
});

const examToolItems = computed(() => []);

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

function onSelectExamGroup(j: number) {
  if (!flow.value) return;
  selectSectionGroup(j, { lessonId: flow.value.i });
}
</script>

<template>
  <FlowHeader
    v-if="showFlowHead && flow"
    :lesson-id="flow.i"
    mode="exam"
    :section-index="-1"
    mode-badge="整课测验"
    :mobile-title="mobileFlowTitle"
    :outline-groups="examOutlineGroups"
    :tool-items="examToolItems"
    @select-section="onSelectExamGroup"
  />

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
