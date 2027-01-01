<script setup lang="ts">
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import AppIcon from "../AppIcon.vue";
import CompareTablesCard from "./CompareTablesCard.vue";
import GrammarGuideBody from "./GrammarGuideBody.vue";
import { GRAMMAR, isPreviewStage, offsets, packForStage } from "../../stores/courseStore.ts";
import { mixedText, plain } from "../../utils/text.ts";
import {
  activity,
  clockMinuteRef,
  db,
  progressVersion,
  save,
  schedule,
} from "../../stores/useAppStore.ts";
import { stopSound } from "../../stores/useAudioStore.ts";
import { Review } from "../../domain/review.ts";
import {
  getGrammarChapter,
  getGrammarEntry,
  getGrammarNeighbors,
} from "../../domain/grammarGuide/index.ts";
import type { TryCompareTable } from "../../domain/levels/shared/tryTypes.ts";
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

const masteryInfo = computed(() => {
  void progressVersion.value;
  void clockMinuteRef.value;
  const rec = db?.grammarReview?.[props.grammarId];
  if (!rec) {
    return {
      cls: "is-new",
      label: "未学",
      actionLabel: "标记已掌握",
      isMastered: false,
    };
  }
  const now = Date.now();
  if (rec.known) {
    return {
      cls: "is-mastered",
      label: "已掌握 · 已熟记",
      actionLabel: "重设为待复习",
      isMastered: true,
    };
  }
  if (Number.isFinite(rec.due) && rec.due > now) {
    return {
      cls: "is-mastered",
      label: `已掌握 · ${Review.clock(rec, now)}复习`,
      actionLabel: "重设为待复习",
      isMastered: true,
    };
  }
  return {
    cls: "is-due",
    label: "待复习",
    actionLabel: "标记已掌握",
    isMastered: false,
  };
});

function toggleMastery() {
  if (!db) return;
  if (masteryInfo.value.isMastered) {
    const prev = db.grammarReview[props.grammarId];
    const dueNow = Date.now() - 1000;
    const next: Record<string, any> = {
      level: 0,
      due: dueNow,
    };
    if (prev?.card && typeof prev.card === "object") {
      next.card = {
        ...prev.card,
        due: new Date(dueNow).toISOString(),
      };
    }
    db.grammarReview[props.grammarId] = next;
  } else {
    if (!db.points.includes(props.grammarId)) {
      db.points.push(props.grammarId);
    }
    schedule(db.grammarReview, props.grammarId, 4);
  }
  save();
  activity();
}

const backTarget = computed(() => resolveBackTarget("/grammar", "语法手册"));

const hideAudio = computed(() => isPreviewStage(props.stage));

const currentPattern = computed(() => GRAMMAR[props.grammarId]?.[0] || "");

const relatedCompareTables = computed<TryCompareTable[]>(() => {
  if (props.stage < 1) return [];
  const pack = packForStage(props.stage);
  if (!pack) return [];
  const chId = chapter.value?.id || "";
  const m = /^u(\d+)$/.exec(chId);
  let list: TryCompareTable[] = [];
  if (m) {
    const unitIdx = Number(m[1]) - 1;
    list =
      pack.lessonCompareTables?.[unitIdx] ||
      pack.stories?.[unitIdx * 6]?.compareTables ||
      [];
  }
  if (!list.length && Array.isArray(pack.stories)) {
    const matchStory = pack.stories.find(
      (st: any) =>
        Array.isArray(st?.grammar) &&
        st.grammar.includes(localGrammarId.value) &&
        Array.isArray(st?.compareTables) &&
        st.compareTables.length > 0,
    );
    if (matchStory) list = matchStory.compareTables;
  }
  if (!list.length) return [];
  const tokens = plain(currentPattern.value)
    .replace(/[〜～・()（）]/g, " ")
    .split(/[\s／/]+/)
    .map((t: string) => t.trim())
    .filter((t: string) => t.length >= 2);
  if (!tokens.length) return list;
  const matched = list.filter((tbl) => {
    const hay = plain(
      [
        tbl.title,
        tbl.leftLabel,
        tbl.rightLabel,
        ...tbl.rows.map((r) => `${r.aspect} ${r.left} ${r.right}`),
      ].join(" "),
    );
    return tokens.some((tok: string) => hay.includes(tok));
  });
  return matched.length ? matched : list;
});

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
      <div class="gp-mastery-row" data-no-lookup>
        <span class="gp-mastery-pill" :class="masteryInfo.cls">
          {{ masteryInfo.label }}
        </span>
        <button
          type="button"
          class="gp-mastery-btn"
          :aria-pressed="masteryInfo.isMastered"
          @click="toggleMastery"
        >
          {{ masteryInfo.actionLabel }}
        </button>
      </div>
      <GrammarGuideBody
        :grammar-id="grammarId"
        :stage="stage"
        :neighbors="neighbors"
        :hide-audio="hideAudio"
        @navigate-point="goSibling"
        @tab-change="(tab) => (activeTab = tab)"
      />
      <CompareTablesCard
        v-if="activeTab === 'explain' && relatedCompareTables.length"
        :tables="relatedCompareTables"
        :focus-pattern="currentPattern"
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
        <small class="gp-nav-kicker"><AppIcon name="chev" class="gp-nav-prev-icon" /><span>上一条</span></small>
        <strong lang="ja" v-html="mixedText(neighborLabel(neighbors.prev))"></strong>
      </a>
      <span v-else></span>
      <a
        v-if="neighbors.next != null"
        class="gp-nav-link next"
        :href="'#point/' + neighbors.next"
        @click.prevent="goSibling(neighbors.next)"
      >
        <small class="gp-nav-kicker"><span>下一条</span><AppIcon name="chev" /></small>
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
  position: relative;
  justify-self: start;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 38px;
  padding: 0 12px 0 8px;
  border-radius: var(--radius-full);
  background: var(--surface-raised);
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 580;
  white-space: nowrap;

  &::after {
    content: "";
    position: absolute;
    inset: -4px;
  }
}

.gp-back-icon {
  width: 16px;
  height: 16px;
  color: var(--accent-text);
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
  position: relative;
  justify-self: end;
  width: 40px;
  height: 40px;
  border: 0;
  border-radius: 50%;
  background: var(--surface-raised);

  &::after {
    content: "";
    position: absolute;
    inset: -4px;
  }
}

.gp-sheet {
  min-width: 0;
}

.gp-mastery-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 12px;
  padding-bottom: 12px;
  margin-bottom: 12px;
  border-bottom: 1px solid var(--border-subtle);
}

.gp-mastery-pill {
  display: inline-flex;
  align-items: center;
  padding: 3px 10px;
  border-radius: var(--radius-full);
  font-size: 12px;
  font-weight: 620;
  font-variant-numeric: tabular-nums;

  &.is-mastered {
    background: var(--positive-soft);
    color: var(--positive);
  }

  &.is-due {
    background: var(--warm-soft);
    color: var(--warm);
  }

  &.is-new {
    background: var(--surface-raised);
    color: var(--text-muted);
  }
}

.gp-mastery-btn {
  position: relative;
  min-height: 32px;
  padding: 4px 12px;
  border-radius: var(--radius-full);
  border: 1px solid var(--border);
  background: var(--surface-raised);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
  transition:
    background-color var(--dur-fast) var(--ease-standard),
    border-color var(--dur-fast) var(--ease-standard),
    color var(--dur-fast) var(--ease-standard);

  &::after {
    content: "";
    position: absolute;
    inset: -6px -4px;
  }

  &:hover {
    background: var(--accent-soft);
    border-color: var(--border-accent);
    color: var(--accent-text);
  }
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
  transition: background-color var(--dur-fast) var(--ease-enter);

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
.gp-nav-kicker {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  color: var(--text-muted);
  :deep(.icon) { width: 13px; height: 13px; }
}
.gp-nav-prev-icon { transform: rotate(180deg); }
.gp-nav-link.next .gp-nav-kicker { justify-self: end; }
</style>
