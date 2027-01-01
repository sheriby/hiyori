<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import AppIcon from "../AppIcon.vue";
import { pad } from "../../utils/text.ts";
import {
  dialogueCount,
  episodes,
  LESSONS,
  sections,
  unitName,
} from "../../stores/courseStore.ts";
import {
  db,
  passed,
  platformMobileRef,
  progressVersion,
  uiState,
} from "../../stores/useAppStore.ts";
import {
  settings,
  showSheet,
  type SheetGroupTuple,
} from "../../stores/useSheetStore.ts";
import { stopSound } from "../../stores/useAudioStore.ts";
import { clearLine } from "../../services/breakdown.ts";
import { go } from "../../router/routeCoordinator.ts";
import type { SectionStepKey } from "../../services/studyFlow.ts";

export interface FlowStepItem {
  key: SectionStepKey;
  label: string;
  done: boolean;
  href: string;
}

const props = withDefaults(
  defineProps<{
    lessonId: number;
    mode?: "dialogue" | "exercise" | "exam" | "done";
    sectionIndex?: number | null;
    activeStep?: SectionStepKey;
    stepItems?: FlowStepItem[];
    mobileTitle?: string;
    modeBadge?: string;
    outlineGroups?: SheetGroupTuple[];
    toolItems?: any[];
  }>(),
  {
    mode: "dialogue",
    sectionIndex: null,
    activeStep: "read",
    stepItems: () => [],
    mobileTitle: "",
    modeBadge: "",
    outlineGroups: () => [],
    toolItems: () => [],
  },
);

const emit = defineEmits<{
  (e: "select-step", step: SectionStepKey): void;
  (e: "select-section", sectionIndex: number): void;
}>();

const lookupBtnRef = ref<HTMLButtonElement | null>(null);
const starBtnRef = ref<HTMLButtonElement | null>(null);
const menuWrapRef = ref<HTMLDivElement | null>(null);
const pickerBtnRef = ref<HTMLButtonElement | null>(null);
const menuOpen = ref(false);

const lessonTitle = computed(() => LESSONS[props.lessonId]?.[0] || "");
const unitLabel = computed(() =>
  LESSONS[props.lessonId] ? unitName(props.lessonId) : "",
);

const lessonSections = computed(() =>
  props.lessonId >= 0 ? sections[props.lessonId] || [] : [],
);
const lessonEpisodes = computed(() =>
  props.lessonId >= 0 ? episodes(props.lessonId) : [],
);
const hasEpisodes = computed(() => lessonEpisodes.value.length > 0);
const dlgCount = computed(() =>
  props.lessonId >= 0 ? dialogueCount(props.lessonId) : 4,
);

const passedSections = computed(() => {
  void progressVersion.value;
  return props.lessonId >= 0 ? [...passed(props.lessonId)] : [];
});

const isStarred = computed(() => {
  void progressVersion.value;
  return Boolean(db?.stars?.includes("l" + props.lessonId));
});

const isExamDone = computed(() => {
  void progressVersion.value;
  return props.lessonId >= 0 && Boolean(db?.done?.includes(props.lessonId));
});

const showSteps = computed(
  () => props.mode === "dialogue" && props.stepItems.length > 0,
);

const dialogueRows = computed(() => {
  const list = lessonSections.value;
  const eps = lessonEpisodes.value;
  const count = hasEpisodes.value ? dlgCount.value : list.length;
  return list
    .map((sec, idx) => ({
      idx,
      label: sec.label,
      num: pad(idx + 1),
      ep: eps[idx] || null,
    }))
    .filter((row) => !hasEpisodes.value || row.idx < count);
});

const appliedRows = computed(() => {
  if (!hasEpisodes.value) return [];
  const list = lessonSections.value;
  const eps = lessonEpisodes.value;
  const count = dlgCount.value;
  return list
    .map((sec, idx) => {
      const ep = eps[idx] || null;
      const isReading = Boolean(ep?.reading);
      const isApplied = idx >= count || isReading || Boolean(ep?.speaking);
      if (!isApplied) return null;
      return {
        idx,
        label: sec.label,
        kind: isReading ? "阅读" : "口语",
        icon: isReading ? "book" : "speaker",
      };
    })
    .filter(
      (
        row,
      ): row is {
        idx: number;
        label: string;
        kind: string;
        icon: string;
      } => row !== null,
    );
});

const currentSectionLabel = computed(() => {
  if (props.mode === "exam") return "整课测验";
  if (props.mode === "done") return "";
  const idx = props.sectionIndex ?? -1;
  if (idx < 0) return "";
  const sec = lessonSections.value[idx];
  if (!sec) return "";
  const ep = lessonEpisodes.value[idx];
  if (
    hasEpisodes.value &&
    (idx >= dlgCount.value || ep?.reading || ep?.speaking)
  ) {
    return `${ep?.reading ? "阅读" : "口语"} · ${sec.label}`;
  }
  return `${pad(idx + 1)} · ${sec.label}`;
});

const computedMobileTitle = computed(() => {
  if (props.mobileTitle) return props.mobileTitle;
  return lessonTitle.value;
});

function closeMenu(restoreFocus = false) {
  if (!menuOpen.value) return;
  menuOpen.value = false;
  if (restoreFocus) {
    pickerBtnRef.value?.focus();
  }
}

function toggleMenu() {
  menuOpen.value = !menuOpen.value;
}

function pickSection(idx: number) {
  menuOpen.value = false;
  emit("select-section", idx);
}

function onOutsidePointerDown(e: PointerEvent) {
  const wrap = menuWrapRef.value;
  if (wrap && e.target instanceof Node && wrap.contains(e.target)) return;
  closeMenu(false);
}

function onCaptureKeydown(e: KeyboardEvent) {
  if (e.key === "Escape" && menuOpen.value) {
    e.preventDefault();
    e.stopPropagation();
    closeMenu(true);
  }
}

function bindMenuListeners(active: boolean) {
  if (active) {
    document.addEventListener("pointerdown", onOutsidePointerDown);
    window.addEventListener("keydown", onCaptureKeydown, true);
  } else {
    document.removeEventListener("pointerdown", onOutsidePointerDown);
    window.removeEventListener("keydown", onCaptureKeydown, true);
  }
}

watch(menuOpen, (open) => {
  bindMenuListeners(open);
});

watch(
  () => [props.lessonId, props.sectionIndex, props.mode, props.activeStep],
  () => {
    menuOpen.value = false;
  },
);

onBeforeUnmount(() => {
  bindMenuListeners(false);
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
  const sheetSteps = showSteps.value
    ? props.stepItems.map((s) => ({
        key: s.key,
        label: s.label,
        chosen: s.key === props.activeStep,
        action: () => emit("select-step", s.key),
      }))
    : [];
  showSheet(lessonTitle.value, props.outlineGroups, sheetSteps);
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
      <strong class="lesson-title" :title="lessonTitle">{{ lessonTitle }}</strong>

      <template v-if="currentSectionLabel">
        <span class="crumb-sep" aria-hidden="true">/</span>
        <div ref="menuWrapRef" class="section-menu-wrap" data-no-lookup>
          <button
            ref="pickerBtnRef"
            type="button"
            class="section-picker"
            :class="{ open: menuOpen }"
            aria-haspopup="menu"
            :aria-expanded="menuOpen"
            :title="currentSectionLabel"
            @click.stop="toggleMenu"
          >
            <span class="section-picker-text">{{ currentSectionLabel }}</span>
            <AppIcon name="chev" />
          </button>

          <div
            class="section-popover"
            :class="{ open: menuOpen }"
            :hidden="!menuOpen"
            role="menu"
            aria-label="课程大纲"
          >
            <div class="lesson-tools" data-vue-managed="1">
              <div class="groupbar">
                <div v-if="dialogueRows.length" class="menu-group-label">对话小节</div>
                <button
                  v-for="row in dialogueRows"
                  :key="row.idx"
                  type="button"
                  :data-do="'group:' + row.idx"
                  :class="{ chosen: mode !== 'exam' && row.idx === sectionIndex }"
                  :aria-label="'第 ' + (row.idx + 1) + ' 节'"
                  :aria-pressed="mode !== 'exam' && row.idx === sectionIndex"
                  @click="pickSection(row.idx)"
                >
                  <span class="menu-num">{{ row.num }}</span>
                  <span class="menu-label">{{ row.label }}</span>
                  <span
                    v-if="passedSections.includes(row.idx)"
                    class="menu-mark"
                    aria-hidden="true"
                  >✓</span>
                </button>

                <template v-if="appliedRows.length">
                  <div class="menu-group-label">综合应用</div>
                  <button
                    v-for="row in appliedRows"
                    :key="row.idx"
                    type="button"
                    :data-do="'group:' + row.idx"
                    :class="{ chosen: mode !== 'exam' && row.idx === sectionIndex }"
                    :aria-label="'第 ' + (row.idx + 1) + ' 节'"
                    :aria-pressed="mode !== 'exam' && row.idx === sectionIndex"
                    @click="pickSection(row.idx)"
                  >
                    <AppIcon :name="row.icon" class="menu-icon" />
                    <span class="menu-label">{{ row.kind }} · {{ row.label }}</span>
                    <span
                      v-if="passedSections.includes(row.idx)"
                      class="menu-mark"
                      aria-hidden="true"
                    >✓</span>
                  </button>
                </template>

                <div class="menu-group-label">课末考核</div>
                <a
                  class="exam-tab"
                  :class="{ chosen: mode === 'exam' }"
                  :href="'#quiz/read/' + lessonId"
                  :aria-current="mode === 'exam' ? 'page' : undefined"
                  @click="menuOpen = false"
                >
                  <AppIcon name="test" class="menu-icon" />
                  <span class="menu-label">整课测验</span>
                  <span v-if="isExamDone" class="menu-mark" aria-hidden="true">✓</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </template>
    </div>

    <div class="flowhead-right">
      <div v-if="showSteps" class="flowtabs" role="navigation" aria-label="本节学习步骤">
        <a
          v-for="(tab, j) in stepItems"
          :key="tab.key"
          :href="tab.href"
          :data-step="tab.key"
          :class="{ chosen: tab.key === activeStep }"
          :aria-current="tab.key === activeStep ? 'step' : undefined"
          @click.prevent="emit('select-step', tab.key)"
        >
          <b>{{ tab.done && tab.key !== activeStep ? "✓" : j + 1 }}</b>{{ tab.label }}
        </a>
      </div>

      <div class="flowhead-actions">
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
