<script setup>
import { onBeforeUnmount } from "vue";
import { clearStudyNodes } from "../services/renderer.js";
import { $ } from "../utils/text.js";

onBeforeUnmount(() => clearStudyNodes($("#app")));
</script>

<template></template>
