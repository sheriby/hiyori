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
  <Teleport v-if="target && data" :to="target">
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
