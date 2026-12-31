<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref } from "vue";
import { stopSound } from "../../stores/useAudioStore.ts";
import { useDialogFocus } from "../../composables/useDialogFocus.ts";
import DictionarySurface from "./DictionarySurface.vue";
import {
  clearLookupContext,
  registerDialog,
  setLookupContext,
  unregisterDialog,
} from "./dictionaryController.ts";
import { sanitizeContext, type MinedContext } from "./dictionaryData.ts";
import { useDictionarySurface } from "./useDictionarySurface.ts";

const dialogRef = ref<HTMLDialogElement | null>(null);
const {
  captureTrigger,
  clearTrigger,
  focusInitial,
  onKeydown: onDialogKeydown,
  restoreFocus,
} = useDialogFocus(dialogRef, {
  initialFocusSelector: 'input[type="search"], .lex-close',
});
const isOpen = ref(false);
const activeContext = ref<MinedContext | null>(null);
const surface = useDictionarySurface();

function openModal(query = "", id?: number, reading?: string, context: unknown = null) {
  const clean = sanitizeContext(context);
  activeContext.value = clean;
  setLookupContext(query, clean);
  isOpen.value = true;
  const d = dialogRef.value;
  if (d && !d.open) {
    captureTrigger();
    d.showModal();
  }
  surface.openQuery(query, id, reading);
  nextTick(() => {
    const dialog = dialogRef.value;
    if (dialog?.open && !dialog.contains(document.activeElement)) {
      focusInitial();
    }
  });
}

function openQuery(query = "", id?: number, reading?: string, context: unknown = null) {
  const clean = sanitizeContext(context);
  activeContext.value = clean;
  setLookupContext(query, clean);
  surface.openQuery(query, id, reading);
}

function close() {
  const d = dialogRef.value;
  if (d?.open) {
    d.close();
    restoreFocus();
  } else {
    onNativeClose();
  }
}

function expand() {
  const query = surface.searchedQuery.value || "";
  const entry = surface.entry.value;
  clearTrigger();
  location.hash =
    "dictionary/" + encodeURIComponent(query) + (entry ? "/" + entry.id : "");
  close();
}

function onBackdrop(e: MouseEvent) {
  if (e.target === dialogRef.value) close();
}

function onNativeClose() {
  if (dialogRef.value?.open) return;
  stopSound();
  isOpen.value = false;
  activeContext.value = null;
  clearLookupContext();
  surface.reset();
  restoreFocus();
}

function onHashChange() {
  if (dialogRef.value?.open) dialogRef.value.close();
}

const handle = {
  isOpen: () => Boolean(dialogRef.value?.open),
  openModal,
  openQuery,
  focusInput: () => surface.focusInput(),
  close,
};

onMounted(() => {
  registerDialog(handle);
  window.addEventListener("hashchange", onHashChange);
});

onUnmounted(() => {
  unregisterDialog(handle);
  window.removeEventListener("hashchange", onHashChange);
});
</script>

<template>
  <dialog
    id="lex-dialog"
    ref="dialogRef"
    aria-label="查词"
    @click="onBackdrop"
    @keydown="onDialogKeydown"
    @close="onNativeClose"
  >
    <DictionarySurface
      v-if="isOpen"
      mode="dialog"
      :surface="surface"
      :context="activeContext"
      @close="close"
      @expand="expand"
    />
  </dialog>
</template>
