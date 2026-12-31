<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { icon } from "../utils/icons.ts";
import { useDialogFocus } from "../composables/useDialogFocus.ts";
import {
  ACTIVE_STAGES,
  inStage,
  isPreviewStage,
  stages,
  STAGES,
} from "../stores/courseStore.ts";
import {
  finished,
  progressVersion,
  selectStage,
  stageRef,
  uiState,
} from "../stores/useAppStore.ts";
import { stopSound } from "../stores/useAudioStore.ts";
import { go, syncRouteState } from "../router/routeCoordinator.ts";

const dialogRef = ref<HTMLDialogElement | null>(null);
const {
  captureTrigger,
  clearTrigger,
  focusInitial,
  onKeydown: onDialogKeydown,
  restoreFocus,
} = useDialogFocus(dialogRef, {
  initialFocusSelector: '.stages button[aria-pressed="true"], .stages button, .voice-close',
});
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
    if (open && !d.open) {
      captureTrigger();
      d.showModal();
      nextTick(() => focusInitial());
    } else if (!open && d.open) {
      d.close();
      restoreFocus();
    }
  },
  { flush: "sync" },
);

function close() {
  uiState.stageDialogOpen = false;
  if (dialogRef.value?.open) dialogRef.value.close();
  restoreFocus();
}

function closeForNavigation() {
  clearTrigger();
  close();
}

function onBackdrop(e: MouseEvent) {
  if (e.target === dialogRef.value) close();
}

function onNativeClose() {
  uiState.stageDialogOpen = false;
  restoreFocus();
}

const STAGE_STAY_ROUTES = new Set([
  "home",
  "lessons",
  "topics",
  "grammar",
  "words",
  "vocab",
  "guide",
  "practice",
  "dojo",
  "kana-lab",
]);

function onSelectStage(s: number) {
  stopSound();
  selectStage(s);
  closeForNavigation();
  if (!STAGE_STAY_ROUTES.has(uiState.route)) {
    go("home");
  } else {
    uiState.query = "";
    syncRouteState(true);
  }
}
</script>

<template>
  <dialog
    id="stage-dialog"
    ref="dialogRef"
    aria-label="学习阶段"
    @click="onBackdrop"
    @keydown="onDialogKeydown"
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
        :aria-pressed="item.active"
        @click="onSelectStage(item.s)"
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
    <a class="section-link" href="#lessons" @click="closeForNavigation">
      查看全部课程<span v-html="iconChev"></span>
    </a>
  </dialog>
</template>

<style scoped lang="scss">
.stages {
  display: flex;
  gap: var(--gap-md);
  margin: 0 0 20px;

  button {
    display: flex;
    align-items: center;
    gap: 11px;
    position: relative;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--border-radius-action);
    overflow: hidden;
    flex: 1;
    padding: 14px 17px;
    color: var(--subtle-text);
    font-size: var(--font-size-control);
  }

  b {
    font: 700 17px var(--mono);
    color: var(--ink);
    display: inline-flex;
    align-items: center;
    gap: 7px;
    flex-shrink: 0;
  }

  .stage-badge {
    font-family: var(--sans);
    font-style: normal;
    font-size: 11px;
    font-weight: 600;
    line-height: 1;
    padding: 4px 7px;
    border-radius: var(--radius-full);
    background: var(--surface-raised);
    color: var(--subtle-text);
    letter-spacing: 0.01em;
  }

  button[aria-pressed="true"] .stage-badge {
    background: color-mix(in srgb, var(--accent-text) 14%, transparent);
    color: var(--accent-text);
  }

  small {
    margin-left: auto;
    font: 12px var(--mono);
  }

  i {
    position: absolute;
    height: 3px;
    left: 0;
    bottom: 0;
    background: var(--positive);
  }

  button:hover,
  button[aria-pressed="true"] {
    border-color: color-mix(in srgb, var(--accent-text) 48%, transparent);
    background: var(--accent-soft);
    color: var(--accent-text);
  }

  button[aria-pressed="true"] b {
    color: var(--accent-text);
  }
}

#stage-dialog .stages {
  display: grid;
  grid-template-columns: 1fr;
}

@media (max-width: 920px) {
  .stages button {
    padding: 12px 9px;
    gap: 6px;
    font-size: 13px;
  }
}

@media (max-width: 730px) {
  .stages {
    gap: 6px;
    margin-bottom: 12px;

    button {
      flex-direction: column;
      justify-content: center;
      gap: 2px;
      padding: 10px 1px;
      font-size: 11px;
      border-radius: var(--border-radius-control);
    }

    small {
      display: none;
    }
  }

  #stage-dialog .stages {
    button {
      flex-direction: row;
      gap: var(--gap-md);
      padding: 13px;
      font-size: var(--font-size-control);
    }

    small {
      display: block;
    }
  }
}
</style>
