<script setup>
import { computed, ref, watch } from "vue";
import { icon } from "../utils/icons.js";
import {
  ACTIVE_STAGES,
  inStage,
  isPreviewStage,
  stages,
  STAGES,
} from "../stores/courseStore.js";
import {
  finished,
  progressVersion,
  stageRef,
  uiState,
} from "../stores/progressStore.js";

const dialogRef = ref(null);
const iconClose = icon("close");
const iconChev = icon("chev");

const stageItems = computed(() => {
  void progressVersion.value;
  return ACTIVE_STAGES.map((name) => {
    const s = STAGES.indexOf(name);
    const total = inStage("l", s).length;
    const done = inStage("l", s).filter(finished).length;
    return {
      s,
      name,
      title: stages[s],
      done,
      total,
      pct: total ? (100 * done) / total : 0,
      active: stageRef.value === s,
      preview: isPreviewStage(s),
    };
  });
});

watch(
  () => uiState.stageDialogOpen,
  (open) => {
    const d = dialogRef.value;
    if (!d) return;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  },
);

function close() {
  uiState.stageDialogOpen = false;
  if (dialogRef.value?.open) dialogRef.value.close();
}

function onBackdrop(e) {
  if (e.target === dialogRef.value) close();
}

function onNativeClose() {
  uiState.stageDialogOpen = false;
}
</script>

<template>
  <dialog
    id="stage-dialog"
    ref="dialogRef"
    aria-label="学习阶段"
    @click="onBackdrop"
    @close="onNativeClose"
  >
    <div class="voice-title">
      <h2>学习阶段</h2>
      <button
        type="button"
        class="voice-close"
        aria-label="关闭"
        v-html="iconClose"
        @click="close"
      ></button>
    </div>
    <div class="stages">
      <button
        v-for="item in stageItems"
        :key="item.name"
        type="button"
        :data-do="'stage:' + item.s"
        :aria-pressed="String(item.active)"
      >
        <b>
          {{ item.name }}
          <em v-if="item.preview" class="stage-badge preview">预览版</em>
        </b>
        <span>{{ item.title }}</span>
        <small>{{ item.done }}/{{ item.total }}</small>
        <i :style="{ width: item.pct + '%' }"></i>
      </button>
    </div>
    <a class="section-link" href="#lessons" @click="close">
      查看全部课程<span v-html="iconChev"></span>
    </a>
  </dialog>
</template>
