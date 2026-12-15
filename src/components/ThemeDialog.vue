<script setup>
import { ref, watch } from "vue";
import { icon } from "../utils/icons.js";
import { uiState } from "../stores/progressStore.js";

const dialogRef = ref(null);
const choices = ref([]);
const iconClose = icon("close");
const iconCheck = icon("check");

watch(
  () => uiState.themeDialogOpen,
  (open) => {
    const d = dialogRef.value;
    if (!d) return;
    if (open) {
      choices.value = HiyoriCore.theme.choices();
      if (!d.open) d.showModal();
    } else if (d.open) {
      d.close();
    }
  },
);

function pick(choice) {
  choice.choose();
  close();
}

function close() {
  uiState.themeDialogOpen = false;
  if (dialogRef.value?.open) dialogRef.value.close();
}

function onBackdrop(e) {
  if (e.target === dialogRef.value) close();
}

function onNativeClose() {
  uiState.themeDialogOpen = false;
}
</script>

<template>
  <dialog
    id="theme-dialog"
    ref="dialogRef"
    aria-label="外观"
    @click="onBackdrop"
    @close="onNativeClose"
  >
    <div class="voice-title">
      <h2>外观</h2>
      <button
        type="button"
        class="voice-close"
        aria-label="关闭"
        v-html="iconClose"
        @click="close"
      ></button>
    </div>
    <button
      v-for="choice in choices"
      :key="choice.name"
      type="button"
      :aria-pressed="String(choice.selected)"
      @click="pick(choice)"
    >
      {{ choice.name }}
      <span v-if="choice.selected" v-html="iconCheck"></span>
    </button>
  </dialog>
</template>
