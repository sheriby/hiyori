<script setup>
import { computed } from "vue";
import { icon } from "../utils/icons.js";
import { mixedText, pad, wordLabel } from "../utils/text.js";
import { db, progressVersion, uiState } from "../stores/progressStore.js";
import { clearLine, selectBreakdownChunk } from "../services/breakdown.js";

const props = defineProps({
  target: {
    type: Object,
    default: null,
  },
  inline: {
    type: Boolean,
    default: false,
  },
});

const data = computed(() => uiState.breakdown);
const iconSpeaker = icon("speaker");
const iconBookmark = icon("bookmark");
const iconClose = icon("close");
const iconSearch = icon("search");

function isStarred(id) {
  void progressVersion.value;
  return !!db?.stars?.includes(id);
}
</script>

<template>
  <Teleport
    v-if="data && (inline || target)"
    :to="target || 'body'"
    :disabled="inline"
  >
    <div class="book-title">
      <h3>
        句子解析 <small>{{ pad(data.j + 1) }} / {{ data.total }}</small>
      </h3>
      <div class="detail-actions">
        <button
          class="linkbtn"
          :data-do="'audio:' + data.clip"
          aria-label="朗读本句"
          v-html="iconSpeaker"
        ></button>
        <button
          class="linkbtn"
          :class="{ on: isStarred(data.clip) }"
          :data-do="'star:' + data.clip"
          :aria-label="isStarred(data.clip) ? '取消收藏' : '收藏'"
          :aria-pressed="String(isStarred(data.clip))"
          v-html="iconBookmark"
        ></button>
        <button
          type="button"
          class="detail-close"
          data-do="clear-line"
          aria-label="关闭句子解析"
          @click.stop="clearLine"
        >
          <span class="detail-close-text">词句速查</span>
          <span class="detail-close-icon" aria-hidden="true" v-html="iconClose"></span>
        </button>
      </div>
    </div>
    <div class="term-list">
      <div class="chunk-flow" role="tablist" aria-label="句子分段">
        <button
          v-for="(c, ci) in data.chunks"
          :key="ci"
          type="button"
          class="chunk"
          :class="['role-' + c.role, { active: ci === data.activeIdx }]"
          :data-chunk="ci"
          role="tab"
          :aria-selected="String(ci === data.activeIdx)"
          @click.stop="selectBreakdownChunk(ci)"
        >
          <span class="chunk-jp" lang="ja" v-html="c.rubyHtml"></span>
          <span class="chunk-bar" aria-hidden="true"></span>
          <span class="chunk-tag" v-html="mixedText(c.label)"></span>
        </button>
      </div>
      <div class="line-meaning" v-html="mixedText(data.zh)"></div>
      <div
        v-if="data.focus && data.tip"
        class="focus-note"
        v-html="mixedText(data.tip)"
      ></div>
      <div class="chunk-detail">
        <div class="chunk-detail-head">
          <span v-html="'分段详解 · ' + mixedText(data.pickedChunk?.text || '')"></span>
        </div>
        <p
          v-if="data.pickedChunk?.note"
          class="chunk-note"
          v-html="mixedText(data.pickedChunk.note)"
        ></p>
        <div
          v-for="term in data.terms"
          :key="term.idx"
          class="term"
          :data-term="term.idx"
        >
          <div class="term-head">
            <b lang="ja" v-html="wordLabel(term.t, term.b)"></b>
            <small v-if="term.p" class="term-pos">{{ term.p }}</small>
            <span class="term-actions">
              <button
                class="linkbtn"
                :data-lookup="term.b"
                :aria-label="'查词 ' + term.b"
                v-html="iconSearch"
              ></button>
              <button
                v-if="term.w != null"
                class="linkbtn"
                :data-do="'audio:w' + term.w"
                aria-label="播放发音"
                v-html="iconSpeaker"
              ></button>
              <button
                v-if="term.w != null"
                class="linkbtn"
                :class="{ on: isStarred('w' + term.w) }"
                :data-do="'star:w' + term.w"
                :aria-label="isStarred('w' + term.w) ? '取消收藏' : '收藏'"
                :aria-pressed="String(isStarred('w' + term.w))"
                v-html="iconBookmark"
              ></button>
            </span>
          </div>
          <small
            v-if="term.change"
            class="term-change"
            v-html="wordLabel(term.b) + ' → ' + wordLabel(term.t, term.b) + ' · ' + mixedText(term.change)"
          ></small>
          <p v-if="term.desc" v-html="mixedText(term.desc)"></p>
          <small v-if="term.meta" class="term-meta">{{ term.meta }}</small>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
.detail-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;

  button.linkbtn,
  button.linkbtn:has(> .icon:only-child) {
    position: relative;
    display: inline-grid;
    place-items: center;
    flex: none;
    width: 32px;
    height: 32px;
    padding: 0;
    margin: 0;
    border-radius: 50%;
    background: var(--surface-raised, #f2f2f7);
    color: var(--subtle-text, #4a5568);
  }

  button.linkbtn {
    &::after {
      content: "";
      position: absolute;
      inset: -6px;
    }

    :deep(.icon) {
      width: 16px;
      height: 16px;
      display: block;
      color: currentColor;
    }

    &:hover,
    &.playing,
    &.on {
      background: var(--accent-soft, #e5efff);
      color: var(--accent-text, #007aff);
    }
  }
}

.term-list {
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--line-dark, #ccd9eb) transparent;
}

.line-meaning {
  padding: 0 4px 12px;
  font-size: 14.5px;
  line-height: 1.6;
  color: var(--subtle-text, #4a5568);
}

.chunk-flow {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 10px 2px;
  padding: 6px 0 12px;
}

.chunk {
  --chunk-accent: var(--muted-dark, #64748b);
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  max-width: 100%;
  padding: 4px 6px 5px;
  border-radius: 8px;
  background: transparent;
  color: var(--text-dark, #16161a);
  text-align: center;
  cursor: pointer;
  transition: background-color 0.14s ease;

  &:hover {
    background: var(--surface-raised, #f2f4f8);
  }

  &.active {
    background: color-mix(in srgb, var(--chunk-accent) 11%, transparent);
  }

  &.role-topic {
    --chunk-accent: var(--accent-text, #007aff);
  }

  &.role-obj {
    --chunk-accent: var(--positive, #1f8a70);
  }

  &.role-mod {
    --chunk-accent: #5856d6;
  }

  &.role-pred {
    --chunk-accent: #d97706;
  }

  &.role-interj {
    --chunk-accent: var(--muted-dark, #787885);
  }
}

:root[data-theme="dark"] {
  .chunk.role-mod {
    --chunk-accent: #a78bfa;
  }

  .chunk.role-pred {
    --chunk-accent: #fbbf24;
  }
}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    .chunk.role-mod {
      --chunk-accent: #a78bfa;
    }

    .chunk.role-pred {
      --chunk-accent: #fbbf24;
    }
  }
}

.chunk-jp {
  display: block;
  font-size: 16.5px;
  font-weight: 560;
  line-height: 1.5;
  letter-spacing: 0.01em;
  word-break: keep-all;

  :deep(ruby) {
    ruby-align: center;
  }

  :deep(rt) {
    font-size: 9.5px;
    line-height: 1.1;
    letter-spacing: -0.02em;
  }
}

.chunk-bar {
  width: 100%;
  height: 2px;
  border-radius: 2px;
  background: var(--chunk-accent);
  opacity: 0.48;
  transition: opacity 0.14s ease;
}

.chunk.active .chunk-bar {
  height: 2.5px;
  opacity: 1;
}

.chunk-tag {
  font-size: 11px;
  line-height: 1.25;
  color: var(--chunk-accent);
  font-weight: 500;
  opacity: 0.85;
  white-space: nowrap;
}

.chunk.active .chunk-tag {
  opacity: 1;
  font-weight: 600;
}

.chunk-detail {
  border-top: 1px solid var(--line-dark, #e8edf5);
  padding-top: 10px;
}

.chunk-detail-head {
  padding: 0 4px 6px;
  font-size: 12px;
  font-weight: 500;
  color: var(--muted-dark, #657d9c);
}

.chunk-note {
  margin: 0 0 6px;
  padding: 2px 4px 10px;
  border-bottom: 1px solid var(--line-dark, #edf1f7);
  font-size: 14px;
  line-height: 1.65;
  color: var(--text-dark, #1c1c20);

  &:last-child {
    border-bottom: 0;
    padding-bottom: 2px;
  }
}

.term {
  padding: 10px 4px;
  border-bottom: 1px solid var(--line-dark, #edf1f7);

  &:last-child {
    border-bottom: 0;
  }

  p {
    font-size: var(--font-size-control);
    color: var(--subtle-text, #405879);
    line-height: 1.55;
    margin: 4px 0 2px;
  }
}

.term-head {
  display: flex;
  gap: 8px;
  align-items: center;

  b {
    font-size: 16px;
    font-weight: 620;
  }
}

.term-pos {
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--surface-raised, #f2f2f7);
  color: var(--muted-dark, #657d9c);
  font-size: 11px;
  font-weight: 500;
}

.term-actions {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 2px;

  button.linkbtn {
    position: relative;
    width: 30px;
    height: 30px;
    padding: 0;

    &::after {
      content: "";
      position: absolute;
      inset: -6px;
    }

    :deep(.icon) {
      width: 17px;
      height: 17px;
      display: block;
    }
  }
}

.term-change,
.term-meta {
  display: block;
  color: var(--muted-dark, #657d9c);
  font-size: var(--font-size-caption);
  margin-top: 3px;
}
</style>
