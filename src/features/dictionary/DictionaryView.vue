<script setup lang="ts">
import { onMounted, onUnmounted, watch } from "vue";
import { uiState } from "../../stores/useAppStore.ts";
import DictionarySurface from "./DictionarySurface.vue";
import {
  registerPageSurface,
  unregisterPageSurface,
} from "./dictionaryController.ts";
import { useDictionarySurface } from "./useDictionarySurface.ts";

const surface = useDictionarySurface();
let lastRouteKey: string | null = null;

function decodeQueryArg(raw: string): string {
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
  openQuery: (query?: string, id?: number, reading?: string) =>
    surface.openQuery(query, id, reading),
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
