<script setup lang="ts">
import { computed, watch } from "vue";
import { useRoute } from "vue-router";
import AppIcon from "../components/AppIcon.vue";
import FlowHeader from "../components/study/FlowHeader.vue";
import StoryReader from "../components/study/StoryReader.vue";
import ListeningPlayer from "../components/study/ListeningPlayer.vue";
import GrammarDesk from "../components/study/GrammarDesk.vue";
import PackExerciseSheet from "../components/study/PackExerciseSheet.vue";
import WordCard from "../features/flashcards/WordCard.vue";
import QuizQuestionCard from "../features/quiz/QuizQuestionCard.vue";
import { pad } from "../utils/text.ts";
import {
  courseGrammar,
  courseWords,
  dialogueCount,
  episodes,
  GRAMMAR,
  isPreviewStage,
  LESSONS,
  owners,
  sections,
  storyClips,
  storyRef,
} from "../stores/courseStore.ts";
import {
  ensureSectionSession,
  finished,
  getExistingSession,
  nextGroup,
  nextStep,
  passed,
  platformMobileRef,
  progressVersion,
  uiState,
} from "../stores/useAppStore.ts";
import { audioState, playCurrent, stopSound } from "../stores/useAudioStore.ts";
import {
  exampleFor,
  flowLabels,
  flowState,
  getSectionCardPos,
  lessonOutlineGroups,
  normalizeSectionStep,
  resolveResumedStep,
  sectionExample,
  sectionStepItems,
  selectSectionGroup,
  selectSectionStep,
  stepSectionWord,
  stepUrl,
  type SectionStepKey,
} from "../services/studyFlow.ts";
import { groupTest } from "../features/quiz/quizLogic.ts";
import { wordScene } from "../services/readerViews.ts";
import { go } from "../router/routeCoordinator.ts";
import { tokenIndexVersion } from "../utils/tokenLoader.ts";
import { n5ContentVersion } from "../utils/n5ContentLoader.ts";

const vueRoute = useRoute();

const flow = computed(() => {
  void uiState.route;
  void uiState.arg;
  void uiState.part;
  return flowState();
});

const lessonId = computed(() => {
  if (flow.value) return flow.value.i;
  const raw =
    uiState.route === "lesson" || uiState.route === "listen"
      ? uiState.arg
      : uiState.route === "flash" && uiState.arg === "lesson"
        ? uiState.part
        : "";
  const i = /^\d+$/.test(raw) ? +raw : -1;
  return i >= 0 && LESSONS[i] ? i : -1;
});

const lessonEpisodes = computed(() =>
  lessonId.value >= 0 ? episodes(lessonId.value) : [],
);
const hasEpisodes = computed(() => lessonEpisodes.value.length > 0);
const dlgCount = computed(() =>
  lessonId.value >= 0 ? dialogueCount(lessonId.value) : 4,
);
const lessonSections = computed(() =>
  lessonId.value >= 0 ? sections[lessonId.value] || [] : [],
);
const lessonHasAudio = computed(() =>
  lessonId.value < 0 ? true : !isPreviewStage(owners.l[lessonId.value] ?? 0),
);
const isFlashLesson = computed(
  () => uiState.route === "flash" && uiState.arg === "lesson" && lessonId.value >= 0,
);

const routeSectionIdx = computed(() => {
  const raw = /^[0-5]$/.test(uiState.part) ? +uiState.part : 0;
  if (hasEpisodes.value) {
    return Math.min(raw, Math.max(0, lessonEpisodes.value.length - 1));
  }
  return raw;
});

const pointGrammarId = computed(() => {
  const g = /^\d+$/.test(uiState.arg) ? +uiState.arg : -1;
  return g >= 0 && GRAMMAR[g] ? g : -1;
});

const pointSectionIdx = computed(() => {
  void vueRoute.fullPath;
  void uiState.route;
  void uiState.arg;
  void uiState.part;
  const raw = Number(location.hash.split("/")[3] || 0);
  if (hasEpisodes.value) return raw >= 0 && raw < dlgCount.value ? raw : 0;
  return Number.isInteger(raw) && raw >= 0 ? raw : 0;
});

const flashSectionIdx = computed(() => {
  void progressVersion.value;
  void uiState.browsingSection;
  return isFlashLesson.value ? nextGroup(lessonId.value) : -1;
});

const activeSection = computed(() => {
  if (uiState.route === "lesson" || uiState.route === "listen") {
    return routeSectionIdx.value;
  }
  if (uiState.route === "point") {
    return pointSectionIdx.value;
  }
  return isFlashLesson.value ? flashSectionIdx.value : -1;
});

const activeSession = computed(() => {
  void progressVersion.value;
  void uiState.browsingSection;
  if (lessonId.value < 0 || activeSection.value < 0) return null;
  return getExistingSession(lessonId.value, activeSection.value);
});

const sectionObj = computed(() =>
  lessonId.value >= 0 && activeSection.value >= 0
    ? lessonSections.value[activeSection.value] || null
    : null,
);

const workspaceMode = computed<"done" | "exercise" | "dialogue">(() => {
  if (lessonId.value < 0) return "done";
  if (isFlashLesson.value && activeSection.value < 0) return "done";
  if (hasEpisodes.value && (activeSection.value >= dlgCount.value || sectionObj.value?.scene)) {
    return "exercise";
  }
  return "dialogue";
});

const activeStep = computed<SectionStepKey>(() => {
  void progressVersion.value;
  void uiState.sectionStep;
  if (uiState.route === "point") return "grammar";
  if (uiState.route === "listen") return "listen";
  if (uiState.route === "lesson") {
    return normalizeSectionStep(uiState.sectionStep) || "read";
  }
  if (isFlashLesson.value && activeSection.value >= 0) {
    return resolveResumedStep(lessonId.value, activeSection.value, activeSession.value);
  }
  return "read";
});

const passedSections = computed(() => {
  void progressVersion.value;
  return lessonId.value >= 0 ? [...passed(lessonId.value)] : [];
});

const stepItems = computed(() => {
  void progressVersion.value;
  if (workspaceMode.value !== "dialogue" || lessonId.value < 0 || activeSection.value < 0) {
    return [];
  }
  return sectionStepItems(lessonId.value, activeSection.value, activeSession.value);
});

const sectionWords = computed(() => sectionObj.value?.words || []);
const sectionGrammar = computed(() => sectionObj.value?.grammar || []);

const cardPos = computed(() => {
  void progressVersion.value;
  if (lessonId.value < 0 || activeSection.value < 0) return 0;
  return getSectionCardPos(lessonId.value, activeSection.value, activeSession.value);
});

const wordsDone = computed(() => {
  void progressVersion.value;
  const s = activeSession.value;
  const len = sectionWords.value.length;
  return (
    passedSections.value.includes(activeSection.value) ||
    Boolean(s?.wordsDone || (len > 0 && (s?.pos || 0) >= len))
  );
});

const sectionFlip = computed(() => {
  void progressVersion.value;
  return Boolean(activeSession.value?.flip);
});

// Keep uiState.quiz cleanly synchronized with activeStep === "quiz" so a paused
// quiz never hijacks other steps and direct #lesson/:i/:n/quiz always renders.
watch(
  () => [
    uiState.route,
    uiState.arg,
    uiState.part,
    uiState.sectionStep,
    progressVersion.value,
    uiState.browsingSection,
  ],
  () => {
    if (!flow.value && !isFlashLesson.value) return;
    if (workspaceMode.value !== "dialogue" || activeStep.value !== "quiz") {
      if (uiState.quiz?.type === "group") uiState.quiz = null;
      return;
    }
    const i = lessonId.value;
    const n = activeSection.value;
    if (i < 0 || n < 0) {
      uiState.quiz = null;
      return;
    }
    const b = ensureSectionSession(i, n);
    if (b) {
      if (!b.quiz) b.quiz = groupTest(i, n);
      uiState.quiz = b.quiz;
    }
  },
  { flush: "sync", immediate: true },
);

const currentWordId = computed(() => {
  if (workspaceMode.value !== "dialogue" || activeStep.value !== "words") return null;
  const id = sectionWords.value[cardPos.value];
  return id === undefined ? null : id;
});

watch(
  currentWordId,
  (id) => {
    if (workspaceMode.value === "dialogue" && activeStep.value === "words" && id != null) {
      playCurrent();
    }
  },
  { flush: "post" },
);

const sectionProgressPercent = computed(() =>
  sectionWords.value.length ? (100 * (cardPos.value + 1)) / sectionWords.value.length : 0,
);

const sectionWordExample = computed(() => {
  void progressVersion.value;
  void tokenIndexVersion.value;
  void n5ContentVersion.value;
  if (!sectionFlip.value || currentWordId.value == null) return "";
  const i = lessonId.value;
  const id = currentWordId.value;
  return (
    sectionExample(i, activeSection.value, id) ||
    wordScene(id, i) ||
    exampleFor(id, sectionGrammar.value) ||
    ""
  );
});

const sectionWordExtension = computed(() => {
  if (currentWordId.value == null || lessonId.value < 0 || activeSection.value < 0) {
    return null;
  }
  return (
    lessonEpisodes.value[activeSection.value]?.extensions?.find(
      (w: any) => w.id === currentWordId.value,
    ) || null
  );
});

const autoReadLabel = computed(() =>
  audioState.blocked && audioState.autoRead
    ? "开启声音"
    : audioState.autoRead
      ? "自动朗读"
      : "自动朗读关",
);

const lessonWordCount = computed(() =>
  lessonId.value >= 0 ? courseWords(lessonId.value).length : 0,
);
const lessonGrammarCount = computed(() =>
  lessonId.value >= 0 ? courseGrammar(lessonId.value).length : 0,
);

const completionNext = computed(() => {
  void progressVersion.value;
  const i = lessonId.value;
  if (i < 0) return { href: "#lessons", label: "课程", arrow: false };
  if (finished(i) && LESSONS[i + 1]) {
    return { href: "#" + stepUrl(i + 1, nextStep(i + 1)), label: "下一课", arrow: false };
  }
  const step = nextStep(i);
  return { href: "#" + stepUrl(i, step), label: flowLabels[step], arrow: true };
});

const sectionReadingAction = {
  label: "学习文法",
  action: "section-grammar",
  primary: true,
  arrow: true,
};

const activeStoryIndex = computed(() => {
  if (workspaceMode.value !== "dialogue" || activeStep.value !== "read") return -1;
  return hasEpisodes.value && activeSection.value < dlgCount.value
    ? lessonId.value * 6 + activeSection.value
    : -1;
});

const modeBadge = computed(() => {
  if (workspaceMode.value === "done") return "已完成";
  if (workspaceMode.value === "exercise") {
    const ep = lessonEpisodes.value[activeSection.value];
    return ep?.reading ? "深度阅读" : ep?.speaking ? "口语接话" : "综合练习";
  }
  return "";
});

const mobileTitle = computed(() => {
  if (lessonId.value < 0) return "";
  if (workspaceMode.value === "done") return LESSONS[lessonId.value]?.[0] || "";
  const n = activeSection.value;
  const label = lessonSections.value[n]?.label || "";
  const num = `第 ${n + 1} 节`;
  if (workspaceMode.value === "exercise") {
    const ep = lessonEpisodes.value[n];
    const kind = ep?.reading ? "阅读" : "口语";
    return label ? `${kind} · ${num} ${label}` : `${kind} · ${num}`;
  }
  const stepLabel =
    stepItems.value.find((s) => s.key === activeStep.value)?.label || "";
  const head = stepLabel ? `${stepLabel} · ${num}` : num;
  return label ? `${head} ${label}` : head;
});

const outlineGroups = computed(() => {
  void progressVersion.value;
  if (lessonId.value < 0) return [];
  return lessonOutlineGroups(
    lessonId.value,
    activeSection.value,
    false,
    (sec) => selectSectionGroup(sec, { lessonId: lessonId.value }),
    () => go("quiz/read/" + lessonId.value),
  );
});

function clickDo(action: string) {
  document.querySelector<HTMLElement>(`[data-do="${action}"]`)?.click();
}

function toggleAutoRead() {
  audioState.autoRead = audioState.blocked || !audioState.autoRead;
  audioState.blocked = false;
  try {
    localStorage.setItem("hiyori-auto", audioState.autoRead ? "on" : "off");
  } catch {}
  stopSound();
  playCurrent(true);
}

const toolItems = computed(() => {
  void progressVersion.value;
  if (lessonId.value < 0) return [];
  const items: any[] = [];

  if (workspaceMode.value === "dialogue" && activeStep.value === "words" && lessonHasAudio.value) {
    items.push([autoReadLabel.value, toggleAutoRead]);
  }

  if (activeStoryIndex.value >= 0) {
    const s = activeStoryIndex.value;
    const story = storyRef(s)?.story;
    if (lessonHasAudio.value && !platformMobileRef.value) {
      const slowPlaying =
        !audioState.activePreview &&
        audioState.activeAudio === storyClips(s).join(",") &&
        audioState.activeRate === 0.75;
      items.push([slowPlaying ? "■ 停止" : "慢速", () => clickDo("story-slow:" + s)]);
    }
    if (story?.reply) items.push(["接话练习", () => clickDo("reply:" + s)]);
  }

  if (workspaceMode.value === "dialogue" && activeStep.value === "listen" && lessonHasAudio.value) {
    const story = storyRef(lessonId.value * 6 + activeSection.value)?.story;
    if (story) {
      const l = uiState.listening;
      const loopLabel =
        l && (l.repeat > 1 || l.gap || l.from != null || l.to != null)
          ? `${l.repeat} 次 · ${l.gap}s`
          : "精听";
      items.push([loopLabel, () => clickDo("loop-tools")]);
      items.push([l?.write ? "退出听写" : "听写", () => clickDo("write-line")]);
    }
    if (platformMobileRef.value) {
      items.push(["锁屏连播", () => document.querySelector<HTMLElement>(".screen-listen")?.click()]);
    }
  }
  return items;
});

function onSelectStep(step: SectionStepKey) {
  if (lessonId.value < 0 || activeSection.value < 0) return;
  if (step === activeStep.value) return;
  selectSectionStep(lessonId.value, activeSection.value, step, {
    commit: false,
    pushUrl: true,
    groupTestFn: groupTest,
    prevStep: activeStep.value,
  });
}

function onSelectGroup(j: number) {
  selectSectionGroup(j, { lessonId: lessonId.value });
}

function onWordStep(delta: number) {
  if (lessonId.value < 0 || activeSection.value < 0) return;
  stepSectionWord(lessonId.value, activeSection.value, delta);
}
</script>

<template>
  <FlowHeader
    v-if="flow"
    :lesson-id="flow.i"
    :mode="workspaceMode"
    :section-index="activeSection"
    :active-step="activeStep"
    :step-items="stepItems"
    :mobile-title="mobileTitle"
    :mode-badge="modeBadge"
    :outline-groups="outlineGroups"
    :tool-items="toolItems"
    @select-step="onSelectStep"
    @select-section="onSelectGroup"
  />

  <!-- Standalone grammar point view (#point/:g) -->
  <GrammarDesk
    v-if="!flow && uiState.route === 'point' && pointGrammarId >= 0"
    mode="point"
    :grammar-id="pointGrammarId"
  />

  <div v-else-if="workspaceMode === 'done'" class="panel narrow studybox" data-vue-managed="1">
    <h2>本课所有小节已完成</h2>
    <p class="hint">{{ lessonWordCount }} 个词 · {{ lessonGrammarCount }} 项语法</p>
    <a class="btn primary" :href="completionNext.href">
      {{ completionNext.label }}<AppIcon v-if="completionNext.arrow" name="arrow" />
    </a>
  </div>

  <PackExerciseSheet
    v-else-if="workspaceMode === 'exercise'"
    :lesson-id="lessonId"
    :section="activeSection"
    :session="activeSession"
    :hide-chapter-bar="true"
  />

  <template v-else-if="workspaceMode === 'dialogue'">
    <div
      v-if="activeStep === 'words' && currentWordId != null"
      class="narrow"
      data-vue-managed="1"
    >
      <div class="progresslabel">
        <span>
          {{ sectionWords.length }} 词 · {{ sectionGrammar.length }} 项语法
          <em v-if="wordsDone" class="step-done-tag">已学完</em>
        </span>
        <div class="word-progress-right">
          <button
            v-if="lessonHasAudio && !platformMobileRef"
            type="button"
            class="btn autoread compact-autoread"
            title="切换词卡时自动朗读"
            data-do="auto-read"
            data-vue-managed="1"
            :aria-pressed="audioState.autoRead"
          ><AppIcon name="speaker" />{{ autoReadLabel }}</button>
          <div class="word-stepper">
            <button
              type="button"
              data-do="word-prev"
              aria-label="上一词"
              :disabled="cardPos <= 0"
              @click="onWordStep(-1)"
            ><AppIcon name="chev" /></button>
            <span>{{ cardPos + 1 }} / {{ sectionWords.length }}</span>
            <button
              type="button"
              data-do="word-next"
              aria-label="下一词"
              :disabled="cardPos >= sectionWords.length - 1"
              @click="onWordStep(1)"
            ><AppIcon name="chev" /></button>
          </div>
        </div>
      </div>
      <div class="progressbar">
        <i :style="{ width: sectionProgressPercent + '%' }"></i>
      </div>
      <div class="panel above">
        <WordCard
          :word-id="currentWordId"
          :revealed="sectionFlip"
          action="learn"
          :lesson-id="lessonId"
          :section-index="activeSection"
          :example-html="sectionWordExample"
          :extension="sectionWordExtension"
        />
      </div>
    </div>

    <StoryReader
      v-else-if="activeStep === 'read' && hasEpisodes"
      mode="story"
      :lesson-id="lessonId"
      :story-index="lessonId * 6 + activeSection"
      :section-index="activeSection"
      :section-action="sectionReadingAction"
      :hide-chapter-bar="true"
    />

    <StoryReader
      v-else-if="activeStep === 'read'"
      mode="passage"
      :lesson-id="lessonId"
      :section-index="activeSection"
      :section-action="sectionReadingAction"
      :hide-chapter-bar="true"
    />

    <GrammarDesk
      v-else-if="activeStep === 'grammar'"
      :mode="hasEpisodes ? 'pack' : 'lesson-legacy'"
      :lesson-id="lessonId"
      :section="activeSection"
      :grammar-id="pointGrammarId >= 0 ? pointGrammarId : 0"
      :session="activeSession"
      :in-lesson-workspace="true"
    />

    <ListeningPlayer
      v-else-if="activeStep === 'listen'"
      :lesson-id="lessonId"
      :local-section="activeSection"
      :session="activeSession"
      :hide-chapter-bar="true"
      :in-lesson-workspace="true"
    />

    <div
      v-else-if="activeStep === 'quiz' && uiState.quiz"
      class="narrow"
      data-study-title="小测"
      data-vue-managed="1"
    >
      <QuizQuestionCard
        :quiz="uiState.quiz"
        arg="lesson"
        :part="String(lessonId)"
        :section-index="activeSection"
        :is-mobile="platformMobileRef"
      />
    </div>
  </template>
</template>
