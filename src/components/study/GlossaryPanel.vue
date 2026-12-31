<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import AppIcon from "../AppIcon.vue";
import { icon } from "../../utils/icons.ts";
import { esc, wordLabel } from "../../utils/text.ts";
import { WORDS } from "../../stores/courseStore.ts";
import { db, progressVersion } from "../../stores/useAppStore.ts";
import { isPreviewClip, stopSound } from "../../stores/useAudioStore.ts";
import { usePageBook } from "../../composables/usePageBook.ts";
import { useDialogFocus } from "../../composables/useDialogFocus.ts";

const props = withDefaults(
  defineProps<{
    bookKey: string;
    items: Array<Record<string, any>>;
    showBookmarks?: boolean;
    listeningCueHtml?: string;
    footerHtml?: string;
    sheetOpen?: boolean;
  }>(),
  {
    showBookmarks: false,
    listeningCueHtml: "",
    footerHtml: "",
    sheetOpen: false,
  },
);

const emit = defineEmits<{
  (e: "close-sheet"): void;
  (e: "locate", line: number): void;
}>();

const sheetRef = ref<HTMLDialogElement | null>(null);
const {
  captureTrigger,
  focusInitial,
  onKeydown: onSheetKeydown,
  restoreFocus,
} = useDialogFocus(sheetRef, {
  initialFocusSelector: ".gloss-dismiss, .gloss-list button",
});
const titleRef = ref<HTMLElement | null>(null);
const listRef = ref<HTMLElement | null>(null);
let swipeStartY: number | null = null;

const iconSpeaker = icon("speaker");
const iconBookmark = icon("bookmark");

const normalizedItems = computed(() => {
  const out: Array<{
    key: string;
    jp: string;
    w: number | null;
    clip: string | null;
    line: number;
    labelHtml: string;
  }> = [];
  for (let i = 0; i < props.items.length; i++) {
    const raw = props.items[i];
    if (!raw) continue;
    let jp = raw.jp;
    let kana = raw.kana ?? "";
    let zh = raw.zh ?? "";
    const w = raw.w ?? null;
    if (jp == null && w != null && WORDS[w]) {
      [jp, kana, zh] = WORDS[w];
    }
    if (!jp) continue;
    const clip =
      raw.clip !== undefined ? raw.clip : w == null ? null : "w" + w;
    const line = typeof raw.line === "number" ? raw.line : -1;
    const labelHtml =
      `<span lang="ja"><b>${wordLabel(jp, jp, kana)}</b>` +
      (kana && jp !== kana
        ? `<small>${wordLabel(kana, jp, kana)}</small>`
        : "") +
      `</span><span>${esc(zh)}</span>`;
    out.push({
      key: w != null ? "w-" + w : "e-" + i + "-" + jp,
      jp,
      w,
      clip,
      line,
      labelHtml,
    });
  }
  return out;
});

usePageBook(listRef, () => [
  props.bookKey,
  props.sheetOpen,
  normalizedItems.value.length,
]);

function isStarred(id: string) {
  void progressVersion.value;
  return !!db?.stars?.includes(id);
}

function closeSheet() {
  stopSound();
  const el = sheetRef.value;
  if (el?.open) {
    el.close();
    restoreFocus();
  } else if (props.sheetOpen) {
    emit("close-sheet");
    restoreFocus();
  }
}

function onSheetBackdrop(e: MouseEvent) {
  if (e.target === sheetRef.value) closeSheet();
}

function onSheetClose() {
  stopSound();
  if (props.sheetOpen) emit("close-sheet");
  restoreFocus();
}

function onTouchStart(e: TouchEvent) {
  swipeStartY =
    titleRef.value?.contains(e.target as Node) && e.touches.length === 1
      ? e.touches[0].clientY
      : null;
}

function onTouchEnd(e: TouchEvent) {
  if (swipeStartY === null) return;
  const endY = e.changedTouches[0]?.clientY ?? swipeStartY;
  const deltaY = endY - swipeStartY;
  swipeStartY = null;
  if (deltaY > 50) closeSheet();
}

function onLocateClick(line: number) {
  if (props.sheetOpen) closeSheet();
  emit("locate", line);
}

// Synchronously open modal sheet as soon as <dialog> attaches
watch(
  sheetRef,
  (el) => {
    if (el && props.sheetOpen && !el.open) {
      el.showModal();
      nextTick(() => focusInitial());
    }
  },
  { flush: "sync" },
);

watch(
  () => props.sheetOpen,
  (open) => {
    const el = sheetRef.value;
    if (open) {
      captureTrigger();
      if (el && !el.open) {
        el.showModal();
        nextTick(() => focusInitial());
      }
    } else if (el?.open) {
      el.close();
      restoreFocus();
    }
  },
  { flush: "sync" },
);

onMounted(() => {
  if (props.sheetOpen && sheetRef.value && !sheetRef.value.open) {
    captureTrigger();
    sheetRef.value.showModal();
    nextTick(() => focusInitial());
  }
});

onBeforeUnmount(() => {
  stopSound();
  if (sheetRef.value?.open) sheetRef.value.close();
});
</script>

<template>
  <aside
    v-if="!sheetOpen"
    class="panel glossary"
    :data-book="bookKey"
    data-vue-managed="1"
  >
    <div ref="titleRef" class="book-title">
      <h3>
        <AppIcon name="book" />
        词句速查 <small>{{ normalizedItems.length }}</small>
      </h3>
      <div class="page-turn">
        <button type="button" data-do="turn:-1" aria-label="上一页">
          <AppIcon name="chev" />
        </button>
        <span aria-live="polite"></span>
        <button type="button" data-do="turn:1" aria-label="下一页">
          <AppIcon name="chev" />
        </button>
      </div>
    </div>
    <div ref="listRef" class="page-body gloss-list">
      <div
        v-for="item in normalizedItems"
        :key="item.key"
        :data-line="item.line"
      >
        <button
          v-if="item.line >= 0"
          type="button"
          title="定位原句"
          :data-do="'locate:' + item.line"
          @click.stop="onLocateClick(item.line)"
          v-html="item.labelHtml"
        ></button>
        <div v-else v-html="item.labelHtml"></div>
        <button
          v-if="item.clip && !isPreviewClip(item.clip)"
          type="button"
          class="linkbtn"
          :data-do="'audio:' + item.clip"
          :aria-label="'朗读' + item.jp"
          v-html="iconSpeaker"
        ></button>
        <button
          v-if="showBookmarks && item.w != null"
          type="button"
          class="linkbtn"
          :class="{ on: isStarred('w' + item.w) }"
          :data-do="'star:w' + item.w"
          :aria-label="isStarred('w' + item.w) ? '取消收藏' : '收藏'"
          :aria-pressed="isStarred('w' + item.w)"
          v-html="iconBookmark"
        ></button>
      </div>
    </div>
    <div
      v-if="listeningCueHtml"
      style="display: contents"
      v-html="listeningCueHtml"
    ></div>
    <div
      v-if="footerHtml"
      style="display: contents"
      v-html="footerHtml"
    ></div>
  </aside>

  <dialog
    v-else
    ref="sheetRef"
    class="gloss-sheet"
    aria-label="词句速查"
    closedby="closerequest"
    @click="onSheetBackdrop"
    @keydown="onSheetKeydown"
    @close="onSheetClose"
    @touchstart="onTouchStart"
    @touchend="onTouchEnd"
  >
    <aside
      class="panel glossary expanded"
      :data-book="bookKey"
      data-vue-managed="1"
    >
      <div ref="titleRef" class="book-title">
        <h3>
          <AppIcon name="book" />
          词句速查 <small>{{ normalizedItems.length }}</small>
        </h3>
        <button
          type="button"
          class="gloss-dismiss"
          aria-label="收起速查"
          @click="closeSheet"
        >
          <AppIcon name="close" />
        </button>
      </div>
      <div ref="listRef" class="page-body gloss-list">
        <div
          v-for="item in normalizedItems"
          :key="item.key"
          :data-line="item.line"
        >
          <button
            v-if="item.line >= 0"
            type="button"
            title="定位原句"
            :data-do="'locate:' + item.line"
            @click.stop="onLocateClick(item.line)"
            v-html="item.labelHtml"
          ></button>
          <div v-else v-html="item.labelHtml"></div>
          <button
            v-if="item.clip && !isPreviewClip(item.clip)"
            type="button"
            class="linkbtn"
            :data-do="'audio:' + item.clip"
            :aria-label="'朗读' + item.jp"
            v-html="iconSpeaker"
          ></button>
          <button
            v-if="showBookmarks && item.w != null"
            type="button"
            class="linkbtn"
            :class="{ on: isStarred('w' + item.w) }"
            :data-do="'star:w' + item.w"
            :aria-label="isStarred('w' + item.w) ? '取消收藏' : '收藏'"
            :aria-pressed="isStarred('w' + item.w)"
            v-html="iconBookmark"
          ></button>
        </div>
      </div>
      <div
        v-if="listeningCueHtml"
        style="display: contents"
        v-html="listeningCueHtml"
      ></div>
      <div
        v-if="footerHtml"
        style="display: contents"
        v-html="footerHtml"
      ></div>
    </aside>
  </dialog>
</template>
