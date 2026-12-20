<script setup lang="ts">
import { computed } from "vue";
import { useRouter } from "vue-router";
import AppIcon from "../components/AppIcon.vue";
import { goBackOr } from "../router/navHistory";
import { allStageWords, inStage, offsets, STAGES, WORDS } from "../stores/courseStore.js";
import {
  db,
  dueCards,
  progressVersion,
  setVocabBatch,
  stageRef,
  VOCAB_BATCH_OPTIONS,
  vocabBatchRef,
} from "../stores/useAppStore.ts";
import { buildVocabPacks, type VocabPackGroup } from "../domain/vocabBook.ts";
import { N4_DIALOGUE_WORD_IDS } from "../domain/levels/n4/wordGuide.ts";

const router = useRouter();

function goBack() {
  goBackOr(router, "/words");
}

const activeStage = computed<number>(() =>
  stageRef.value >= 0 && stageRef.value <= 3 ? stageRef.value : 0,
);
const levelLabel = computed<string>(() => STAGES[activeStage.value] || "N5");
const levelSlug = computed<string>(() => levelLabel.value.toLowerCase());
const wordOffset = computed<number>(() => offsets[activeStage.value]?.w || 0);
const allIds = computed<number[]>(() => allStageWords(activeStage.value));
const coreSet = computed<ReadonlySet<number>>(() =>
  activeStage.value === 1
    ? new Set([...N4_DIALOGUE_WORD_IDS].map((id) => id + wordOffset.value))
    : new Set(inStage("w", activeStage.value)),
);

const allPacks = computed(() => {
  void progressVersion.value;
  const dueSet = new Set(
    dueCards().filter((id): id is number => typeof id === "number"),
  );
  const reviewMap = db?.review || {};
  return buildVocabPacks(
    allIds.value,
    WORDS,
    coreSet.value,
    activeStage.value,
    wordOffset.value,
  ).map((p) => {
    const total = p.ids.length;
    let learned = 0;
    let due = 0;
    for (const id of p.ids) {
      if (reviewMap[id]) learned++;
      if (dueSet.has(id)) due++;
    }
    return {
      ...p,
      total,
      learned,
      due,
      pct: total ? Math.round((learned / total) * 100) : 0,
    };
  });
});

const overview = computed(() => {
  void progressVersion.value;
  const reviewMap = db?.review || {};
  const dueSet = new Set(
    dueCards().filter((id): id is number => typeof id === "number"),
  );
  const total = allIds.value.length;
  let learned = 0;
  let due = 0;
  for (const id of allIds.value) {
    if (reviewMap[id]) learned++;
    if (dueSet.has(id)) due++;
  }
  return {
    total,
    learned,
    due,
    pct: total ? Math.round((learned / total) * 100) : 0,
  };
});

const groupedSections = computed(() => {
  const specs: Array<{ key: VocabPackGroup; title: string; desc: string }> = [
    {
      key: "overview",
      title: "总览词库",
      desc:
        activeStage.value >= 1
          ? `区分课内对白词与解耦的 ${levelLabel.value} 拓展高频词`
          : "区分课内主线词与解禁的 N5 拓展高频词",
    },
    { key: "pos", title: "词性专项", desc: "按一/二/三类动词与い/な形容词成组刷" },
    { key: "theme", title: "主题词包", desc: "其余名词、数量、副词与高频表达按场景归类" },
  ];
  return specs.map((s) => ({
    ...s,
    packs: allPacks.value.filter((p) => p.group === s.key),
  }));
});
</script>

<template>
  <div class="vb-view" data-no-lookup>
    <div class="vb-topbar">
      <button type="button" class="vb-back" aria-label="返回上一页" @click="goBack">
        <AppIcon name="chev" class="vb-back-icon" />
        <span>返回</span>
      </button>
      <a class="vb-link" href="#words">词表浏览 →</a>
    </div>

    <div class="vb-header">
      <h1>{{ levelLabel }} 独立词汇书</h1>
      <p>释放全部 {{ overview.total }} 个 {{ levelLabel }} 词，按词包独立刷词，不受课文进度限制。</p>
    </div>

    <section class="panel vb-hero">
      <div class="vb-stats">
        <div class="vb-stat-main">
          <strong>{{ overview.learned }}</strong>
          <span>/ {{ overview.total }} 词已学</span>
        </div>
        <span v-if="overview.due" class="vb-due-pill">
          待复习 {{ overview.due }}
        </span>
        <span v-else class="vb-pct">{{ overview.pct }}%</span>
      </div>
      <div class="vb-bar" aria-hidden="true">
        <i :style="{ width: overview.pct + '%' }"></i>
      </div>

      <div class="vb-batch-row">
        <span class="vb-batch-label">每组词量</span>
        <div class="vb-batch-group" role="radiogroup" aria-label="每组词量">
          <button
            v-for="n in VOCAB_BATCH_OPTIONS"
            :key="n"
            type="button"
            class="vb-batch-btn"
            :class="{ active: vocabBatchRef === n }"
            role="radio"
            :aria-checked="vocabBatchRef === n"
            @click="setVocabBatch(n)"
          >
            {{ n }} 词
          </button>
        </div>
      </div>

      <div class="vb-actions">
        <a class="btn primary" :href="'#flash/all-' + levelSlug">
          <AppIcon name="cards" />开始全库背词
        </a>
        <a v-if="overview.due" class="btn" :href="'#flash/due-' + levelSlug">
          复习到期词（{{ overview.due }}）
        </a>
      </div>
    </section>

    <section v-for="sec in groupedSections" :key="sec.key" class="vb-section">
      <div class="vb-sec-head">
        <h2>{{ sec.title }}</h2>
        <small>{{ sec.desc }}</small>
      </div>
      <div class="panel vb-list">
        <a
          v-for="p in sec.packs"
          :key="p.id"
          :href="'#flash/pack/' + p.id"
          class="vb-pack"
        >
          <div class="vb-pack-main">
            <div class="vb-pack-title">
              <strong>{{ p.title }}</strong>
              <span v-if="p.due" class="vb-pack-due">待复习 {{ p.due }}</span>
            </div>
            <small>{{ p.subtitle }}</small>
            <div class="vb-pack-bar" aria-hidden="true">
              <i :style="{ width: p.pct + '%' }"></i>
            </div>
          </div>
          <div class="vb-pack-meta">
            <span class="vb-pack-count">{{ p.learned }} / {{ p.total }}</span>
            <AppIcon name="chev" class="vb-chev" />
          </div>
        </a>
      </div>
    </section>
  </div>
</template>

<style scoped lang="scss">
.vb-view {
  max-width: 820px;
  margin: 0 auto;
  display: grid;
  gap: 16px;
  padding-bottom: 96px;
}

@media (min-width: 961px) {
  .vb-view {
    padding-top: 20px;
  }
}

.vb-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.vb-back {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 36px;
  padding: 0 4px;
  color: var(--accent-text);
  font-size: 15px;
  font-weight: 560;
}

.vb-back-icon {
  width: 16px;
  height: 16px;
  transform: rotate(180deg);
}

.vb-link {
  font-size: 14px;
  font-weight: 560;
  color: var(--accent-text);
}

.vb-header {
  display: grid;
  gap: 6px;

  h1 {
    margin: 0;
    font-size: 24px;
    font-weight: 700;
    color: var(--text-primary);
    letter-spacing: -0.02em;
  }

  p {
    margin: 0;
    font-size: 14px;
    line-height: 1.5;
    color: var(--text-muted);
  }
}

.vb-hero {
  display: grid;
  gap: 14px;
  padding: 18px;
}

.vb-stats {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.vb-stat-main {
  display: flex;
  align-items: baseline;
  gap: 6px;
  font-variant-numeric: tabular-nums;

  strong {
    font-size: 28px;
    font-weight: 720;
    line-height: 1;
    color: var(--text-primary);
  }

  span {
    font-size: 14px;
    color: var(--text-muted);
  }
}

.vb-due-pill {
  display: inline-flex;
  align-items: center;
  padding: 3px 10px;
  border-radius: var(--radius-full);
  background: var(--accent-soft);
  color: var(--accent-text);
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.vb-pct {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-secondary);
  font-variant-numeric: tabular-nums;
}

.vb-bar,
.vb-pack-bar {
  height: 6px;
  border-radius: var(--radius-full);
  background: var(--control-track);
  overflow: hidden;

  i {
    display: block;
    height: 100%;
    border-radius: var(--radius-full);
    background: var(--primary-fill);
    transition: width var(--dur-base) var(--ease-standard);
  }
}

.vb-pack-bar {
  height: 4px;
  margin-top: 4px;
  max-width: 180px;
}

.vb-batch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}

.vb-batch-label {
  font-size: 13px;
  font-weight: 560;
  color: var(--text-secondary);
}

.vb-batch-group {
  display: inline-grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 2px;
  padding: 3px;
  border-radius: var(--radius-md);
  background: var(--control-track);
}

.vb-batch-btn {
  min-width: 58px;
  padding: 6px 10px;
  border-radius: var(--radius-sm);
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  transition: background var(--dur-fast) var(--ease-standard), color var(--dur-fast) var(--ease-standard);

  &.active {
    background: var(--surface);
    color: var(--accent-text);
    box-shadow: var(--shadow-pill);
  }
}

.vb-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;

  .btn {
    flex: 1 1 160px;
    justify-content: center;
  }
}

.vb-section {
  display: grid;
  gap: 8px;
}

.vb-sec-head {
  display: grid;
  gap: 2px;
  padding: 0 4px;

  h2 {
    margin: 0;
    font-size: 16px;
    font-weight: 680;
    color: var(--text-primary);
  }

  small {
    font-size: 13px;
    color: var(--text-muted);
    line-height: 1.4;
  }
}

.vb-list {
  padding: 0 16px;
}

.vb-pack {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 13px 0;
  border-bottom: 1px solid var(--border);
  text-decoration: none;
  color: inherit;

  &:last-child {
    border-bottom: 0;
  }

  &:active {
    opacity: 0.72;
  }
}

.vb-pack-main {
  display: grid;
  gap: 2px;
  min-width: 0;
  flex: 1;

  small {
    font-size: 12px;
    color: var(--text-muted);
    line-height: 1.4;
  }
}

.vb-pack-title {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;

  strong {
    font-size: 15px;
    font-weight: 640;
    color: var(--text-primary);
  }
}

.vb-pack-due {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: var(--radius-full);
  background: var(--accent-soft);
  color: var(--accent-text);
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.vb-pack-meta {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: none;
}

.vb-pack-count {
  font-size: 13px;
  font-weight: 560;
  color: var(--text-secondary);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.vb-chev {
  width: 15px;
  height: 15px;
  color: var(--disclosure);
}
</style>
