<script setup lang="ts">
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import AppIcon from "../components/AppIcon.vue";
import { goBackOr } from "../router/navHistory";
import { allStageWords, inStage, offsets, STAGES, WORDS } from "../stores/courseStore.ts";
import {
  db,
  dueCards,
  progressVersion,
  setVocabBatch,
  stageRef,
  VOCAB_BATCH_OPTIONS,
  vocabBatchRef,
} from "../stores/useAppStore.ts";
import {
  buildVocabPacks,
  dedupeVocabIds,
  stageVocabStats,
  type VocabPackGroup,
} from "../domain/vocabBook.ts";
import { N4_DIALOGUE_WORD_IDS } from "../domain/levels/n4/wordGuide.ts";
import { buildSearchKeys } from "../utils/searchKeys.ts";
import { openLexicon } from "../features/dictionary/dictionaryController.ts";

const MAX_SEARCH_RESULTS = 24;
const router = useRouter();
const searchInputRef = ref<HTMLInputElement | null>(null);
const searchText = ref("");
const searchQuery = ref("");

function goBack() {
  goBackOr(router, "/words");
}

function onSearchInput(e: Event) {
  const value = (e.target as HTMLInputElement).value;
  searchText.value = value;
  searchQuery.value = value.trim();
}

function clearSearch() {
  searchText.value = "";
  searchQuery.value = "";
  searchInputRef.value?.focus();
}

function openPackQuiz(packId: string) {
  router.push("/quiz/pack/" + packId);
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
    const stats = stageVocabStats(activeStage.value, reviewMap, p.ids);
    let due = 0;
    for (const id of p.ids) {
      if (dueSet.has(id)) due++;
    }
    return {
      ...p,
      total: stats.total,
      learned: stats.learned,
      mastered: stats.mastered,
      due,
      pct: stats.total ? Math.round((stats.learned / stats.total) * 100) : 0,
      masteredPct: stats.total
        ? Math.round((stats.mastered / stats.total) * 100)
        : 0,
    };
  });
});

const wordPackTitleMap = computed<Map<number, string>>(() => {
  const map = new Map<number, string>();
  const ordered = [
    ...allPacks.value.filter((p) => p.group !== "overview"),
    ...allPacks.value.filter((p) => p.group === "overview"),
  ];
  for (const p of ordered) {
    for (const id of p.ids) {
      if (!map.has(id)) map.set(id, p.title);
    }
  }
  return map;
});

interface SearchWordItem {
  id: number;
  jp: string;
  kana: string;
  zh: string;
  packTitle: string;
}

const searchState = computed(() => {
  const keys = buildSearchKeys(searchQuery.value);
  if (!keys.length) {
    return {
      matchedIds: new Set<number>(),
      totalCount: 0,
      items: [] as SearchWordItem[],
    };
  }
  const uniqueIds = dedupeVocabIds(allIds.value, activeStage.value);
  const exact: SearchWordItem[] = [];
  const partial: SearchWordItem[] = [];
  const matchedIds = new Set<number>();
  const packTitles = wordPackTitleMap.value;

  for (const id of uniqueIds) {
    const row = WORDS[id];
    if (!row) continue;
    const [jp = "", kana = "", zh = ""] = row;
    const jpLow = jp.toLowerCase();
    const kanaLow = kana.toLowerCase();
    const zhLow = zh.toLowerCase();
    if (!keys.some((k) => jpLow.includes(k) || kanaLow.includes(k) || zhLow.includes(k))) {
      continue;
    }
    matchedIds.add(id);
    const item: SearchWordItem = {
      id,
      jp,
      kana,
      zh,
      packTitle: packTitles.get(id) || "",
    };
    if (keys.some((k) => jpLow === k || kanaLow === k || jpLow.startsWith(k) || kanaLow.startsWith(k))) {
      exact.push(item);
    } else {
      partial.push(item);
    }
  }

  const combined = [...exact, ...partial];
  return {
    matchedIds,
    totalCount: combined.length,
    items: combined.slice(0, MAX_SEARCH_RESULTS),
  };
});

function openWordEntry(item: SearchWordItem) {
  openLexicon(item.jp, undefined, item.kana || undefined);
}

const overview = computed(() => {
  void progressVersion.value;
  const reviewMap = db?.review || {};
  const dueSet = new Set(
    dueCards().filter((id): id is number => typeof id === "number"),
  );
  const stats = stageVocabStats(activeStage.value, reviewMap, allIds.value);
  let due = 0;
  for (const id of allIds.value) {
    if (dueSet.has(id)) due++;
  }
  return {
    total: stats.total,
    learned: stats.learned,
    mastered: stats.mastered,
    due,
    pct: stats.total ? Math.round((stats.learned / stats.total) * 100) : 0,
    masteredPct: stats.total
      ? Math.round((stats.mastered / stats.total) * 100)
      : 0,
  };
});

const groupedSections = computed(() => {
  const keys = buildSearchKeys(searchQuery.value);
  const hitIds = searchState.value.matchedIds;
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
  return specs
    .map((s) => {
      const packs = allPacks.value.filter((p) => {
        if (p.group !== s.key) return false;
        if (!keys.length) return true;
        const t = p.title.toLowerCase();
        const sub = p.subtitle.toLowerCase();
        return keys.some((k) => t.includes(k) || sub.includes(k)) || p.ids.some((id) => hitIds.has(id));
      });
      return { ...s, packs };
    })
    .filter((s) => !keys.length || s.packs.length > 0);
});
</script>

<template>
  <div class="vb-view" data-no-lookup>
    <div class="vb-topbar">
      <button type="button" class="vb-back" aria-label="返回上一页" @click="goBack">
        <AppIcon name="chev" class="vb-back-icon" />
        <span>返回</span>
      </button>
      <a class="vb-link" href="#words"><span>词表浏览</span><AppIcon name="chev" /></a>
    </div>

    <div class="vb-header">
      <h1>{{ levelLabel }} 独立词汇书</h1>
      <p>释放全部 {{ overview.total }} 个 {{ levelLabel }} 词，按词包独立刷词或速测，不受课文进度限制。</p>
    </div>

    <div class="vb-search" role="search">
      <AppIcon name="search" class="vb-search-icon" />
      <input
        ref="searchInputRef"
        type="search"
        class="vb-search-input"
        :value="searchText"
        :placeholder="`搜索 ${levelLabel} 汉字、假名、罗马音或释义…`"
        :aria-label="`搜索 ${levelLabel} 词汇`"
        autocomplete="off"
        spellcheck="false"
        @input="onSearchInput"
        @keydown.esc.stop.prevent="clearSearch"
      />
      <span v-if="searchQuery" class="vb-search-count" aria-live="polite">
        {{ searchState.totalCount }} 词
      </span>
      <button
        v-if="searchText"
        type="button"
        class="vb-search-clear"
        aria-label="清除搜索"
        @click="clearSearch"
      >
        <AppIcon name="close" />
      </button>
    </div>

    <section v-if="searchQuery" class="vb-section vb-search-section">
      <div class="vb-sec-head">
        <h2>匹配词条</h2>
        <small aria-live="polite">
          共找到 {{ searchState.totalCount }} 词{{
            searchState.totalCount > MAX_SEARCH_RESULTS
              ? `（展示前 ${MAX_SEARCH_RESULTS} 条）`
              : ""
          }}，点选查词典详解
        </small>
      </div>
      <div v-if="searchState.items.length" class="panel vb-search-results">
        <button
          v-for="item in searchState.items"
          :key="item.id"
          type="button"
          class="vb-search-row"
          @click="openWordEntry(item)"
        >
          <div class="vb-search-word">
            <div class="vb-search-word-head">
              <strong lang="ja">{{ item.jp }}</strong>
              <span
                v-if="item.kana && item.kana !== item.jp"
                class="vb-search-kana"
                lang="ja"
              >{{ item.kana }}</span>
            </div>
            <span class="vb-search-gloss">{{ item.zh }}</span>
          </div>
          <span v-if="item.packTitle" class="vb-search-tag">{{ item.packTitle }}</span>
        </button>
      </div>
      <div v-else class="panel vb-search-empty">
        未找到匹配「{{ searchQuery }}」的词条
      </div>
    </section>

    <section class="panel vb-hero">
      <div class="vb-stats">
        <div class="vb-stat-main">
          <strong>{{ overview.learned }}</strong>
          <span>/ {{ overview.total }} 词已学</span>
          <span class="vb-mastered-pill">已掌握 {{ overview.mastered }}</span>
        </div>
        <span v-if="overview.due" class="vb-due-pill">
          待复习 {{ overview.due }}
        </span>
        <span v-else class="vb-pct">{{ overview.pct }}%</span>
      </div>
      <div class="vb-bar" aria-hidden="true">
        <i class="is-learned" :style="{ transform: 'scaleX(' + overview.pct / 100 + ')' }"></i>
        <i class="is-mastered" :style="{ transform: 'scaleX(' + overview.masteredPct / 100 + ')' }"></i>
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
        <div v-for="p in sec.packs" :key="p.id" class="vb-pack-row">
          <a :href="'#flash/pack/' + p.id" class="vb-pack">
            <div class="vb-pack-main">
              <div class="vb-pack-title">
                <strong>{{ p.title }}</strong>
                <span v-if="p.due" class="vb-pack-due">待复习 {{ p.due }}</span>
              </div>
              <small>{{ p.subtitle }}</small>
              <div class="vb-pack-bar" aria-hidden="true">
                <i class="is-learned" :style="{ transform: 'scaleX(' + p.pct / 100 + ')' }"></i>
                <i class="is-mastered" :style="{ transform: 'scaleX(' + p.masteredPct / 100 + ')' }"></i>
              </div>
            </div>
            <div class="vb-pack-meta">
              <span class="vb-pack-count">
                <span v-if="p.mastered > 0" class="vb-pack-mastered">已掌握 {{ p.mastered }} · </span>
                {{ p.learned }} / {{ p.total }}
              </span>
              <AppIcon name="chev" class="vb-chev" />
            </div>
          </a>
          <div class="vb-pack-actions">
            <button
              type="button"
              class="vb-pack-quiz"
              :aria-label="`速测 ${p.title}`"
              @click.stop="openPackQuiz(p.id)"
            >
              速测
            </button>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped lang="scss">
@use "../styles/mixins" as *;

.vb-view {
  max-width: 820px;
  margin: 0 auto;
  display: grid;
  gap: 16px;
  padding-bottom: 96px;
}
@media (min-width: 961px) { .vb-view { padding-top: 20px; } }

.vb-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.vb-back {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 38px;
  padding: 0 12px 0 8px;
  border-radius: var(--radius-full);
  background: var(--surface-raised);
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 580;
  &::after { content: ""; position: absolute; inset: -4px; }
}
.vb-back-icon { width: 16px; height: 16px; transform: rotate(180deg); color: var(--accent-text); }
.vb-link { display: inline-flex; align-items: center; gap: 3px; font-size: 14px; font-weight: 560; color: var(--accent-text); :deep(.icon) { width: 15px; height: 15px; } }

.vb-header {
  display: grid;
  gap: 6px;
  h1 { margin: 0; font-size: 24px; font-weight: 700; color: var(--text-primary); letter-spacing: -0.02em; }
  p { margin: 0; font-size: 14px; line-height: 1.5; color: var(--text-muted); }
}

.vb-search {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 42px;
  padding: 0 8px 0 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-subtle);
  background: var(--input-fill);
  color: var(--text-muted);
  transition: background-color var(--dur-fast) var(--ease-enter), border-color var(--dur-fast) var(--ease-enter);
  &:focus-within { background: var(--surface); border-color: var(--accent); box-shadow: var(--shadow-focus); }
}
@include hover-only {
  .vb-search:hover { border-color: var(--border); }
}
.vb-search-icon { width: 16px; height: 16px; flex: none; color: var(--text-muted); }
.vb-search-input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: 0;
  background: transparent;
  padding: 8px 0;
  color: var(--text-primary);
  font-size: var(--font-size-control);
  line-height: 1.4;
  &::placeholder { color: var(--text-muted); }
  &::-webkit-search-cancel-button { -webkit-appearance: none; appearance: none; }
}
.vb-search-count { flex: none; font-size: var(--font-size-caption); color: var(--text-muted); font-variant-numeric: tabular-nums; white-space: nowrap; }
.vb-search-clear {
  position: relative;
  display: inline-grid;
  place-items: center;
  flex: none;
  width: 28px;
  height: 28px;
  padding: 0;
  border-radius: 50%;
  background: var(--surface-muted);
  color: var(--text-muted);
  &::after { content: ""; position: absolute; inset: -6px; }
  :deep(.icon) { width: 14px; height: 14px; }
}
.vb-search-results { padding: 0 14px; }
.vb-search-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  min-height: 48px;
  padding: 10px 0;
  border-bottom: 1px solid var(--border);
  text-align: left;
  color: inherit;
  transition: background-color var(--dur-fast) var(--ease-enter);
  &:nth-child(n + 16) {
    content-visibility: auto;
    contain-intrinsic-size: auto 66px;
  }
  &:last-child { border-bottom: 0; }
  &:active { background: var(--accent-soft); }
  &:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
}
@include hover-only {
  .vb-search-row:hover { background: var(--surface-hover); }
}
.vb-search-word { display: grid; gap: 2px; min-width: 0; flex: 1; }
.vb-search-word-head {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 6px;
  strong { font-size: 16px; font-weight: 650; color: var(--text-primary); }
}
.vb-search-kana { font-size: 13px; color: var(--text-muted); }
.vb-search-gloss { font-size: 13px; color: var(--text-secondary); line-height: 1.4; }
.vb-search-tag {
  flex: none;
  max-width: 132px;
  padding: 2px 8px;
  border-radius: var(--radius-full);
  background: var(--surface-raised);
  color: var(--text-muted);
  font-size: 11px;
  font-weight: 560;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.vb-search-empty { padding: 18px 16px; text-align: center; font-size: 14px; color: var(--text-muted); }

.vb-hero { display: grid; gap: 14px; padding: 18px; }
.vb-stats { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 12px; }
.vb-stat-main {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 6px 8px;
  font-variant-numeric: tabular-nums;
  strong { font-size: 28px; font-weight: 720; line-height: 1; color: var(--text-primary); }
  span { font-size: 14px; color: var(--text-muted); }
}

.vb-mastered-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: var(--radius-full);
  background: var(--positive-soft);
  color: var(--positive);
  font-size: 12px;
  font-weight: 620;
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
  position: relative;
  height: 6px;
  border-radius: var(--radius-full);
  background: var(--control-track);
  overflow: hidden;

  i {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
    border-radius: var(--radius-full);
    transform-origin: left center;
    transition: transform var(--dur-base) var(--ease-enter);
  }

  i.is-learned {
    background: var(--primary-fill);
  }

  i.is-mastered {
    background: var(--positive);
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
  border: 1px solid var(--border-subtle);
  background: var(--control-track);
}

.vb-batch-btn {
  position: relative;
  min-width: 58px;
  padding: 6px 10px;
  border-radius: var(--radius-sm);
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  transition: background-color var(--dur-fast) var(--ease-enter), color var(--dur-fast) var(--ease-enter);

  &::after {
    content: "";
    position: absolute;
    inset: -6px -2px;
  }

  &.active {
    background: var(--control-thumb);
    color: var(--accent-text);
    box-shadow: var(--shadow-seg);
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

.vb-pack-row {
  display: flex;
  align-items: center;
  gap: 8px;
  border-bottom: 1px solid var(--border);

  &:last-child {
    border-bottom: 0;
  }
}

.vb-pack {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex: 1;
  min-width: 0;
  padding: 13px 0;
  text-decoration: none;
  color: inherit;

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

.vb-pack-mastered {
  color: var(--positive);
}

.vb-chev {
  width: 15px;
  height: 15px;
  color: var(--disclosure);
}

.vb-pack-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex: none;
}

.vb-pack-quiz {
  position: relative;
  min-height: 34px;
  padding: 5px 11px;
  border-radius: var(--radius-full);
  border: 1px solid var(--border-accent);
  background: var(--accent-soft);
  color: var(--accent-text);
  font-size: 12px;
  font-weight: 620;
  white-space: nowrap;
  transition: background-color var(--dur-fast) var(--ease-standard);

  &::after {
    content: "";
    position: absolute;
    inset: -4px;
  }

  &:hover {
    background: var(--accent-tint);
  }
}
</style>
