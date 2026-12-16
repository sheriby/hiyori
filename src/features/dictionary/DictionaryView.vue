<script setup>
import { onMounted, onUnmounted, watch } from "vue";
import { uiState } from "../../stores/progressStore.js";
import DictionarySurface from "./DictionarySurface.vue";
import {
  registerPageSurface,
  unregisterPageSurface,
} from "./dictionaryController.js";
import { useDictionarySurface } from "./useDictionarySurface.js";

const surface = useDictionarySurface();
let lastRouteKey = null;

function decodeQueryArg(raw) {
  if (!raw) return "";
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function syncFromRoute() {
  const key = `${uiState.arg}\0${uiState.part}`;
  if (key === lastRouteKey) return;
  lastRouteKey = key;
  const query = decodeQueryArg(uiState.arg);
  const id = /^\d{7}$/.test(uiState.part) ? Number(uiState.part) : undefined;
  surface.openQuery(query, id);
}

const handle = {
  openQuery: (query, id, reading) => surface.openQuery(query, id, reading),
  focusInput: () => surface.focusInput(),
};

onMounted(() => {
  registerPageSurface(handle);
  syncFromRoute();
});

onUnmounted(() => {
  unregisterPageSurface(handle);
});

watch(() => [uiState.arg, uiState.part], syncFromRoute);
</script>

<template>
  <DictionarySurface mode="page" :surface="surface" />
</template>
