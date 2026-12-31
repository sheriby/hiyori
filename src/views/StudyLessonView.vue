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
  localId,
  owners,
  sections,
  storyClips,
  storyRef,
} from "../stores/courseStore.ts";
import {
  finished,
  groupSession,
  nextGroup,
  nextStep,
  passed,
  platformMobileRef,
  progressVersion,
  uiState,
} from "../stores/useAppStore.ts";
import { audioState, playCurrent } from "../stores/useAudioStore.ts";
import {
  applicationTitle,
  exampleFor,
  flowLabels,
  flowState,
  runSectionPhase,
  sectionExample,
  selectSectionGroup,
  stepUrl,
  togglePreviewReading,
} from "../services/studyFlow.ts";
import { groupTest } from "../features/quiz/quizLogic.ts";
import { replyPractice, wordScene } from "../services/readerViews.ts";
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

const isFlashLesson = computed(
  () => uiState.route === "flash" && uiState.arg === "lesson" && lessonId.value >= 0,
);
const lessonHasAudio = computed(() =>
  lessonId.value < 0 ? true : !isPreviewStage(owners.l[lessonId.value] ?? 0),
);
const sectionIdx = computed(() => {
  const raw = /^[0-5]$/.test(uiState.part) ? +uiState.part : 0;
  if (hasEpisodes.value) {
    return Math.min(raw, Math.max(0, lessonEpisodes.value.length - 1));
  }
  return raw;
});
const listenSectionIdx = sectionIdx;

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

const sectionSession = computed(() => {
  void progressVersion.value;
  void uiState.browsingSection;
  return isFlashLesson.value && flashSectionIdx.value >= 0
    ? groupSession(lessonId.value)
    : null;
});

const sectionObj = computed(() =>
  isFlashLesson.value && flashSectionIdx.value >= 0
    ? sections[lessonId.value]?.[flashSectionIdx.value] || null
    : null,
);

const passedSections = computed(() => {
  void progressVersion.value;
  return lessonId.value >= 0 ? [...passed(lessonId.value)] : [];
});

const sectionWords = computed(() => sectionObj.value?.words || []);
const sectionGrammar = computed(() => sectionObj.value?.grammar || []);

const sectionPos = computed(() => {
  void progressVersion.value;
  return sectionSession.value?.pos ?? 0;
});

const sectionFlip = computed(() => {
  void progressVersion.value;
  return Boolean(sectionSession.value?.flip);
});

const sectionPhase = computed(() => {
  void progressVersion.value;
  return sectionSession.value?.phase || "";
});

// Synchronously keep uiState.quiz aligned with sectionSession.quiz so window.quiz
// is live immediately for section-flow.cjs & n5-first-feedback.cjs.
watch(
  () => [
    uiState.route,
    uiState.arg,
    uiState.part,
    progressVersion.value,
    uiState.browsingSection,
  ],
  () => {
    if (uiState.route !== "flash" || uiState.arg !== "lesson") return;
    const i = lessonId.value;
    if (i < 0) {
      uiState.quiz = null;
      return;
    }
    const n = nextGroup(i);
    const b = n >= 0 ? groupSession(i) : null;
    const scene = n >= 0 ? sections[i]?.[n]?.scene : null;
    uiState.quiz = !b || (episodes(i).length && scene) ? null : b.quiz || null;
  },
  { flush: "sync", immediate: true },
);

const flashBodyKind = computed(() => {
  if (!isFlashLesson.value) return "";
  if (flashSectionIdx.value < 0 || !sectionSession.value) return "done";
  if (hasEpisodes.value && sectionObj.value?.scene) return "pack-exercise";
  if (hasEpisodes.value && !uiState.quiz && sectionPhase.value === "grammar")
    return "pack-grammar";
  if (uiState.quiz) return "quiz";
  if (sectionObj.value?.scene) {
    if (sectionPhase.value === "listen") return "app-listen";
    if (sectionPhase.value === "reply") return "app-reply";
    if (sectionPhase.value === "grammar") return "app-grammar";
    return "app-reading";
  }
  if (uiState.previewReading) return "preview-reading";
  if (sectionPos.value >= sectionWords.value.length) {
    if (sectionPhase.value === "grammar") return "section-grammar";
    if (sectionPhase.value === "listen") return "section-listen";
    return "section-reading";
  }
  return "flashcard";
});

const currentWordId = computed(() => {
  if (flashBodyKind.value !== "flashcard") return null;
  const id = sectionWords.value[sectionPos.value];
  return id === undefined ? null : id;
});

watch(
  currentWordId,
  (id) => {
    if (isFlashLesson.value && id != null) playCurrent();
  },
  { flush: "post" },
);

const sectionProgressPercent = computed(() =>
  sectionWords.value.length ? (100 * sectionPos.value) / sectionWords.value.length : 0,
);

const sectionWordExample = computed(() => {
  void progressVersion.value;
  void tokenIndexVersion.value;
  void n5ContentVersion.value;
  if (!sectionFlip.value || currentWordId.value == null) return "";
  const i = lessonId.value;
  const id = currentWordId.value;
  return (
    sectionExample(i, flashSectionIdx.value, id) ||
    wordScene(id, i) ||
    exampleFor(id, sectionGrammar.value) ||
    ""
  );
});

const sectionWordExtension = computed(() => {
  if (currentWordId.value == null || lessonId.value < 0 || flashSectionIdx.value < 0)
    return null;
  return (
    lessonEpisodes.value[flashSectionIdx.value]?.extensions?.find(
      (w: any) => w.id === currentWordId.value,
    ) || null
  );
});

const showSectionTools = computed(
  () => flashBodyKind.value === "flashcard" && !uiState.previewReading,
);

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

const previewReadingAction = { label: "继续学词", action: "close-reading", primary: true };
const sectionReadingAction = {
  label: "学习文法",
  action: "section-grammar",
  primary: true,
  arrow: true,
};
const applicationReadingAction = computed(() => ({
  label: sectionObj.value?.scene ? applicationTitle(sectionObj.value.scene) : "文法",
  action: "section-grammar",
  primary: true,
  arrow: true,
}));

const applicationReplyHtml = computed(() => {
  void uiState.showRuby;
  void tokenIndexVersion.value;
  void n5ContentVersion.value;
  return flashBodyKind.value === "app-reply"
    ? replyPractice(lessonId.value * 6 + flashSectionIdx.value)
    : "";
});

const activeSectionIndex = computed(() => {
  if (uiState.route === "lesson") return sectionIdx.value;
  if (uiState.route === "listen") return listenSectionIdx.value;
  if (uiState.route === "point") return pointSectionIdx.value;
  return isFlashLesson.value && flashSectionIdx.value >= 0 ? flashSectionIdx.value : 0;
});

const activeStoryIndex = computed(() => {
  if (uiState.route === "lesson" && hasEpisodes.value && sectionIdx.value < dlgCount.value)
    return lessonId.value * 6 + sectionIdx.value;
  if (flashBodyKind.value === "app-reading")
    return lessonId.value * 6 + flashSectionIdx.value;
  if (
    hasEpisodes.value &&
    (flashBodyKind.value === "preview-reading" ||
      flashBodyKind.value === "section-reading")
  )
    return lessonId.value * 6 + flashSectionIdx.value;
  return -1;
});

const activeListeningLocal = computed(() => {
  if (uiState.route === "listen" && lessonId.value >= 0) return listenSectionIdx.value;
  if (flashBodyKind.value === "app-listen" || flashBodyKind.value === "section-listen")
    return flashSectionIdx.value;
  return -1;
});

function clickDo(action: string) {
  document.querySelector<HTMLElement>(`[data-do="${action}"]`)?.click();
}

const mobileTitle = computed(() => {
  if (!flow.value) return "";
  const i = flow.value.i;
  const lessonName = LESSONS[i]?.[0] || "";
  const lessonNo = "第 " + pad(localId("l", i) + 1) + " 课";

  if (uiState.route === "lesson") {
    return hasEpisodes.value
      ? `${lessonNo} · 第 ${sectionIdx.value + 1} 节`
      : `${lessonNo} · ${flowLabels[1]}`;
  }
  if (uiState.route === "listen") {
    return hasEpisodes.value
      ? `${lessonNo} · 第 ${listenSectionIdx.value + 1} 节`
      : `${lessonNo} · ${flowLabels[3]}`;
  }
  if (uiState.route === "point") {
    return hasEpisodes.value
      ? `${lessonNo} · 第 ${pointSectionIdx.value + 1} 节`
      : `${flowLabels[2]} · ${lessonName}`;
  }

  const n = flashSectionIdx.value;
  const kind = flashBodyKind.value;
  const isLessonBody = [
    "pack-exercise",
    "pack-grammar",
    "app-listen",
    "app-reading",
    "preview-reading",
    "section-listen",
    "section-reading",
  ].includes(kind);
  if (isLessonBody) return `${lessonNo} · 第 ${n + 1} 节`;

  const currentTabText =
    n >= 0 && lessonSections.value[n]
      ? (passedSections.value.includes(n) ? "✓ " : "") + lessonSections.value[n].label
      : lessonName;
  const label =
    kind === "quiz"
      ? "测验"
      : kind === "app-reply"
        ? "接话练习"
        : kind === "app-grammar"
          ? sectionObj.value?.scene
            ? applicationTitle(sectionObj.value.scene)
            : "文法"
          : kind === "section-grammar"
            ? "文法"
            : "单词";
  return `${label} · ${currentTabText}`;
});

const chapterItems = computed(() => {
  if (!flow.value) return [];
  const i = flow.value.i;
  if (isFlashLesson.value) {
    return lessonSections.value.map((row, j) => [
      (passedSections.value.includes(j) ? "✓ " : "") + row.label,
      () => clickDo("group:" + j),
      null,
      j === flashSectionIdx.value,
    ]);
  }
  if (!hasEpisodes.value) return [];
  if (uiState.route === "lesson") {
    return lessonEpisodes.value.map((ep, j) => [
      ep.label,
      () => go(`lesson/${i}/${j}`),
      null,
      j === sectionIdx.value,
    ]);
  }
  if (uiState.route === "listen") {
    return lessonEpisodes.value.map((ep, j) => [
      ep.label,
      () => go(`listen/${i}/${j}`),
      null,
      j === listenSectionIdx.value,
    ]);
  }
  if (uiState.route === "point") {
    return lessonEpisodes.value.map((ep, j) => [
      ep.label,
      () => go(j < dlgCount.value ? `${stepUrl(i, 2)}/${j}` : `lesson/${i}/${j}`),
      null,
      j === pointSectionIdx.value,
    ]);
  }
  return [];
});

const toolItems = computed(() => {
  void progressVersion.value;
  if (!flow.value) return [];
  const items: any[] = [];

  if (isFlashLesson.value) {
    items.push([
      "本课目录",
      () => {
        uiState.indexDialog = { mode: "group", lesson: lessonId.value };
      },
      "library",
    ]);
    if (showSectionTools.value) {
      items.push(["本节课文", () => clickDo("open-reading")]);
      if (lessonHasAudio.value) {
        items.push([autoReadLabel.value, () => clickDo("auto-read")]);
      }
    }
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
    if (story?.tip) items.push(["提示", () => clickDo("tips:" + s)]);
  }

  if (activeListeningLocal.value >= 0 && lessonHasAudio.value) {
    const story = storyRef(lessonId.value * 6 + activeListeningLocal.value)?.story;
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
</script>

<template>
  <FlowHeader
    v-if="flow"
    :lesson-id="flow.i"
    :step="flow.step"
    :section-index="activeSectionIndex"
    :mobile-title="mobileTitle"
    :chapter-items="chapterItems"
    :tool-items="toolItems"
  />

  <div v-if="isFlashLesson" class="narrow lesson-tools" data-vue-managed="1">
    <div class="groupbar">
      <button
        v-for="(row, j) in lessonSections"
        :key="j"
        type="button"
        :data-do="'group:' + j"
        :class="{ chosen: j === flashSectionIdx }"
        :aria-label="'第 ' + (j + 1) + ' 节'"
        :aria-pressed="j === flashSectionIdx"
        @click="selectSectionGroup(j)"
      >{{ passedSections.includes(j) ? "✓ " : "" }}{{ row.label }}</button>
    </div>
    <button
      type="button"
      class="index-btn"
      data-do="open-index"
      aria-haspopup="dialog"
      @click="uiState.indexDialog = { mode: 'group', lesson: +uiState.part }"
    >目录</button>
    <div v-if="showSectionTools" class="narrow section-tools">
      <span>第 {{ flashSectionIdx + 1 }} 节</span>
      <button
        type="button"
        class="btn"
        :data-do="uiState.previewReading ? 'close-reading' : 'open-reading'"
        @click="togglePreviewReading(!uiState.previewReading)"
      ><AppIcon name="book" /> 本节课文</button>
      <button
        v-if="lessonHasAudio"
        type="button"
        class="btn autoread"
        title="自动朗读"
        data-do="auto-read"
        data-vue-managed="1"
        :aria-pressed="audioState.autoRead"
      ><AppIcon name="speaker" />{{ autoReadLabel }}</button>
    </div>
  </div>

  <template v-if="uiState.route === 'lesson' && lessonId >= 0">
    <PackExerciseSheet
      v-if="hasEpisodes && sectionIdx >= dlgCount"
      :lesson-id="lessonId"
      :section="sectionIdx"
    />
    <StoryReader
      v-else-if="hasEpisodes"
      mode="story"
      :lesson-id="lessonId"
      :story-index="lessonId * 6 + sectionIdx"
      :section-index="sectionIdx"
    />
    <StoryReader v-else mode="lesson" :lesson-id="lessonId" />
  </template>

  <ListeningPlayer
    v-else-if="uiState.route === 'listen' && lessonId >= 0"
    :lesson-id="lessonId"
    :local-section="listenSectionIdx"
  />

  <template v-else-if="uiState.route === 'point' && pointGrammarId >= 0">
    <GrammarDesk
      v-if="flow"
      :mode="hasEpisodes ? 'pack' : 'lesson-legacy'"
      :lesson-id="flow.i"
      :section="pointSectionIdx"
      :grammar-id="pointGrammarId"
    />
    <GrammarDesk v-else mode="point" :grammar-id="pointGrammarId" />
  </template>

  <template v-else-if="isFlashLesson">
    <div v-if="flashBodyKind === 'done'" class="panel narrow studybox" data-vue-managed="1">
      <h2>本课所有小节已完成</h2>
      <p class="hint">{{ lessonWordCount }} 个词 · {{ lessonGrammarCount }} 项语法</p>
      <a class="btn primary" :href="completionNext.href">
        {{ completionNext.label }}<AppIcon v-if="completionNext.arrow" name="arrow" />
      </a>
    </div>

    <PackExerciseSheet
      v-else-if="flashBodyKind === 'pack-exercise'"
      :lesson-id="lessonId"
      :section="flashSectionIdx"
      :session="sectionSession"
    />

    <GrammarDesk
      v-else-if="flashBodyKind === 'pack-grammar'"
      mode="pack"
      :lesson-id="lessonId"
      :section="flashSectionIdx"
      :session="sectionSession"
    />

    <div
      v-else-if="flashBodyKind === 'quiz' && uiState.quiz"
      class="narrow"
      data-study-title="测验"
      data-vue-managed="1"
    >
      <QuizQuestionCard
        :quiz="uiState.quiz"
        :arg="uiState.arg"
        :part="uiState.part"
        :is-mobile="platformMobileRef"
      />
    </div>

    <ListeningPlayer
      v-else-if="flashBodyKind === 'app-listen' || flashBodyKind === 'section-listen'"
      :lesson-id="lessonId"
      :local-section="flashSectionIdx"
      :session="sectionSession"
    />

    <div
      v-else-if="flashBodyKind === 'app-reply'"
      class="narrow panel studybox role-play"
      data-vue-managed="1"
    >
      <h2>接话练习</h2>
      <div style="display: contents" v-html="applicationReplyHtml"></div>
      <div class="actions">
        <button type="button" class="btn" data-do="section-listen" @click="runSectionPhase('section-listen', groupTest)">回到盲听</button>
        <button type="button" class="btn primary" data-do="start-section" @click="runSectionPhase('start-section', groupTest)">接话挑战</button>
      </div>
    </div>

    <StoryReader
      v-else-if="flashBodyKind === 'app-reading'"
      mode="story"
      :lesson-id="lessonId"
      :story-index="lessonId * 6 + flashSectionIdx"
      :section-index="flashSectionIdx"
      :section-action="applicationReadingAction"
      :hide-chapter-bar="true"
    />

    <GrammarDesk
      v-else-if="flashBodyKind === 'app-grammar'"
      mode="application"
      :lesson-id="lessonId"
      :section="flashSectionIdx"
      :session="sectionSession"
    />

    <StoryReader
      v-else-if="flashBodyKind === 'preview-reading'"
      :mode="hasEpisodes ? 'story' : 'passage'"
      :lesson-id="lessonId"
      :story-index="lessonId * 6 + flashSectionIdx"
      :section-index="flashSectionIdx"
      :section-action="previewReadingAction"
      :hide-chapter-bar="true"
    />

    <GrammarDesk
      v-else-if="flashBodyKind === 'section-grammar'"
      :mode="lessonId === 0 ? 'first' : 'episode'"
      :lesson-id="lessonId"
      :section="flashSectionIdx"
      :session="sectionSession"
    />

    <StoryReader
      v-else-if="flashBodyKind === 'section-reading'"
      :mode="hasEpisodes ? 'story' : 'passage'"
      :lesson-id="lessonId"
      :story-index="lessonId * 6 + flashSectionIdx"
      :section-index="flashSectionIdx"
      :section-action="sectionReadingAction"
      :hide-chapter-bar="true"
    />

    <div
      v-else-if="flashBodyKind === 'flashcard' && currentWordId != null"
      class="narrow"
      data-vue-managed="1"
    >
      <div class="progresslabel">
        <span>{{ sectionWords.length }} 词 · {{ sectionGrammar.length }} 项语法</span>
        <span>{{ sectionPos + 1 }} / {{ sectionWords.length }}</span>
      </div>
      <div class="progressbar">
        <i :style="{ width: sectionProgressPercent + '%' }"></i>
      </div>
      <div class="panel above">
        <WordCard
          :word-id="currentWordId"
          :revealed="sectionFlip"
          action="learn"
          :example-html="sectionWordExample"
          :extension="sectionWordExtension"
        />
      </div>
    </div>
  </template>
</template>
