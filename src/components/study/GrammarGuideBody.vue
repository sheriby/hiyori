<script setup lang="ts">
import { computed, nextTick, reactive, ref, useId, watch } from "vue";
import AppIcon from "../AppIcon.vue";
import { esc, mixedText, passageText, plain, wordLabel } from "../../utils/text.js";
import { GRAMMAR, isPreviewStage, offsets } from "../../stores/courseStore.js";
import {
  activity,
  cycleReaderFontScale,
  db,
  progressVersion,
  READER_FONT_LABELS,
  readerSettings,
  save,
  schedule,
} from "../../stores/useAppStore.ts";
import { audioState, stopSound } from "../../stores/useAudioStore.ts";
import {
  getGrammarChapter,
  getGrammarEntry,
} from "../../domain/grammarGuide/index.ts";
import { extractGrammarHighlights } from "../../domain/grammarHighlight.ts";
import type { TextSpan } from "../../domain/grammarGuide/types.ts";

const props = withDefaults(
  defineProps<{
    grammarId: number;
    stage?: number;
    embedded?: boolean;
    sourceLine?: [string, string] | null;
    sourceClip?: string;
    sourcePhrase?: string;
    sourceHighlights?: TextSpan[];
    packTheme?: { href: string; label: string } | null;
    neighbors?: { prev: number | null; next: number | null };
    hideAudio?: boolean;
  }>(),
  {
    stage: 0,
    embedded: false,
    sourceLine: null,
    sourceClip: "",
    sourcePhrase: "",
    sourceHighlights: () => [],
    packTheme: null,
    neighbors: () => ({ prev: null, next: null }),
    hideAudio: false,
  },
);

const emit = defineEmits<{
  (e: "navigate-point", id: number): void;
  (e: "tab-change", tab: TabKey): void;
}>();

const VERB_FORMS = [
  ["買う", "買います", "買わない", "買って", "買った"],
  ["書く", "書きます", "書かない", "書いて", "書いた"],
  ["泳ぐ", "泳ぎます", "泳がない", "泳いで", "泳いだ"],
  ["話す", "話します", "話さない", "話して", "話した"],
  ["待つ", "待ちます", "待たない", "待って", "待った"],
  ["死ぬ", "死にます", "死なない", "死んで", "死んだ"],
  ["遊ぶ", "遊びます", "遊ばない", "遊んで", "遊んだ"],
  ["読む", "読みます", "読まない", "読んで", "読んだ"],
  ["帰る", "帰ります", "帰らない", "帰って", "帰った"],
  ["行く", "行きます", "行かない", "行って", "行った"],
  ["食べる", "食べます", "食べない", "食べて", "食べた"],
  ["見る", "見ます", "見ない", "見て", "見た"],
  ["する", "します", "しない", "して", "した"],
  ["来る", "来ます", "来ない", "来て", "来た"],
];

type TabKey = "explain" | "examples" | "check";

const TAB_KEYS: readonly TabKey[] = ["explain", "examples", "check"];
const gpUid = `gp-${useId()}`;

const rootRef = ref<HTMLElement | null>(null);
const feedbackRef = ref<HTMLElement | null>(null);
const nextBtnRef = ref<HTMLElement | null>(null);
const tabBtnRefs = ref<Record<TabKey, HTMLButtonElement | null>>({
  explain: null,
  examples: null,
  check: null,
});
const activeTab = ref<TabKey>("explain");

function tabId(key: TabKey): string {
  return `${gpUid}-tab-${key}`;
}

function panelId(key: TabKey): string {
  return `${gpUid}-panel-${key}`;
}

function setTabRef(key: TabKey, el: unknown) {
  tabBtnRefs.value[key] = el instanceof HTMLButtonElement ? el : null;
}

function onTabKeydown(e: KeyboardEvent, idx: number) {
  let next = -1;
  if (e.key === "ArrowRight") next = (idx + 1) % TAB_KEYS.length;
  else if (e.key === "ArrowLeft") next = (idx - 1 + TAB_KEYS.length) % TAB_KEYS.length;
  else if (e.key === "Home") next = 0;
  else if (e.key === "End") next = TAB_KEYS.length - 1;
  if (next < 0) return;
  e.preventDefault();
  e.stopPropagation();
  const nextKey = TAB_KEYS[next];
  switchTab(nextKey);
  nextTick(() => {
    tabBtnRefs.value[nextKey]?.focus({ preventScroll: true });
  });
}
const checkIdx = ref(0);
const quizDone = ref(false);
const checkAnswers = reactive<Record<number, number>>({});

const localGrammarId = computed(() =>
  props.stage === 0 ? props.grammarId : props.grammarId - (offsets[props.stage]?.g || 0),
);
const showAudio = computed(() => !props.hideAudio && !isPreviewStage(props.stage));
const entry = computed(() => getGrammarEntry(localGrammarId.value, props.stage));
const chapter = computed(() => getGrammarChapter(localGrammarId.value, props.stage));
const readerFontScale = computed(() => readerSettings.fontScale || 1);
const readerFontLabel = computed(() => READER_FONT_LABELS[readerFontScale.value] || "标准");
const row = computed(() => GRAMMAR[props.grammarId] || null);

const isStarred = computed(() => {
  void progressVersion.value;
  return Boolean(db?.stars?.includes("g" + props.grammarId));
});

const sourceTerms = computed(() => {
  if (!props.sourceLine) return [];
  if (props.sourceHighlights.length) return props.sourceHighlights;
  if (props.sourcePhrase) return [props.sourcePhrase];
  return extractGrammarHighlights(localGrammarId.value, plain(props.sourceLine[0]), props.stage);
});

function demoTerms(jp: string) {
  return extractGrammarHighlights(localGrammarId.value, plain(jp), props.stage);
}

function contrastLineTerms(idx: number, jp: string) {
  const override = entry.value?.contrast?.pairHighlights?.[idx];
  if (override !== undefined) {
    if (override === null) return [];
    const list = Array.isArray(override) ? override : [override];
    const t = plain(jp);
    const spans: Array<{ at: number; len: number }> = [];
    for (const pat of list) {
      if (!pat) continue;
      const at = t.indexOf(pat);
      if (at >= 0) spans.push({ at, len: pat.length });
    }
    return spans;
  }
  return demoTerms(jp);
}

function isClipPlaying(clipId: string): boolean {
  return (
    !audioState.activePreview &&
    Boolean(clipId) &&
    (audioState.activeClip === clipId || audioState.activeAudio === clipId)
  );
}

const isDemoPlaying = computed(() => isClipPlaying("g" + props.grammarId));
const isSourcePlaying = computed(() => isClipPlaying(props.sourceClip));

watch(
  () => [props.grammarId, props.stage],
  () => {
    stopSound();
    activeTab.value = "explain";
    emit("tab-change", "explain");
    checkIdx.value = 0;
    quizDone.value = false;
    for (const k of Object.keys(checkAnswers)) delete checkAnswers[Number(k)];
  },
);

const totalChecks = computed(() => entry.value?.checks.length || 0);
const answeredCount = computed(() => Object.keys(checkAnswers).length);
const correctCount = computed(() => {
  const list = entry.value?.checks || [];
  let c = 0;
  for (let i = 0; i < list.length; i++) {
    if (checkAnswers[i] === list[i].ans) c++;
  }
  return c;
});

const activeCheck = computed(() => entry.value?.checks?.[checkIdx.value] || null);
const activeAnswer = computed(() => checkAnswers[checkIdx.value]);
const isActiveCorrect = computed(
  () => activeCheck.value != null && activeAnswer.value === activeCheck.value.ans,
);

const exampleTotalCount = computed(() => {
  const base = entry.value?.examples.length || 0;
  return base + (row.value ? 1 : 0) + (props.sourceLine ? 1 : 0);
});

const progressPct = computed(() => {
  if (!totalChecks.value) return 0;
  if (quizDone.value) return 100;
  return Math.round(((checkIdx.value + (activeAnswer.value !== undefined ? 1 : 0)) / totalChecks.value) * 100);
});

function switchTab(tab: TabKey) {
  if (activeTab.value === tab) return;
  stopSound();
  activeTab.value = tab;
  emit("tab-change", tab);
  const el = rootRef.value;
  if (!el) return;
  if (props.embedded) {
    const scroller = el.closest(".sheet-body, .rule-main");
    if (scroller && scroller.scrollTop > 20) {
      scroller.scrollTo({ top: 0, behavior: "smooth" });
    }
  } else {
    const rect = el.getBoundingClientRect();
    if (rect.top < 0) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }
}

function findScrollContainer(el: HTMLElement): HTMLElement | null {
  let cur: HTMLElement | null = el.parentElement;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    const style = window.getComputedStyle(cur);
    if (/(auto|scroll|overlay)/.test(style.overflowY) && cur.scrollHeight > cur.clientHeight + 2) {
      return cur;
    }
    cur = cur.parentElement;
  }
  return null;
}

function ensureVisibleAboveNav(target: HTMLElement | null) {
  if (!target) return;
  const scroller = findScrollContainer(target);
  const nav = document.querySelector<HTMLElement>("#nav");
  const navRect = nav ? nav.getBoundingClientRect() : null;
  const hasBottomNav =
    navRect != null &&
    navRect.height > 0 &&
    navRect.width > 0 &&
    navRect.top > window.innerHeight * 0.4 &&
    navRect.top < window.innerHeight;
  let safeBottom = hasBottomNav ? navRect.top - 12 : window.innerHeight - 16;
  if (scroller) {
    safeBottom = Math.min(safeBottom, scroller.getBoundingClientRect().bottom - 12);
  }
  const rect = target.getBoundingClientRect();
  const behavior: ScrollBehavior =
    typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth";
  if (rect.bottom > safeBottom) {
    const delta = Math.ceil(rect.bottom - safeBottom);
    if (scroller) {
      scroller.scrollBy({ top: delta, behavior });
    } else {
      window.scrollBy({ top: delta, behavior });
    }
    return;
  }
  target.scrollIntoView({ behavior, block: "nearest" });
}

function pickCheck(ci: number, oi: number) {
  if (checkAnswers[ci] !== undefined || !entry.value) return;
  checkAnswers[ci] = oi;
  if (Object.keys(checkAnswers).length === entry.value.checks.length && db) {
    if (!db.points.includes(props.grammarId)) {
      db.points.push(props.grammarId);
    }
    const allCorrect = entry.value.checks.every(
      (item, idx) => checkAnswers[idx] === item.ans,
    );
    schedule(db.grammarReview, props.grammarId, allCorrect);
    save();
    activity();
  }
  nextTick(() => {
    ensureVisibleAboveNav(nextBtnRef.value || feedbackRef.value);
  });
}

function nextCheck() {
  if (checkIdx.value < totalChecks.value - 1) {
    checkIdx.value++;
  } else {
    quizDone.value = true;
  }
}

function resetChecks() {
  for (const k of Object.keys(checkAnswers)) delete checkAnswers[Number(k)];
  checkIdx.value = 0;
  quizDone.value = false;
}

function neighborLabel(id: number | null): string {
  if (id == null) return "";
  return GRAMMAR[id]?.[0] || "";
}

const ROLE_RE =
  /(名词|动词|形容词|词干|谓语|句子|时间|时刻|地点|场所|数量|疑问词|助词|对象|范围|工具|材料|语言|技能|活动|普通体|礼貌体|肯定|否定|次数|方向|移动|动作|他动词|自动词|存在词|好恶|能力|无生命|植物|交通|人|物|某|去|段|形|等|词尾|前缀|后缀|副词|数词|量词|从句|原因|结果|目的|状态|条件|主语|宾语)/;

type ConnToken = { text: string; isGrammar: boolean };
type ConnRow =
  | { kind: "formula"; prefix: string; tokens: ConnToken[]; note: string }
  | { kind: "note"; raw: string };

function formatConnText(text: string): string {
  return String(text || "")
    .split(/(\{[^|{}]+\|[^{}]+\})/g)
    .map((seg, i) => (i % 2 ? passageText(seg) : mixedText(seg)))
    .join("");
}

function parseConnectionLine(raw: string): ConnRow {
  const clean = String(raw || "").trim();
  if (!/[＋+]/.test(clean) || clean.includes("→")) {
    return { kind: "note", raw: clean };
  }
  let prefix = "";
  let body = clean;
  const colonIdx = clean.indexOf("：");
  if (colonIdx > 0 && colonIdx <= 12 && !/[＋+]/.test(clean.slice(0, colonIdx))) {
    prefix = clean.slice(0, colonIdx).trim();
    body = clean.slice(colonIdx + 1).trim();
  }
  let note = "";
  const noteMatch = body.match(/^(.*?)（([^（）]+)）$/);
  if (noteMatch && /[＋+]/.test(noteMatch[1])) {
    body = noteMatch[1].trim();
    note = noteMatch[2].trim();
  }
  const parts = body
    .split(/\s*[＋+]\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length < 2) {
    return { kind: "note", raw: clean };
  }
  const tokens: ConnToken[] = parts.map((text) => ({
    text,
    isGrammar: /[ぁ-ヿ]/u.test(text) && !ROLE_RE.test(text),
  }));
  return { kind: "formula", prefix, tokens, note };
}

const connectionRows = computed<ConnRow[]>(() =>
  (entry.value?.connection || []).map(parseConnectionLine),
);
</script>

<template>
  <div
    v-if="entry && row"
    ref="rootRef"
    class="gp-body"
    :class="{ 'is-embedded': embedded, 'is-scaled': readerFontScale !== 1 }"
    :style="{ '--reader-font-scale': String(readerFontScale) }"
  >
    <!-- Borderless Typographic Hero -->
    <div class="gp-header">
      <div class="gp-title-row">
        <component
          :is="embedded ? 'h2' : 'h1'"
          class="gp-title"
          lang="ja"
          v-html="mixedText(row[0])"
        />
        <button
          v-if="embedded"
          type="button"
          class="round gp-star-btn"
          :class="{ on: isStarred }"
          :data-do="'star:g' + grammarId"
          :aria-label="isStarred ? '取消收藏' : '收藏'"
          :aria-pressed="isStarred"
        >
          <AppIcon name="bookmark" />
        </button>
      </div>
      <div class="gp-meta-row" data-no-lookup>
        <span class="gp-meaning-pill">{{ entry.meaning }}</span>
        <span v-if="!embedded && chapter" class="gp-chapter-sub">
          第 {{ chapter.num }} 章 · {{ chapter.title }}
        </span>
        <button
          type="button"
          class="gp-font-btn"
          data-reader-font
          :aria-label="`阅读字号 ${readerFontLabel}`"
          @click="cycleReaderFontScale"
        >字号 · {{ readerFontLabel }}</button>
      </div>
      <a
        v-if="embedded && packTheme"
        class="gp-theme-link"
        :href="packTheme.href"
        data-no-lookup
      >
        <span>{{ packTheme.label }}</span>
        <AppIcon name="chev" />
      </a>
    </div>

    <!-- iOS Segmented Control -->
    <div class="gp-seg" role="tablist" aria-label="文法内容切换" data-no-lookup>
      <button
        :id="tabId('explain')"
        :ref="(el) => setTabRef('explain', el)"
        type="button"
        role="tab"
        :aria-selected="activeTab === 'explain'"
        :aria-controls="panelId('explain')"
        :tabindex="activeTab === 'explain' ? 0 : -1"
        :class="{ active: activeTab === 'explain' }"
        @click="switchTab('explain')"
        @keydown="onTabKeydown($event, 0)"
      >
        要点
      </button>
      <button
        :id="tabId('examples')"
        :ref="(el) => setTabRef('examples', el)"
        type="button"
        role="tab"
        :aria-selected="activeTab === 'examples'"
        :aria-controls="panelId('examples')"
        :tabindex="activeTab === 'examples' ? 0 : -1"
        :class="{ active: activeTab === 'examples' }"
        @click="switchTab('examples')"
        @keydown="onTabKeydown($event, 1)"
      >
        例句 · {{ exampleTotalCount }}
      </button>
      <button
        :id="tabId('check')"
        :ref="(el) => setTabRef('check', el)"
        type="button"
        role="tab"
        :aria-selected="activeTab === 'check'"
        :aria-controls="panelId('check')"
        :tabindex="activeTab === 'check' ? 0 : -1"
        :class="{ active: activeTab === 'check' }"
        @click="switchTab('check')"
        @keydown="onTabKeydown($event, 2)"
      >
        测验 {{ quizDone ? "✓" : "· " + totalChecks }}
      </button>
    </div>

    <!-- TAB 1: 要点 -->
    <div
      v-if="activeTab === 'explain'"
      :id="panelId('explain')"
      class="gp-pane"
      role="tabpanel"
      :aria-labelledby="tabId('explain')"
    >
      <!-- Connection Formula Block -->
      <div class="gp-conn-card">
        <div class="gp-eyebrow" data-no-lookup>接续</div>
        <div class="gp-conn-lines">
          <div v-for="(item, idx) in connectionRows" :key="idx" class="gp-conn-row">
            <template v-if="item.kind === 'formula'">
              <span
                v-if="item.prefix"
                class="gp-conn-prefix"
                v-html="formatConnText(item.prefix)"
              ></span>
              <div class="gp-conn-eq">
                <span
                  v-for="(tok, tidx) in item.tokens"
                  :key="tidx"
                  class="gp-conn-tok"
                  :class="{ 'is-grammar': tok.isGrammar }"
                  lang="ja"
                  v-html="formatConnText(tok.text)"
                ></span>
              </div>
              <div
                v-if="item.note"
                class="gp-conn-note"
                v-html="formatConnText(item.note)"
              ></div>
            </template>
            <div v-else class="gp-conn-plain" v-html="formatConnText(item.raw)"></div>
          </div>
        </div>
      </div>

      <!-- Featured Demo Sentence (keeps .jp class for tests/lookup-ui.cjs) -->
      <div v-if="sourceLine" class="gp-demo">
        <div class="gp-demo-copy">
          <div class="gp-demo-label" data-no-lookup>课文原句</div>
          <div
            class="jp gp-jp"
            lang="ja"
            v-html="passageText(sourceLine[0], sourceTerms)"
          ></div>
          <p class="gp-zh" v-html="esc(sourceLine[1])"></p>
        </div>
        <button
          v-if="showAudio && sourceClip"
          type="button"
          class="gp-audio-btn"
          :class="{ playing: isSourcePlaying }"
          :data-do="'audio:' + sourceClip"
          data-vue-managed="1"
          aria-label="播放课文原句"
          :aria-pressed="isSourcePlaying"
        >
          <AppIcon name="speaker" />
        </button>
      </div>
      <div v-else class="gp-demo">
        <div class="gp-demo-copy">
          <div class="jp gp-jp" lang="ja" v-html="passageText(row[3], demoTerms(row[3]))"></div>
          <p class="gp-zh" v-html="esc(row[2])"></p>
        </div>
        <button
          v-if="showAudio"
          type="button"
          class="gp-audio-btn"
          :class="{ playing: isDemoPlaying }"
          :data-do="'audio:g' + grammarId"
          data-vue-managed="1"
          aria-label="播放示范例句"
          :aria-pressed="isDemoPlaying"
        >
          <AppIcon name="speaker" />
        </button>
      </div>

      <!-- Core Points -->
      <div class="gp-section" data-no-lookup>
        <div class="gp-eyebrow">核心要点</div>
        <div class="gp-tip-list">
          <div v-for="(tip, idx) in entry.nuance" :key="idx" class="gp-tip-item">
            <span class="gp-tip-num">{{ String(idx + 1).padStart(2, "0") }}</span>
            <p class="gp-tip-text" v-html="mixedText(tip)"></p>
          </div>
        </div>
      </div>

      <!-- Contrast Card -->
      <div v-if="entry.contrast" class="gp-contrast">
        <div class="gp-eyebrow" data-no-lookup>易混辨析 · <span v-html="mixedText(entry.contrast.title)"></span></div>
        <div class="gp-pair">
          <div
            v-for="(line, idx) in entry.contrast.pair"
            :key="idx"
            class="gp-pair-line"
          >
            <span class="gp-pair-mark" data-no-lookup>{{ idx === 0 ? "A" : "B" }}</span>
            <div class="jp gp-jp-sm gp-pair-jp" lang="ja" v-html="passageText(line, contrastLineTerms(idx, line))"></div>
            <button
              v-if="showAudio"
              type="button"
              class="gp-audio-btn is-sm"
              :class="{ playing: isClipPlaying('g' + grammarId + '-' + (4 + idx)) }"
              :data-do="'audio:g' + grammarId + '-' + (4 + idx)"
              data-vue-managed="1"
              :aria-label="'播放辨析例句 ' + (idx === 0 ? 'A' : 'B')"
              :aria-pressed="isClipPlaying('g' + grammarId + '-' + (4 + idx))"
            >
              <AppIcon name="speaker" />
            </button>
          </div>
        </div>
        <p class="gp-contrast-explain" data-no-lookup v-html="mixedText(entry.contrast.explain)"></p>
      </div>

      <!-- Forms Quick Lookup -->
      <div v-if="entry.forms?.length" class="gp-section" data-no-lookup>
        <div class="gp-eyebrow">形态速查</div>
        <div class="gp-forms-list">
          <div v-for="(f, idx) in entry.forms" :key="idx" class="gp-form-row">
            <span class="gp-form-label" v-html="mixedText(f.label)"></span>
            <span class="gp-form-val" lang="ja" v-html="mixedText(f.form)"></span>
            <span v-if="f.note" class="gp-form-note" v-html="mixedText(f.note)"></span>
          </div>
        </div>
      </div>

      <!-- Verb Conjugation Table -->
      <details v-if="stage === 0 && grammarId >= 30 && grammarId <= 56" class="gp-details" data-no-lookup>
        <summary>动词变形速查表（一 / 二 / 三类）</summary>
        <p
          class="gp-details-hint"
          v-html="mixedText('一类动词按词尾音便变化；二类动词去掉「る」再接词尾；三类「する・来る」需单独记。')"
        ></p>
        <div class="table-scroll">
          <table>
            <thead>
              <tr>
                <th>辞书形</th>
                <th v-html="mixedText('ます形')"></th>
                <th v-html="mixedText('ない形')"></th>
                <th v-html="mixedText('て形')"></th>
                <th v-html="mixedText('た形')"></th>
              </tr>
            </thead>
            <tbody>
              <template v-for="(vrow, ri) in VERB_FORMS" :key="ri">
                <tr v-if="ri === 0 || ri === 10 || ri === 12">
                  <th colspan="5">
                    {{ ri === 0 ? "一类 · 五段" : ri === 10 ? "二类 · 一段" : "三类 · 不规则" }}
                  </th>
                </tr>
                <tr>
                  <td v-for="(w, wi) in vrow" :key="wi" lang="ja" v-html="wordLabel(w, vrow[0])"></td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
        <p
          class="gp-details-hint"
          v-html="mixedText('「行く」て形为「行って」；来る读 くる，来ます读 きます，来ない读 こない。')"
        ></p>
      </details>

      <div v-if="!embedded" class="gp-step-cta" data-no-lookup>
        <button type="button" class="btn primary gp-cta-btn" @click="switchTab('examples')">
          看 {{ exampleTotalCount }} 句例句<AppIcon name="arrow" />
        </button>
      </div>
    </div>

    <!-- TAB 2: 例句 -->
    <div
      v-else-if="activeTab === 'examples'"
      :id="panelId('examples')"
      class="gp-pane"
      role="tabpanel"
      :aria-labelledby="tabId('examples')"
    >
      <div class="gp-ex-list">
        <div v-if="sourceLine" class="gp-ex-item">
          <div class="gp-ex-row">
            <div class="gp-ex-copy">
              <div class="gp-ex-top">
                <span class="gp-ex-tag is-accent" data-no-lookup>课文</span>
                <div
                  class="jp gp-jp"
                  lang="ja"
                  v-html="passageText(sourceLine[0], sourceTerms)"
                ></div>
              </div>
              <p class="gp-zh" v-html="esc(sourceLine[1])"></p>
            </div>
            <button
              v-if="showAudio && sourceClip"
              type="button"
              class="gp-audio-btn"
              :class="{ playing: isSourcePlaying }"
              :data-do="'audio:' + sourceClip"
              data-vue-managed="1"
              aria-label="播放课文原句"
              :aria-pressed="isSourcePlaying"
            >
              <AppIcon name="speaker" />
            </button>
          </div>
        </div>

        <div class="gp-ex-item">
          <div class="gp-ex-row">
            <div class="gp-ex-copy">
              <div class="gp-ex-top">
                <span class="gp-ex-tag is-accent" data-no-lookup>示范</span>
                <div class="jp gp-jp" lang="ja" v-html="passageText(row[3], demoTerms(row[3]))"></div>
              </div>
              <p class="gp-zh" v-html="esc(row[2])"></p>
            </div>
            <button
              v-if="showAudio"
              type="button"
              class="gp-audio-btn"
              :class="{ playing: isDemoPlaying }"
              :data-do="'audio:g' + grammarId"
              data-vue-managed="1"
              aria-label="播放示范例句"
              :aria-pressed="isDemoPlaying"
            >
              <AppIcon name="speaker" />
            </button>
          </div>
        </div>

        <div v-for="(ex, idx) in entry.examples" :key="idx" class="gp-ex-item">
          <div class="gp-ex-row">
            <div class="gp-ex-copy">
              <div class="gp-ex-top">
                <span v-if="ex.note" class="gp-ex-tag" data-no-lookup>{{ ex.note }}</span>
                <div class="jp gp-jp" lang="ja" v-html="passageText(ex.jp, demoTerms(ex.jp))"></div>
              </div>
              <p class="gp-zh" v-html="esc(ex.zh)"></p>
            </div>
            <button
              v-if="showAudio"
              type="button"
              class="gp-audio-btn"
              :class="{ playing: isClipPlaying('g' + grammarId + '-' + idx) }"
              :data-do="'audio:g' + grammarId + '-' + idx"
              data-vue-managed="1"
              aria-label="播放例句"
              :aria-pressed="isClipPlaying('g' + grammarId + '-' + idx)"
            >
              <AppIcon name="speaker" />
            </button>
          </div>
        </div>
      </div>

      <div v-if="!embedded" class="gp-step-cta" data-no-lookup>
        <button type="button" class="btn primary gp-cta-btn" @click="switchTab('check')">
          开始本条测验（{{ totalChecks }} 题）<AppIcon name="arrow" />
        </button>
      </div>
    </div>

    <!-- TAB 3: 测验 (Stepped 1-Question-at-a-Time) -->
    <div
      v-else
      :id="panelId('check')"
      class="gp-pane gp-check-pane"
      role="tabpanel"
      :aria-labelledby="tabId('check')"
      data-no-lookup
    >
      <div class="gp-progress-head">
        <span class="gp-progress-label">
          {{
            quizDone
              ? `已完成 · 答对 ${correctCount} / ${totalChecks}`
              : `${String(checkIdx + 1).padStart(2, "0")} / ${String(totalChecks).padStart(2, "0")}`
          }}
        </span>
        <button
          v-if="answeredCount > 0"
          type="button"
          class="gp-reset-btn"
          @click="resetChecks"
        >
          重练
        </button>
      </div>
      <div class="gp-progress-track" aria-hidden="true">
        <div class="gp-progress-fill" :style="{ width: progressPct + '%' }"></div>
      </div>

      <div v-if="!quizDone && activeCheck" class="gp-q-stage">
        <div class="gp-q-zh-box">{{ activeCheck.zh }}</div>
        <div class="jp gp-q-stem" lang="ja" v-html="passageText(activeCheck.stem)"></div>

        <div class="gp-q-opts">
          <button
            v-for="(opt, oi) in activeCheck.opts"
            :key="oi"
            type="button"
            class="gp-opt"
            :class="{
              correct: activeAnswer !== undefined && oi === activeCheck.ans,
              wrong: activeAnswer === oi && oi !== activeCheck.ans,
              'is-dimmed':
                activeAnswer !== undefined &&
                oi !== activeCheck.ans &&
                oi !== activeAnswer,
            }"
            :data-do="'answer:' + oi"
            :disabled="activeAnswer !== undefined"
            @click.stop="pickCheck(checkIdx, oi)"
          >
            <b>{{ String.fromCharCode(65 + oi) }}</b>
            <span lang="ja" v-html="mixedText(opt)"></span>
            <span v-if="activeAnswer !== undefined && oi === activeCheck.ans" class="gp-opt-mark">✓</span>
            <span v-else-if="activeAnswer === oi && oi !== activeCheck.ans" class="gp-opt-mark">✕</span>
          </button>
        </div>

        <div
          v-if="activeAnswer !== undefined"
          ref="feedbackRef"
          class="gp-q-feedback"
          :class="isActiveCorrect ? 'is-correct' : 'is-wrong'"
        >
          <strong v-if="isActiveCorrect">回答正确</strong>
          <strong v-else>正确答案：<span lang="ja" v-html="mixedText(activeCheck.opts[activeCheck.ans])"></span></strong>
          <p v-html="mixedText(activeCheck.why)"></p>
        </div>

        <button
          v-if="activeAnswer !== undefined"
          ref="nextBtnRef"
          type="button"
          class="btn primary gp-cta-btn gp-next-q"
          data-do="next"
          @click.stop="nextCheck"
        >
          {{ checkIdx < totalChecks - 1 ? "下一题" : "查看结果" }}<AppIcon name="arrow" />
        </button>
      </div>

      <div v-else-if="quizDone" class="gp-done">
        <div class="gp-score-hero" :class="correctCount === totalChecks ? 'is-perfect' : ''">
          <div class="gp-score-num">{{ correctCount }} / {{ totalChecks }}</div>
          <p class="gp-score-sub">已计入语法复习计划</p>
        </div>

        <div class="gp-recap-list">
          <div
            v-for="(item, ci) in entry.checks"
            :key="ci"
            class="gp-recap-row"
          >
            <span
              class="gp-recap-badge"
              :class="checkAnswers[ci] === item.ans ? 'is-correct' : 'is-wrong'"
            >
              {{ checkAnswers[ci] === item.ans ? "✓" : "✕" }}
            </span>
            <div class="gp-recap-copy">
              <div class="gp-recap-zh">{{ item.zh }}</div>
              <div class="gp-recap-ans" lang="ja">答案：<span v-html="mixedText(item.opts[item.ans])"></span></div>
            </div>
          </div>
        </div>

        <div class="gp-done-actions">
          <a
            v-if="!embedded && neighbors.next != null"
            class="btn primary gp-cta-btn"
            :href="'#point/' + neighbors.next"
            @click.prevent="emit('navigate-point', neighbors.next)"
          >
            下一条：<span v-html="mixedText(neighborLabel(neighbors.next))"></span><AppIcon name="arrow" />
          </a>
          <button type="button" class="btn gp-cta-btn" @click="resetChecks">
            再练一次
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss" src="./grammarGuideBody.scss"></style>
