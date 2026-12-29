<script setup>
import { computed, onUnmounted, ref } from "vue";
import AppIcon from "../components/AppIcon.vue";
import { Drills } from "../domain/drills.ts";
import {
  dailyReviewSummary,
  db,
  dueGrammar,
  platform,
  progressVersion,
  stageRef,
  uiState,
} from "../stores/useAppStore.ts";
import {
  skillsDue,
  stageDrillModes,
  stageDrillStats,
} from "../services/drills.js";
import { isPreviewStage, onStageLoaded, owners, STAGES } from "../stores/courseStore.js";
import {
  dailyKey,
  quizNames,
  stageLeeches,
  stageMistakes,
  stageWeakSummary,
} from "../features/quiz/quizLogic.js";

const stagePackTick = ref(0);
const offStageLoaded =
  typeof onStageLoaded === "function"
    ? onStageLoaded(() => {
        stagePackTick.value++;
      })
    : null;
onUnmounted(() => {
  offStageLoaded?.();
});

const isMobile = computed(() => {
  void uiState.renderTick;
  return platform.mobile;
});

const dailyData = computed(() => {
  void progressVersion.value;
  void uiState.renderTick;
  void stagePackTick.value;
  const review = dailyReviewSummary(stageRef.value);
  const words = review.totalDue;
  const wordBtnLabel = review.goalMet
    ? `继续复习 · 余 ${review.totalDue}`
    : review.backlog > 0
      ? `今日词卡 · ${review.doneToday} / ${review.goal}`
      : `到期词卡 · ${review.remainingToday}`;
  const wordMobileTitle = review.goalMet
    ? "继续复习"
    : review.backlog > 0
      ? "今日词卡"
      : "到期词卡";
  const wordMobileCount = review.goalMet
    ? `余 ${review.totalDue}`
    : review.backlog > 0
      ? `${review.doneToday}/${review.goal}`
      : String(review.remainingToday);
  const grammar = dueGrammar().filter(
    (g) => owners.g[g] === stageRef.value,
  ).length;
  const wrong = stageMistakes(stageRef.value).length;
  const completed = !!db.daily[dailyKey(stageRef.value)]?.completed;
  const reviewLinks = [
    ...(words ? [{ href: "#flash/due", title: wordMobileTitle, count: wordMobileCount, icon: "cards" }] : []),
    ...(grammar ? [{ href: "#quiz/revisit", title: "到期语法", count: grammar, icon: "grammar" }] : []),
    ...(wrong ? [{ href: "#quiz/wrong", title: "错题重练", count: wrong, icon: "bookmark" }] : []),
  ];
  return {
    words,
    wordBtnLabel,
    backlog: review.backlog,
    grammar,
    wrong,
    completed,
    reviewLinks,
    countLabel: isMobile.value
      ? (completed ? "今日已完成" : "今日待复习") + " · 5 道题"
      : "5 道题",
  };
});

const drillData = computed(() => {
  void progressVersion.value;
  void uiState.renderTick;
  void stagePackTick.value;
  const s = stageRef.value;
  const stats = stageDrillStats(s);
  const due = skillsDue(s).length;
  const weakCount = stageWeakSummary(s).total;
  const leechCount = stageLeeches(s, 6).length;
  const symbols = {
    hear: "headphones",
    recall: "cards",
    particle: "pen",
    order: "library",
    verb: "grammar",
  };
  return {
    due,
    weakCount,
    leechCount,
    stats,
    items: stageDrillModes(s).map((k) => ({
      key: k,
      label: Drills.modes[k],
      icon: symbols[k] || "cards",
    })),
  };
});

const practiceGroups = computed(() => {
  void progressVersion.value;
  void uiState.renderTick;
  const previewNoAudio = isPreviewStage(stageRef.value);
  return [
    ["grammar", "grammar"],
    ["point", "book"],
    ["word", "cards"],
    ...(stageRef.value === 0 ? [["kana", "grid"]] : []),
    ["read", "library"],
    ...(!previewNoAudio ? [["listen", "headphones"]] : []),
  ].map(([id, ic]) => ({
    id,
    name: quizNames[id],
    icon: ic,
  }));
});
</script>

<template>
  <section class="panel daily-drill">
    <h2>每日巩固</h2>
    <span class="count">{{ dailyData.countLabel }}</span>
    <div class="actions">
      <template v-if="!isMobile">
        <a v-if="dailyData.words" class="btn" href="#flash/due">
          {{ dailyData.wordBtnLabel }}
        </a>
        <button
          v-if="dailyData.backlog > 0"
          type="button"
          class="btn"
          data-do="snooze-due"
        >
          顺延积压 · {{ dailyData.backlog }}
        </button>
        <a v-if="dailyData.grammar" class="btn" href="#quiz/revisit">
          到期语法 · {{ dailyData.grammar }}
        </a>
        <a v-if="dailyData.wrong" class="btn" href="#quiz/wrong">
          错题重练 · {{ dailyData.wrong }}
        </a>
      </template>
      <a class="btn primary" href="#quiz/daily">
        <AppIcon name="play" />{{ dailyData.completed ? "再次练习" : "开始练习" }}
      </a>
    </div>
    <div v-if="isMobile && (dailyData.reviewLinks.length || dailyData.backlog > 0)" class="practice-review">
      <a
        v-for="item in dailyData.reviewLinks"
        :key="item.href"
        class="btn"
        :href="item.href"
      >
        <AppIcon :name="item.icon" />
        <span>{{ item.title }}</span>
        <b>{{ item.count }}</b>
        <AppIcon name="chev" />
      </a>
      <button
        v-if="dailyData.backlog > 0"
        type="button"
        class="btn"
        data-do="snooze-due"
      >
        <AppIcon name="calendar" />
        <span>顺延积压</span>
        <b>{{ dailyData.backlog }}</b>
        <AppIcon name="chev" />
      </button>
    </div>
  </section>

  <section class="panel above">
    <div class="panel-head">
      <h2>{{ STAGES[stageRef] }} 专项练习</h2>
      <a v-if="drillData.due" class="section-link" href="#train/due">
        到期训练 · {{ drillData.due }}
      </a>
      <span v-else-if="stageRef >= 1" class="stage-drill-meta">
        已学 {{ drillData.stats.reviewedWords }} / {{ drillData.stats.totalWords }} 词
      </span>
    </div>
    <div class="actions">
      <a class="btn" href="#dojo">
        <AppIcon name="grammar" />活用特训台<AppIcon v-if="!isMobile" name="chev" />
      </a>
      <a class="btn" href="#quiz/weak-target">
        <AppIcon name="bookmark" />薄弱速清<span v-if="drillData.weakCount" class="action-badge">{{ drillData.weakCount }}</span><AppIcon v-if="!isMobile" name="chev" />
      </a>
      <a v-if="drillData.leechCount" class="btn" href="#flash/leech">
        <AppIcon name="cards" />易忘词速清<span class="action-badge">{{ drillData.leechCount }}</span><AppIcon v-if="!isMobile" name="chev" />
      </a>
      <a class="btn" href="#vocab">
        <AppIcon name="book" />{{ STAGES[stageRef] }} 词汇书<AppIcon v-if="!isMobile" name="chev" />
      </a>
      <a
        v-for="item in drillData.items"
        :key="item.key"
        class="btn"
        :href="'#train/' + item.key"
      >
        <AppIcon :name="item.icon" />{{ item.label }}<AppIcon v-if="!isMobile" name="chev" />
      </a>
      <a class="btn" href="#guide/verbs">
        <AppIcon name="cards" />动词梳理<AppIcon v-if="!isMobile" name="chev" />
      </a>
      <a class="btn" href="#guide/adjectives">
        <AppIcon name="grammar" />形容词梳理<AppIcon v-if="!isMobile" name="chev" />
      </a>
    </div>
  </section>

  <section class="block">
    <h3 class="practice-subhead">更多练习</h3>
    <div class="catalog drill-grid">
      <a class="tile" href="#flash">
        <AppIcon name="cards" />开始背词<AppIcon name="chev" />
      </a>
      <a
        v-for="g in practiceGroups"
        :key="g.id"
        class="tile"
        :href="'#quiz/' + g.id"
      >
        <AppIcon :name="g.icon" />{{ g.name }}<AppIcon name="chev" />
      </a>
    </div>
  </section>
</template>

<style scoped lang="scss">
.stage-drill-meta {
  font-size: var(--font-size-caption);
  color: var(--text-muted);
  white-space: nowrap;
}
.action-badge {
  margin-left: var(--gap-xs);
  padding: 1px 7px;
  border-radius: var(--radius-full);
  background: var(--accent-soft);
  color: var(--accent-text);
  font-size: var(--font-size-caption);
  font-weight: 600;
  line-height: 1.4;
  font-variant-numeric: tabular-nums;
}
</style>
