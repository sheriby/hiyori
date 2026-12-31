<script setup lang="ts">
import { nextTick, ref, watch } from "vue";
import { icon } from "../utils/icons.ts";
import { uiState } from "../stores/useAppStore.ts";
import { useDialogFocus } from "../composables/useDialogFocus.ts";

interface ThemeChoice {
  name: string;
  selected: boolean;
  choose: () => void;
}

const dialogRef = ref<HTMLDialogElement | null>(null);
const {
  captureTrigger,
  focusInitial,
  onKeydown: onDialogKeydown,
  restoreFocus,
} = useDialogFocus(dialogRef, {
  initialFocusSelector: 'button[aria-pressed="true"], .voice-close',
});
const choices = ref<ThemeChoice[]>([]);
const iconClose = icon("close");
const iconCheck = icon("check");

watch(
  () => uiState.themeDialogOpen,
  (open) => {
    const d = dialogRef.value;
    if (!d) return;
    if (open) {
      choices.value = HiyoriCore.theme.choices();
      if (!d.open) {
        captureTrigger();
        d.showModal();
      }
      nextTick(() => focusInitial());
    } else if (d.open) {
      d.close();
      restoreFocus();
    }
  },
  { flush: "sync" },
);

function pick(choice: ThemeChoice) {
  choice.choose();
  close();
}

function close() {
  uiState.themeDialogOpen = false;
  if (dialogRef.value?.open) dialogRef.value.close();
  restoreFocus();
}

function onBackdrop(e: MouseEvent) {
  if (e.target === dialogRef.value) close();
}

function onNativeClose() {
  uiState.themeDialogOpen = false;
  restoreFocus();
}
</script>

<template>
  <dialog
    id="theme-dialog"
    ref="dialogRef"
    aria-label="外观"
    @click="onBackdrop"
    @keydown="onDialogKeydown"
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
      :aria-pressed="choice.selected"
      @click="pick(choice)"
    >
      {{ choice.name }}
      <span v-if="choice.selected" v-html="iconCheck"></span>
    </button>
  </dialog>
</template>
