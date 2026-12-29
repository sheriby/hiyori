<script setup lang="ts">
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import AppIcon from "../AppIcon.vue";
import GrammarGuideBody from "./GrammarGuideBody.vue";
import { GRAMMAR, isPreviewStage, offsets } from "../../stores/courseStore.js";
import { mixedText } from "../../utils/text.js";
import { db, progressVersion } from "../../stores/useAppStore.ts";
import { stopSound } from "../../stores/useAudioStore.ts";
import {
  getGrammarChapter,
  getGrammarEntry,
  getGrammarNeighbors,
} from "../../domain/grammarGuide/index.ts";
import { goBackOr, resolveBackTarget } from "../../router/navHistory";

const props = withDefaults(
  defineProps<{
    grammarId: number;
    stage?: number;
  }>(),
  { stage: 0 },
);

const router = useRouter();

const gOffset = computed(() => (props.stage === 0 ? 0 : offsets[props.stage]?.g || 0));
const localGrammarId = computed(() => props.grammarId - gOffset.value);
const entry = computed(() => getGrammarEntry(localGrammarId.value, props.stage));
const chapter = computed(() => getGrammarChapter(localGrammarId.value, props.stage));
const neighbors = computed(() => {
  const raw = getGrammarNeighbors(localGrammarId.value, props.stage);
  return {
    prev: raw.prev == null ? null : raw.prev + gOffset.value,
    next: raw.next == null ? null : raw.next + gOffset.value,
  };
});
const activeTab = ref<"explain" | "examples" | "check">("explain");

const isStarred = computed(() => {
  void progressVersion.value;
  return Boolean(db?.stars?.includes("g" + props.grammarId));
});

const backTarget = computed(() => resolveBackTarget("/grammar", "语法手册"));

const hideAudio = computed(() => isPreviewStage(props.stage));

function handleBack() {
  stopSound();
  goBackOr(router, "/grammar");
}

function goSibling(id: number | null) {
  if (id == null) return;
  stopSound();
  router.replace("/point/" + id);
}

function neighborLabel(id: number | null): string {
  if (id == null) return "";
  return GRAMMAR[id]?.[0] || "";
}
</script>

<template>
  <div v-if="entry" class="gp-view">
    <div class="gp-topbar" data-no-lookup>
      <a
        class="gp-back"
        :href="'#' + backTarget.href"
        :aria-label="'返回' + backTarget.label"
        @click.prevent="handleBack"
      >
        <AppIcon name="chev" class="gp-back-icon" />
        <span>{{ backTarget.label }}</span>
      </a>
      <span v-if="chapter" class="gp-chapter-chip">
        第 {{ chapter.num }} 章
      </span>
      <button
        type="button"
        class="round gp-top-star"
        :class="{ on: isStarred }"
        :data-do="'star:g' + grammarId"
        :aria-label="isStarred ? '取消收藏' : '收藏'"
        :aria-pressed="isStarred"
      >
        <AppIcon name="bookmark" />
      </button>
    </div>

    <div class="gp-sheet">
      <GrammarGuideBody
        :grammar-id="grammarId"
        :stage="stage"
        :neighbors="neighbors"
        :hide-audio="hideAudio"
        @navigate-point="goSibling"
        @tab-change="(tab) => (activeTab = tab)"
      />
    </div>

    <div
      v-if="activeTab !== 'check' && (neighbors.prev != null || neighbors.next != null)"
      class="gp-nav"
      data-no-lookup
    >
      <a
        v-if="neighbors.prev != null"
        class="gp-nav-link prev"
        :href="'#point/' + neighbors.prev"
        @click.prevent="goSibling(neighbors.prev)"
      >
        <small>← 上一条</small>
        <strong lang="ja" v-html="mixedText(neighborLabel(neighbors.prev))"></strong>
      </a>
      <span v-else></span>
      <a
        v-if="neighbors.next != null"
        class="gp-nav-link next"
        :href="'#point/' + neighbors.next"
        @click.prevent="goSibling(neighbors.next)"
      >
        <small>下一条 →</small>
        <strong lang="ja" v-html="mixedText(neighborLabel(neighbors.next))"></strong>
      </a>
    </div>
  </div>
</template>

<style scoped lang="scss">
.gp-view {
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 14px;
  padding-bottom: calc(96px + env(safe-area-inset-bottom, 0px));
  min-width: 0;
}

@media (min-width: 961px) {
  .gp-view {
    padding-top: 20px;
  }
}

.gp-topbar {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 8px;
}

.gp-back {
  justify-self: start;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  min-height: 36px;
  color: var(--accent-text);
  font-size: 15px;
  font-weight: 560;
  white-space: nowrap;
}

.gp-back-icon {
  width: 16px;
  height: 16px;
  transform: rotate(180deg);
}

.gp-chapter-chip {
  justify-self: center;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
  padding: 4px 10px;
  border-radius: var(--radius-full);
  background: var(--control-track);
  white-space: nowrap;
}

.gp-top-star {
  justify-self: end;
}

.gp-sheet {
  min-width: 0;
}

@media (min-width: 760px) {
  .gp-sheet {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--border-radius-card);
    padding: 24px 28px;
    box-shadow: var(--shadow-card);
  }
}

.gp-nav {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  padding-top: 6px;
}

.gp-nav-link {
  display: grid;
  gap: 2px;
  padding: 11px 14px;
  border-radius: var(--radius-lg);
  background: var(--surface-raised);
  color: var(--text-primary);
  min-width: 0;
  transition: background var(--dur-fast) var(--ease-standard);

  &:hover {
    background: var(--surface-hover);
  }

  small {
    font-size: 11px;
    color: var(--text-muted);
  }

  strong {
    font-size: 14px;
    font-weight: 640;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &.next {
    text-align: right;
  }
}
</style>
