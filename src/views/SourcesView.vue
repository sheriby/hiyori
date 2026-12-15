<script setup>
import { sources } from "../services/readerViews.js";

const innerHtml = sources()
  .replace(/^<div class="narrow resources">/, "")
  .replace(/<\/div>$/, "");
</script>

<template>
  <div class="narrow resources" v-html="innerHtml"></div>
</template>
