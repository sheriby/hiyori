<script setup>
import { toastState } from "../stores/progressStore.js";
</script>

<template>
  <div id="toast" role="status" :class="{ show: toastState.visible }">
    {{ toastState.text }}
  </div>
</template>
