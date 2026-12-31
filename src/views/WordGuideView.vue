<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import AppIcon from "../components/AppIcon.vue";
import { goBackOr } from "../router/navHistory";
import ConjugationStrip from "../components/ConjugationStrip.vue";
import { isPreviewStage, offsets, WORDS } from "../stores/courseStore.ts";
import { db, progressVersion, stageRef, uiState } from "../stores/useAppStore.ts";
import { wordLabel } from "../utils/text.ts";
import {
  classifyWord,
  conjugateAdj,
  conjugateVerb,
  getWordGuideData,
  type AdjSubKind,
  type VerbSubKind,
} from "../domain/wordGuide.ts";
import { buildSearchKeys } from "../utils/searchKeys.ts";

const route = useRoute();
const router = useRouter();
const kind = computed(() =>
  (route.params.arg || uiState.arg) === "adjectives" ? "adjectives" : "verbs",
);
const activeStage = computed(() =>
  stageRef.value >= 0 && stageRef.value <= 3 ? stageRef.value : 0,
);
const guideData = computed(() => getWordGuideData(activeStage.value));
const stageAudioAvailable = computed(() => !isPreviewStage(activeStage.value));
const levelLabel = computed(() => guideData.value.levelLabel);
const wordOffset = computed(() => offsets[activeStage.value]?.w || 0);
const dojoHref = computed(() =>
  kind.value === "verbs" ? "#dojo/verbs" : "#dojo/adjectives",
);

function goBack() {
  goBackOr(router, "/topics");
}

const tabs = computed(() =>
  kind.value === "verbs"
    ? [
        ["scenes", "按场景速记"],
        ["rules", "分类与易混"],
        ["pairs", "反义与自他"],
      ]
    : [
        ["pairs", "高频反义词"],
        ["adj-i", "い形容词"],
        ["adj-na", "な形容词"],
      ],
);

const activeTab = ref(tabs.value[0][0]);
const searchInputRef = ref<HTMLInputElement | null>(null);
const searchText = ref("");
const searchQuery = ref("");

watch(kind, () => {
  activeTab.value = tabs.value[0][0];
  searchText.value = "";
  searchQuery.value = "";
});

function onSearchInput(e: Event) {
  const val = (e.target as HTMLInputElement).value;
  searchText.value = val;
  searchQuery.value = val.trim().toLowerCase();
}

function clearSearch() {
  searchText.value = "";
  searchQuery.value = "";
  searchInputRef.value?.focus();
}

const searchKeys = computed(() => buildSearchKeys(searchQuery.value));

interface GuideWordItem {
  id: number;
  jp: string;
  kana: string;
  gloss: string;
  wordHtml: string;
  readingHtml: string;
  badge: string;
  tricky: string;
  forms: Array<{ key: string; value: string }>;
  starred: boolean;
}

function matchesItem(item: GuideWordItem, keys: string[]): boolean {
  if (!keys.length) return true;
  const hay = `${item.jp || ""} ${item.kana || ""} ${item.gloss || ""}`.toLowerCase();
  return keys.some((k) => hay.includes(k));
}

function matchesPairRow(row: { left: GuideWordItem; right: GuideWordItem; note: string }, keys: string[]): boolean {
  if (!keys.length) return true;
  const note = (row.note || "").toLowerCase();
  return (
    matchesItem(row.left, keys) ||
    matchesItem(row.right, keys) ||
    keys.some((k) => note.includes(k))
  );
}

function matchesSuru([jp, kana, zh]: [string, string, string], keys: string[]): boolean {
  if (!keys.length) return true;
  const hay = `${jp || ""} ${kana || ""} ${zh || ""}`.toLowerCase();
  return keys.some((k) => hay.includes(k));
}

function buildWordItem(localId: number): GuideWordItem {
  const id = localId + wordOffset.value;
  const entry = WORDS[id] || ["", "", ""];
  const [jp, kanaStr, gloss] = entry;
  const cls = classifyWord(activeStage.value, localId, entry);
  let forms: Array<{ key: string; value: string }> = [];
  if (cls.pos === "verb" && cls.sub) {
    const f = conjugateVerb(jp, kanaStr, cls.sub as VerbSubKind);
    forms = [
      { key: "ます", value: f.masu },
      { key: "て", value: f.te },
      { key: "ない", value: f.nai },
      { key: "た", value: f.ta },
    ];
  } else if (cls.pos === "adj" && cls.sub) {
    const f = conjugateAdj(jp, kanaStr, cls.sub as AdjSubKind);
    forms = [
      { key: "否定", value: f.neg },
      { key: "过去", value: f.past },
      { key: "修饰", value: f.mod },
    ];
  }
  return {
    id,
    jp,
    kana: kanaStr,
    gloss,
    wordHtml: wordLabel(jp, jp, kanaStr),
    readingHtml: wordLabel(kanaStr, jp, kanaStr),
    badge: cls.badge || "",
    tricky: cls.tricky || "",
    forms,
    starred: Boolean(db?.stars.includes("w" + id)),
  };
}

const verbSceneSections = computed(() => {
  void progressVersion.value;
  const keys = searchKeys.value;
  return guideData.value.verbSceneGroups
    .map((g) => ({
      ...g,
      items: g.ids.map(buildWordItem).filter((item) => matchesItem(item, keys)),
    }))
    .filter((sec) => sec.items.length > 0);
});

const verbTrickyItems = computed(() => {
  void progressVersion.value;
  const keys = searchKeys.value;
  return guideData.value.verbTrickyList
    .map(buildWordItem)
    .filter((item) => matchesItem(item, keys));
});

const activePairSections = computed(() => {
  void progressVersion.value;
  const keys = searchKeys.value;
  const groups =
    kind.value === "verbs"
      ? guideData.value.verbPairGroups
      : guideData.value.adjPairGroups;
  return groups
    .map((g) => ({
      ...g,
      rows: g.pairs
        .map((p) => ({
          left: buildWordItem(p.left),
          right: buildWordItem(p.right),
          note: p.note || "",
        }))
        .filter((row) => matchesPairRow(row, keys)),
    }))
    .filter((sec) => sec.rows.length > 0);
});

const adjIItems = computed(() => {
  void progressVersion.value;
  const keys = searchKeys.value;
  return [...guideData.value.adjIIds]
    .map(buildWordItem)
    .filter((item) => matchesItem(item, keys));
});

const adjNaItems = computed(() => {
  void progressVersion.value;
  const keys = searchKeys.value;
  return [...guideData.value.adjNaIds]
    .map(buildWordItem)
    .filter((item) => matchesItem(item, keys));
});

const adjTrickyItems = computed(() => {
  void progressVersion.value;
  const keys = searchKeys.value;
  return guideData.value.adjTrickyNaList
    .map(buildWordItem)
    .filter((item) => matchesItem(item, keys));
});

const commonSuruNouns = computed(() => {
  const keys = searchKeys.value;
  return guideData.value.commonSuruNouns.filter((row) => matchesSuru(row, keys));
});

const currentMatchCount = computed(() => {
  if (activeTab.value === "pairs") {
    return activePairSections.value.reduce((n, s) => n + s.rows.length, 0);
  }
  if (kind.value === "verbs") {
    if (activeTab.value === "scenes") {
      return verbSceneSections.value.reduce((n, s) => n + s.items.length, 0);
    }
    return verbTrickyItems.value.length + commonSuruNouns.value.length;
  }
  if (activeTab.value === "adj-i") return adjIItems.value.length;
  return new Set([
    ...adjTrickyItems.value.map((w) => w.id),
    ...adjNaItems.value.map((w) => w.id),
  ]).size;
});

const godanTeRules = [
  ["う · つ · る", "→ って / った", "会う→会って、待つ→待って、帰る→帰って"],
  ["ぶ · む · ぬ", "→ んで / んだ", "遊ぶ→遊んで、飲む→飲んで、死ぬ→死んで"],
  ["く（特例: 行く）", "→ いて / いた", "書く→書いて（行く→行って / 行った）"],
  ["ぐ", "→ いで / いだ", "泳ぐ→泳いで、脱ぐ→脱いで"],
  ["す", "→ して / した", "話す→話して、消す→消して"],
];
</script>

<template>
  <div class="guide-view">
    <div class="guide-topbar" data-no-lookup>
      <button type="button" class="guide-back" aria-label="返回上一页" @click="goBack">
        <AppIcon name="chev" class="guide-back-icon" />
        <span>返回</span>
      </button>
      <div class="guide-top-actions">
        <a
          class="guide-switch"
          :href="kind === 'verbs' ? '#guide/adjectives' : '#guide/verbs'"
        >
          {{ kind === "verbs" ? "形容词整理" : "动词整理" }}
        </a>
        <a class="btn primary guide-dojo-cta" :href="dojoHref">
          开始活用特训<AppIcon name="arrow" />
        </a>
      </div>
    </div>

    <div class="guide-header" data-no-lookup>
      <h1>{{ levelLabel }} {{ kind === "verbs" ? "常用动词整理" : "常用形容词整理" }}</h1>
      <p>
        {{
          kind === "verbs"
            ? activeStage === 0
              ? "按日常场景、三类活用与自他/反义对照整理 N5 高频动词，点击喇叭即可听读音。"
              : activeStage === 1
                ? "按变化、意外、移动、交流与敬语五大场景梳理 N4 核心动词，配齐自他/反义/尊谦对照。"
                : activeStage === 2
                  ? "按变化、处理、心理与社交四大场景梳理 N3 核心动词，配齐自他动词对与易混五段。"
                  : "按转变、处置、思考与组合四大场景梳理 N2 核心动词，含 〜ずる 动词与高频自他对照。"
            : activeStage === 0
              ? "汇总 N5 高频反义词配对、い/な形容词活用规则与假い形易错词。"
              : activeStage === 1
                ? "汇总 N4 高频い/な形容词、反义与语体对照及易误判假い形（丁寧）。"
                : activeStage === 2
                  ? "汇总 N3 高频い/な形容词、反义对照及易误判假い形（得意・容易等）。"
                  : "汇总 N2 高频い/な形容词、反义与近义对照及易误判假い形（あいまい・透明等）。"
        }}
      </p>
    </div>

    <div class="wg-search" data-no-lookup>
      <AppIcon name="search" />
      <input
        ref="searchInputRef"
        type="search"
        class="wg-search-input"
        :value="searchText"
        placeholder="搜索动词 / 形容词、假名、罗马音或中文…"
        aria-label="搜索动词或形容词"
        autocomplete="off"
        spellcheck="false"
        @input="onSearchInput"
        @keydown.esc.stop.prevent="clearSearch"
      />
      <span v-if="searchQuery" class="wg-search-count" aria-live="polite">
        {{ currentMatchCount }} 项
      </span>
      <button
        v-if="searchText"
        type="button"
        class="wg-search-clear"
        aria-label="清除搜索"
        @click="clearSearch"
      >
        <AppIcon name="close" />
      </button>
    </div>

    <div class="guide-tabs" role="tablist" data-no-lookup>
      <button
        v-for="[key, label] in tabs"
        :key="key"
        type="button"
        role="tab"
        class="guide-tab"
        :class="{ active: activeTab === key }"
        :aria-selected="activeTab === key"
        @click="activeTab = key"
      >
        {{ label }}
      </button>
    </div>

    <!-- Empty search state -->
    <div v-if="searchQuery && currentMatchCount === 0" class="guide-empty" data-no-lookup>
      <span>当前分栏没有匹配「{{ searchText.trim() }}」的词条</span>
      <button type="button" class="btn" @click="clearSearch">清空筛选</button>
    </div>

    <!-- VERBS: Scene groups -->
    <div v-else-if="kind === 'verbs' && activeTab === 'scenes'" class="guide-body">
      <section
        v-for="sec in verbSceneSections"
        :key="sec.id"
        class="guide-section"
      >
        <div class="guide-sec-head" data-no-lookup>
          <h2>{{ sec.title }}</h2>
          <small>{{ sec.desc }}</small>
        </div>
        <div class="panel guide-list">
          <div v-for="w in sec.items" :key="w.id" class="guide-row">
            <div class="guide-main">
              <div class="guide-word-line">
                <span class="word" lang="ja" v-html="w.wordHtml"></span>
                <span class="guide-badge" data-no-lookup>{{ w.badge }}</span>
                <span v-if="w.tricky" class="guide-badge tricky" data-no-lookup>{{ w.tricky }}</span>
                <span class="reading" v-html="w.readingHtml"></span>
              </div>
              <span class="guide-gloss">{{ w.gloss }}</span>
            </div>
            <div class="guide-row-actions">
              <button
                v-if="stageAudioAvailable"
                type="button"
                class="linkbtn"
                :data-do="'audio:w' + w.id"
                aria-label="播放发音"
              >
                <AppIcon name="speaker" />
              </button>
              <button
                type="button"
                class="linkbtn"
                :class="{ on: w.starred }"
                :data-do="'star:w' + w.id"
                :aria-label="w.starred ? '取消收藏' : '收藏'"
                :aria-pressed="w.starred"
              >
                <AppIcon name="bookmark" />
              </button>
            </div>
            <ConjugationStrip
              v-if="w.forms.length"
              :items="w.forms"
              class="guide-conj"
            />
          </div>
        </div>
      </section>
      <div class="guide-cta" data-no-lookup>
        <a v-if="activeStage === 0" class="btn primary" href="#train/verb">进入动词变形特训 →</a>
        <a v-else class="btn primary" href="#vocab">进入 {{ levelLabel }} 词汇书 →</a>
        <a class="btn" href="#words">回词库按词性浏览</a>
      </div>
    </div>

    <!-- VERBS: Rules & Tricky -->
    <div v-else-if="kind === 'verbs' && activeTab === 'rules'" class="guide-body">
      <section v-if="verbTrickyItems.length" class="guide-section">
        <div class="guide-sec-head" data-no-lookup>
          <h2>{{ activeStage === 1 ? "特殊一类与敬语一类动词" : "特殊一类动词（最易误判为二类）" }}</h2>
          <small>{{ activeStage === 1 ? "滑る・参る按五段变形；いらっしゃる・おっしゃる・くださる・なさる 的 ます 形变为 います" : activeStage === 2 ? "減る・切る等虽以「い段/え段＋る」结尾，但全部按一类（五段）变形" : activeStage === 3 ? "以下高频动词虽似二类，均按一类（五段）规则变形" : "以「い段/え段＋る」结尾，但全部按一类（五段）变形" }}</small>
        </div>
        <div class="panel guide-list">
          <div v-for="w in verbTrickyItems" :key="w.id" class="guide-row">
            <div class="guide-main">
              <div class="guide-word-line">
                <span class="word" lang="ja" v-html="w.wordHtml"></span>
                <span class="guide-badge tricky" data-no-lookup>{{ w.tricky || "特殊一类" }}</span>
                <span class="reading" v-html="w.readingHtml"></span>
              </div>
              <span class="guide-gloss">{{ w.gloss }}</span>
            </div>
            <div class="guide-row-actions">
              <button
                v-if="stageAudioAvailable"
                type="button"
                class="linkbtn"
                :data-do="'audio:w' + w.id"
                aria-label="播放发音"
              >
                <AppIcon name="speaker" />
              </button>
              <button
                type="button"
                class="linkbtn"
                :class="{ on: w.starred }"
                :data-do="'star:w' + w.id"
                :aria-label="w.starred ? '取消收藏' : '收藏'"
                :aria-pressed="w.starred"
              >
                <AppIcon name="bookmark" />
              </button>
            </div>
            <ConjugationStrip
              v-if="w.forms.length"
              :items="w.forms"
              class="guide-conj"
            />
          </div>
        </div>
      </section>

      <section v-if="!searchQuery" class="guide-section">
        <div class="guide-sec-head" data-no-lookup>
          <h2>一类动词 て形 / た形 音便速查</h2>
          <small>二类直接去る加て/た；三类 来る→来て、する→して</small>
        </div>
        <div class="panel guide-rules">
          <div v-for="[end, to, ex] in godanTeRules" :key="end" class="guide-rule-row">
            <div class="guide-rule-top">
              <strong lang="ja">{{ end }}</strong>
              <span class="guide-rule-arrow" lang="ja">{{ to }}</span>
            </div>
            <small lang="ja">{{ ex }}</small>
          </div>
        </div>
      </section>

      <section v-if="commonSuruNouns.length" class="guide-section">
        <div class="guide-sec-head" data-no-lookup>
          <h2>高频三类动词（动作名词＋する）</h2>
          <small>变形全部跟随 する → します / して / しない / した</small>
        </div>
        <div class="panel guide-suru-grid">
          <div v-for="[jp, kana, zh] in commonSuruNouns" :key="jp" class="guide-suru-item">
            <strong lang="ja">{{ jp }}</strong>
            <small lang="ja">{{ kana }}</small>
            <span>{{ zh }}</span>
          </div>
        </div>
      </section>

      <div class="guide-cta" data-no-lookup>
        <a v-if="activeStage === 0" class="btn primary" href="#train/verb">进入动词变形特训 →</a>
        <a v-else class="btn primary" href="#vocab">进入 {{ levelLabel }} 词汇书 →</a>
      </div>
    </div>

    <!-- VERBS / ADJECTIVES: Pairs -->
    <div v-else-if="activeTab === 'pairs'" class="guide-body">
      <section v-for="sec in activePairSections" :key="sec.id" class="guide-section">
        <div class="guide-sec-head" data-no-lookup>
          <h2>{{ sec.title }}</h2>
        </div>
        <div class="panel guide-pairs">
          <div v-for="(row, idx) in sec.rows" :key="idx" class="guide-pair-row">
            <div class="guide-pair-cols">
              <div class="guide-pair-side">
                <div class="guide-pair-text">
                  <span class="word" lang="ja" v-html="row.left.wordHtml"></span>
                  <small class="reading" v-html="row.left.readingHtml"></small>
                  <span class="guide-pair-gloss">{{ row.left.gloss }}</span>
                </div>
                <button
                  v-if="stageAudioAvailable"
                  type="button"
                  class="linkbtn"
                  :data-do="'audio:w' + row.left.id"
                  aria-label="播放发音"
                >
                  <AppIcon name="speaker" />
                </button>
              </div>
              <span class="guide-pair-sep" aria-hidden="true">↔</span>
              <div class="guide-pair-side">
                <div class="guide-pair-text">
                  <span class="word" lang="ja" v-html="row.right.wordHtml"></span>
                  <small class="reading" v-html="row.right.readingHtml"></small>
                  <span class="guide-pair-gloss">{{ row.right.gloss }}</span>
                </div>
                <button
                  v-if="stageAudioAvailable"
                  type="button"
                  class="linkbtn"
                  :data-do="'audio:w' + row.right.id"
                  aria-label="播放发音"
                >
                  <AppIcon name="speaker" />
                </button>
              </div>
            </div>
            <div v-if="row.note" class="guide-pair-note" data-no-lookup>{{ row.note }}</div>
          </div>
        </div>
      </section>
    </div>

    <!-- ADJECTIVES: i-adjectives -->
    <div v-else-if="kind === 'adjectives' && activeTab === 'adj-i'" class="guide-body">
      <section class="guide-section">
        <div class="guide-tip" data-no-lookup>
          <strong>い形容词活用：</strong>去词尾 い ＋ <code>くない</code>（否定）/ <code>かった</code>（过去）。唯一特例：<strong lang="ja">いい → よくない / よかった</strong>。
        </div>
        <div class="panel guide-list">
          <div v-for="w in adjIItems" :key="w.id" class="guide-row">
            <div class="guide-main">
              <div class="guide-word-line">
                <span class="word" lang="ja" v-html="w.wordHtml"></span>
                <span class="guide-badge" data-no-lookup>い形</span>
                <span class="reading" v-html="w.readingHtml"></span>
              </div>
              <span class="guide-gloss">{{ w.gloss }}</span>
            </div>
            <div class="guide-row-actions">
              <button
                v-if="stageAudioAvailable"
                type="button"
                class="linkbtn"
                :data-do="'audio:w' + w.id"
                aria-label="播放发音"
              >
                <AppIcon name="speaker" />
              </button>
              <button
                type="button"
                class="linkbtn"
                :class="{ on: w.starred }"
                :data-do="'star:w' + w.id"
                :aria-label="w.starred ? '取消收藏' : '收藏'"
                :aria-pressed="w.starred"
              >
                <AppIcon name="bookmark" />
              </button>
            </div>
            <ConjugationStrip
              v-if="w.forms.length"
              :items="w.forms"
              class="guide-conj"
            />
          </div>
        </div>
      </section>
    </div>

    <!-- ADJECTIVES: na-adjectives -->
    <div v-else class="guide-body">
      <section v-if="adjTrickyItems.length" class="guide-section">
        <div class="guide-sec-head" data-no-lookup>
          <h2>假い形陷阱（以 い 结尾却是 な形容词）</h2>
          <small>{{ activeStage === 1 ? "修饰名词必须加「な」：丁寧な説明" : activeStage === 2 ? "修饰名词必须加「な」：得意な料理、容易な方法" : activeStage === 3 ? "修饰名词必须加「な」：あいまいな返事、透明なガラス" : "修饰名词必须加「な」：きれいな花、嫌いな食べ物" }}</small>
        </div>
        <div class="panel guide-list">
          <div v-for="w in adjTrickyItems" :key="w.id" class="guide-row">
            <div class="guide-main">
              <div class="guide-word-line">
                <span class="word" lang="ja" v-html="w.wordHtml"></span>
                <span class="guide-badge tricky" data-no-lookup>假い形</span>
                <span class="reading" v-html="w.readingHtml"></span>
              </div>
              <span class="guide-gloss">{{ w.gloss }}</span>
            </div>
            <div class="guide-row-actions">
              <button
                v-if="stageAudioAvailable"
                type="button"
                class="linkbtn"
                :data-do="'audio:w' + w.id"
                aria-label="播放发音"
              >
                <AppIcon name="speaker" />
              </button>
              <button
                type="button"
                class="linkbtn"
                :class="{ on: w.starred }"
                :data-do="'star:w' + w.id"
                :aria-label="w.starred ? '取消收藏' : '收藏'"
                :aria-pressed="w.starred"
              >
                <AppIcon name="bookmark" />
              </button>
            </div>
            <ConjugationStrip
              v-if="w.forms.length"
              :items="w.forms"
              class="guide-conj"
            />
          </div>
        </div>
      </section>

      <section v-if="adjNaItems.length" class="guide-section">
        <div class="guide-sec-head" data-no-lookup>
          <h2>{{ levelLabel }} 全部常用 な形容词（{{ adjNaItems.length }} 词）</h2>
          <small>接名词加「な」，否定用「じゃない / ではありません」，过去用「だった / でした」</small>
        </div>
        <div class="panel guide-list">
          <div v-for="w in adjNaItems" :key="w.id" class="guide-row">
            <div class="guide-main">
              <div class="guide-word-line">
                <span class="word" lang="ja" v-html="w.wordHtml"></span>
                <span class="guide-badge" data-no-lookup>な形</span>
                <span v-if="w.tricky" class="guide-badge tricky" data-no-lookup>{{ w.tricky }}</span>
                <span class="reading" v-html="w.readingHtml"></span>
              </div>
              <span class="guide-gloss">{{ w.gloss }}</span>
            </div>
            <div class="guide-row-actions">
              <button
                v-if="stageAudioAvailable"
                type="button"
                class="linkbtn"
                :data-do="'audio:w' + w.id"
                aria-label="播放发音"
              >
                <AppIcon name="speaker" />
              </button>
              <button
                type="button"
                class="linkbtn"
                :class="{ on: w.starred }"
                :data-do="'star:w' + w.id"
                :aria-label="w.starred ? '取消收藏' : '收藏'"
                :aria-pressed="w.starred"
              >
                <AppIcon name="bookmark" />
              </button>
            </div>
            <ConjugationStrip
              v-if="w.forms.length"
              :items="w.forms"
              class="guide-conj"
            />
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped lang="scss" src="./wordGuideView.scss"></style>
