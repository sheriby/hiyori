<script setup>
import { sources } from "../services/readerViews.js";

const innerHtml = sources()
  .replace(/^<div class="narrow resources">/, "")
  .replace(/<\/div>$/, "");
</script>

<template>
  <div class="narrow resources" v-html="innerHtml"></div>
</template>

<style scoped lang="scss">
.resources {
  :deep(a) {
    color: var(--accent-text, #335e9b);
    overflow-wrap: anywhere;
  }

  :deep(p) {
    margin: 12px 0;
    color: var(--subtle-text, #50627a);
  }
}
</style>
