<script setup>
import { onMounted, onUnmounted, ref, watch } from "vue";
import AppIcon from "./AppIcon.vue";
import { closeSheet, sheetState } from "../stores/useSheetStore.ts";

const dialogRef = ref(null);
// Track which sheetState.seq opened the currently active native modal so
// asynchronous `close` events from a closed parent sheet cannot clobber a
// synchronously reopened nested sheet (e.g. 设置 -> 外观).
let openedSeq = 0;

function syncDialog() {
  const d = dialogRef.value;
  if (!d) return;
  if (sheetState.open) {
    openedSeq = sheetState.seq;
    if (!d.open) {
      d.showModal();
    }
  } else if (d.open) {
    d.close();
  }
}

watch(
  () => [sheetState.open, sheetState.seq],
  () => {
    syncDialog();
  },
  { flush: "post" },
);

function runItem(item) {
  const prevSeq = sheetState.seq;
  sheetState.open = false;
  const d = dialogRef.value;
  if (d?.open) {
    d.close();
  }
  if (typeof item.action === "function") {
    item.action();
  } else if (item.action && typeof item.action.click === "function") {
    item.action.click();
  }
  // If action synchronously invoked showSheet(), sheetState.seq > prevSeq and
  // sheetState.open === true; the post-flush watcher reopens the native dialog
  // once the updated sheet DOM has rendered.
  if (sheetState.seq !== prevSeq && sheetState.open) {
    return;
  }
}

function onBackdrop(e) {
  if (e.target === dialogRef.value) {
    closeSheet();
  }
}

function onNativeClose() {
  if (dialogRef.value?.open) return;
  if (sheetState.seq === openedSeq) {
    sheetState.open = false;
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
    @click="onBackdrop"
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
    </div>
  </dialog>
</template>
