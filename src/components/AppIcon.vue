<script setup lang="ts">
import { computed } from "vue";
import { paths } from "../utils/icons.ts";

const props = defineProps({
  name: {
    type: String,
    required: true,
  },
});

const inner = computed(() => paths[props.name] || "");
</script>

<template>
  <svg class="icon" viewBox="0 0 24 24" aria-hidden="true" v-html="inner"></svg>
</template>
