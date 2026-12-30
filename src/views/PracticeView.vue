<script setup>
import { computed, onUnmounted, ref } from "vue";
import AppIcon from "../components/AppIcon.vue";
import { Drills } from "../domain/drills.ts";
import {
  DOJO_STATS_STORAGE_KEY,
  pickWeakForms,
  sanitizeDojoStats,
} from "../domain/conjugationDojo.ts";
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

function loadDojoStats() {
  if (typeof localStorage === "undefined") return {};
  try {
    const raw = localStorage.getItem(DOJO_STATS_STORAGE_KEY);
    return raw ? sanitizeDojoStats(JSON.parse(raw)) : {};
  } catch {
    return {};
  }
}

const KANA_LAB_STATS_KEY = "hiyori-kana-lab-stats";
const KANA_LAB_BUCKETS = ["confusable", "minimal-pair", "pitch", "cross-script"];

function loadKanaLabSummary() {
  if (typeof localStorage === "undefined") return { ok: 0, total: 0, pct: 0 };
  try {
    const raw = localStorage.getItem(KANA_LAB_STATS_KEY);
    if (!raw) return { ok: 0, total: 0, pct: 0 };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: 0, total: 0, pct: 0 };
    }
    let ok = 0;
    let total = 0;
    for (const key of KANA_LAB_BUCKETS) {
      if (!Object.hasOwn(parsed, key)) continue;
      const entry = parsed[key];
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
      const rawTotal = Number(entry.total);
      const t = Number.isFinite(rawTotal)
        ? Math.min(99999, Math.max(0, Math.floor(rawTotal)))
        : 0;
      const rawOk = Number(entry.ok);
      const o = Number.isFinite(rawOk)
        ? Math.min(t, Math.max(0, Math.floor(rawOk)))
        : 0;
      total += t;
      ok += o;
    }
    return { ok, total, pct: total > 0 ? Math.round((ok / total) * 100) : 0 };
  } catch {
    return { ok: 0, total: 0, pct: 0 };
  }
}

const dojoStats = ref(loadDojoStats());
const kanaLabStats = ref(loadKanaLabSummary());
function onDojoStorage(e) {
  if (e.key === DOJO_STATS_STORAGE_KEY || e.key === null) {
    dojoStats.value = loadDojoStats();
  }
  if (e.key === KANA_LAB_STATS_KEY || e.key === null) {
    kanaLabStats.value = loadKanaLabSummary();
  }
}
if (typeof window !== "undefined") {
  window.addEventListener("storage", onDojoStorage);
}

onUnmounted(() => {
  offStageLoaded?.();
  if (typeof window !== "undefined") {
    window.removeEventListener("storage", onDojoStorage);
  }
});

const dojoWeakCount = computed(() => pickWeakForms(dojoStats.value).length);

const savedWordIds = computed(() => {
  void progressVersion.value;
  void uiState.renderTick;
  void stagePackTick.value;
  const seen = new Set();
  const ids = [];
  for (const key of db?.stars || []) {
    if (typeof key !== "string") continue;
    if (/^w\d+$/.test(key)) {
      const id = Number(key.slice(1));
      if (!seen.has(id)) {
        seen.add(id);
        ids.push(id);
      }
    } else if (/^x\d+$/.test(key)) {
      if (!seen.has(key)) {
        seen.add(key);
        ids.push(key);
      }
    }
  }
  for (const key of Object.keys(db?.lexicon?.queue || {})) {
    if (/^\d+$/.test(key)) {
      const xKey = "x" + key;
      if (!seen.has(xKey)) {
        seen.add(xKey);
        ids.push(xKey);
      }
    }
  }
  return ids;
});

const savedWordCount = computed(() => savedWordIds.value.length);

function onOpenSavedReview() {
  if (savedWordIds.value.length > 0) {
    uiState.customFlashIds = [...savedWordIds.value];
  }
}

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
        <AppIcon name="grammar" />活用特训台<span v-if="dojoWeakCount > 0" class="cockpit-badge is-warn">{{ dojoWeakCount }} 项薄弱</span><AppIcon v-if="!isMobile" name="chev" />
      </a>
      <a class="btn cockpit-row" href="#kana-lab">
        <AppIcon name="headphones" />
        <span class="cockpit-copy">
          <span class="cockpit-title">五十音与音调诊所</span>
          <small class="cockpit-sub">形近假名 · 最小对立 · 高低音调</small>
        </span>
        <span
          v-if="kanaLabStats.total >= 1"
          class="cockpit-badge practice-tool-badge"
        >
          已练 {{ kanaLabStats.total }} 题 · {{ kanaLabStats.pct }}%
        </span>
        <AppIcon v-if="!isMobile" name="chev" />
      </a>
      <a
        class="btn cockpit-row"
        :href="savedWordCount > 0 ? '#flash/custom' : '#saved'"
        @click="onOpenSavedReview"
      >
        <AppIcon name="bookmark" />
        <span class="cockpit-copy">
          <span class="cockpit-title">语料库收藏复习</span>
          <small class="cockpit-sub">{{ savedWordCount > 0 ? "收藏词汇与采词原句混排" : "先收藏词汇或查词采句" }}</small>
        </span>
        <span v-if="savedWordCount > 0" class="cockpit-badge">{{ savedWordCount }} 词</span>
        <AppIcon v-if="!isMobile" name="chev" />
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
.cockpit-row {
  min-height: 54px;
}
.cockpit-copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 2px;
  min-width: 0;
  flex: 1;
  text-align: left;
}
.cockpit-title {
  line-height: 1.25;
}
.cockpit-sub {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--font-size-caption);
  font-weight: 400;
  line-height: 1.25;
  color: var(--muted);
}
</style>
