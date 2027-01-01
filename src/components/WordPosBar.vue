<script setup lang="ts">
import AppIcon from "./AppIcon.vue";

interface PosTabItem {
  key: string;
  label: string;
  count?: number;
}

withDefaults(
  defineProps<{
    posTabs: PosTabItem[];
    subTabs: PosTabItem[];
    posFilter: string;
    subFilter: string;
    scope?: string;
    coreCount?: number;
    allCount?: number;
    learnedCount?: number;
    levelLabel?: string;
    coreLabel?: string;
    flashAllHref?: string;
    showVerbTrain?: boolean;
  }>(),
  {
    scope: "core",
    coreCount: 0,
    allCount: 0,
    learnedCount: 0,
    levelLabel: "N5",
    coreLabel: "课内核心",
    flashAllHref: "#flash/all-n5",
    showVerbTrain: true,
  },
);

const emit = defineEmits<{
  (e: "update:pos", key: string): void;
  (e: "update:sub", key: string): void;
  (e: "update:scope", scope: string): void;
}>();
</script>

<template>
  <div class="word-pos-bar" data-no-lookup>
    <div v-if="allCount > coreCount" class="vocab-book-entry">
      <div class="vb-entry-copy">
        <strong>{{ levelLabel }} 词汇书</strong>
        <small>{{ learnedCount }} / {{ allCount }}</small>
      </div>
      <div class="vb-entry-actions">
        <a class="btn vb-entry-btn" href="#vocab">按词包</a>
        <a class="btn primary vb-entry-btn" :href="flashAllHref">刷一批</a>
      </div>
    </div>
    <div v-if="allCount > coreCount" class="word-scope-toggle" role="tablist" aria-label="词库范围">
      <button
        type="button"
        role="tab"
        class="word-scope-btn"
        :class="{ active: scope === 'core' }"
        :aria-selected="scope === 'core'"
        @click="emit('update:scope', 'core')"
      >
        {{ coreLabel }}
        <span class="word-pos-count">{{ coreCount }}</span>
      </button>
      <button
        type="button"
        role="tab"
        class="word-scope-btn"
        :class="{ active: scope === 'all' }"
        :aria-selected="scope === 'all'"
        @click="emit('update:scope', 'all')"
      >
        全部 {{ levelLabel }}
        <span class="word-pos-count">{{ allCount }}</span>
      </button>
    </div>
    <div class="word-pos-pills" role="tablist" aria-label="词性筛选">
      <button
        v-for="t in posTabs"
        :key="t.key"
        type="button"
        role="tab"
        class="word-pos-pill"
        :class="{ active: posFilter === t.key }"
        :aria-selected="posFilter === t.key"
        @click="emit('update:pos', t.key)"
      >
        {{ t.label }}
        <span class="word-pos-count">{{ t.count }}</span>
      </button>
    </div>
    <div v-if="subTabs.length" class="word-sub-bar">
      <div class="word-sub-pills">
        <button
          v-for="st in subTabs"
          :key="st.key"
          type="button"
          class="word-sub-pill"
          :class="{ active: subFilter === st.key }"
          @click="emit('update:sub', st.key)"
        >
          {{ st.label }}
        </button>
      </div>
      <div class="word-guide-links">
        <a
          v-if="posFilter === 'verb'"
          class="word-guide-btn"
          href="#guide/verbs"
        >
          <span>常用动词整理</span>
          <AppIcon name="chev" />
        </a>
        <a
          v-if="posFilter === 'verb' && showVerbTrain"
          class="word-guide-btn"
          href="#train/verb"
        >
          <span>动词变形练习</span>
          <AppIcon name="chev" />
        </a>
        <a
          v-if="posFilter === 'adj'"
          class="word-guide-btn"
          href="#guide/adjectives"
        >
          <span>常用形容词与反义词整理</span>
          <AppIcon name="chev" />
        </a>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.word-pos-bar {
  display: grid;
  gap: 6px;
  margin-bottom: 10px;
}

.vocab-book-entry {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: nowrap;
  gap: 8px;
  padding: 8px 12px;
  border-radius: var(--radius-lg);
  background: var(--surface);
  border: 1px solid var(--border);
}

.vb-entry-copy {
  display: inline-flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 2px 8px;
  min-width: 0;

  strong {
    font-size: 14px;
    font-weight: 660;
    color: var(--text-primary);
    white-space: nowrap;
  }

  small {
    font-size: 12px;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
}

.vb-entry-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: none;
}

.vb-entry-btn {
  position: relative;
  min-height: 32px;
  padding: 5px 11px;
  font-size: 13px;
  white-space: nowrap;

  &::after {
    content: "";
    position: absolute;
    inset: -6px -3px;
  }
}

.word-scope-toggle {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 2px;
  padding: 3px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-subtle);
  background: var(--control-track);
}

.word-scope-btn {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 32px;
  padding: 5px 10px;
  border-radius: var(--radius-sm);
  font-size: 13px;
  font-weight: 600;
  color: var(--subtle-text);
  white-space: nowrap;
  transition: background-color var(--dur-fast) var(--ease-enter), color var(--dur-fast) var(--ease-enter);

  &::after {
    content: "";
    position: absolute;
    inset: -5px 0;
  }

  &.active {
    background: var(--control-thumb);
    color: var(--accent-text);
    box-shadow: var(--shadow-seg);
  }
}

.word-pos-pills {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
}

.word-pos-pill {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-width: 0;
  min-height: 34px;
  padding: 5px 6px;
  border-radius: var(--radius-full);
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--subtle-text);
  font-size: 13px;
  font-weight: 560;
  white-space: nowrap;
  transition: background-color var(--dur-fast) ease, color var(--dur-fast) ease, border-color var(--dur-fast) ease;

  &::after {
    content: "";
    position: absolute;
    inset: -5px 0;
  }

  &.active {
    background: var(--accent-soft);
    border-color: var(--border-accent);
    color: var(--accent-text);
  }
}

.word-pos-count {
  font-size: 11px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.word-pos-pill.active .word-pos-count,
.word-scope-btn.active .word-pos-count {
  color: var(--accent-text);
}

.word-sub-bar {
  display: grid;
  gap: 8px;
}

.word-sub-pills {
  display: flex;
  flex-wrap: nowrap;
  gap: 6px;
  overflow-x: auto;
  scrollbar-width: none;
  &::-webkit-scrollbar {
    display: none;
  }
}

.word-sub-pill {
  position: relative;
  flex: none;
  padding: 5px 12px;
  border-radius: var(--radius-full);
  background: var(--control-track);
  color: var(--subtle-text);
  font-size: 12px;
  font-weight: 560;
  white-space: nowrap;

  &::after {
    content: "";
    position: absolute;
    inset: -6px -2px;
  }

  &.active {
    background: var(--primary-fill);
    color: var(--text-on-accent);
  }
}

.word-guide-links {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 8px;
}

.word-guide-btn {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 9px 12px;
  border-radius: var(--radius-lg);
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--accent-text);
  font-size: 13px;
  font-weight: 580;
  text-decoration: none;
  transition: border-color 0.15s ease, background 0.15s ease;

  &:hover {
    border-color: var(--border-accent);
    background: var(--accent-soft);
  }

  :deep(.icon) {
    width: 15px;
    height: 15px;
    flex: none;
    opacity: 0.72;
  }
}

@media (min-width: 720px) {
  .word-pos-pills {
    display: flex;
    flex-wrap: wrap;
  }

  .word-pos-pill {
    padding: 6px 14px;
  }

  .word-sub-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .word-guide-links {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  .word-guide-btn {
    padding: 5px 11px;
    border-radius: var(--radius-full);
    font-size: 12px;
  }
}
</style>
