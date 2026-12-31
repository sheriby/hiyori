<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoute } from "vue-router";
import AppIcon from "../AppIcon.vue";
import {
  dialogueCount,
  episodes,
  LESSONS,
  localId,
  unitName,
} from "../../stores/courseStore.ts";
import {
  db,
  platformMobileRef,
  progressVersion,
  uiState,
} from "../../stores/useAppStore.ts";
import { settings, showSheet } from "../../stores/useSheetStore.ts";
import { stopSound } from "../../stores/useAudioStore.ts";
import { clearLine } from "../../services/breakdown.ts";
import { go } from "../../router/routeCoordinator.ts";
import { flowLabels, stepUrl, visited } from "../../services/studyFlow.ts";
import { pointUrl } from "../../utils/studyPackFormat.ts";
import { pad } from "../../utils/text.ts";

const props = withDefaults(
  defineProps<{
    lessonId: number;
    step: number;
    mobileTitle?: string;
    chapterItems?: any[];
    toolItems?: any[];
    sectionIndex?: number | null;
  }>(),
  {
    mobileTitle: "",
    chapterItems: () => [],
    toolItems: () => [],
    sectionIndex: null,
  },
);

const stepIcons = ["cards", "book", "grammar", "headphones", "test"];
const lookupBtnRef = ref<HTMLButtonElement | null>(null);
const starBtnRef = ref<HTMLButtonElement | null>(null);

const lessonTitle = computed(() => LESSONS[props.lessonId]?.[0] || "");
const unitLabel = computed(() =>
  LESSONS[props.lessonId] ? unitName(props.lessonId) : "",
);

const route = useRoute();
const isStarred = computed(() => {
  void progressVersion.value;
  return Boolean(db?.stars?.includes("l" + props.lessonId));
});

const hasEpisodes = computed(() => episodes(props.lessonId).length > 0);
const dlgCount = computed(() => dialogueCount(props.lessonId));

const localSection = computed(() => {
  void route.fullPath;
  if (
    !hasEpisodes.value ||
    !(props.step === 1 || props.step === 2 || props.step === 3)
  ) {
    return 0;
  }
  if (props.sectionIndex != null && Number.isInteger(props.sectionIndex)) {
    return props.sectionIndex;
  }
  return uiState.route === "point"
    ? Number(location.hash.split("/")[3] || 0)
    : Number(uiState.part || 0);
});

function tabDestination(j: number) {
  const i = props.lessonId;
  const local = localSection.value;
  if (!hasEpisodes.value || !local) return stepUrl(i, j);
  if (j === 2) {
    return pointUrl(i, local < dlgCount.value ? local : 0);
  }
  if (j === 1 || j === 3) return stepUrl(i, j) + "/" + local;
  return stepUrl(i, j);
}

const flowTabs = computed(() => {
  void progressVersion.value;
  const i = props.lessonId;
  const step = props.step;
  return flowLabels.map((label, j) => ({
    label,
    href: "#" + tabDestination(j),
    chosen: j === step,
    badge: visited(i, j) && j !== step ? "✓" : String(j + 1),
  }));
});

const computedMobileTitle = computed(() => {
  if (props.mobileTitle) return props.mobileTitle;
  const label = flowLabels[props.step] || "";
  if (
    (props.step === 1 || props.step === 3) &&
    props.sectionIndex != null &&
    Number.isInteger(props.sectionIndex) &&
    LESSONS[props.lessonId]
  ) {
    return (
      "第 " +
      pad(localId("l", props.lessonId) + 1) +
      " 课 · 第 " +
      (props.sectionIndex + 1) +
      " 节"
    );
  }
  return label ? label + " · " + lessonTitle.value : lessonTitle.value;
});

function onMobileBack() {
  if (uiState.previewReading) {
    uiState.previewReading = false;
    stopSound();
    return;
  }
  if (uiState.breakdown || document.querySelector(".detail-pane:not([hidden])")) {
    clearLine();
    return;
  }
  const glossSheet = document.querySelector<HTMLDialogElement>(".gloss-sheet[open]");
  if (glossSheet) {
    glossSheet.close?.();
    return;
  }
  const gloss = document.querySelector(".glossary.expanded");
  if (gloss) {
    gloss.classList.remove("expanded");
    return;
  }
  go("lessons");
}

function openPicker() {
  const stageItems = flowLabels.map((label, j) => [
    label,
    () => go(tabDestination(j)),
    stepIcons[j],
    j === props.step,
  ]);
  showSheet(lessonTitle.value, [
    ["", stageItems],
    ["小节", props.chapterItems],
  ]);
}

function openMore() {
  const moreToolItems = [
    ...props.toolItems,
    ["查词", lookupBtnRef.value, "search"],
    ["收藏本课", starBtnRef.value, "bookmark", isStarred.value],
  ];
  const filteredSettings = settings().filter(
    ([label]) => label.startsWith("离线") || label.startsWith("播放"),
  );
  showSheet("更多", [
    ["", moreToolItems],
    ["", filteredSettings],
  ]);
}
</script>

<template>
  <div class="flowhead narrow" data-vue-managed="1">
    <div class="panel-head">
      <a class="back" href="#lessons">
        <AppIcon name="arrow" />{{ unitLabel }}
      </a>
      <strong>{{ lessonTitle }}</strong>
      <button
        ref="lookupBtnRef"
        type="button"
        class="linkbtn"
        data-lookup=""
        title="查词 · ⌘ K"
        aria-label="查词"
      >
        <AppIcon name="search" />
      </button>
      <button
        ref="starBtnRef"
        type="button"
        class="linkbtn"
        :class="{ on: isStarred }"
        :data-do="'star:l' + lessonId"
        :aria-label="isStarred ? '取消收藏' : '收藏'"
        :aria-pressed="isStarred"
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

    <div v-if="platformMobileRef" class="study-bar" data-no-lookup>
      <button type="button" aria-label="返回课程" @click.stop="onMobileBack">
        <AppIcon name="chev" />
      </button>
      <button
        type="button"
        class="lesson-picker"
        aria-haspopup="dialog"
        @click.stop="openPicker"
      >
        <span>{{ computedMobileTitle }}</span>
        <AppIcon name="chev" />
      </button>
      <button type="button" aria-label="更多操作" @click.stop="openMore">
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
</template>
