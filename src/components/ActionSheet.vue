<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from "vue";
import AppIcon from "./AppIcon.vue";
import { closeSheet, sheetState } from "../stores/useSheetStore.ts";
import { useDialogFocus } from "../composables/useDialogFocus.ts";

const dialogRef = ref<HTMLDialogElement | null>(null);
const appVersion = typeof __HIYORI_VERSION__ === "string" ? __HIYORI_VERSION__ : "";
const {
  captureTrigger,
  focusInitial,
  onKeydown: onDialogKeydown,
  restoreFocus,
} = useDialogFocus(dialogRef, {
  initialFocusSelector: "section button.current, section button, .sheet-title button",
});
// Track which sheetState.seq opened the currently active native modal so
// asynchronous `close` events from a closed parent sheet cannot clobber a
// synchronously reopened nested sheet (e.g. 设置 -> 外观).
let openedSeq = 0;

watch(
  () => sheetState.open,
  (open) => {
    if (open && !dialogRef.value?.open) {
      captureTrigger();
    }
  },
  { flush: "sync" },
);

function syncDialog() {
  const d = dialogRef.value;
  if (!d) return;
  if (sheetState.open) {
    openedSeq = sheetState.seq;
    if (!d.open) {
      captureTrigger();
      d.showModal();
    }
    focusInitial();
  } else if (d.open) {
    d.close();
    restoreFocus();
  }
}

watch(
  () => [sheetState.open, sheetState.seq],
  () => {
    syncDialog();
  },
  { flush: "post" },
);

function runItem(item: { action?: unknown }) {
  const prevSeq = sheetState.seq;
  sheetState.open = false;
  const d = dialogRef.value;
  if (d?.open) {
    d.close();
  }
  const act = item.action as (() => void) | HTMLElement | null | undefined;
  if (typeof act === "function") {
    act();
  } else if (act && typeof act.click === "function") {
    act.click();
  }
  // If action synchronously invoked showSheet(), sheetState.seq > prevSeq and
  // sheetState.open === true; the post-flush watcher reopens the native dialog
  // once the updated sheet DOM has rendered.
  if (sheetState.seq !== prevSeq && sheetState.open) {
    return;
  }
  restoreFocus();
}

function onBackdrop(e: MouseEvent) {
  if (e.target === dialogRef.value) {
    closeSheet();
  }
}

function onNativeClose() {
  if (dialogRef.value?.open) return;
  if (sheetState.seq === openedSeq) {
    sheetState.open = false;
    restoreFocus();
  }
}

onMounted(() => {
  window.addEventListener("hashchange", closeSheet);
  if (sheetState.open) {
    syncDialog();
  }
});

onUnmounted(() => {
  window.removeEventListener("hashchange", closeSheet);
});
</script>

<template>
  <dialog
    class="phone-sheet"
    ref="dialogRef"
    :aria-label="sheetState.title || '操作菜单'"
    @click="onBackdrop"
    @keydown="onDialogKeydown"
    @close="onNativeClose"
  >
    <div v-if="sheetState.open" class="sheet-content">
      <div class="sheet-title">
        <strong>{{ sheetState.title }}</strong>
        <button type="button" aria-label="关闭" @click="closeSheet">
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5" />
          </svg>
        </button>
      </div>
      <div class="sheet-scroll">
        <div
          v-if="sheetState.steps.length"
          class="sheet-steps"
          role="navigation"
          aria-label="本节学习步骤"
        >
          <button
            v-for="s in sheetState.steps"
            :key="s.key"
            type="button"
            :data-step="s.key"
            :class="{ current: s.chosen }"
            :aria-current="s.chosen ? 'step' : undefined"
            @click="runItem({ action: s.action })"
          >{{ s.label }}</button>
        </div>
        <template v-for="(group, gi) in sheetState.groups" :key="gi">
          <h3 v-if="group.label">{{ group.label }}</h3>
          <section>
            <button
              v-for="(item, ii) in group.items"
              :key="ii"
              type="button"
              :class="{ current: item.chosen }"
              @click="runItem(item)"
            >
              <AppIcon v-if="item.symbol" :name="item.symbol" />
              <span>{{ item.text }}</span>
              <AppIcon :name="item.chosen ? 'check' : 'chev'" />
            </button>
          </section>
        </template>
        <p
          v-if="appVersion && sheetState.title === '设置'"
          class="sheet-version"
          data-app-version
        >Hiyori v{{ appVersion }}</p>
      </div>
    </div>
  </dialog>
</template>

<style scoped lang="scss">
.sheet-version {
  margin: 10px 0 2px;
  text-align: center;
  font-size: 12px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}
</style>
