<script setup>
import { onMounted, onUnmounted, ref } from "vue";
import { audioState, stopSound } from "../../stores/useAudioStore.ts";
import DictionarySurface from "./DictionarySurface.vue";
import { registerDialog, unregisterDialog } from "./dictionaryController.js";
import { useDictionarySurface } from "./useDictionarySurface.js";

const dialogRef = ref(null);
const isOpen = ref(false);
const surface = useDictionarySurface();

function openModal(query = "", id, reading) {
  isOpen.value = true;
  const d = dialogRef.value;
  if (d && !d.open) d.showModal();
  surface.openQuery(query, id, reading);
}

function openQuery(query = "", id, reading) {
  surface.openQuery(query, id, reading);
}

function close() {
  const d = dialogRef.value;
  if (d?.open) d.close();
  else onNativeClose();
}

function expand() {
  const query = surface.searchedQuery.value || "";
  const entry = surface.entry.value;
  location.hash =
    "dictionary/" + encodeURIComponent(query) + (entry ? "/" + entry.id : "");
  close();
}

function onBackdrop(e) {
  if (e.target === dialogRef.value) close();
}

function onNativeClose() {
  if (dialogRef.value?.open) return;
  if (audioState.activeClip?.startsWith("x")) stopSound();
  isOpen.value = false;
  surface.reset();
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
    @close="onNativeClose"
  >
    <DictionarySurface
      v-if="isOpen"
      mode="dialog"
      :surface="surface"
      @close="close"
      @expand="expand"
    />
  </dialog>
</template>
