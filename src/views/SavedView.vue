<script setup>
import { computed, onBeforeUnmount, ref, watch } from "vue";
import AppIcon from "../components/AppIcon.vue";
import {
  aud,
  esc,
  link,
  mixedText,
  pad,
  passageText,
  plain,
  wordLabel,
} from "../utils/text.js";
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
} from "../stores/courseStore.js";
import {
  db,
  platform,
  progressVersion,
  star,
  toast,
  uiState,
} from "../stores/useAppStore.ts";
import { isPreviewClip, stopSound } from "../stores/useAudioStore.ts";
import {
  getEntryContext,
  lexiconCard,
  savedRowInnerHtml,
} from "../features/dictionary/dictionaryData.js";
import {
  formatSavedMarkdown,
  formatSavedTsv,
  savedExportFilename,
} from "../utils/savedExport.ts";
import { convertRomaji } from "../domain/romaji.ts";

const ROMAJI_QUERY_RE = /^[a-z'’-]+$/i;
function buildSearchKeys(raw) {
  const q = String(raw || "").trim().toLowerCase();
  if (!q) return [];
  const keys = [q];
  if (q.length >= 2 && ROMAJI_QUERY_RE.test(q)) {
    const hira = convertRomaji(q, false, false);
    const kata = convertRomaji(q, true, false);
    if (hira && hira !== q && !keys.includes(hira)) keys.push(hira);
    if (kata && kata !== q && !keys.includes(kata)) keys.push(kata);
  }
  return keys;
}
function rubyToKana(str) {
  return String(str || "").replace(/\{[^|}]+\|([^}]+)\}/g, "$1");
}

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
const searchInputRef = ref(null);
const searchText = ref("");
const searchQuery = ref("");

const STAGE_PREFIX_MAP = { 4: 1, 3: 2, 2: 3 };
const stageTick = ref(0);
const hydrating = ref(false);
let hydrateSeq = 0;

function requiredStagesForStars(stars) {
  const needed = new Set();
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
  () => [progressVersion.value, uiState.renderTick, db?.stars?.length || 0],
  hydrateSavedStages,
  { immediate: true },
);

const isMobile = computed(() => {
  void uiState.renderTick;
  return platform.mobile;
});

function groupForKey(key) {
  if (typeof key !== "string" || !key) return "";
  if (key[0] === "x") return "w";
  if (/^n\d+-s\d+-\d+$/.test(key) || /^[lp]\d+-\d+$/.test(key)) return "s";
  return key[0];
}

function contextSearchText(ctx) {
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
  void uiState.renderTick;
  void stageTick.value;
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
          exportItem: {
            word: plain(card[0] || ""),
            reading: plain(card[1] || ""),
            meaning: plain(card[2] || ""),
            level: "词典",
            quote: context ? plain(context.jp) : "",
            quoteZh: context?.zh || "",
          },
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
          exportItem: {
            word: plain(jp),
            reading: "",
            meaning: zh || "",
            level: lv,
            quote: "",
            quoteZh: "",
          },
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
          exportItem: {
            word: plain(item[0]),
            reading: "",
            meaning: item[1] || "",
            level: pack.level || "N5",
            quote: "",
            quoteZh: "",
          },
        };
      }
      const t = key[0],
        i = Number(key.slice(1));
      if (!["w", "l", "g"].includes(t) || !Number.isInteger(i) || i < 0) {
        return null;
      }
      const entry = t === "w" ? WORDS[i] : t === "l" ? LESSONS[i] : GRAMMAR[i];
      if (!entry) return null;
      const lv = levelOf(t, i) || "",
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
          ? wordLabel(entry[1], title, entry[1]) + " · " + esc(entry[2])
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
        exportItem: {
          word: plain(title),
          reading: t === "w" ? plain(entry[1] || "") : "",
          meaning: t === "w" ? plain(entry[2] || "") : plain(sub),
          level: lv || "N5",
          quote: context ? plain(context.jp) : "",
          quoteZh: context?.zh || "",
        },
      };
    })
    .filter(Boolean);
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

const visibleRows = computed(() => {
  const keys = searchKeys.value;
  const group = activeGroup.value;
  const lv = selectedLevel.value;
  return savedRows.value.filter((row) => {
    if (group && row.group !== group) return false;
    if (lv !== "all" && row.levelBucket !== lv) return false;
    if (keys.length && !keys.some((k) => row.haystack.includes(k))) return false;
    return true;
  });
});

const filteredFlashIds = computed(() =>
  visibleRows.value
    .filter((row) => /^[wx]/.test(row.key))
    .map((row) => (row.key[0] === "x" ? row.key : Number(row.key.slice(1)))),
);

const mistakeCount = computed(() => {
  void progressVersion.value;
  void uiState.renderTick;
  return Object.keys(db.mistakes).length;
});

function onSearchInput(e) {
  searchText.value = e.target.value;
  searchQuery.value = e.target.value.trim();
}

function clearSearch() {
  searchText.value = "";
  searchQuery.value = "";
  searchInputRef.value?.focus();
}

function pickGroup(key) {
  stopSound();
  selectedGroup.value = key;
  const appEl = document.querySelector("#app");
  if (appEl) appEl.scrollTop = 0;
}

function pickLevel(key) {
  stopSound();
  selectedLevel.value = key;
}

function resetFilters() {
  selectedGroup.value = "";
  selectedLevel.value = "all";
  searchText.value = "";
  searchQuery.value = "";
}

function startFilteredFlash() {
  if (!filteredFlashIds.value.length) return;
  stopSound();
  uiState.customFlashIds = [...filteredFlashIds.value];
  location.hash = "flash/custom";
}

async function copyTextWithFallback(text) {
  if (
    typeof navigator !== "undefined" &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === "function"
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }
  if (typeof document === "undefined") return false;
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.top = "-9999px";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  } finally {
    document.body.removeChild(area);
  }
  return copied;
}

const exporting = ref(false);

async function copySavedMarkdown() {
  if (exporting.value) return;
  const items = visibleRows.value.map((row) => row.exportItem);
  if (!items.length) return;
  exporting.value = true;
  try {
    const md = formatSavedMarkdown(items);
    const ok = await copyTextWithFallback(md);
    toast(
      ok
        ? `已复制 ${items.length} 条 Markdown 复习表`
        : "复制失败，请检查剪贴板权限",
    );
  } finally {
    exporting.value = false;
  }
}

async function exportSavedTsv() {
  if (exporting.value) return;
  const items = visibleRows.value.map((row) => row.exportItem);
  if (!items.length) return;
  exporting.value = true;
  const filename = savedExportFilename("tsv");
  const tsv = formatSavedTsv(items);
  try {
    if (
      typeof window !== "undefined" &&
      typeof window.mobileSync?.exportFile === "function"
    ) {
      const res = await window.mobileSync.exportFile(filename, tsv);
      if (res?.saved) toast(`已导出 ${items.length} 条 TSV 复习表`);
      return;
    }
    if (
      typeof window !== "undefined" &&
      typeof window.desktopExport?.exportFile === "function"
    ) {
      const res = await window.desktopExport.exportFile(filename, tsv);
      if (res?.saved) {
        toast(`已保存 TSV 复习表：${res.filename || filename}`);
      }
      return;
    }
    const blob = new Blob([tsv], {
      type: "text/tab-separated-values;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`已导出 ${items.length} 条 TSV 复习表`);
  } catch (err) {
    toast(err?.message || "导出 TSV 失败");
  } finally {
    exporting.value = false;
  }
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
        :aria-pressed="String(btn.active)"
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
          :aria-pressed="String(selectedLevel === lv.key)"
          @click="pickLevel(lv.key)"
        >
          {{ lv.label }}
        </button>
      </div>
    </div>

    <div class="saved-tools">
      <span v-if="savedRows.length" class="count">共 {{ visibleRows.length }} 项</span>
      <div class="actions">
        <button
          v-if="filteredFlashIds.length"
          type="button"
          class="btn primary saved-flash-btn"
          data-do="saved-flash-filtered"
          @click="startFilteredFlash"
        >
          复习当前筛选词（{{ filteredFlashIds.length }}）
        </button>
        <a v-if="mistakeCount" class="btn" href="#quiz/wrong">
          错题本 · {{ mistakeCount }}
        </a>
        <div v-if="visibleRows.length" class="saved-export-bar" data-no-lookup>
          <button
            type="button"
            class="saved-export-btn"
            data-export="md"
            :disabled="exporting"
            @click="copySavedMarkdown"
          >
            复制 Markdown
          </button>
          <button
            type="button"
            class="saved-export-btn"
            data-export="tsv"
            :disabled="exporting"
            @click="exportSavedTsv"
          >
            导出 TSV
          </button>
        </div>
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
  font-size: 12.5px;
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
  font-size: 13.5px;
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

.saved-no-match {
  display: grid;
  justify-items: center;
  gap: 12px;
}
</style>
