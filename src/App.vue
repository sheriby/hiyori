<script setup>
import { computed } from "vue";
import { RouterView } from "vue-router";
import AppHeader from "./components/AppHeader.vue";
import StageDialog from "./components/StageDialog.vue";
import ThemeDialog from "./components/ThemeDialog.vue";
import BackupDialog from "./components/BackupDialog.vue";
import VoiceDialog from "./components/VoiceDialog.vue";
import IndexDialog from "./components/IndexDialog.vue";
import StudyDialog from "./components/StudyDialog.vue";
import ActionSheet from "./components/ActionSheet.vue";
import AppToast from "./components/AppToast.vue";
import SentenceBreakdown from "./components/SentenceBreakdown.vue";
import LexiconDialog from "./features/dictionary/LexiconDialog.vue";
import QuizQuestionCard from "./features/quiz/QuizQuestionCard.vue";
import {
  breakdownTargetRef,
  platformMobileRef,
  sectionQuizTargetRef,
  uiState,
} from "./stores/progressStore.js";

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

function openBackupDialog() {
  uiState.backupDialogOpen = true;
}
</script>

<template>
  <AppHeader @open-stage="openStageDialog" @open-theme="openThemeDialog" />
  <main id="app" class="wrap" :class="{ study: isStudy, desktop: !platformMobileRef }">
    <RouterView />
  </main>
  <footer class="wrap">
    <button id="backup-button" type="button" @click="openBackupDialog">进度备份</button>
    <a href="#sources">学习资料来源 ↗</a>
  </footer>
  <StudyDialog />
  <IndexDialog />
  <StageDialog />
  <ThemeDialog />
  <BackupDialog />
  <VoiceDialog />
  <LexiconDialog />
  <ActionSheet />
  <AppToast />
  <SentenceBreakdown :target="breakdownTargetRef" />
  <Teleport
    v-if="sectionQuizTargetRef && uiState.quiz && uiState.route === 'flash'"
    :to="sectionQuizTargetRef"
  >
    <QuizQuestionCard
      :quiz="uiState.quiz"
      :arg="uiState.arg"
      :part="uiState.part"
      :is-mobile="platformMobileRef"
    />
  </Teleport>
</template>
