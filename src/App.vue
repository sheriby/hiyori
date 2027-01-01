<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { RouterView } from "vue-router";
import AppHeader from "./components/AppHeader.vue";
import StageDialog from "./components/StageDialog.vue";
import ThemeDialog from "./components/ThemeDialog.vue";
import BackupDialog from "./components/BackupDialog.vue";
import VoiceDialog from "./components/VoiceDialog.vue";
import IndexDialog from "./components/IndexDialog.vue";
import StudyDialog from "./components/StudyDialog.vue";
import CloudAudioDialog from "./components/CloudAudioDialog.vue";
import UpdateDialog from "./components/UpdateDialog.vue";
import ActionSheet from "./components/ActionSheet.vue";
import ConfirmDialog from "./components/ConfirmDialog.vue";
import AppToast from "./components/AppToast.vue";
import LexiconDialog from "./features/dictionary/LexiconDialog.vue";
import { isStudyRoute } from "../core/navigation.ts";
import { LESSONS, STAGES, unitName } from "./stores/courseStore.ts";
import {
  platformMobileRef,
  stageLoadingRef,
  stageRef,
  uiState,
} from "./stores/useAppStore.ts";

const isStudy = computed(() => isStudyRoute(uiState.route, uiState.part));
const routeAnnouncement = ref("");

const ROUTE_LABELS: Record<string, string> = {
  home: "首页",
  lessons: "课程",
  roadmap: "课程",
  topics: "专题",
  kana: "五十音",
  "kana-lab": "五十音诊所",
  words: "词库",
  grammar: "语法手册",
  vocab: "词汇书",
  practice: "练习",
  saved: "收藏",
  dictionary: "日中词典",
  sources: "学习资料来源",
  flash: "词卡复习",
  lesson: "课文学习",
  listen: "盲听练习",
  point: "语法精讲",
  quiz: "综合测验",
  train: "专项练习",
  dojo: "活用特训台",
  topic: "专题学习",
  guide: "词汇整理",
};

const STAGE_SCOPED_ROUTES = new Set([
  "home",
  "lessons",
  "topics",
  "words",
  "grammar",
  "vocab",
  "practice",
  "dojo",
  "guide",
]);

const SUBROUTE_LABELS: Record<string, string> = {
  verbs: "动词",
  adjectives: "形容词",
  traps: "易错特训",
  confusable: "形近诊所",
  pairs: "听辨对立",
  quiz: "测验",
  due: "待复习",
  leech: "难词速清",
};

function buildAnnouncement(
  route: string,
  arg: string,
  part: string,
  stage: number,
  stageChanged: boolean,
): string {
  const level = STAGES[stage] || "N5";
  const baseLabel = ROUTE_LABELS[route] || "学习总览";
  if (stageChanged) {
    return `已切换至 ${level} ${baseLabel}`;
  }
  if ((route === "lesson" || route === "listen") && /^\d+$/.test(arg)) {
    const id = Number(arg);
    const title = LESSONS[id]?.[0];
    if (title) {
      return `已进入 ${unitName(id)} ${title} ${route === "listen" ? "盲听" : "课文"}`;
    }
  }
  if (route === "flash" && arg === "lesson" && /^\d+$/.test(part)) {
    const id = Number(part);
    const title = LESSONS[id]?.[0];
    if (title) return `已进入 ${unitName(id)} ${title}`;
  }
  const sub = SUBROUTE_LABELS[String(arg || "").toLowerCase()];
  const suffix = sub ? ` · ${sub}` : "";
  if (STAGE_SCOPED_ROUTES.has(route)) {
    return `已进入 ${level} ${baseLabel}${suffix}`;
  }
  return `已进入 ${baseLabel}${suffix}`;
}

watch(
  [() => uiState.route, () => uiState.arg, () => uiState.part, () => stageRef.value],
  ([route, arg, part, stage], prev) => {
    const stageChanged = Boolean(prev && prev[3] !== stage);
    routeAnnouncement.value = buildAnnouncement(route, arg, part, stage, stageChanged);
  },
  { flush: "post" },
);

watch(stageLoadingRef, (loading) => {
  if (loading) routeAnnouncement.value = "正在加载阶段课程";
});

function skipToMain() {
  const mainEl = document.getElementById("app");
  if (mainEl) mainEl.focus();
}

function openStageDialog() {
  uiState.stageDialogOpen = true;
}

function openThemeDialog() {
  uiState.themeDialogOpen = true;
}

const appVersion = typeof __HIYORI_VERSION__ === "string" ? __HIYORI_VERSION__ : "";

function openBackupDialog() {
  uiState.backupDialogOpen = true;
}
</script>

<template>
  <a class="skip-link" href="#app" @click.prevent="skipToMain">跳到正文</a>
  <div
    id="a11y-announcer"
    class="sr-only"
    role="status"
    aria-live="polite"
    aria-atomic="true"
  >{{ routeAnnouncement }}</div>
  <AppHeader @open-stage="openStageDialog" @open-theme="openThemeDialog" />
  <div
    v-if="stageLoadingRef"
    class="stage-loading-bar"
    role="progressbar"
    aria-label="正在加载阶段课程"
    aria-busy="true"
  ></div>
  <main
    id="app"
    tabindex="-1"
    class="wrap"
    :class="{ study: isStudy, desktop: !platformMobileRef }"
  >
    <RouterView />
  </main>
  <footer class="wrap">
    <button
      id="backup-button"
      type="button"
      aria-haspopup="dialog"
      aria-controls="backup-dialog"
      :aria-expanded="uiState.backupDialogOpen ? 'true' : 'false'"
      @click="openBackupDialog"
    >进度备份</button>
    <span v-if="appVersion" class="app-version" data-app-version>Hiyori v{{ appVersion }}</span>
    <a href="#sources">学习资料来源 ↗</a>
  </footer>
  <StudyDialog />
  <IndexDialog />
  <StageDialog />
  <ThemeDialog />
  <BackupDialog />
  <VoiceDialog />
  <CloudAudioDialog />
  <UpdateDialog />
  <LexiconDialog />
  <ActionSheet />
  <ConfirmDialog />
  <AppToast />
</template>
