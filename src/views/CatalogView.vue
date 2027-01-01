<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import AppIcon from "../components/AppIcon.vue";
import GrammarChapterList from "../components/GrammarChapterList.vue";
import TopicsList from "../components/TopicsList.vue";
import WordCatalogList from "../components/WordCatalogList.vue";
import WordPosBar from "../components/WordPosBar.vue";
import { ext, mixedText, pad, passageText, plain, wordLabel } from "../utils/text.ts";
import {
  allStageWords, chapters, courseGrammar, courseWords, ensureStageLoaded, episodes, GRAMMAR,
  inStage, isStageLoaded, kana, LESSONS, levelOf, localId, offsets, owners, packForStage, sections, STAGES, WORDS,
} from "../stores/courseStore.ts";
import { activity, db, finished, nextUnit, passed, platform, progressVersion, stageRef, uiState } from "../stores/useAppStore.ts";
import { toggleAudio, updatePlayback } from "../stores/useAudioStore.ts";
import { syncSlider } from "../composables/useSegmentedSlider.ts";
import {
  classifyWord,
  conjugateAdj,
  conjugateVerb,
  hasWordGuide,
  verbDictForm,
  type AdjSubKind,
  type VerbSubKind,
} from "../domain/wordGuide.ts";
import { N4_DIALOGUE_WORD_IDS } from "../domain/levels/n4/wordGuide.ts";
import { getGrammarChapters, getGrammarEntry, hasGrammarGuide } from "../domain/grammarGuide/index.ts";
import { countMasteredKana, KANA_TOTAL } from "../domain/kanaLab.ts";
import { buildSearchKeys, rubyToKana } from "../utils/searchKeys.ts";

const tabs = computed(() => {
  const s = stageRef.value;
  return [
    ["lessons", "课程"],
    ...((packForStage(s)?.themes?.length || 0) > 0 ? [["topics", "专题"]] : []),
    ...(s === 0 ? [["kana", "五十音"]] : []),
    ["words", "词汇"],
    ["grammar", "语法"],
  ];
});

const PAGE_SIZE = 40;
const visibleLimit = ref(PAGE_SIZE);
const wordPosFilter = ref("all");
const wordSubFilter = ref("all");
const wordScope = ref("core");
const grammarChapterFilter = ref("all");
const activePage = ref(0);
const pageHeights = ref<Record<number, number>>({});

function onKanaClick(id: string) {
  const key = id + "-" + uiState.kType;
  if (db && !db.heard.includes(key)) db.heard.push(key);
  activity();
  toggleAudio([id]);
}
const tabbarRef = ref<HTMLElement | null>(null);
const pageEls = new Map<number, HTMLElement>();
let pageObserver: IntersectionObserver | null = null;
const loadMoreRef = ref<HTMLElement | null>(null);
let loadMoreObserver: IntersectionObserver | null = null;
const searchInputRef = ref<HTMLInputElement | null>(null);
const searchText = ref(uiState.query || "");
const searchAllStages = ref(false);
const crossStagesLoading = ref(false);
const showCatalogSearch = computed(() => ["lessons", "words", "grammar"].includes(uiState.route));
const searchKeys = computed(() => buildSearchKeys(uiState.query));
const isCrossStageSearch = computed(() => searchAllStages.value && searchKeys.value.length > 0);
const searchPlaceholder = computed(() =>
  uiState.route === "lessons"
    ? "搜索课文、标题或对白…"
    : uiState.route === "words"
      ? "搜索词汇、假名或罗马音…"
      : "搜索语法、罗马音或释义…",
);
async function toggleSearchAllStages(nextVal?: boolean) {
  const target = typeof nextVal === "boolean" ? nextVal : !searchAllStages.value;
  searchAllStages.value = target;
  if (!target) return;
  const missing = [1, 2, 3].filter((s) => !isStageLoaded(s));
  if (!missing.length) return;
  crossStagesLoading.value = true;
  try {
    await Promise.allSettled(missing.map((s) => ensureStageLoaded(s)));
  } finally {
    crossStagesLoading.value = false;
  }
}
watch(() => uiState.query, (val) => {
  if ((val || "") !== searchText.value.trim()) searchText.value = val || "";
});
function onSearchInput(e: Event) {
  const val = (e.target as HTMLInputElement).value;
  searchText.value = val;
  uiState.query = val.trim();
}
function clearSearch() {
  searchText.value = "";
  uiState.query = "";
  searchInputRef.value?.focus();
}

function setPageEl(idx: number, el: unknown) {
  const htmlEl = el as HTMLElement | null;
  if (htmlEl) {
    pageEls.set(idx, htmlEl);
    pageObserver?.observe(htmlEl);
  } else {
    const prev = pageEls.get(idx);
    if (prev) pageObserver?.unobserve(prev);
    pageEls.delete(idx);
  }
}

function isPageMounted(idx: number) {
  return Math.abs(idx - activePage.value) <= 1;
}

function pagePlaceholderStyle(idx: number): Record<string, string> | undefined {
  if (isPageMounted(idx)) return undefined;
  const h = pageHeights.value[idx];
  return h ? { minHeight: h + "px", height: h + "px" } : { minHeight: "1800px" };
}

function measureMountedPages() {
  for (const [idx, el] of pageEls.entries()) {
    if (isPageMounted(idx) && el.offsetHeight > 0) {
      pageHeights.value[idx] = el.offsetHeight;
    }
  }
}

function updateTabSlider() {
  if (!platform.mobile) return;
  const el = tabbarRef.value;
  if (!el) return;
  const main = el.closest("main");
  const tabContent: HTMLElement[] = [];
  if (main) {
    for (const c of main.children) {
      if (c.classList.contains("library-bar")) continue;
      if (c.id === "results" && c.querySelector(":scope > .library-tools")) {
        for (const sub of c.children) {
          if (!sub.classList.contains("library-tools")) tabContent.push(sub as HTMLElement);
        }
      } else {
        tabContent.push(c as HTMLElement);
      }
    }
  }
  syncSlider(el, "a", ".active", "tabbar", tabContent);
}

const lessonUnits = computed(() => {
  void progressVersion.value;
  if (uiState.route !== "lessons") return [];
  const keys = searchKeys.value;
  const targetStages = isCrossStageSearch.value ? [0, 1, 2, 3] : [stageRef.value];
  const doneTopics = new Set(db?.topics || []);
  const units: any[] = [];

  for (const s of targetStages) {
    let ids = inStage("l", s);
    if (keys.length) {
      ids = ids.filter((i) => {
        const [title, titleJa, , lines] = LESSONS[i];
        return [
          title,
          titleJa,
          ...lines.flat(),
          ...(episodes(i).length
            ? episodes(i).flatMap((scene) => [
                scene.label,
                scene.title,
                ...scene.lines.flatMap(([jp, zh]: [string, string]) => [jp, zh]),
              ])
            : []),
        ].some((line) => {
          const hay = `${plain(line)} ${line || ""} ${rubyToKana(line)}`.toLowerCase();
          return keys.some((k) => hay.includes(k));
        });
      });
    }
    const visible = new Set(ids);
    const active = nextUnit(s);
    const pack = packForStage(s);
    for (let n = 0; n < chapters[s].length; n++) {
      const name = chapters[s][n];
      const unitLessons = inStage("l", s)
        .slice(n * 3, n * 3 + 3)
        .filter((i) => visible.has(i));
      if (!unitLessons.length) continue;
      const unitThemes = (pack?.themes || [])
        .map((theme: any, themeIdx: number) => ({ theme, themeIdx }))
        .filter(({ theme }: any) => theme.unit === n)
        .map(({ theme, themeIdx }: any) => {
          const themeKey = theme.storageId || theme.id;
          return {
            num: pad(themeIdx + 1),
            title: theme.title,
            done: doneTopics.has(themeKey),
            href: s === 0 ? "#topic/" + themeIdx : "#topic/" + STAGES[s] + "/" + themeIdx,
          };
        });
      units.push({
        n,
        stageName: STAGES[s],
        num: pad(n + 1),
        name,
        reviewHref: "#quiz/unit/" + (offsets[s].l + n * 3),
        hasReview: pack ? Boolean(pack.reviews?.[n]?.questions?.length || pack.reviews?.[n]?.questionCount) : true,
        themes: unitThemes,
        lessons: unitLessons.map((i) => {
          const done = finished(i);
          const current = i === active && !done;
          return {
            i,
            num: pad(localId("l", i) + 1),
            title: LESSONS[i][0],
            done,
            current,
            passedCount: passed(i).length,
            sectionCount: sections[i].length,
            wordCount: courseWords(i).length,
            grammarCount: courseGrammar(i).length,
          };
        }),
      });
    }
  }
  return units;
});

const showWordPos = computed(
  () => uiState.route === "words" && hasWordGuide(stageRef.value),
);
const activeWordLevel = computed(() => STAGES[stageRef.value] || "N5");
const activeWordOffset = computed(() => offsets[stageRef.value]?.w || 0);

const coreWordIds = computed(() => {
  if (!showWordPos.value) return [];
  if (stageRef.value === 1) {
    return [...N4_DIALOGUE_WORD_IDS].map((id) => id + activeWordOffset.value);
  }
  return inStage("w", stageRef.value);
});
const coreWordSet = computed(() => new Set(coreWordIds.value));
const allStageWordIds = computed(() =>
  showWordPos.value ? allStageWords(stageRef.value) : [],
);
const activeWordIds = computed(() =>
  wordScope.value === "all" ? allStageWordIds.value : coreWordIds.value,
);

const stageLearnedCount = computed(() => {
  void progressVersion.value;
  if (!showWordPos.value) return 0;
  const rev = db?.review || {};
  let count = 0;
  for (const id of allStageWordIds.value) {
    if (rev[id]) count++;
  }
  return count;
});

const wordPosTabs = computed(() => {
  if (!showWordPos.value) return [];
  const all = activeWordIds.value;
  const s = stageRef.value;
  let verbs = 0;
  let adjs = 0;
  let others = 0;
  for (const id of all) {
    const pos = classifyWord(s, localId("w", id), WORDS[id]).pos;
    if (pos === "verb") verbs++;
    else if (pos === "adj") adjs++;
    else others++;
  }
  return [
    { key: "all", label: "全部", count: all.length },
    { key: "verb", label: "动词", count: verbs },
    { key: "adj", label: "形容词", count: adjs },
    { key: "other", label: "其他", count: others },
  ];
});

const wordSubTabs = computed(() => {
  if (!showWordPos.value) return [];
  if (wordPosFilter.value === "verb") {
    return [
      { key: "all", label: "全部" },
      { key: "v1", label: "一类" },
      { key: "v2", label: "二类" },
      { key: "v3", label: "三类" },
    ];
  }
  if (wordPosFilter.value === "adj") {
    return [
      { key: "all", label: "全部" },
      { key: "adj-i", label: "い形容词" },
      { key: "adj-na", label: "な形容词" },
    ];
  }
  return [];
});

function resetWordPaging() {
  visibleLimit.value = PAGE_SIZE;
  activePage.value = 0;
  pageHeights.value = {};
}
function setWordScope(scope: string) { wordScope.value = scope === "all" ? "all" : "core"; resetWordPaging(); }
function setWordPos(key: string) { wordPosFilter.value = key; wordSubFilter.value = "all"; resetWordPaging(); }
function setWordSub(key: string) { wordSubFilter.value = key; resetWordPaging(); }

const filteredWordIds = computed(() => {
  void progressVersion.value;
  if (uiState.route !== "words") return [];
  const s = stageRef.value;
  const keys = searchKeys.value;
  let ids = isCrossStageSearch.value
    ? [0, 1, 2, 3].flatMap((st) => allStageWords(st))
    : hasWordGuide(s)
      ? activeWordIds.value
      : inStage("w", s);
  if (!isCrossStageSearch.value && hasWordGuide(s) && wordPosFilter.value !== "all") {
    const posTarget = wordPosFilter.value;
    const subTarget = wordSubFilter.value;
    ids = ids.filter((i) => {
      const c = classifyWord(s, localId("w", i), WORDS[i]);
      if (c.pos !== posTarget) return false;
      if (subTarget !== "all" && c.sub !== subTarget) return false;
      return true;
    });
  }
  if (!keys.length) return ids;
  return ids.filter((i) => {
    const row = WORDS[i];
    if (!row) return false;
    const hay = row.join(" ").toLowerCase();
    return keys.some((k) => hay.includes(k));
  });
});

const wordPages = computed(() => {
  void progressVersion.value;
  const list = filteredWordIds.value.slice(0, visibleLimit.value);
  const s = stageRef.value;
  const showMeta =
    hasWordGuide(s) &&
    (wordPosFilter.value === "verb" || wordPosFilter.value === "adj");
  const pages: Array<{ idx: number; items: any[] }> = [];
  for (let start = 0; start < list.length; start += PAGE_SIZE) {
    const idx = pages.length;
    pages.push({
      idx,
      items: isPageMounted(idx)
        ? list.slice(start, start + PAGE_SIZE).map((i) => {
            const [jp, kanaStr, gloss] = WORDS[i];
            const cls = showMeta ? classifyWord(s, localId("w", i), WORDS[i]) : null;
            let forms: Array<{ key: string; value: string }> = [];
            if (cls?.pos === "verb" && cls.sub) {
              const verbSub = cls.sub as VerbSubKind;
              const f = conjugateVerb(jp, kanaStr, verbSub);
              const first = jp.endsWith("ます")
                ? { key: "辞书", value: verbDictForm(jp, verbSub) }
                : { key: "ます", value: f.masu };
              forms = [
                first,
                { key: "て", value: f.te },
                { key: "ない", value: f.nai },
                { key: "た", value: f.ta },
              ];
            } else if (cls?.pos === "adj" && cls.sub) {
              const f = conjugateAdj(jp, kanaStr, cls.sub as AdjSubKind);
              forms = [
                { key: "否定", value: f.neg },
                { key: "过去", value: f.past },
                { key: "修饰", value: f.mod },
              ];
            }
            return {
              id: i,
              wordHtml: wordLabel(jp, jp, kanaStr),
              readingHtml: kanaStr && kanaStr !== jp ? wordLabel(kanaStr, jp, kanaStr) : "",
              gloss,
              starred: Boolean(db?.stars.includes("w" + i)),
              badge: isCrossStageSearch.value
                ? [levelOf("w", i), cls?.badge].filter(Boolean).join(" · ")
                : cls?.badge || "",
              tricky: cls?.tricky || "",
              isExtra: !isCrossStageSearch.value && hasWordGuide(s) && !coreWordSet.value.has(i),
              forms,
            };
          })
        : [],
    });
  }
  return pages;
});

const showN5GrammarChapters = computed(() => uiState.route === "grammar" && hasGrammarGuide(stageRef.value));
function setGrammarChapter(chId: string) {
  grammarChapterFilter.value = chId;
  visibleLimit.value = chId === "all" ? PAGE_SIZE : 100;
  activePage.value = 0;
}
const gOff = computed(() => offsets[stageRef.value]?.g || 0);
const stageGrammarChapters = computed(() => getGrammarChapters(stageRef.value).map((ch) => ({ ...ch, ids: ch.ids.map((id) => id + gOff.value) })));
const grammarChapterTabs = computed(() =>
  showN5GrammarChapters.value
    ? [
        { id: "all", label: "全部", count: stageGrammarChapters.value.reduce((n, ch) => n + ch.ids.length, 0) },
        ...stageGrammarChapters.value.map((ch) => ({ id: ch.id, label: `${ch.num} ${ch.title.split("、")[0]}`, count: ch.ids.length })),
      ]
    : [],
);
const filteredGrammarIds = computed(() => {
  void progressVersion.value;
  if (uiState.route !== "grammar") return [];
  const s = stageRef.value;
  const keys = searchKeys.value;
  let ids = isCrossStageSearch.value
    ? [0, 1, 2, 3].flatMap((st) => inStage("g", st))
    : inStage("g", s);
  if (!isCrossStageSearch.value && hasGrammarGuide(s) && !keys.length) {
    const ch = grammarChapterFilter.value !== "all" && stageGrammarChapters.value.find((c) => c.id === grammarChapterFilter.value);
    return ch ? [...ch.ids] : stageGrammarChapters.value.flatMap((c) => [...c.ids]);
  }
  if (!keys.length) return ids;
  return ids.filter((i) => {
    if (!GRAMMAR[i]) return false;
    const st = owners.g[i] ?? s;
    const e = getGrammarEntry(localId("g", i), st);
    const raw =
      GRAMMAR[i].join(" ") +
      (e
        ? " " +
          [e.meaning, ...(e.connection || []), ...(e.nuance || [])].join(" ")
        : "");
    const hay = `${raw} ${plain(raw)} ${rubyToKana(raw)}`.toLowerCase();
    return keys.some((k) => hay.includes(k));
  });
});

const grammarDisplayOrder = computed(() =>
  new Map(stageGrammarChapters.value.flatMap((ch) => ch.ids).map((id, idx) => [id, idx + 1])),
);
function buildGrammarTile(i: number) {
  const st = owners.g[i] ?? stageRef.value;
  const entry = getGrammarEntry(localId("g", i), st);
  const num = st === stageRef.value ? (grammarDisplayOrder.value.get(i) ?? localId("g", i) + 1) : localId("g", i) + 1;
  return {
    id: i,
    ariaLabel: levelOf("g", i) + " 语法",
    num: isCrossStageSearch.value ? `${levelOf("g", i)} · ${pad(num)}` : pad(num),
    reviewed: Boolean(db?.grammarReview?.[i]),
    patternHtml: passageText(GRAMMAR[i][0]),
    descHtml: entry ? mixedText(entry.meaning) : mixedText(GRAMMAR[i][1]),
    conn: entry ? entry.connection[0] : "",
  };
}

const grammarPages = computed(() => {
  void progressVersion.value;
  const list = filteredGrammarIds.value.slice(0, visibleLimit.value);
  const pages: Array<{ idx: number; items: ReturnType<typeof buildGrammarTile>[] }> = [];
  for (let start = 0; start < list.length; start += PAGE_SIZE) {
    const idx = pages.length;
    pages.push({
      idx,
      items: isPageMounted(idx)
        ? list.slice(start, start + PAGE_SIZE).map(buildGrammarTile)
        : [],
    });
  }
  return pages;
});

const grammarChapterSections = computed(() => {
  void progressVersion.value;
  if (!showN5GrammarChapters.value || uiState.query) return [];
  const visibleIds = new Set(
    filteredGrammarIds.value.slice(0, visibleLimit.value),
  );
  const rev = db?.grammarReview || {};
  const matched =
    grammarChapterFilter.value === "all"
      ? stageGrammarChapters.value
      : stageGrammarChapters.value.filter((c) => c.id === grammarChapterFilter.value);
  const list = matched.length ? matched : stageGrammarChapters.value;
  return list
    .map((ch) => {
      const items = ch.ids.filter((id) => visibleIds.has(id)).map(buildGrammarTile);
      if (!items.length) return null;
      const done = ch.ids.filter((id) => rev[id]).length;
      return {
        ...ch,
        done,
        total: ch.ids.length,
        items,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
});

const searchHitCount = computed(() =>
  uiState.route === "lessons"
    ? lessonUnits.value.reduce((n, u) => n + u.lessons.length, 0)
    : uiState.route === "words"
      ? filteredWordIds.value.length
      : filteredGrammarIds.value.length,
);

const hasMore = computed(() =>
  uiState.route === "words"
    ? visibleLimit.value < filteredWordIds.value.length
    : uiState.route === "grammar" && visibleLimit.value < filteredGrammarIds.value.length,
);

const kanaCells = computed(() => {
  void progressVersion.value;
  if (uiState.route !== "kana") return [];
  const { kGroup, kType } = uiState;
  const colMap: Record<number, number> = { 35: 1, 36: 3, 37: 5, 43: 1, 44: 5, 45: 1 };
  return kana[kGroup].map((k: any, j: number) => {
    const column = kGroup === 0 ? colMap[j] : null;
    return {
      ...k,
      style: column ? { gridColumn: column } : undefined,
      heard: Boolean(db?.heard.includes(k.id + "-" + kType)),
      labelHtml: wordLabel(kType ? k.k : k.h),
    };
  });
});

const kanaMasteredCount = computed(() => (void progressVersion.value, countMasteredKana(db?.heard)));
const kanaGroups = computed(() => (typeof KANA_GROUPS !== "undefined" ? KANA_GROUPS : []));
const kanaExternalHtml = computed(() =>
  ext(
    "日本国际交流基金 · 假名书写与发音",
    `https://a1.marugotoweb.jp/en/${uiState.kType ? "katakana" : "hiragana"}.php`,
  ),
);
const longSoundHintHtml = mixedText("长音多占一拍。おばさん 是阿姨，おばあさん 是奶奶。片假名常用「ー」拉长，如 コーヒー。");
const sokuonHintHtml = mixedText("小写的「っ」表示促音，先停一拍再发下一个音。切手（きって）读作 ki、停一拍、te。");
const kanaBeginnerGuide = [
  "平假名（あいうえお）圆圆弯弯，负责标读音和串起语法，相当于日语的“拼音”；比如番剧里常听到的 ありがとう（谢谢）就是平假名。",
  "片假名（アイウエオ）方方正正，主要写外来词和拟声词，比如 アニメ（动画）、コーヒー（咖啡）。先混个眼熟就行，不必一口气死背完。",
  "清音是基础 46 音；浊音是在右上角加两点或小圈（如 か→が、は→ば／ぱ）；拗音是大假名配小 ゃ・ゅ・ょ 合念成 1 拍（如 き＋ょ→きょ）。直接点下方任意格子就能听标准读音！",
].map(mixedText);

function setupLoadMoreObserver() {
  loadMoreObserver?.disconnect();
  loadMoreObserver = null;
  if (!hasMore.value || !loadMoreRef.value || typeof IntersectionObserver === "undefined") return;
  loadMoreObserver = new IntersectionObserver(
    (entries) => { if (entries.some((e) => e.isIntersecting) && hasMore.value) loadMore(); },
    { rootMargin: "400px 0px" },
  );
  loadMoreObserver.observe(loadMoreRef.value);
}

function loadMore() {
  measureMountedPages();
  const nextPageIdx = Math.floor(visibleLimit.value / PAGE_SIZE);
  visibleLimit.value += PAGE_SIZE;
  activePage.value = nextPageIdx;
  nextTick(() => { measureMountedPages(); updatePlayback(); setupLoadMoreObserver(); });
}

function setupPageObserver() {
  pageObserver?.disconnect();
  pageObserver = new IntersectionObserver(
    (entries) => {
      let bestIdx: number | null = null;
      let bestRatio = -1;
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const idx = Number((entry.target as HTMLElement).dataset.pageIdx);
        if (Number.isInteger(idx) && entry.intersectionRatio >= bestRatio) {
          bestRatio = entry.intersectionRatio;
          bestIdx = idx;
        }
      }
      if (bestIdx !== null && bestIdx !== activePage.value) {
        measureMountedPages();
        activePage.value = bestIdx;
        nextTick(updatePlayback);
      }
    },
    { rootMargin: "200px 0px" },
  );
  for (const el of pageEls.values()) pageObserver.observe(el);
}

watch(
  () => stageRef.value,
  (s) => {
    wordScope.value = s >= 1 ? "all" : "core";
    wordPosFilter.value = "all";
    wordSubFilter.value = "all";
    grammarChapterFilter.value = "all";
  },
  { immediate: true },
);

watch(
  () => [uiState.route, stageRef.value, uiState.query],
  () => {
    resetWordPaging();
    nextTick(() => { updatePlayback(); setupPageObserver(); setupLoadMoreObserver(); });
  },
);

watch(
  () => [hasMore.value, wordScope.value, wordPosFilter.value, wordSubFilter.value, grammarChapterFilter.value],
  () => { nextTick(setupLoadMoreObserver); },
);

onMounted(() => {
  nextTick(() => {
    updatePlayback();
    setupPageObserver();
    setupLoadMoreObserver();
    updateTabSlider();
  });
});

watch(
  () => [uiState.route, stageRef.value],
  () => {
    nextTick(updateTabSlider);
  },
);

onBeforeUnmount(() => {
  pageObserver?.disconnect();
  pageObserver = null;
  loadMoreObserver?.disconnect();
  loadMoreObserver = null;
  pageEls.clear();
});
</script>

<template>
  <div class="library-bar">
    <div class="tabbar" ref="tabbarRef">
      <a
        v-for="[url, label] in tabs"
        :key="url"
        class="tab"
        :class="{ active: uiState.route === url }"
        :href="'#' + url"
      >
        {{ label }}
      </a>
    </div>
    <div v-if="showCatalogSearch" class="catalog-search-row" data-no-lookup>
      <div class="catalog-search">
        <AppIcon name="search" />
        <input
          ref="searchInputRef"
          type="search"
          :value="searchText"
          :placeholder="searchPlaceholder"
          :aria-label="searchPlaceholder"
          autocomplete="off"
          spellcheck="false"
          @input="onSearchInput"
          @keydown.esc.stop.prevent="clearSearch"
        />
        <span v-if="uiState.query" class="catalog-search-count" aria-live="polite">
          {{ crossStagesLoading ? "载入中…" : `${searchHitCount} 项` }}
        </span>
        <button v-if="searchText" type="button" aria-label="清除搜索" @click="clearSearch">
          <AppIcon name="close" />
        </button>
      </div>
      <button
        type="button"
        class="catalog-scope-pill"
        :class="{ active: searchAllStages }"
        :aria-pressed="searchAllStages"
        :title="searchAllStages ? '当前：跨 N5–N2 全级别搜索' : '切换为跨 N5–N2 全级别搜索'"
        @click="toggleSearchAllStages()"
      >全级别</button>
    </div>
  </div>

  <!-- Kana view -->
  <div v-if="uiState.route === 'kana'" class="panel">
    <div class="library-bar">
      <div class="filters">
        <button
          v-for="(label, idx) in ['平假名', '片假名']"
          :key="label"
          type="button"
          :data-do="'kt:' + idx"
          class="tab"
          :class="{ active: uiState.kType === idx }"
          @click="uiState.kType = idx"
        >
          {{ label }}
        </button>
      </div>
      <div class="kana-bar-actions">
        <span class="kana-mastery-badge" :title="'已听读 ' + kanaMasteredCount + ' / ' + KANA_TOTAL + ' 个假名'">{{ kanaMasteredCount }} / {{ KANA_TOTAL }}</span>
        <a class="btn" href="#kana-lab">易混诊所 &amp; 互认</a>
        <a class="btn primary" :href="'#quiz/kana/' + uiState.kGroup + '-' + uiState.kType">认读测验</a>
      </div>
    </div>
    <div class="filters">
      <button
        v-for="([name], idx) in kanaGroups"
        :key="name"
        type="button"
        :data-do="'kg:' + idx"
        class="tab"
        :class="{ active: uiState.kGroup === idx }"
        @click="uiState.kGroup = idx"
      >
        {{ name }}
      </button>
    </div>
    <details class="phonetics">
      <summary>没学过五十音？先花 1 分钟看懂日语的三种字</summary>
      <p v-for="(line, idx) in kanaBeginnerGuide" :key="idx" v-html="line"></p>
    </details>
    <div class="kanagrid" :class="{ compound: uiState.kGroup === 2 }">
      <button
        v-for="k in kanaCells"
        :key="k.id"
        type="button"
        :style="k.style"
        class="kanacell"
        :class="{ heard: k.heard }"
        :data-do="'kana:' + k.id"
        lang="ja"
        @click="onKanaClick(k.id)"
      >
        <span style="display: contents" v-html="k.labelHtml"></span>
        <small>{{ k.r }}</small>
      </button>
    </div>
    <details class="phonetics">
      <summary>长音和促音</summary>
      <p v-html="longSoundHintHtml"></p>
      <div class="actions">
        <span class="kana-ex-chip">
          <span class="kana-ex-word" v-html="wordLabel('おばさん', 'おばさん', 'おばさん')"></span>
          <button type="button" class="kana-ex-aud" data-do="audio:w125" aria-label="朗读 おばさん"><AppIcon name="speaker" /></button>
        </span>
        <span class="kana-ex-chip">
          <span class="kana-ex-word" v-html="wordLabel('おばあさん', 'おばあさん', 'おばあさん')"></span>
          <button type="button" class="kana-ex-aud" data-do="audio:w124" aria-label="朗读 おばあさん"><AppIcon name="speaker" /></button>
        </span>
        <span class="kana-ex-chip">
          <span class="kana-ex-word" v-html="wordLabel('コーヒー', 'コーヒー', 'コーヒー')"></span>
          <button type="button" class="kana-ex-aud" data-do="audio:w233" aria-label="朗读 コーヒー"><AppIcon name="speaker" /></button>
        </span>
      </div>
      <p v-html="sokuonHintHtml"></p>
      <div class="actions">
        <span class="kana-ex-chip">
          <span class="kana-ex-word" v-html="wordLabel('きって', 'きって', 'きって')"></span>
          <button type="button" class="kana-ex-aud" data-do="audio:w185" aria-label="朗读 きって"><AppIcon name="speaker" /></button>
        </span>
      </div>
    </details>
    <div class="source-links" v-html="kanaExternalHtml"></div>
  </div>

  <!-- Topics list view -->
  <div v-else-if="uiState.route === 'topics'" id="results">
    <TopicsList :stage="stageRef" />
  </div>

  <!-- Lessons / Words / Grammar catalog view -->
  <div v-else id="results">
    <div v-if="uiState.route === 'lessons'" class="lessonmap">
      <template v-if="lessonUnits.length">
        <section
          v-for="u in lessonUnits"
          :key="u.stageName + '-' + u.n"
          class="panel unitgroup"
        >
          <h3>
            <small>{{ u.stageName }} · {{ u.num }}</small>
            <span class="unit-title">{{ u.name }}</span>
            <a v-if="u.hasReview" class="section-link unit-review" :href="u.reviewHref">单元复习</a>
          </h3>
          <a
            v-for="th in u.themes"
            :key="th.href"
            class="unit-topic"
            :href="th.href"
          >
            <span>
              <AppIcon :name="th.done ? 'check' : 'book'" />
              <span class="topic-entry-text">
                专题 {{ th.num }}：{{ th.title }}
              </span>
            </span>
            <span class="push"></span>
            <small v-if="th.done">已学 · 回看</small>
            <AppIcon name="chev" />
          </a>
          <button
            v-for="item in u.lessons"
            :key="item.i"
            type="button"
            class="route-item"
            :class="{ current: item.current }"
            :data-do="'course-index:' + item.i"
            aria-haspopup="dialog"
            @click="uiState.indexDialog = { mode: 'course', lesson: item.i }"
          >
            <span class="route-num">
              <AppIcon v-if="item.done" name="check" />
              <template v-else>{{ item.num }}</template>
            </span>
            <span>
              <strong>{{ item.title }}</strong>
              <small>
                {{ item.passedCount }}/{{ item.sectionCount }} 节 ·
                {{ item.wordCount }} 词 · {{ item.grammarCount }} 项语法
              </small>
            </span>
            <span class="push"></span>
            <span class="tiny">{{
              item.done ? "复习" : item.current ? "当前" : ""
            }}</span>
            <AppIcon name="chev" />
          </button>
        </section>
      </template>
      <div v-else class="empty catalog-empty-search">
        <span>没有找到匹配的内容</span>
        <button
          v-if="uiState.query && !searchAllStages"
          type="button"
          class="btn"
          @click="toggleSearchAllStages(true)"
        >在 N5–N2 全级别搜索</button>
      </div>
    </div>

    <template v-else-if="uiState.route === 'words'">
      <WordPosBar
        v-if="showWordPos"
        :pos-tabs="wordPosTabs"
        :sub-tabs="wordSubTabs"
        :pos-filter="wordPosFilter"
        :sub-filter="wordSubFilter"
        :scope="wordScope"
        :core-count="coreWordIds.length"
        :all-count="allStageWordIds.length"
        :learned-count="stageLearnedCount"
        :level-label="activeWordLevel"
        :core-label="stageRef >= 1 ? '课内对白' : '课内核心'"
        :flash-all-href="'#flash/all-' + activeWordLevel.toLowerCase()"
        :show-verb-train="stageRef === 0"
        @update:pos="setWordPos"
        @update:sub="setWordSub"
        @update:scope="setWordScope"
      />
      <WordCatalogList
        v-if="wordPages.length"
        :pages="wordPages"
        :page-placeholder-style="pagePlaceholderStyle"
        :set-page-el="setPageEl"
      />
      <div v-else class="empty catalog-empty-search">
        <span>没有找到匹配的内容</span>
        <button
          v-if="uiState.query && !searchAllStages"
          type="button"
          class="btn"
          @click="toggleSearchAllStages(true)"
        >在 N5–N2 全级别搜索</button>
      </div>
      <div v-if="hasMore" ref="loadMoreRef" class="actions center above load-more-sentinel">
        <button type="button" class="btn load-more-btn" data-do="more" @click="loadMore">正在加载更多…</button>
      </div>
    </template>

    <template v-else-if="uiState.route === 'grammar'">
      <GrammarChapterList
        v-if="showN5GrammarChapters && !uiState.query && grammarChapterSections.length"
        :tabs="grammarChapterTabs"
        :active-filter="grammarChapterFilter"
        :sections="grammarChapterSections"
        @update:filter="setGrammarChapter"
      />
      <div v-else-if="grammarPages.length" class="catalog" data-pages>
        <div
          v-for="pg in grammarPages"
          :key="'g-' + pg.idx"
          :ref="(el) => setPageEl(pg.idx, el)"
          :data-page-idx="pg.idx"
          :style="pagePlaceholderStyle(pg.idx)"
          class="catalog-page"
        >
          <a
            v-for="g in pg.items"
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
      <div v-else class="empty catalog-empty-search">
        <span>没有找到匹配的内容</span>
        <button
          v-if="uiState.query && !searchAllStages"
          type="button"
          class="btn"
          @click="toggleSearchAllStages(true)"
        >在 N5–N2 全级别搜索</button>
      </div>
      <div v-if="hasMore" ref="loadMoreRef" class="actions center above load-more-sentinel">
        <button type="button" class="btn load-more-btn" data-do="more" @click="loadMore">正在加载更多…</button>
      </div>
    </template>
  </div>
</template>

<style scoped lang="scss" src="./catalogView.scss"></style>
