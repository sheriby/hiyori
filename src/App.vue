<script setup>
import { computed, ref } from "vue";
import AppHeader from "./components/AppHeader.vue";
import StageDialog from "./components/StageDialog.vue";
import ThemeDialog from "./components/ThemeDialog.vue";
import AppToast from "./components/AppToast.vue";
import SentenceBreakdown from "./components/SentenceBreakdown.vue";
import HomeView from "./views/HomeView.vue";
import CatalogView from "./views/CatalogView.vue";
import PracticeView from "./views/PracticeView.vue";
import SavedView from "./views/SavedView.vue";
import DictionaryView from "./views/DictionaryView.vue";
import SourcesView from "./views/SourcesView.vue";
import { breakdownTargetRef, platform, uiState } from "./stores/progressStore.js";

const viewMode = computed(() => {
  const r = uiState.route;
  if (r === "home") return "home";
  if (["lessons", "topics", "kana", "words", "grammar"].includes(r))
    return "catalog";
  if (r === "practice") return "practice";
  if (r === "saved") return "saved";
  if (r === "dictionary") return "dictionary";
  if (r === "sources") return "sources";
  return "study";
});

const isStudy = computed(() =>
  ["flash", "lesson", "listen", "point", "quiz", "train", "topic"].includes(
    uiState.route,
  ),
);

function openStageDialog() {
  uiState.stageDialogOpen = true;
}

function openThemeDialog() {
  uiState.themeDialogOpen = true;
}
</script>

<template>
  <AppHeader @open-stage="openStageDialog" @open-theme="openThemeDialog" />
  <main id="app" class="wrap" :class="{ study: isStudy, desktop: !platform.mobile }">
    <HomeView v-if="viewMode === 'home'" />
    <CatalogView v-else-if="viewMode === 'catalog'" />
    <PracticeView v-else-if="viewMode === 'practice'" />
    <SavedView v-else-if="viewMode === 'saved'" />
    <DictionaryView v-else-if="viewMode === 'dictionary'" />
    <SourcesView v-else-if="viewMode === 'sources'" />
  </main>
  <footer class="wrap">
    <button id="backup-button">进度备份</button>
    <a href="#sources">学习资料来源 ↗</a>
  </footer>
  <dialog id="study-dialog" aria-labelledby="tool-name"></dialog>
  <dialog id="index-dialog" aria-label="本课目录"></dialog>
  <StageDialog />
  <ThemeDialog />
  <dialog id="backup-dialog" aria-label="进度备份"></dialog>
  <dialog id="voice-dialog" aria-label="声线设置与音量"></dialog>
  <AppToast />
  <SentenceBreakdown :target="breakdownTargetRef" />
</template>
