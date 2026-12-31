<script setup lang="ts">
import { sources } from "../services/readerViews.ts";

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
    color: var(--accent-text);
    overflow-wrap: anywhere;
  }

  :deep(p) {
    margin: 12px 0;
    color: var(--subtle-text);
  }
}
</style>
