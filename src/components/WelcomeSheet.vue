<script setup lang="ts">
import { computed, ref } from "vue";
import AppIcon from "./AppIcon.vue";
import { ACTIVE_STAGES, STAGES } from "../stores/courseStore.ts";
import * as AppStore from "../stores/useAppStore.ts";
import {
  db,
  progressVersion,
  selectStage,
  stageRef,
  studyTimes,
  uiState,
} from "../stores/useAppStore.ts";

const WELCOME_KEY = "hiyori-welcomed";
const GOAL_KEY = "hiyori-daily-goal";
const GOALS = [15, 20, 30];

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Ignore storage quota or private-mode restrictions */
  }
}

const dismissed = ref(Boolean(readStorage(WELCOME_KEY)));
const pickedStart = ref("n5");
const initialGoal = Number(readStorage(GOAL_KEY));
const pickedGoal = ref(GOALS.includes(initialGoal) ? initialGoal : 20);

const startOptions = computed(() => {
  const opts = [{ id: "kana", label: "零基础 · 五十音", stage: 0 }];
  for (const name of ACTIVE_STAGES) {
    const idx = STAGES.indexOf(name);
    if (idx < 0) continue;
    opts.push({
      id: name.toLowerCase(),
      label: idx === 0 ? "N5 第一课" : name,
      stage: idx,
    });
  }
  return opts;
});

function hasEntries(val: unknown): boolean {
  if (!val) return false;
  if (Array.isArray(val)) return val.length > 0;
  if (typeof val === "object") return Object.keys(val).length > 0;
  return Boolean(val);
}

const isFreshUser = computed(() => {
  void progressVersion.value;
  if (!db) return false;
  if (
    hasEntries(db.done) ||
    hasEntries(db.kana) ||
    hasEntries(db.stars) ||
    hasEntries(db.heard) ||
    hasEntries(db.points) ||
    hasEntries(db.topics) ||
    hasEntries(db.review) ||
    hasEntries(db.grammarReview) ||
    hasEntries(db.days) ||
    hasEntries(db.mistakes) ||
    hasEntries(db.weak) ||
    hasEntries(db.daily) ||
    hasEntries(db.sessions) ||
    hasEntries(db.history) ||
    hasEntries(db.story) ||
    hasEntries(db.quiz) ||
    hasEntries(db.skills?.hear) ||
    hasEntries(db.skills?.recall) ||
    hasEntries(studyTimes)
  ) {
    return false;
  }
  const lex = db.lexicon;
  if (
    lex &&
    (hasEntries(lex.saved) ||
      hasEntries(lex.history) ||
      hasEntries(lex.cards) ||
      hasEntries(lex.review) ||
      hasEntries(lex.contexts))
  ) {
    return false;
  }
  const groups = Object.values(db.groups || {});
  for (const g of groups) {
    if (hasEntries(g?.passed) || hasEntries(g?.sessions)) return false;
  }
  return true;
});

const visible = computed(() => !dismissed.value && isFreshUser.value);

function applyGoal(goal: number) {
  pickedGoal.value = goal;
  if (typeof AppStore.setDailyGoal === "function") {
    AppStore.setDailyGoal(goal);
  } else {
    writeStorage(GOAL_KEY, String(goal));
  }
}

function dismiss() {
  writeStorage(WELCOME_KEY, "1");
  dismissed.value = true;
}

function startLearning() {
  applyGoal(pickedGoal.value);
  writeStorage(WELCOME_KEY, "1");
  dismissed.value = true;
  const chosen = startOptions.value.find((o) => o.id === pickedStart.value);
  if (!chosen) return;
  if (chosen.id === "kana") {
    if (stageRef.value !== 0) selectStage(0);
    location.hash = "kana";
    return;
  }
  if (stageRef.value !== chosen.stage) {
    selectStage(chosen.stage);
  }
}
</script>

<template>
  <section
    v-if="visible"
    class="panel welcome-card"
    aria-label="新手学习定位"
    data-no-lookup
  >
    <div class="welcome-head">
      <div class="welcome-copy">
        <strong>欢迎来到日和</strong>
        <span>选个起点与每日目标，随时可在顶栏切换</span>
      </div>
      <button
        type="button"
        class="welcome-skip"
        aria-label="跳过欢迎引导"
        title="跳过"
        @click="dismiss"
      >
        <AppIcon name="close" />
      </button>
    </div>

    <div class="welcome-controls">
      <div class="welcome-group" role="radiogroup" aria-label="选择学习起点">
        <button
          v-for="opt in startOptions"
          :key="opt.id"
          type="button"
          class="welcome-pill"
          role="radio"
          :aria-checked="pickedStart === opt.id"
          @click="pickedStart = opt.id"
        >
          {{ opt.label }}
        </button>
      </div>

      <div class="welcome-tail">
        <div class="welcome-goals" role="radiogroup" aria-label="每日复习目标">
          <span class="welcome-goal-label">每日</span>
          <button
            v-for="g in GOALS"
            :key="g"
            type="button"
            class="welcome-pill"
            role="radio"
            :aria-checked="pickedGoal === g"
            @click="applyGoal(g)"
          >
            {{ g }}词
          </button>
        </div>

        <button
          type="button"
          class="btn primary welcome-go"
          @click="startLearning"
        >
          进入学习
        </button>
      </div>
    </div>
  </section>
</template>
