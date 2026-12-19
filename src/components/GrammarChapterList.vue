<script setup>
import AppIcon from "./AppIcon.vue";
import { mixedText } from "../utils/text.js";

defineProps({
  tabs: { type: Array, required: true },
  activeFilter: { type: String, required: true },
  sections: { type: Array, required: true },
});

const emit = defineEmits(["update:filter"]);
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
      :aria-selected="String(activeFilter === tab.id)"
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
        <div>
          <h2>第 {{ ch.num }} 章 · <span v-html="mixedText(ch.title)"></span></h2>
          <small v-html="mixedText(ch.desc)"></small>
        </div>
        <span class="grammar-ch-prog">{{ ch.done }} / {{ ch.total }}</span>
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

  &.active {
    background: var(--accent-soft);
    border-color: var(--border-accent);
    color: var(--accent-text);
  }
}

.grammar-ch-count {
  font-size: 11px;
  opacity: 0.7;
  font-variant-numeric: tabular-nums;
}

.grammar-chapters {
  display: grid;
  gap: 20px;
}

.grammar-ch-sec {
  display: grid;
  gap: 10px;
}

.grammar-ch-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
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

.grammar-ch-prog {
  flex: none;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
  padding: 2px 8px;
  border-radius: var(--radius-full);
  background: var(--control-track);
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
