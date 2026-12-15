<script setup>
import { nextTick, onMounted, ref, watch } from "vue";
import { uiState } from "../stores/progressStore.js";

const lexRef = ref(null);

async function mountLexicon() {
  await nextTick();
  if (!lexRef.value) return;
  Lexicon.mount(
    lexRef.value,
    new URLSearchParams("q=" + uiState.arg).get("q"),
    /^\d{7}$/.test(uiState.part) ? +uiState.part : undefined,
  );
}

onMounted(mountLexicon);
watch(() => [uiState.arg, uiState.part, uiState.renderTick], mountLexicon);
</script>

<template>
  <section class="lex" ref="lexRef"></section>
</template>
