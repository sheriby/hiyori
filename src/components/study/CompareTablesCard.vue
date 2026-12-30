<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from "vue";
import AppIcon from "../AppIcon.vue";
import { mixedText, plain } from "../../utils/text.js";
import type { TryCompareTable } from "../../domain/levels/shared/tryTypes.ts";

const props = withDefaults(
  defineProps<{
    tables?: readonly TryCompareTable[];
    title?: string;
    defaultOpen?: boolean;
    focusPattern?: string;
  }>(),
  {
    tables: () => [],
    title: "同族语法辨析",
    defaultOpen: true,
    focusPattern: "",
  },
);

const validTables = computed<readonly TryCompareTable[]>(() =>
  Array.isArray(props.tables)
    ? props.tables.filter((t) => t && Array.isArray(t.rows) && t.rows.length > 0)
    : [],
);

function findInitialIndex(
  list: readonly TryCompareTable[],
  pattern: string,
): number {
  if (list.length <= 1 || !pattern) return 0;
  const cleaned = plain(pattern).replace(/[〜～・()（）]/g, " ").trim();
  const tokens = cleaned
    .split(/[\s／/]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
  if (!tokens.length) return 0;
  const hit = list.findIndex((tbl) => {
    const hay = plain(
      [
        tbl.title,
        tbl.leftLabel,
        tbl.rightLabel,
        ...tbl.rows.map((r) => `${r.aspect} ${r.left} ${r.right}`),
      ].join(" "),
    );
    return tokens.some((tok) => hay.includes(tok));
  });
  return hit >= 0 ? hit : 0;
}

const activeIdx = ref(0);
const uid = `cmp-${useId()}`;
const panelId = `${uid}-panel`;
const tabBtnRefs = ref<Array<HTMLButtonElement | null>>([]);

function tabId(idx: number): string {
  return `${uid}-tab-${idx}`;
}

function setTabRef(idx: number, el: unknown) {
  tabBtnRefs.value[idx] = el instanceof HTMLButtonElement ? el : null;
}

function onTabKeydown(e: KeyboardEvent, idx: number) {
  const total = validTables.value.length;
  if (total <= 1) return;
  let next = -1;
  if (e.key === "ArrowRight") next = (idx + 1) % total;
  else if (e.key === "ArrowLeft") next = (idx - 1 + total) % total;
  else if (e.key === "Home") next = 0;
  else if (e.key === "End") next = total - 1;
  if (next < 0) return;
  e.preventDefault();
  e.stopPropagation();
  activeIdx.value = next;
  nextTick(() => {
    tabBtnRefs.value[next]?.focus({ preventScroll: true });
  });
}

watch(
  () => [validTables.value, props.focusPattern] as const,
  ([list, pattern]) => {
    tabBtnRefs.value.length = list.length;
    activeIdx.value = findInitialIndex(list, pattern);
  },
  { immediate: true },
);

const activeTable = computed<TryCompareTable | null>(
  () => validTables.value[activeIdx.value] || validTables.value[0] || null,
);
</script>

<template>
  <details
    v-if="validTables.length && activeTable"
    :open="defaultOpen"
    class="cmp-block"
  >
    <summary class="cmp-summary" data-no-lookup>
      <span class="cmp-summary-title">{{ title }}</span>
      <span class="cmp-summary-meta">{{ validTables.length }} 组</span>
      <AppIcon name="chev" class="cmp-chev" />
    </summary>

    <div class="cmp-body">
      <div
        v-if="validTables.length > 1"
        class="cmp-tabs"
        role="tablist"
        aria-label="同族语法辨析切换"
        data-no-lookup
      >
        <button
          v-for="(tbl, idx) in validTables"
          :id="tabId(idx)"
          :key="tbl.id || idx"
          :ref="(el) => setTabRef(idx, el)"
          type="button"
          role="tab"
          class="cmp-tab"
          :class="{ active: idx === activeIdx }"
          :aria-selected="idx === activeIdx"
          :aria-controls="panelId"
          :tabindex="idx === activeIdx ? 0 : -1"
          @click.stop="activeIdx = idx"
          @keydown="onTabKeydown($event, idx)"
          v-html="mixedText(tbl.title)"
        ></button>
      </div>

      <div
        :id="validTables.length > 1 ? panelId : undefined"
        class="cmp-panel"
        :role="validTables.length > 1 ? 'tabpanel' : undefined"
        :aria-labelledby="validTables.length > 1 ? tabId(activeIdx) : undefined"
      >
        <div class="cmp-table-title" v-html="mixedText(activeTable.title)"></div>

        <div class="cmp-table-wrap">
          <table class="cmp-table">
            <colgroup>
              <col class="cmp-col-aspect" />
              <col class="cmp-col-side" />
              <col class="cmp-col-side" />
            </colgroup>
            <thead>
              <tr>
                <th scope="col" class="cmp-th-aspect">对比维度</th>
                <th scope="col" v-html="mixedText(activeTable.leftLabel)"></th>
                <th scope="col" v-html="mixedText(activeTable.rightLabel)"></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, rIdx) in activeTable.rows" :key="rIdx">
                <td class="cmp-aspect" v-html="mixedText(row.aspect)"></td>
                <td v-html="mixedText(row.left)"></td>
                <td v-html="mixedText(row.right)"></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </details>
</template>

<style scoped lang="scss">
.cmp-block {
  margin-top: 18px;
  padding-top: 14px;
  border-top: 1px solid var(--border-subtle);
  min-width: 0;
}

details.cmp-block > summary.cmp-summary {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 4px 0;
  cursor: pointer;
  list-style: none;
  user-select: none;
  color: var(--text-primary);

  &::-webkit-details-marker {
    display: none;
  }

  &::after {
    content: none;
    display: none;
  }
}

.cmp-summary-title {
  font-size: 13px;
  font-weight: 660;
  letter-spacing: 0.02em;
  color: var(--text-secondary);
}

.cmp-summary-meta {
  font-size: 12px;
  font-weight: 560;
  color: var(--text-muted);
  padding: 2px 8px;
  border-radius: var(--radius-full);
  background: var(--surface-raised);
}

.cmp-chev {
  margin-left: auto;
  width: 16px;
  height: 16px;
  color: var(--text-muted);
  transition: transform var(--dur-fast) var(--ease-standard);
}

.cmp-block[open] > .cmp-summary .cmp-chev {
  transform: rotate(90deg);
}

.cmp-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
  padding-top: 6px;
  min-width: 0;
}

.cmp-panel {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
  min-width: 0;
}

.cmp-tabs {
  display: flex;
  align-items: center;
  gap: 6px;
  overflow-x: auto;
  scrollbar-width: none;
  padding: 2px 0;
  min-width: 0;

  &::-webkit-scrollbar {
    display: none;
  }
}

.cmp-tab {
  position: relative;
  flex: none;
  max-width: 240px;
  min-height: 36px;
  padding: 6px 12px;
  border-radius: var(--radius-full);
  border: 1px solid var(--border-subtle);
  background: var(--surface-raised);
  color: var(--text-secondary);
  font-size: 12.5px;
  font-weight: 560;
  line-height: 1.35;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition:
    background-color var(--dur-fast) var(--ease-standard),
    border-color var(--dur-fast) var(--ease-standard),
    color var(--dur-fast) var(--ease-standard);

  &::after {
    content: "";
    position: absolute;
    inset: -4px 0;
  }

  &:hover {
    background: var(--surface-hover);
  }

  &.active {
    background: var(--accent-soft);
    border-color: var(--border-accent);
    color: var(--accent-text);
    font-weight: 650;
  }
}

.cmp-table-title {
  font-size: 14px;
  font-weight: 660;
  line-height: 1.5;
  color: var(--text-primary);
  overflow-wrap: anywhere;
}

.cmp-table-wrap {
  width: 100%;
  max-width: 100%;
  overflow-x: auto;
  scrollbar-width: none;
  border-radius: var(--radius-md);
  border: 1px solid var(--line);
  background: transparent;

  &::-webkit-scrollbar {
    display: none;
  }
}

.cmp-table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
  white-space: normal;
  word-break: break-word;
  overflow-wrap: anywhere;
  font-size: 13.5px;
  line-height: 1.85;
  color: var(--text-primary);
}

.cmp-col-aspect {
  width: 22%;
}

.cmp-col-side {
  width: 39%;
}

.cmp-table th,
.cmp-table td {
  white-space: normal;
  word-break: break-word;
  overflow-wrap: anywhere;
  line-height: 1.85;
}

.cmp-table thead th {
  padding: 10px;
  text-align: left;
  vertical-align: bottom;
  font-size: 12.5px;
  font-weight: 660;
  line-height: 1.65;
  color: var(--text-secondary);
  background: var(--surface-raised);
  border-bottom: 1px solid var(--line);
}

.cmp-table tbody td {
  padding: 10px;
  text-align: left;
  vertical-align: top;
  border-bottom: 1px solid var(--line);
  color: var(--text-secondary);
}

.cmp-table tbody td.cmp-aspect {
  font-weight: 650;
  color: var(--text-primary);
}

.cmp-table tbody tr:last-child td {
  border-bottom: 0;
}

@media (max-width: 480px) {
  .cmp-col-aspect {
    width: 24%;
  }

  .cmp-col-side {
    width: 38%;
  }

  .cmp-table {
    font-size: 12.5px;
    line-height: 1.85;
  }

  .cmp-table thead th {
    padding: 8px 6px;
    font-size: 12px;
    line-height: 1.65;
  }

  .cmp-table tbody td {
    padding: 9px 6px;
    line-height: 1.85;
  }
}
</style>
