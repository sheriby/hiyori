<script setup lang="ts">
import AppIcon from "./AppIcon.vue";
import ConjugationStrip from "./ConjugationStrip.vue";
import { isPreviewClip } from "../stores/useAudioStore.ts";

defineProps<{
  pages: Array<{ idx: number; items: any[] }>;
  pagePlaceholderStyle: (idx: number) => Record<string, string> | undefined;
  setPageEl: (idx: number, el: unknown) => void;
}>();
</script>

<template>
  <div class="panel word-list" data-pages>
    <div
      v-for="pg in pages"
      :key="'w-' + pg.idx"
      :ref="(el) => setPageEl(pg.idx, el)"
      :data-page-idx="pg.idx"
      :style="pagePlaceholderStyle(pg.idx)"
      class="catalog-page"
    >
      <div
        v-for="w in pg.items"
        :key="w.id"
        class="listrow"
        :class="{ 'has-forms': w.forms.length > 0 }"
      >
        <div class="word-main">
          <div class="word-head-line">
            <div class="word" lang="ja" v-html="w.wordHtml"></div>
            <span v-if="w.isExtra" class="pos-tag extra" data-no-lookup>扩展</span>
            <span v-if="w.badge" class="pos-tag" data-no-lookup>{{ w.badge }}</span>
            <span v-if="w.tricky" class="pos-tag tricky" data-no-lookup>{{ w.tricky }}</span>
          </div>
          <span v-if="w.readingHtml" class="reading" v-html="w.readingHtml"></span>
        </div>
        <span class="gloss">{{ w.gloss }}</span>
        <span class="push"></span>
        <button
          v-if="!isPreviewClip('w' + w.id)"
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
        <ConjugationStrip
          v-if="w.forms.length"
          :items="w.forms"
          class="word-conj"
        />
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.word-main {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.word-head-line {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.pos-tag {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: var(--radius-full);
  background: var(--accent-soft);
  color: var(--accent-text);
  font-size: 11px;
  font-weight: 600;
  line-height: 1.5;
  white-space: nowrap;

  &.tricky {
    background: var(--gold-soft);
    color: var(--gold);
  }

  &.extra {
    background: var(--control-track);
    color: var(--text-muted);
  }
}

.listrow.has-forms {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 4px 8px;

  .push { display: none; }
  .gloss { grid-area: 2 / 1; }
  [data-do^="audio:"] { grid-area: 1 / 2 / 3; }
  [data-do^="star:"] { grid-area: 1 / 3 / 3; }
}

.word-conj {
  grid-column: 1 / -1;
  margin-top: 4px;
}
</style>
