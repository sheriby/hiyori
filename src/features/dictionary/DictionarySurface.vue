<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import AppIcon from "../../components/AppIcon.vue";
import PitchAccent from "../../components/PitchAccent.vue";
import { Review } from "../../domain/review.ts";
import { convertRomaji } from "../../domain/romaji.ts";
import { aud, esc, mixedText, passageText, wordLabel } from "../../utils/text.ts";
import { db, platformMobileRef, progressVersion, save, toast, uiState } from "../../stores/useAppStore.ts";
import { isPreviewClip } from "../../stores/useAudioStore.ts";
import { syncViewEffects } from "../../router/routeCoordinator.ts";
import {
  clearLookupContext,
  lookupContextRef,
} from "./dictionaryController.ts";
import {
  audioClipKey,
  cardKey,
  courseExamples,
  courseId,
  courseLocation,
  entryLevel,
  isCompactLexicon,
  resolveEntryPitch,
  SAMPLES,
} from "./dictionaryApi.ts";
import { buildDictionaryConjugations } from "./dictionaryConjugation.ts";
import {
  addEntryToReview,
  CONTEXT_WARN_THRESHOLD,
  deleteEntryContext,
  entryContextKey,
  extraQueue,
  getContextCapacity,
  getEntryContext,
  keepEntry,
  lexiconState,
  MAX_CONTEXTS,
  sanitizeContext,
  saveEntryContext,
} from "./dictionaryData.ts";

const props = withDefaults(
  defineProps<{
    mode?: string;
    surface: Record<string, any>;
    context?: Record<string, any> | null;
  }>(),
  {
    mode: "page",
    context: null,
  },
);
const emit = defineEmits<{ (e: "close"): void; (e: "expand"): void }>();

const bindInput = (el: unknown) => {
  props.surface.inputRef.value = el as HTMLInputElement | null;
};
const bindGrid = (el: unknown) => {
  props.surface.gridRef.value = el as HTMLElement | null;
};
const bindDetail = (el: unknown) => {
  props.surface.detailRef.value = el as HTMLElement | null;
};
const listRef = ref<HTMLElement | null>(null);

const compact = computed(() => {
  void platformMobileRef.value;
  return isCompactLexicon();
});
const entry = computed(() => props.surface.entry.value);
const history = computed(() => {
  void progressVersion.value;
  return db ? lexiconState(db).history : [];
});

const courseWordId = computed(() => (entry.value ? courseId(entry.value) : -1));
const entryCardKey = computed(() => (entry.value ? cardKey(entry.value, courseWordId.value) : ""));
const entryAudioClip = computed(() => (entry.value ? audioClipKey(entry.value, courseWordId.value) : ""));
const entryLevelLabel = computed(() => (entry.value ? entryLevel(entry.value, courseWordId.value) : ""));
const entryPitch = computed(() => (entry.value ? resolveEntryPitch(entry.value, courseWordId.value) : null));
const conjugationTable = computed(() => buildDictionaryConjugations(entry.value));
const romajiPreview = computed(() => {
  const raw = String(props.surface.inputValue.value || "").trim();
  if (raw.length < 2 || !/^[a-zāūēīō'’-]+(?:\s+[a-zāūēīō'’-]+)*$/i.test(raw)) return "";
  const normalized = raw
    .toLowerCase()
    .replaceAll("’", "'")
    .replaceAll("ō", "ou")
    .replaceAll("ū", "uu")
    .replaceAll("ā", "aa")
    .replaceAll("ī", "ii")
    .replaceAll("ē", "ee")
    .replace(/\s+/g, "");
  const kana = convertRomaji(normalized, false, false);
  return /[ぁ-ヿ]/.test(kana) && kana !== normalized ? kana : "";
});
const courseLoc = computed(() => courseLocation(courseWordId.value));
const exampleList = computed(() => (entry.value ? courseExamples(entry.value, courseWordId.value) : []));
const searchStatusText = computed(() => {
  if (props.surface.searchError.value) return props.surface.searchError.value;
  const q = props.surface.searchedQuery.value;
  if (!q) return "";
  if (props.surface.notFound.value) return `未找到与「${q}」匹配的词条`;
  const count = props.surface.results.value.length;
  return count ? `找到 ${count} 条关于「${q}」的词条` : "";
});
const pageCountLabel = computed(() => {
  const q = props.surface.searchedQuery.value;
  const count = props.surface.results.value.length;
  return q && count ? `找到 ${count} 条` : "日中词典";
});
const listAriaLabel = computed(() =>
  props.surface.searchedQuery.value
    ? `搜索结果列表（共 ${props.surface.results.value.length} 条）`
    : "最近查过列表",
);

watch(
  () => props.surface.selectedId.value,
  (id) => {
    if (id == null || compact.value) return;
    nextTick(() => {
      const box = listRef.value;
      if (!box) return;
      const targetId = String(id);
      const activeRow = Array.from(box.querySelectorAll<HTMLElement>(".lex-row[data-id]")).find(
        (el) => el.dataset.id === targetId,
      );
      activeRow?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    });
  },
);
const entryCtxKey = computed(() => (entry.value ? entryContextKey(entry.value, courseWordId.value) : ""));
const liveContext = computed(() => {
  const shared = lookupContextRef.value;
  const searched = props.surface.searchedQuery.value;
  if (shared?.context && (!shared.query || !searched || shared.query === searched)) {
    return shared.context;
  }
  if (props.context && shared === null && !searched) return sanitizeContext(props.context);
  return null;
});
const savedContext = computed(() => {
  void progressVersion.value;
  return db && entryCtxKey.value ? getEntryContext(db, entryCtxKey.value) : null;
});
const shownContext = computed(() => liveContext.value || savedContext.value);
const canSaveContextUpdate = computed(() => {
  if (!liveContext.value || !entry.value) return false;
  if (!reviewProgress.value && !isStarred.value) return false;
  return savedContext.value?.jp !== liveContext.value.jp;
});

const isStarred = computed(() => {
  void progressVersion.value;
  return Boolean(db && entryCardKey.value && db.stars.includes(entryCardKey.value));
});
const reviewProgress = computed(() => {
  void progressVersion.value;
  if (!db || !entryCardKey.value) return null;
  const external = entryCardKey.value.startsWith("x");
  return (external ? extraQueue(db) : db.review)[Number(entryCardKey.value.slice(1))] || null;
});
const reviewDueNow = computed(() => Boolean(reviewProgress.value && reviewProgress.value.due <= Date.now()));
const reviewClockText = computed(() => (reviewProgress.value ? Review.clock(reviewProgress.value) : ""));
const courseClocks = computed(() => {
  void progressVersion.value;
  const w = courseWordId.value;
  if (!db || !(w >= 0)) return null;
  return {
    review: Review.clock(db.review[w]),
    hear: Review.clock(db.skills.hear[w]),
    recall: Review.clock(db.skills.recall[w]),
  };
});

const hintHtml = computed(() => {
  const x = entry.value;
  const hint = x && props.surface.results.value.find((t: any) => t.id === x.id)?.hint;
  if (!hint) return "";
  return `${mixedText(props.surface.searchedQuery.value)} → ${wordLabel(x.word, x.word, x.kana, x.id)}<br>${mixedText(hint)}`;
});

const contrastHtml = computed(() => {
  const text = props.surface.contrast.value;
  return text ? `<h3>「${mixedText(props.surface.searchedQuery.value)}」怎么说</h3>${mixedText(text)}` : "";
});

const examplesHtml = computed(() => {
  const list = exampleList.value;
  if (!list.length) return "";
  const row = ({ jp, zh, clip, url, name }: { jp: string; zh: string; clip: string; url: string; name: string }) =>
    `<div class="lex-example"><a href="#${url}">${mixedText(name)} ↗</a><div lang="ja">${passageText(jp)}${aud(clip)}</div><small>${mixedText(zh)}</small></div>`;
  const more = list.length > 2 ? `<details><summary>更多例句</summary>${list.slice(2).map(row).join("")}</details>` : "";
  return `<h3>课文例句 · ${list.length}</h3>${list.slice(0, 2).map(row).join("")}${more}`;
});

const notesHtml = computed(() => {
  const x = entry.value;
  const note = x?.notes?.[0];
  if (!note) return "";
  const items = (x.notes[1] || [])
    .map(([w, t, n]: [string, string, string]) => `<details><summary>${wordLabel(w)}　${mixedText(t || "")}</summary>${mixedText(n)}</details>`)
    .join("");
  return `<h3>近义辨析</h3>${mixedText(note)}${items}`;
});

const variantsHtml = computed(() => {
  const x = entry.value;
  if (!x?.variants || x.variants.length <= 2) return "";
  return "<h3>写法与读音</h3>" + x.variants.map((t: string) => wordLabel(t, x.word, x.kana, x.id)).join("　");
});

function parseKunReading(raw: unknown) {
  const cleaned = String(raw || "")
    .trim()
    .replace(/^-+|-+$/g, "");
  if (!cleaned) return null;
  const dot = cleaned.indexOf(".");
  if (dot > 0) {
    return {
      stem: cleaned.slice(0, dot),
      okuri: cleaned.slice(dot + 1).replace(/\./g, ""),
    };
  }
  return { stem: cleaned.replace(/\./g, ""), okuri: "" };
}

const kanjiCards = computed(() => {
  const list = entry.value?.kanji;
  if (!Array.isArray(list) || !list.length) return [];
  return list
    .map(([literal, on, kun, strokes]: [unknown, unknown, unknown, unknown]) => {
      const ch = String(literal || "").trim();
      if (!ch) return null;
      const onList = Array.isArray(on)
        ? on
            .map((t) => String(t || "").trim().replace(/^-+|-+$/g, ""))
            .filter(Boolean)
            .slice(0, 5)
        : [];
      const kunList = Array.isArray(kun)
        ? kun
            .map(parseKunReading)
            .filter((x): x is NonNullable<typeof x> => x !== null)
            .slice(0, 5)
        : [];
      const count = Number(strokes);
      return {
        literal: ch,
        strokes: Number.isFinite(count) && count > 0 ? Math.floor(count) : 0,
        on: onList,
        kun: kunList,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
});

const safeCount = (n: unknown) => Math.max(0, Math.floor(Number(n) || 0));
const historyMetaHtml = (x: any) =>
  `${wordLabel(x.kana, x.word, x.kana, x.id)} · ${esc(String(safeCount(x.count)))} 次`;
const senseHtml = (zh: string, pos?: string) => (pos ? `<small>${mixedText(pos)}</small>` : "") + mixedText(zh);

function onInput(e: Event) {
  clearLookupContext();
  const ie = e as InputEvent;
  props.surface.onInput((e.target as HTMLInputElement).value, ie.isComposing);
}
function onKeydown(e: KeyboardEvent) {
  const composing = e.isComposing || e.keyCode === 229;
  if (e.key === "Escape" && props.mode === "dialog" && !composing) {
    e.preventDefault();
    emit("close");
    return;
  }
  if (!compact.value && !composing && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
    e.preventDefault();
    props.surface.moveSelection?.(e.key === "ArrowDown" ? 1 : -1);
    return;
  }
  if (e.key === "Enter" && !composing) {
    clearLookupContext();
    props.surface.onEnter(false);
  }
}
function onListKeydown(e: KeyboardEvent) {
  if (compact.value || e.isComposing || e.keyCode === 229) return;
  const list = props.surface.results.value;
  if (!list.length) return;
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    props.surface.moveSelection?.(e.key === "ArrowDown" ? 1 : -1);
  } else if (e.key === "Home") {
    e.preventDefault();
    props.surface.selectEntry(list[0].id);
  } else if (e.key === "End") {
    e.preventDefault();
    props.surface.selectEntry(list[list.length - 1].id);
  }
}
function onPickRecent(word: string, id: number) {
  clearLookupContext();
  props.surface.openQuery(word, id);
}
function onPickSample(term: string) {
  clearLookupContext();
  props.surface.openQuery(term);
}
function lookupKanjiCompounds(literal: string) {
  if (!literal) return;
  clearLookupContext();
  props.surface.openQuery(literal);
}
function notifyContextSaveResult(ok: boolean, successPrefix: string) {
  const cap = getContextCapacity(db);
  if (ok) {
    if (cap.count >= CONTEXT_WARN_THRESHOLD) {
      toast(`${successPrefix}（采句 ${cap.count} / ${cap.limit}）`);
    } else {
      toast(successPrefix);
    }
    return;
  }
  if (cap.full) {
    toast(`语境原句已达上限（${MAX_CONTEXTS} 条），请先清理旧采句后再保存`);
  }
}

function onBeforeStar() {
  if (!entry.value) return;
  if (entryCardKey.value.startsWith("x")) keepEntry(db, entry.value);
  if (!isStarred.value && liveContext.value && entryCtxKey.value) {
    const ok = saveEntryContext(db, save, entryCtxKey.value, liveContext.value);
    notifyContextSaveResult(ok, "已连同原句收藏");
  }
}
function onAddReview() {
  if (!entry.value) return;
  const res = addEntryToReview(
    db,
    save,
    entry.value,
    courseWordId.value,
    liveContext.value,
  );
  if (res?.savedContext) {
    notifyContextSaveResult(true, "已连同原句加入复习");
  } else if (res?.contextFull) {
    toast(`已加入复习，但语境原句已达 ${MAX_CONTEXTS} 条上限，旧句未覆盖`);
  }
}
function onSaveContextOnly() {
  if (!entry.value || !liveContext.value || !entryCtxKey.value) return;
  if (entryCardKey.value.startsWith("x")) keepEntry(db, entry.value);
  const ok = saveEntryContext(db, save, entryCtxKey.value, liveContext.value);
  notifyContextSaveResult(ok, "已更新原句语境");
}
function onRemoveSavedContext() {
  if (!entryCtxKey.value) return;
  if (deleteEntryContext(db, save, entryCtxKey.value)) {
    toast("已移除已存原句");
  }
}
function onSurfaceClick(e: MouseEvent) {
  const target = e.target as Element | null;
  const jump = target?.closest?.<HTMLAnchorElement>("a[href]");
  if (!jump || e.metaKey || e.ctrlKey || jump.dataset.lex === "expand") return;
  if (jump.hasAttribute("data-lex-group") && db) {
    const i = Number(jump.hash.split("/").at(-1));
    const group = (db.groups[i] ??= { passed: [], sessions: {} });
    group.active = Number(jump.dataset.lexGroup);
    save();
    if (props.mode === "dialog") emit("close");
    if (location.hash === jump.hash) syncViewEffects();
    return;
  }
  if (props.mode === "dialog" && jump.hash === location.hash) emit("close");
}
</script>

<template>
  <section class="lex" :data-view="compact ? surface.mobileView.value : undefined" @click="onSurfaceClick">
    <div class="lex-top">
      <button v-if="compact" type="button" class="lex-back-btn" data-lex="results" aria-label="返回搜索结果" @click="surface.backToResults()">
        <AppIcon name="chev" />
      </button>
      <label>
        <AppIcon name="search" />
        <input :ref="bindInput" type="search" maxlength="64" autocomplete="off" spellcheck="false" aria-label="日中查词" placeholder="日语、中文、罗马音" :value="surface.inputValue.value" @input="onInput" @keydown="onKeydown" />
      </label>
      <template v-if="mode === 'dialog'">
        <a href="#dictionary" data-lex="expand" @click.prevent="emit('expand')">词典</a>
        <button type="button" class="lex-close" data-lex="close" aria-label="关闭" @click="emit('close')">
          <AppIcon name="close" />
        </button>
      </template>
      <small v-else aria-live="polite">{{ pageCountLabel }}</small>
    </div>

    <div v-if="romajiPreview" class="lex-romaji-hint" aria-live="polite">
      罗马音 → <span lang="ja">{{ romajiPreview }}</span>
    </div>

    <div class="lex-sr-only" role="status" aria-live="polite" aria-atomic="true">
      {{ searchStatusText }}
    </div>

    <div class="lex-grid" :ref="bindGrid">
      <div ref="listRef" class="lex-list" role="region" :aria-label="listAriaLabel" @keydown="onListKeydown">
        <template v-if="!surface.searchedQuery.value">
          <div class="lex-label">
            <span>最近查过{{ history.length ? ` · ${history.length}` : "" }}</span>
            <button
              v-if="history.length"
              type="button"
              data-lex="clear"
              aria-label="清空最近查过记录"
              @click="surface.clearRecentHistory()"
            >清空</button>
          </div>
          <template v-if="history.length">
            <button
              v-for="x in history"
              :key="x.id"
              type="button"
              class="lex-row"
              :aria-label="`${x.word}（${x.kana}），查过 ${safeCount(x.count)} 次`"
              :data-lookup="x.word"
              :data-entry="x.id"
              @click.stop="onPickRecent(x.word, x.id)"
            >
              <strong v-html="wordLabel(x.word, x.word, x.kana, x.id)"></strong>
              <small v-html="historyMetaHtml(x)"></small>
            </button>
          </template>
          <p v-else class="lex-muted" role="status">查过的词会自动记在这里，方便随时回看。</p>
        </template>
        <template v-else-if="compact && surface.searchError.value">{{ surface.searchError.value }}</template>
        <template v-else-if="surface.results.value.length">
          <button
            v-for="x in surface.results.value"
            :key="x.id"
            type="button"
            class="lex-row"
            :class="{ selected: surface.selectedId.value === x.id }"
            :aria-current="surface.selectedId.value === x.id ? 'true' : undefined"
            data-lex="entry"
            :data-id="x.id"
            @click="surface.selectEntry(x.id)"
          >
            <strong lang="ja" v-html="wordLabel(x.word, x.word, x.kana, x.id)"></strong>
            <small v-if="x.kana && x.kana !== x.word">
              <span v-html="wordLabel(x.kana, x.word, x.kana, x.id)"></span>
              <PitchAccent :word="x.word" :reading="x.kana" compact />
            </small>
            <small v-else>
              <PitchAccent :word="x.word" :reading="x.kana" badge-only />
            </small>
            <span v-html="mixedText(x.zh)"></span>
          </button>
        </template>
      </div>

      <article class="lex-detail" :ref="bindDetail">
        <template v-if="!surface.searchedQuery.value">
          <div class="lex-empty-panel">
            <div class="lex-empty-group">
              <div class="lex-label">口语速查</div>
              <div class="lex-picks">
                <button
                  v-for="t in SAMPLES"
                  :key="t"
                  type="button"
                  :data-lookup="t"
                  v-html="passageText(t)"
                  @click.stop="onPickSample(t)"
                ></button>
              </div>
            </div>
            <div class="lex-empty-group">
              <div class="lex-label">变形反查示例</div>
              <div class="lex-picks">
                <button
                  v-for="t in ['食べられない', '行かなかった', '暑くて', '静かじゃありません']"
                  :key="t"
                  type="button"
                  :data-lookup="t"
                  @click.stop="onPickSample(t)"
                >{{ t }}</button>
              </div>
            </div>
            <div class="lex-empty-hint" data-no-lookup>
              <span>支持汉字、假名、罗马音、中文释义及动词/形容词活用原形反查</span>
              <span>快捷唤起 <kbd>⌘K</kbd> / <kbd>Ctrl K</kbd> · 上下切换 <kbd>↑</kbd><kbd>↓</kbd></span>
            </div>
          </div>
        </template>
        <template v-else-if="!compact && surface.searchError.value">{{ surface.searchError.value }}</template>
        <p v-else-if="surface.notFound.value" class="lex-muted">未找到词条，试试原形或假名。</p>
        <template v-else-if="surface.detailError.value">{{ surface.detailError.value }}</template>
        <template v-else-if="entry">
          <div class="lex-title">
            <h2 v-if="entry.kana === entry.word && entryPitch" lang="ja">
              <PitchAccent :word="entryPitch.word" :reading="entryPitch.reading" headword />
            </h2>
            <h2 v-else lang="ja" v-html="wordLabel(entry.word, entry.word, entry.kana, entry.id)"></h2>
            <button
              v-if="entryAudioClip"
              type="button"
              class="linkbtn"
              :data-do="'audio:' + entryAudioClip"
              aria-label="播放发音"
            >
              <AppIcon name="speaker" />
            </button>
            <span v-if="entryLevelLabel">{{ entryLevelLabel }}</span>
            <div class="lex-controls">
              <button
                type="button"
                class="linkbtn"
                :class="{ on: isStarred }"
                :data-do="'star:' + entryCardKey"
                :aria-label="isStarred ? '取消收藏' : '收藏'"
                :aria-pressed="isStarred"
                @click="onBeforeStar"
              >
                <AppIcon name="bookmark" />
              </button>
              <template v-if="reviewProgress">
                <a v-if="reviewDueNow" href="#flash/due">去复习</a>
                <small v-else>复习 · {{ reviewClockText }}</small>
              </template>
              <button v-else type="button" data-lex="review" @click="onAddReview">＋ 加入复习</button>
            </div>
          </div>

          <div v-if="entry.kana && entry.kana !== entry.word" class="lex-reading">
            <PitchAccent v-if="entryPitch" :word="entryPitch.word" :reading="entryPitch.reading" />
            <span v-else v-html="wordLabel(entry.kana, entry.word, entry.kana, entry.id)"></span>
          </div>

          <div v-if="shownContext" class="mining-quote">
            <div class="mining-quote-head" data-no-lookup>
              <span class="mining-quote-label">{{ liveContext ? "语境原句" : "已存原句" }}</span>
              <small v-if="shownContext.source" class="mining-quote-src">{{ shownContext.source }}</small>
              <button
                v-if="canSaveContextUpdate"
                type="button"
                class="mining-quote-save"
                @click.stop="onSaveContextOnly"
              >更新原句</button>
              <button
                v-else-if="savedContext && !liveContext"
                type="button"
                class="mining-quote-del"
                aria-label="移除已存原句"
                @click.stop="onRemoveSavedContext"
              >移除</button>
              <button
                v-if="shownContext.clip && !isPreviewClip(shownContext.clip)"
                type="button"
                class="linkbtn mining-quote-audio"
                :data-do="'audio:' + shownContext.clip"
                aria-label="朗读原句"
              >
                <AppIcon name="speaker" />
              </button>
            </div>
            <div class="mining-quote-jp" lang="ja" v-html="passageText(shownContext.jp)"></div>
            <small v-if="shownContext.zh" class="mining-quote-zh">{{ shownContext.zh }}</small>
          </div>

          <p v-if="hintHtml" class="lex-note" v-html="hintHtml"></p>

          <div v-if="courseLoc && courseClocks" class="lex-course">
            <a :href="'#' + courseLoc.url" :data-lex-group="courseLoc.groupIndex">{{ courseLoc.label }} ↗</a>　<span v-html="mixedText(courseLoc.meaning)"></span>
            <small>认词 {{ courseClocks.review }}　听写 {{ courseClocks.hear }}　回忆 {{ courseClocks.recall }}</small>
          </div>

          <p v-if="entry.tip" class="lex-note" v-html="mixedText(entry.tip)"></p>

          <ol>
            <li v-for="([zh, pos], index) in entry.senses" :key="index" v-html="senseHtml(zh, pos)"></li>
          </ol>

          <details v-if="conjugationTable" :key="'conj-' + entry.id" class="lex-conj" data-no-lookup>
            <summary class="lex-conj-sum">活用速查 · {{ conjugationTable.kindLabel }}</summary>
            <div class="lex-conj-grid">
              <div v-for="r in conjugationTable.rows" :key="r.key" class="lex-conj-row">
                <span class="lex-conj-form">{{ r.label }}</span>
                <span class="lex-conj-val" lang="ja">{{ r.form }}</span>
              </div>
            </div>
          </details>

          <section v-if="contrastHtml" v-html="contrastHtml"></section>
          <section v-if="examplesHtml" v-html="examplesHtml"></section>
          <section v-if="notesHtml" v-html="notesHtml"></section>
          <section v-if="variantsHtml" v-html="variantsHtml"></section>
          <section v-if="kanjiCards.length" class="lex-kanji-section" data-no-lookup>
            <h3>汉字</h3>
            <div class="lex-kanji-list">
              <div v-for="k in kanjiCards" :key="k.literal" class="lex-kanji-card">
                <div class="lex-kanji-glyph-box">
                  <span class="lex-kanji-glyph" lang="ja">{{ k.literal }}</span>
                  <span v-if="k.strokes > 0" class="lex-kanji-strokes">{{ k.strokes }} 画</span>
                </div>
                <div class="lex-kanji-readings">
                  <div v-if="k.on.length" class="lex-kanji-row">
                    <span class="lex-kanji-tag">音</span>
                    <span
                      v-for="(r, ri) in k.on"
                      :key="'on-' + ri"
                      class="lex-kanji-chip"
                      lang="ja"
                    >{{ r }}</span>
                  </div>
                  <div v-if="k.kun.length" class="lex-kanji-row">
                    <span class="lex-kanji-tag">训</span>
                    <span
                      v-for="(r, ri) in k.kun"
                      :key="'kun-' + ri"
                      class="lex-kanji-chip"
                      lang="ja"
                    >{{ r.stem }}<span v-if="r.okuri" class="lex-kanji-okuri">{{ r.okuri }}</span></span>
                  </div>
                </div>
                <button
                  type="button"
                  class="lex-kanji-search"
                  :aria-label="`查找包含「${k.literal}」的词条`"
                  @click.stop="lookupKanjiCompounds(k.literal)"
                >
                  含此字词 →
                </button>
              </div>
            </div>
          </section>
          <a class="lex-credit" href="#sources">Tomoshi · JMdict · CC BY-SA 4.0 ↗</a>
        </template>
      </article>
    </div>
  </section>
</template>

<style scoped lang="scss">
.lex-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.mining-quote {
  margin: 10px 0 12px;
  padding: 8px 12px;
  border-left: 2.5px solid var(--accent);
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  background: var(--surface-subtle);
  display: grid;
  gap: 4px;
}

.mining-quote-head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.mining-quote-label {
  font-size: 11px;
  font-weight: 660;
  color: var(--accent-text);
  white-space: nowrap;
}

.mining-quote-src {
  font-size: 11px;
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}

.mining-quote-save,
.mining-quote-del {
  position: relative;
  margin-left: auto;
  padding: 2px 8px;
  border-radius: var(--radius-full);
  background: var(--accent-soft);
  color: var(--accent-text);
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;

  &::after {
    content: "";
    position: absolute;
    inset: -9px -4px;
  }
}

.mining-quote-del {
  background: var(--surface-raised);
  color: var(--text-muted);
}

.mining-quote-audio {
  margin-left: auto;
  flex: none;
}

.mining-quote-save + .mining-quote-audio,
.mining-quote-del + .mining-quote-audio {
  margin-left: 0;
}

.mining-quote-jp {
  font-size: 14px;
  line-height: 1.85;
  color: var(--text-primary);
  overflow-wrap: anywhere;
}

.mining-quote-zh {
  font-size: 13px;
  line-height: 1.5;
  color: var(--text-secondary);
}
</style>
