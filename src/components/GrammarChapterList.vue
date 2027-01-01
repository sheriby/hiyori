<script setup lang="ts">
import AppIcon from "./AppIcon.vue";
import { mixedText } from "../utils/text.ts";
import {
  clockMinuteRef,
  db,
  progressVersion,
} from "../stores/useAppStore.ts";

defineProps<{
  tabs: Array<{ id: string; label: string; count: number }>;
  activeFilter: string;
  sections: Array<Record<string, any>>;
}>();

const emit = defineEmits<{ (e: "update:filter", id: string): void }>();

function chapterMastered(ch: Record<string, any>): number {
  void progressVersion.value;
  void clockMinuteRef.value;
  const rev = db?.grammarReview;
  const ids: number[] = Array.isArray(ch?.ids) ? ch.ids : [];
  if (!rev || !ids.length) return ch?.done || 0;
  const now = Date.now();
  let count = 0;
  for (const id of ids) {
    const rec = rev[id];
    if (rec && (rec.known || (Number.isFinite(rec.due) && rec.due > now))) {
      count++;
    }
  }
  return count;
}

function chapterPct(ch: Record<string, any>): number {
  const total = Number(ch?.total) || ch?.ids?.length || 0;
  if (!total) return 0;
  return Math.min(100, Math.round((chapterMastered(ch) / total) * 100));
}
</script>

<template>
  <div
    class="grammar-ch-bar"
    role="tablist"
    aria-label="语法章节"
    data-no-lookup
  >
    <button
      v-for="tab in tabs"
      :key="tab.id"
      type="button"
      role="tab"
      class="grammar-ch-pill"
      :class="{ active: activeFilter === tab.id }"
      :aria-selected="activeFilter === tab.id"
      @click="emit('update:filter', tab.id)"
    >
      <span v-html="mixedText(tab.label)"></span>
      <span class="grammar-ch-count">{{ tab.count }}</span>
    </button>
  </div>

  <div class="grammar-chapters" data-pages>
    <section
      v-for="ch in sections"
      :key="ch.id"
      class="grammar-ch-sec"
    >
      <div class="grammar-ch-head" data-no-lookup>
        <div class="grammar-ch-head-row">
          <div>
            <h2>第 {{ ch.num }} 章 · <span v-html="mixedText(ch.title)"></span></h2>
            <small v-html="mixedText(ch.desc)"></small>
          </div>
          <span class="ch-progress-meta">
            已掌握 {{ chapterMastered(ch) }} / {{ ch.total }} 条
          </span>
        </div>
        <div
          class="ch-progress"
          role="progressbar"
          :aria-valuenow="chapterPct(ch)"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-label="`第 ${ch.num} 章已掌握 ${chapterMastered(ch)} / ${ch.total} 条`"
        >
          <div
            class="ch-progress-fill"
            :style="{ transform: 'scaleX(' + chapterPct(ch) / 100 + ')' }"
          ></div>
        </div>
      </div>
      <div class="catalog">
        <div class="catalog-page">
          <a
            v-for="g in ch.items"
            :key="g.id"
            class="tile"
            :href="'#point/' + g.id"
          >
            <span class="chip">
              <span class="lesson-number" :aria-label="g.ariaLabel">
                {{ g.num }}
                <AppIcon v-if="g.reviewed" name="check" />
              </span>
            </span>
            <h3 lang="ja" v-html="g.patternHtml"></h3>
            <small v-html="g.descHtml"></small>
            <span v-if="g.conn" class="tile-conn" lang="ja" v-html="mixedText(g.conn)"></span>
          </a>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped lang="scss">
.grammar-ch-bar {
  display: flex;
  flex-wrap: nowrap;
  gap: 6px;
  margin-bottom: 14px;
  overflow-x: auto;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }
}

.grammar-ch-pill {
  position: relative;
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px 12px;
  border-radius: var(--radius-full);
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 560;
  white-space: nowrap;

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

.grammar-ch-count {
  font-size: 11px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}
.grammar-ch-pill.active .grammar-ch-count {
  color: var(--accent-text);
}

.grammar-chapters {
  display: grid;
  gap: 20px;
}

.grammar-ch-sec {
  display: grid;
  gap: 10px;
}
.grammar-ch-sec:nth-child(n + 3) {
  content-visibility: auto;
  contain-intrinsic-size: auto 320px;
}

.grammar-ch-head {
  display: grid;
  gap: 8px;
  padding: 0 2px;

  h2 {
    margin: 0;
    font-size: 16px;
    font-weight: 680;
    color: var(--text-primary);
  }

  small {
    display: block;
    margin-top: 2px;
    font-size: 13px;
    color: var(--text-muted);
    line-height: 1.45;
  }
}

.grammar-ch-head-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.ch-progress-meta {
  flex: none;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
  padding: 2px 9px;
  border-radius: var(--radius-full);
  background: var(--control-track);
  white-space: nowrap;
}

.ch-progress {
  height: 3px;
  border-radius: var(--radius-full);
  background: var(--control-track);
  overflow: hidden;
}

.ch-progress-fill {
  width: 100%;
  height: 100%;
  border-radius: var(--radius-full);
  background: var(--positive);
  transform-origin: left center;
  transition: transform var(--dur-base) var(--ease-enter);
}

@media (prefers-reduced-motion: reduce) {
  .ch-progress-fill {
    transition: none;
  }
}

.tile-conn {
  display: block;
  margin-top: 6px;
  font-size: 12px;
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
