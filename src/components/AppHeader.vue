<script setup>
import { computed, onMounted, ref } from "vue";
import AppIcon from "./AppIcon.vue";
import { ACTIVE_STAGES, isPreviewStage, STAGES } from "../stores/courseStore.js";
import { stageRef, uiState } from "../stores/progressStore.js";
import { stopSound } from "../stores/audioStore.js";

const navRef = ref(null);
const emit = defineEmits(["open-stage", "open-theme"]);

const stageName = computed(() => STAGES[stageRef.value] || "N5");
const multiStage = computed(() => ACTIVE_STAGES.length > 1);
const preview = computed(() => isPreviewStage(stageRef.value));
const shortcut = /Mac/.test(navigator.platform) ? "⌘ K" : "Ctrl K";

function openStage() {
  stopSound();
  emit("open-stage");
}

function openTheme() {
  emit("open-theme");
}

onMounted(() => {
  if (navRef.value) {
    navRef.value.dataset.vueMounted = "1";
  }
});
</script>

<template>
  <header>
    <div class="bar wrap">
      <a class="brand" href="#home" aria-label="hiyori 首页">
        <img class="logo" src="assets/mark-cat.svg" alt="" />
        <img class="wordmark" src="assets/hiyori.svg" alt="hiyori" />
      </a>
      <nav aria-label="主导航" id="nav" ref="navRef"></nav>
      <div class="account">
        <a
          href="#dictionary"
          class="dict-link"
          data-vue-managed="1"
          aria-label="打开日中词典"
          :class="{ active: uiState.route === 'dictionary' }"
          :title="'日中词典 · ' + shortcut"
        >
          <AppIcon name="search" />
          <span>日中查词</span>
          <kbd>{{ shortcut }}</kbd>
        </a>
        <button
          class="level"
          :class="{ preview }"
          id="course"
          type="button"
          aria-label="学习阶段"
          aria-haspopup="dialog"
          :hidden="!multiStage"
          @click="openStage"
        >
          {{ stageName }}<AppIcon v-if="multiStage" name="chev" />
        </button>
        <button
          id="theme-button"
          type="button"
          aria-label="外观"
          title="外观"
          aria-haspopup="dialog"
          @click="openTheme"
        >
          <AppIcon name="appearance" />
        </button>
        <button
          id="voice-button"
          type="button"
          aria-haspopup="dialog"
          aria-label="声线设置与音量"
          title="声线与音量"
          data-do="voices"
        >
          <AppIcon name="headphones" />
        </button>
      </div>
    </div>
  </header>
</template>
