<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import AppIcon from "../../components/AppIcon.vue";
import WordCard from "./WordCard.vue";
import { goBackOr, resolveBackTarget } from "../../router/navHistory";
import { pad } from "../../utils/text.ts";
import { Review } from "../../domain/review.ts";
import { extensionFor, owners, STAGES, unitName } from "../../stores/courseStore.ts";
import {
  cardClip,
  DAILY_GOAL_OPTIONS,
  dailyGoalRef,
  dailyReviewSummary,
  db,
  platform,
  platformMobileRef,
  progressVersion,
  setDailyGoal,
  snoozeBacklog,
  stageRef,
  toast,
  uiState,
} from "../../stores/useAppStore.ts";
import { syncViewEffects } from "../../router/routeCoordinator.ts";
import { audioState, isPreviewClip, playCurrent } from "../../stores/useAudioStore.ts";
import { startFlash, undoDepth, undoFlash } from "../../services/flashcards.ts";
import { wordScene } from "../../services/readerViews.ts";
import { extraQueue } from "../dictionary/dictionaryData.ts";

const router = useRouter();

watch(
  () => [uiState.route, uiState.arg, uiState.part],
  () => {
    if (uiState.route === "flash" && uiState.arg !== "lesson" && !uiState.flash) {
      startFlash(uiState.arg);
    }
  },
  { immediate: true, flush: "sync" },
);

watch(
  [() => uiState.flash?.idx, () => uiState.flash?.ids],
  () => {
    if (uiState.route === "flash" && uiState.arg !== "lesson") {
      playCurrent();
    }
  },
  { flush: "post" },
);

function onUndo() {
  undoFlash();
}

function onNewFlash() {
  startFlash(uiState.arg);
  syncViewEffects();
}

function onRetryFlash() {
  if (!uiState.flash) return;
  uiState.flash = {
    ...uiState.flash,
    ids: [...uiState.flash.again],
    idx: 0,
    flip: false,
    again: [],
  };
  syncViewEffects();
}

function onSnoozeDue() {
  snoozeBacklog();
  syncViewEffects();
}

function onSelectGoal(goal: number) {
  if (dailyGoalRef.value === goal) return;
  setDailyGoal(goal);
  toast(`每日复习上限已设为 ${goal} 词`);
}

function onUndoKeydown(e: KeyboardEvent) {
  const target = e.target as Element | null;
  if (
    e.defaultPrevented ||
    uiState.route !== "flash" ||
    uiState.arg === "lesson" ||
    !(e.metaKey || e.ctrlKey) ||
    e.altKey ||
    e.shiftKey ||
    e.key.toLowerCase() !== "z" ||
    e.repeat ||
    e.isComposing ||
    document.querySelector("dialog[open]") ||
    target?.closest?.("input,textarea,select,[contenteditable=true]")
  ) {
    return;
  }
  if (uiState.flash?.undo) {
    e.preventDefault();
    undoFlash();
  }
}

onMounted(() => {
  document.addEventListener("keydown", onUndoKeydown);
});

onBeforeUnmount(() => {
  document.removeEventListener("keydown", onUndoKeydown);
});

const isMobile = computed(() => platformMobileRef.value || platform.mobile);

const flash = computed(() => uiState.flash);

const currentId = computed(() => {
  const f = flash.value;
  return f ? f.ids[f.idx] : undefined;
});

const isCourse = computed(() => flash.value?.mode === "course");
const isVocabBook = computed(
  () =>
    flash.value?.mode === "pack" ||
    /^(?:all|due)-n[2345]$/.test(flash.value?.mode || ""),
);
const isDueMode = computed(
  () =>
    flash.value?.mode === "due" || /^due-n[2345]$/.test(flash.value?.mode || ""),
);
const isLeechMode = computed(() => flash.value?.mode === "leech");
const isCustomMode = computed(() => flash.value?.mode === "custom");
const showDailyGoalPicker = computed(() => !isCourse.value);

const activeStage = computed(() => {
  const f = flash.value;
  if (f?.mode === "course" && Number.isInteger(f.lesson) && owners.l[f.lesson] != null) {
    return owners.l[f.lesson];
  }
  const m = /^(?:all|due)-(n[2345])$/.exec(f?.mode || "");
  if (m) {
    const idx = STAGES.indexOf(m[1].toUpperCase());
    if (idx >= 0) return idx;
  }
  return stageRef.value;
});
const stageLabel = computed(() => STAGES[activeStage.value] || "N5");

const returnUrl = computed(() =>
  isCourse.value
    ? "lessons"
    : isVocabBook.value
      ? "vocab"
      : isLeechMode.value
        ? "practice"
        : isCustomMode.value || flash.value?.mode === "saved"
          ? "saved"
          : "words",
);

const returnLabel = computed(() =>
  isCourse.value
    ? "课程"
    : isVocabBook.value
      ? "词汇书"
      : isLeechMode.value
        ? "练习"
        : isCustomMode.value || flash.value?.mode === "saved"
          ? "收藏"
          : "返回词库",
);

const backFallbackPath = computed(() => "/" + returnUrl.value);
const backTarget = computed(() =>
  resolveBackTarget(backFallbackPath.value, returnLabel.value),
);
function handleBack() {
  goBackOr(router, backFallbackPath.value);
}

const headingTitle = computed(() =>
  isCourse.value && flash.value
    ? unitName(flash.value.lesson) + " · 单词"
    : flash.value?.packTitle || `${stageLabel.value} 单词记忆`,
);

const hasCards = computed(() => Boolean(flash.value?.ids?.length));
const hasAgain = computed(() => Boolean(flash.value?.again?.length));
const undoCount = computed(() => undoDepth(flash.value));
const canUndo = computed(() => undoCount.value > 0);
const cardMode = ref("normal");
const canListenMode = computed(
  () => Boolean(currentClip.value) && !isPreviewClip(currentClip.value),
);
const effectiveCardMode = computed(() =>
  cardMode.value === "listen" && !canListenMode.value ? "normal" : cardMode.value,
);
const CARD_MODE_OPTIONS = computed(() => [
  { key: "normal", label: "认词" },
  { key: "reverse", label: "反向" },
  ...(canListenMode.value ? [{ key: "listen", label: "听音" }] : []),
]);
function setCardMode(mode: string) {
  cardMode.value = mode;
}
const reviewSummary = computed(() => {
  void progressVersion.value;
  return dailyReviewSummary(activeStage.value);
});
const isDueGoalMet = computed(
  () =>
    isDueMode.value &&
    hasCards.value &&
    !hasAgain.value &&
    reviewSummary.value.goalMet,
);
const isEmptyDue = computed(() => isDueMode.value && !hasCards.value);
const isEmptyLeech = computed(() => isLeechMode.value && !hasCards.value);
const hasMoreDueToContinue = computed(
  () =>
    isDueMode.value &&
    hasCards.value &&
    !isDueGoalMet.value &&
    !hasAgain.value &&
    reviewSummary.value.totalDue > 0,
);
const doneTitle = computed(() =>
  isEmptyLeech.value
    ? `${stageLabel.value} 暂无易忘难词`
    : isEmptyDue.value
      ? `${stageLabel.value} 暂无到期词卡`
      : (isDueMode.value || isLeechMode.value) && hasAgain.value
        ? `本组有 ${flash.value?.again?.length ?? 0} 个词还不熟`
        : isLeechMode.value && hasCards.value
          ? "易忘词特训完成"
          : isDueGoalMet.value
            ? "今日复习已完成"
            : hasCards.value
              ? "本组复习完成"
              : "当前没有待学词卡",
);
const doneHint = computed(() =>
  isEmptyLeech.value
    ? "目前没有遗忘次数达到 6 次的词条，保持当前节奏继续复习即可。"
    : isEmptyDue.value
      ? reviewSummary.value.doneToday > 0
        ? `今天已完成 ${reviewSummary.value.doneToday} 个 ${stageLabel.value} 词卡复习，可以去词汇书背一组新词或继续主线课程。`
        : `${stageLabel.value} 当前没有待复习词卡，可以去独立词汇书背一组新词，或回到主线课程学习新内容。`
      : (isDueMode.value || isLeechMode.value) && hasAgain.value
        ? "趁热再练一遍这些词，巩固印象后再结束本组复习。"
        : isLeechMode.value && hasCards.value
          ? "已完成本组顽固词强化，后续会按 FSRS-6 间隔继续巩固。"
          : isDueGoalMet.value
            ? reviewSummary.value.totalDue > 0
              ? `已完成今日目标，还有 ${reviewSummary.value.totalDue} 个积压词卡可随时加练或顺延。`
              : "今天的到期词卡已全部清空，去学新课文吧。"
            : hasMoreDueToContinue.value
              ? `今日目标还剩 ${reviewSummary.value.remainingToday || reviewSummary.value.totalDue} 个到期词卡可继续复习。`
              : hasCards.value
                ? "已根据回忆结果安排下次复习。"
                : "可以去词库浏览词条，或练习收藏的单词。",
);

const sessionCountLabel = computed(() => {
  if (isDueMode.value) {
    return `${stageLabel.value} · 今日 ${reviewSummary.value.doneToday}/${reviewSummary.value.goal}`;
  }
  if (isLeechMode.value) {
    return `${stageLabel.value} · 易忘词特训`;
  }
  if (isCustomMode.value) {
    return "筛选词集 · 进度";
  }
  return `${stageLabel.value} · 本组进度`;
});

// Wave 4 M1 hook: precomputed 4-tier FSRS interval previews (Again/Hard/Good/Easy)
// for the current card, zero side effects.
const currentIntervalPreviews = computed(() => {
  void progressVersion.value;
  const id = currentId.value;
  if (id === undefined || !db) return null;
  const rec =
    typeof id === "string"
      ? extraQueue(db)?.[id.slice(1)]
      : db.review?.[id];
  return Review.previewIntervals(rec);
});

const fsrsPreviewAttr = computed(() => {
  const p = currentIntervalPreviews.value;
  if (!p) return undefined;
  return `${p[1].label}|${p[2].label}|${p[3].label}|${p[4].label}`;
});

const currentClip = computed(() =>
  currentId.value !== undefined ? cardClip(currentId.value) : "",
);

const progressPct = computed(() => {
  const f = flash.value;
  return f && f.ids.length ? (100 * f.idx) / f.ids.length : 0;
});

const autoReadLabel = computed(() =>
  audioState.blocked && audioState.autoRead
    ? "开启声音"
    : audioState.autoRead
      ? "自动朗读"
      : "自动朗读关",
);

const exampleHtml = computed(() => {
  const f = flash.value;
  const id = currentId.value;
  if (!f?.flip || id === undefined || typeof id === "string") return "";
  return wordScene(id, f.lesson);
});

const currentExtension = computed(() => {
  const id = currentId.value;
  if (id === undefined) return null;
  return extensionFor(id, flash.value?.lesson) || null;
});
</script>

<template>
  <div
    class="narrow"
    data-vue-managed="1"
    :data-fsrs-preview="fsrsPreviewAttr"
  >
    <div v-if="isMobile" class="study-bar practice-bar">
      <a
        class="back"
        :href="'#' + backTarget.href"
        :aria-label="'返回' + backTarget.label"
        @click.prevent="handleBack"
      ><AppIcon name="chev" /></a>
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
          <span class="en">FLASHCARDS</span>
        </div>
      </div>
    </template>

    <div v-if="currentId === undefined" class="panel studybox">
      <h2>{{ doneTitle }}</h2>
      <p class="hint">{{ doneHint }}</p>
      <div v-if="showDailyGoalPicker" class="goal-bar is-centered" role="group" aria-label="每日复习上限">
        <span class="goal-label">每日上限</span>
        <div class="goal-pills">
          <button
            v-for="opt in DAILY_GOAL_OPTIONS"
            :key="opt"
            type="button"
            class="goal-pill"
            :class="{ active: dailyGoalRef === opt }"
            :data-goal="opt"
            :aria-pressed="dailyGoalRef === opt"
            @click="onSelectGoal(opt)"
          >{{ opt }}</button>
        </div>
      </div>
      <div class="actions center">
        <button
          v-if="hasAgain"
          type="button"
          class="btn primary"
          data-do="retry-flash"
          @click="onRetryFlash"
        >再练不熟的词</button>
        <button
          v-if="hasMoreDueToContinue"
          type="button"
          class="btn primary"
          data-do="new-flash"
          @click="onNewFlash"
        >继续复习下一组</button>
        <a
          v-if="isEmptyLeech"
          class="btn primary"
          href="#flash/due"
        >去今日复习</a>
        <a
          v-if="isEmptyDue"
          class="btn primary"
          href="#vocab"
        >去 {{ stageLabel }} 词汇书背新词</a>
        <a
          v-if="isEmptyDue"
          class="btn"
          href="#lessons"
        >去学课程</a>
        <button
          v-if="isDueGoalMet && reviewSummary.totalDue > 0"
          type="button"
          class="btn"
          data-do="new-flash"
          @click="onNewFlash"
        >继续加练一组</button>
        <button
          v-if="isDueGoalMet && reviewSummary.totalDue > 0"
          type="button"
          class="btn"
          data-do="snooze-due"
          @click="onSnoozeDue"
        >顺延积压</button>
        <button
          v-if="(!flash?.mode || isVocabBook) && hasCards"
          type="button"
          class="btn"
          data-do="new-flash"
          @click="onNewFlash"
        >下一组</button>
        <button
          v-if="canUndo"
          type="button"
          class="btn"
          @click="onUndo"
        >撤销上一张</button>
        <a
          v-if="isCourse && flash"
          class="btn primary"
          :href="'#lesson/' + flash.lesson"
        >阅读课文</a>
        <a
          v-else-if="!isEmptyDue"
          class="btn"
          :href="'#' + returnUrl"
        >{{ returnLabel }}</a>
      </div>
    </div>

    <template v-else>
      <div class="section-tools" :data-speak="currentClip">
        <span>词卡</span>
        <div v-if="showDailyGoalPicker" class="goal-bar" role="group" aria-label="每日复习上限">
          <span class="goal-label">上限</span>
          <div class="goal-pills">
            <button
              v-for="opt in DAILY_GOAL_OPTIONS"
              :key="opt"
              type="button"
              class="goal-pill"
              :class="{ active: dailyGoalRef === opt }"
              :data-goal="opt"
              :aria-pressed="dailyGoalRef === opt"
              @click="onSelectGoal(opt)"
            >{{ opt }}</button>
          </div>
        </div>
        <div class="mode-bar" role="group" aria-label="词卡回忆模式">
          <div class="goal-pills">
            <button
              v-for="m in CARD_MODE_OPTIONS"
              :key="m.key"
              type="button"
              class="goal-pill"
              :class="{ active: effectiveCardMode === m.key }"
              :data-card-mode="m.key"
              :aria-pressed="effectiveCardMode === m.key"
              @click="setCardMode(m.key)"
            >{{ m.label }}</button>
          </div>
        </div>
        <button
          v-if="canUndo"
          type="button"
          class="btn flash-undo"
          title="撤销上一步 · ⌘Z"
          @click="onUndo"
        >{{ undoCount > 1 ? `撤销 (${undoCount})` : "撤销" }}</button>
        <button
          type="button"
          class="btn autoread"
          title="自动朗读"
          data-do="auto-read"
          data-vue-managed="1"
          :aria-pressed="audioState.autoRead"
        ><AppIcon name="speaker" />{{ autoReadLabel }}</button>
      </div>
      <div class="progresslabel">
        <span>{{ sessionCountLabel }}</span>
        <span>{{ pad((flash?.idx ?? 0) + 1) }} / {{ pad(flash?.ids?.length ?? 0) }}</span>
      </div>
      <div class="progressbar">
        <i :style="{ width: progressPct + '%' }"></i>
      </div>
      <div class="panel above">
        <WordCard
          :word-id="currentId"
          :revealed="Boolean(flash?.flip)"
          :card-mode="effectiveCardMode"
          action="grade"
          :example-html="exampleHtml"
          :extension="currentExtension"
          :mobile="isMobile"
        />
      </div>
    </template>
  </div>
</template>

<style scoped lang="scss">
.goal-bar,
.mode-bar {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.goal-bar.is-centered {
  justify-content: center;
  margin: 0 auto 14px;
}
.goal-label {
  font-size: var(--font-size-caption);
  color: var(--muted);
  white-space: nowrap;
}
.goal-pills {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px;
  border-radius: var(--radius-full);
  background: var(--control-track);
}
.goal-pill {
  position: relative;
  min-width: 34px;
  height: 24px;
  padding: 0 8px;
  border: 0;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--muted);
  font-family: inherit;
  font-size: var(--font-size-caption);
  font-weight: 550;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition:
    background-color var(--dur-fast) var(--ease-standard),
    color var(--dur-fast) var(--ease-standard);
}
.goal-pill::after {
  content: "";
  position: absolute;
  inset: -8px 0;
}
.goal-pill:hover {
  color: var(--ink);
}
.goal-pill.active {
  background: var(--control-thumb);
  color: var(--accent-text);
  font-weight: 650;
  box-shadow: var(--shadow-xs);
}
.goal-pill:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}
@media (max-width: 520px) {
  .section-tools .goal-bar {
    order: 4;
    flex: 1 0 100%;
    justify-content: space-between;
    padding-top: 2px;
  }
}
</style>
