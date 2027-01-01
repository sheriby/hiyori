<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import AppIcon from "../components/AppIcon.vue";
import SavedTagBar from "../components/SavedTagBar.vue";
import { allUsedTags, getItemTags } from "../stores/savedTags.ts";
import {
  aud,
  esc,
  link,
  mixedText,
  pad,
  passageText,
  plain,
  wordLabel,
} from "../utils/text.ts";
import {
  coursePacks,
  ensureStageLoaded,
  GRAMMAR,
  isStageLoaded,
  LESSONS,
  levelOf,
  offsets,
  onStageLoaded,
  owners,
  WORDS,
  type OwnerKey,
} from "../stores/courseStore.ts";
import {
  db,
  platform,
  platformMobileRef,
  progressVersion,
  save,
  star,
  toast,
  uiState,
} from "../stores/useAppStore.ts";
import { isPreviewClip, stopSound } from "../stores/useAudioStore.ts";
import {
  deleteEntryContext,
  getContextCapacity,
  getEntryContext,
  lexiconCard,
  savedRowInnerHtml,
  type MinedContext,
} from "../features/dictionary/dictionaryData.ts";
import { buildSearchKeys, rubyToKana } from "../utils/searchKeys.ts";
import { n5ContentVersion } from "../utils/n5ContentLoader.ts";
import { passageVersion } from "../utils/passageLoader.ts";

const categories = { "": "全部", w: "词汇", g: "语法", l: "课文", s: "句子" };
const levelOptions = [
  { key: "all", label: "全部" },
  { key: "N5", label: "N5" },
  { key: "N4", label: "N4" },
  { key: "N3", label: "N3" },
  { key: "N2", label: "N2" },
  { key: "lex", label: "词典采词" },
];
const selectedGroup = ref("");
const selectedLevel = ref("all");
const selectedTag = ref("");
const searchInputRef = ref<HTMLInputElement | null>(null);
const searchText = ref("");
const searchQuery = ref("");

const STAGE_PREFIX_MAP: Record<number, number> = { 4: 1, 3: 2, 2: 3 };
const stageTick = ref(0);
const hydrating = ref(false);
let hydrateSeq = 0;

function requiredStagesForStars(stars: string[] | undefined): number[] {
  const needed = new Set<number>();
  for (const key of stars || []) {
    if (typeof key !== "string" || !key) continue;
    const prefixMatch = /^n([234])-s/.exec(key);
    if (prefixMatch) {
      const s = STAGE_PREFIX_MAP[Number(prefixMatch[1])];
      if (s && !isStageLoaded(s)) needed.add(s);
      continue;
    }
    const lessonMatch = /^l(\d+)(?:-\d+)?$/.exec(key);
    if (lessonMatch) {
      const s = owners.l[Number(lessonMatch[1])];
      if (s >= 1 && !isStageLoaded(s)) needed.add(s);
      continue;
    }
    const wordMatch = /^w(\d+)$/.exec(key);
    if (wordMatch) {
      const id = Number(wordMatch[1]);
      const s =
        owners.w[id] ?? (id >= 11000 ? Math.floor((id - 10000) / 1000) : 0);
      if (s >= 1 && s <= 3 && !isStageLoaded(s)) needed.add(s);
    }
  }
  return [...needed];
}

function hydrateSavedStages() {
  const stagesToLoad = requiredStagesForStars(db?.stars);
  if (!stagesToLoad.length) {
    hydrating.value = false;
    return;
  }
  const seq = ++hydrateSeq;
  hydrating.value = true;
  Promise.allSettled(stagesToLoad.map((s) => ensureStageLoaded(s))).finally(
    () => {
      if (seq === hydrateSeq) hydrating.value = false;
      stageTick.value++;
    },
  );
}

const offStageLoaded = onStageLoaded(() => {
  stageTick.value++;
});
onBeforeUnmount(() => {
  offStageLoaded();
});

watch(
  () => [progressVersion.value, db?.stars?.length || 0],
  hydrateSavedStages,
  { immediate: true },
);

const isMobile = computed(() => platformMobileRef.value || platform.mobile);

function groupForKey(key: string): string {
  if (typeof key !== "string" || !key) return "";
  if (key[0] === "x") return "w";
  if (/^n\d+-s\d+-\d+$/.test(key) || /^[lp]\d+-\d+$/.test(key)) return "s";
  return key[0];
}

function contextSearchText(ctx: MinedContext | null): string {
  if (!ctx) return "";
  return [
    plain(ctx.jp),
    rubyToKana(ctx.jp),
    ctx.jp,
    ctx.zh || "",
    ctx.source || "",
  ].join(" ");
}

const savedRows = computed(() => {
  void progressVersion.value;
  void stageTick.value;
  void n5ContentVersion.value;
  void passageVersion.value;
  return (db?.stars || [])
    .map((key) => {
      if (typeof key !== "string" || !key) return null;
      const group = groupForKey(key);
      const audioBtn = isPreviewClip(key) ? "" : aud(key);
      if (key.startsWith("x")) {
        const innerHtml = savedRowInnerHtml(db, key);
        if (!innerHtml) return null;
        const card = lexiconCard(db, key) || [];
        const context = getEntryContext(db, key.slice(1));
        const haystack = [
          card[0] || "",
          card[1] || "",
          card[2] || "",
          contextSearchText(context),
        ]
          .join(" ")
          .toLowerCase();
        return {
          key,
          group,
          levelBucket: "lex",
          context,
          haystack,
          innerHtml,
        };
      }
      if (/^[lp]\d+-\d+$/.test(key)) {
        const [i, j] = key.slice(1).split("-").map(Number);
        const pair =
          key[0] === "p"
            ? typeof PASSAGES !== "undefined"
              ? PASSAGES[i]?.[j]
              : null
            : LESSONS[i]?.[3]?.[j];
        if (!pair) return null;
        const [jp, zh] = pair;
        const lv = key[0] === "l" ? levelOf("l", i) || "N5" : "N5";
        return {
          key,
          group,
          levelBucket: lv,
          context: null,
          haystack: [plain(jp), rubyToKana(jp), jp, zh].join(" ").toLowerCase(),
          innerHtml: `<div><strong>${passageText(jp)}</strong><small class="reading">${esc(zh)}</small></div><span class="push"></span>${audioBtn}${star(key)}`,
        };
      }
      const storyMatch = /^((?:n\d+-)?)s(\d+)-(\d+)$/.exec(key);
      if (storyMatch) {
        const [, pref, sStr, jStr] = storyMatch;
        const s = +sStr,
          j = +jStr;
        const pack = Object.values(coursePacks()).find(
          (p) => (p.prefix || "") === pref,
        );
        const st = pack?.stories?.[s];
        const item = st?.lines?.[j];
        if (!pack || !item) return null;
        const globalLesson = (offsets[pack.stage]?.l || 0) + Math.floor(s / 6);
        return {
          key,
          group,
          levelBucket: pack.level || "N5",
          context: null,
          haystack: [
            pack.level,
            st.label,
            plain(item[0]),
            rubyToKana(item[0]),
            item[0],
            item[1],
          ]
            .join(" ")
            .toLowerCase(),
          innerHtml: `${link('<small class="tiny">' + pack.level + " · " + pad(Math.floor(s / 6) + 1) + " · " + st.label + "</small><strong>" + passageText(item[0], [], false) + '</strong><small class="reading">' + esc(item[1]) + "</small>", "listen/" + globalLesson + "/" + (s % 6) + "/" + j, "")}<span class="push"></span>${audioBtn}${star(key)}`,
        };
      }
      const t = key[0],
        i = Number(key.slice(1));
      if (!["w", "l", "g"].includes(t) || !Number.isInteger(i) || i < 0) {
        return null;
      }
      const entry = t === "w" ? WORDS[i] : t === "l" ? LESSONS[i] : GRAMMAR[i];
      if (!entry) return null;
      const lv = levelOf(t as OwnerKey, i) || "",
        title = entry[0],
        sub = t === "w" ? entry[1] + " · " + entry[2] : entry[1];
      const context = t === "w" ? getEntryContext(db, key) : null;
      const titleHtml =
        t === "w"
          ? wordLabel(title, title, entry[1])
          : t === "g"
            ? passageText(title)
            : esc(title);
      const readingHtml =
        t === "w"
          ? (entry[1] && entry[1] !== title ? wordLabel(entry[1], title, entry[1]) + " · " : "") + esc(entry[2])
          : t === "l"
            ? passageText(sub)
            : mixedText(sub);
      const text = `<strong>${titleHtml}</strong><small class="level-tag" data-level="${esc(lv)}">${esc(lv)}</small><small class="reading">${readingHtml}</small>`;
      return {
        key,
        group,
        levelBucket: lv || "N5",
        context,
        haystack: [
          lv,
          plain(title),
          rubyToKana(title),
          title,
          plain(sub),
          rubyToKana(sub),
          sub,
          contextSearchText(context),
        ]
          .join(" ")
          .toLowerCase(),
        innerHtml:
          (t === "w"
            ? "<div>" + text + "</div>"
            : link(text, (t === "l" ? "lesson/" : "point/") + i, "")) +
          '<span class="push"></span>' +
          (t === "w" ? audioBtn : "") +
          star(key),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
});

const groupCounts = computed(() => {
  const map = new Map([["", savedRows.value.length]]);
  for (const row of savedRows.value) {
    map.set(row.group, (map.get(row.group) || 0) + 1);
  }
  return map;
});

const activeGroup = computed(() => {
  const counts = groupCounts.value;
  if (counts.size <= 2 || !counts.has(selectedGroup.value)) return "";
  return selectedGroup.value;
});

watch(groupCounts, (counts) => {
  if (selectedGroup.value && (counts.size <= 2 || !counts.has(selectedGroup.value))) {
    selectedGroup.value = "";
  }
});

const filterButtons = computed(() => {
  const counts = groupCounts.value;
  if (counts.size <= 2) return [];
  return Object.entries(categories)
    .filter(([key]) => counts.has(key))
    .map(([key, label]) => ({
      key,
      label,
      active: activeGroup.value === key,
    }));
});

const searchKeys = computed(() => buildSearchKeys(searchQuery.value));
const tagOptions = computed(() => {
  const live = new Set(savedRows.value.map((r) => r.key));
  return allUsedTags(live);
});
function pickTag(tag: string) {
  selectedTag.value = selectedTag.value === tag ? "" : tag;
}

const visibleRows = computed(() => {
  const keys = searchKeys.value;
  const group = activeGroup.value;
  const lv = selectedLevel.value;
  const tag = selectedTag.value;
  return savedRows.value.filter((row) => {
    if (group && row.group !== group) return false;
    if (lv !== "all" && row.levelBucket !== lv) return false;
    if (tag && !getItemTags(row.key).includes(tag)) return false;
    if (keys.length && !keys.some((k) => row.haystack.includes(k))) return false;
    return true;
  });
});

const mistakeCount = computed(() => {
  void progressVersion.value;
  return Object.keys(db?.mistakes || {}).length;
});
const contextCap = computed(() => {
  void progressVersion.value;
  return getContextCapacity(db);
});
function removeRowContext(key: string) {
  if (!key) return;
  const ctxKey = key.startsWith("x") ? key.slice(1) : key;
  if (deleteEntryContext(db, save, ctxKey)) {
    toast("已移除已存原句");
  }
}

function onSearchInput(e: Event) {
  const val = (e.target as HTMLInputElement).value;
  searchText.value = val;
  searchQuery.value = val.trim();
}

function clearSearch() {
  searchText.value = "";
  searchQuery.value = "";
  searchInputRef.value?.focus();
}

function pickGroup(key: string) {
  stopSound();
  selectedGroup.value = key;
  const appEl = document.querySelector("#app");
  if (appEl) appEl.scrollTop = 0;
}

function pickLevel(key: string) {
  stopSound();
  selectedLevel.value = key;
}

function resetFilters() {
  selectedGroup.value = "";
  selectedLevel.value = "all";
  selectedTag.value = "";
  searchText.value = "";
  searchQuery.value = "";
}
</script>

<template>
  <div class="panel">
    <div
      v-if="filterButtons.length"
      class="saved-filters"
      role="group"
      aria-label="收藏分类"
    >
      <button
        v-for="btn in filterButtons"
        :key="btn.key"
        type="button"
        :value="btn.key"
        :aria-pressed="btn.active"
        @click="pickGroup(btn.key)"
      >
        {{ btn.label }}
      </button>
    </div>

    <div v-if="savedRows.length" class="saved-corpus-bar" data-no-lookup>
      <div class="catalog-search saved-search">
        <AppIcon name="search" />
        <input
          ref="searchInputRef"
          type="search"
          :value="searchText"
          placeholder="搜索词形、假名、罗马音或采词原句…"
          aria-label="搜索收藏"
          autocomplete="off"
          spellcheck="false"
          @input="onSearchInput"
          @keydown.esc.stop.prevent="clearSearch"
        />
        <span v-if="searchQuery" class="catalog-search-count" aria-live="polite">
          {{ visibleRows.length }} 项
        </span>
        <button
          v-if="searchText"
          type="button"
          aria-label="清空搜索"
          @click="clearSearch"
        >
          <AppIcon name="close" />
        </button>
      </div>
      <div class="saved-levels" role="group" aria-label="等级筛选">
        <button
          v-for="lv in levelOptions"
          :key="lv.key"
          type="button"
          class="saved-level-pill"
          :data-level-filter="lv.key"
          :aria-pressed="selectedLevel === lv.key"
          @click="pickLevel(lv.key)"
        >
          {{ lv.label }}
        </button>
      </div>
      <div v-if="tagOptions.length" class="saved-levels saved-tag-filters" role="group" aria-label="标签筛选">
        <button
          type="button"
          class="saved-level-pill"
          :aria-pressed="selectedTag === ''"
          @click="selectedTag = ''"
        >全部标签</button>
        <button
          v-for="item in tagOptions"
          :key="item.tag"
          type="button"
          class="saved-level-pill"
          :aria-pressed="selectedTag === item.tag"
          @click="pickTag(item.tag)"
        >{{ item.tag }} · {{ item.count }}</button>
      </div>
    </div>

    <div class="saved-tools">
      <span v-if="savedRows.length" class="count">共 {{ visibleRows.length }} 项</span>
      <span
        v-if="contextCap.count > 0"
        class="saved-cap-badge"
        :class="{ warn: contextCap.nearLimit, full: contextCap.full }"
        :title="`语境采句容量 ${contextCap.count} / ${contextCap.limit}`"
      >采句 {{ contextCap.count }}/{{ contextCap.limit }}</span>
      <div v-if="mistakeCount" class="actions">
        <a class="btn" href="#quiz/wrong">
          错题本 · {{ mistakeCount }}
        </a>
      </div>
    </div>

    <template v-if="visibleRows.length">
      <div
        v-for="row in visibleRows"
        :key="row.key"
        class="listrow saved-row"
        :class="{ 'has-context': Boolean(row.context) }"
        :data-group="row.group"
        :data-level-bucket="row.levelBucket"
      >
        <div class="saved-row-head" v-html="row.innerHtml"></div>
        <SavedTagBar :item-key="row.key" />
        <div v-if="row.context" class="mining-quote saved-row-quote">
          <div class="mining-quote-body">
            <div class="mining-quote-jp" lang="ja" v-html="passageText(row.context.jp)"></div>
            <small v-if="row.context.zh" class="mining-quote-zh">{{ row.context.zh }}</small>
            <small v-if="row.context.source" class="mining-quote-src" data-no-lookup>{{ row.context.source }}</small>
          </div>
          <button
            v-if="row.context.clip && !isPreviewClip(row.context.clip)"
            type="button"
            class="linkbtn mining-quote-audio"
            :data-do="'audio:' + row.context.clip"
            aria-label="朗读采词原句"
          >
            <AppIcon name="speaker" />
          </button>
          <button
            type="button"
            class="saved-ctx-del"
            aria-label="移除采词原句"
            @click.stop="removeRowContext(row.key)"
          >移除</button>
        </div>
      </div>
    </template>
    <div v-else-if="savedRows.length" class="empty saved-no-match">
      没有匹配的收藏内容
      <button type="button" class="btn" @click="resetFilters">重置筛选</button>
    </div>
    <div v-else-if="hydrating" class="empty">正在载入收藏内容…</div>
    <div v-else class="empty">
      <img src="assets/saved-book.svg" width="96" height="88" alt="" />
      暂无收藏
      <a v-if="isMobile" href="#lessons">浏览课程</a>
    </div>
  </div>
</template>

<style scoped lang="scss">
.saved-corpus-bar {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
  margin: 12px 0 8px;
}

.saved-search {
  width: 100%;
  max-width: none;
  margin-left: 0;
  flex: 1 1 auto;
}

.saved-levels {
  display: flex;
  align-items: center;
  gap: 6px;
  overflow-x: auto;
  scrollbar-width: none;
  padding: 2px 0;

  &::-webkit-scrollbar {
    display: none;
  }
}

.saved-level-pill {
  position: relative;
  flex: none;
  min-height: 34px;
  padding: 5px 12px;
  border-radius: var(--radius-full);
  border: 1px solid var(--border-subtle);
  background: var(--surface-raised);
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 580;
  white-space: nowrap;
  transition:
    background-color var(--dur-fast) var(--ease-standard),
    border-color var(--dur-fast) var(--ease-standard),
    color var(--dur-fast) var(--ease-standard);

  &::after {
    content: "";
    position: absolute;
    inset: -4px 0;
  }

  &[aria-pressed="true"] {
    background: var(--accent-soft);
    border-color: var(--border-accent);
    color: var(--accent-text);
    font-weight: 660;
  }
}

.saved-row {
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
}

.saved-row-head {
  display: flex;
  align-items: center;
  gap: var(--gap-sm);
  width: 100%;
  min-width: 0;

  :deep(> :first-child) {
    text-align: left;
    min-width: 0;
    overflow-wrap: anywhere;
  }
}

.saved-row-quote {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  margin: 2px 0 0;
  padding: 7px 10px;
  border-left: 2.5px solid var(--accent);
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  background: var(--surface-subtle);
  min-width: 0;
}

.mining-quote-body {
  display: grid;
  gap: 2px;
  min-width: 0;
  flex: 1;
}

.mining-quote-jp {
  font-size: 14px;
  line-height: 1.8;
  color: var(--text-primary);
  overflow-wrap: anywhere;
}

.mining-quote-zh {
  font-size: 12px;
  line-height: 1.5;
  color: var(--text-secondary);
}

.mining-quote-src {
  font-size: 11px;
  color: var(--text-muted);
}

.mining-quote-audio {
  flex: none;
}

.saved-cap-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: var(--radius-full);
  background: var(--surface-raised);
  color: var(--text-muted);
  font-size: 12px;
  font-variant-numeric: tabular-nums;

  &.warn {
    background: var(--warm-soft);
    color: var(--warm);
  }

  &.full {
    background: var(--negative-soft);
    color: var(--negative);
  }
}

.saved-ctx-del {
  flex: none;
  padding: 3px 8px;
  border: 0;
  border-radius: var(--radius-full);
  background: var(--surface-raised);
  color: var(--text-muted);
  font-size: 11px;
  font-family: inherit;
  cursor: pointer;

  &:hover {
    color: var(--negative);
    background: var(--negative-soft);
  }
}

.saved-no-match {
  display: grid;
  justify-items: center;
  gap: 12px;
}
</style>
