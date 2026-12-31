<script setup lang="ts">
import { computed } from "vue";
import markCatUrl from "@assets/mark-cat.svg";
import hiyoriWordmarkUrl from "@assets/hiyori.svg";
import AppIcon from "./AppIcon.vue";
import { NAV_ITEMS, navSection } from "../../core/navigation.ts";
import { ACTIVE_STAGES, isPreviewStage, STAGES } from "../stores/courseStore.ts";
import {
  platformMobileRef,
  stageLoadingRef,
  stageRef,
  uiState,
} from "../stores/useAppStore.ts";
import { stopSound, voiceDialogState } from "../stores/useAudioStore.ts";
import { openSettingsSheet, sheetState } from "../stores/useSheetStore.ts";
import { quickLookup } from "../features/dictionary/dictionaryController.ts";

const emit = defineEmits(["open-stage", "open-theme"]);

const isMobile = computed(() => platformMobileRef.value);
const stageName = computed(() => STAGES[stageRef.value] || "N5");
const multiStage = computed(() => ACTIVE_STAGES.length > 1);
const preview = computed(() => isPreviewStage(stageRef.value));
const activeNav = computed(() => navSection(uiState.route, uiState.activeFlow));
const shortcut = /Mac/.test(navigator.platform) ? "⌘ K" : "Ctrl K";

function openStage() {
  stopSound();
  emit("open-stage");
}

function openTheme() {
  emit("open-theme");
}

function onDictClick(e: MouseEvent) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
  e.preventDefault();
  quickLookup();
}
</script>

<template>
  <header>
    <div class="bar wrap">
      <a class="brand" href="#home" aria-label="hiyori 首页">
        <img class="logo" :src="markCatUrl" alt="" />
        <img class="wordmark" :src="hiyoriWordmarkUrl" alt="hiyori" />
      </a>
      <Teleport to="body" :disabled="!isMobile">
        <nav aria-label="主导航" id="nav" data-vue-mounted="1">
          <a
            v-for="item in NAV_ITEMS"
            :key="item.id"
            class="navlink"
            :class="{ active: activeNav === item.id }"
            :href="item.href"
            :aria-current="activeNav === item.id ? 'page' : undefined"
          ><svg
              v-if="isMobile && activeNav === item.id"
              class="icon"
              viewBox="0 0 24 24"
              aria-hidden="true"
            ><path fill="currentColor" stroke="none" :d="item.filledPath" /></svg><AppIcon v-else :name="item.symbol" />{{ item.label }}</a>
        </nav>
      </Teleport>
      <div class="account">
        <a
          href="#dictionary"
          class="dict-link"
          data-vue-managed="1"
          aria-label="打开日中词典"
          :aria-current="uiState.route === 'dictionary' ? 'page' : undefined"
          :class="{ active: uiState.route === 'dictionary' }"
          :title="'日中词典 · ' + shortcut"
          @click="onDictClick"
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
          aria-controls="stage-dialog"
          :aria-expanded="uiState.stageDialogOpen ? 'true' : 'false'"
          :aria-busy="stageLoadingRef ? 'true' : undefined"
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
          aria-controls="theme-dialog"
          :aria-expanded="uiState.themeDialogOpen ? 'true' : 'false'"
          @click="openTheme"
        >
          <AppIcon name="appearance" />
        </button>
        <button
          id="voice-button"
          type="button"
          aria-haspopup="dialog"
          aria-controls="voice-dialog"
          :aria-expanded="voiceDialogState.open ? 'true' : 'false'"
          aria-label="播放设置"
          title="播放设置"
          data-do="voices"
        >
          <AppIcon name="headphones" />
        </button>
      </div>
      <button
        v-if="isMobile"
        type="button"
        class="profile-menu"
        aria-label="设置与下载"
        aria-haspopup="dialog"
        :aria-expanded="sheetState.open ? 'true' : 'false'"
        @click="openSettingsSheet"
      >
        <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
          <circle cx="5" cy="12" r="2" />
          <circle cx="12" cy="12" r="2" />
          <circle cx="19" cy="12" r="2" />
        </svg>
      </button>
    </div>
  </header>
</template>
