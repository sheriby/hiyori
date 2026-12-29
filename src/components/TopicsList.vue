<script setup>
import { computed } from "vue";
import AppIcon from "./AppIcon.vue";
import { packForStage, STAGES } from "../stores/courseStore.js";
import { db, progressVersion, uiState } from "../stores/useAppStore.ts";
import { buildTopicsListModel } from "../utils/studyPackFormat.ts";
import { mixedText } from "../utils/text.js";
import { getWordGuideData, hasWordGuide } from "../domain/wordGuide.ts";

const props = defineProps({
  stage: {
    type: Number,
    required: true,
  },
});

const model = computed(() => {
  void progressVersion.value;
  void uiState.renderTick;
  const pack = packForStage(props.stage) || packForStage(0);
  return buildTopicsListModel(pack, db?.topics || [], props.stage);
});

const showGuide = computed(() => hasWordGuide(props.stage));
const levelLabel = computed(() => STAGES[props.stage] || "N5");
const guideCounts = computed(() => {
  if (!showGuide.value) return { verbs: 0, adjs: 0 };
  const data = getWordGuideData(props.stage);
  const verbSet = new Set(data.verbSceneGroups.flatMap((g) => g.ids));
  const verbs = props.stage === 0 ? 109 : verbSet.size;
  const adjs = data.adjIIds.size + data.adjNaIds.size;
  return { verbs, adjs };
});
</script>

<template>
  <div class="topic-overview">
    <div v-if="model.items.length" class="topic-grid">
      <a
        v-for="item in model.items"
        :key="item.storageId || item.idx"
        class="panel route-item topic-card"
        :class="{ done: item.done }"
        :href="item.href"
      >
        <span class="route-num" data-no-lookup>
          <AppIcon v-if="item.done" name="check" />
          <template v-else>{{ item.num }}</template>
        </span>
        <span>
          <small data-no-lookup>{{ item.unitLabel }}</small>
          <strong v-html="mixedText(item.title)"></strong>
          <small data-no-lookup>{{ item.summary }}</small>
        </span>
        <span class="push"></span>
        <AppIcon name="chev" />
      </a>
    </div>
    <div v-else class="panel topic-empty" data-no-lookup>
      <strong>{{ levelLabel }} 采用 TRY! 体系化单元进阶</strong>
      <p>核心规则已直接整合进每课语法手册与下方词类速查整理，可随时按场景或词性查阅。</p>
    </div>

    <div v-if="showGuide" class="topic-appendix" data-no-lookup>
      <h3 class="topic-appendix-title">词类速查整理</h3>
      <div class="topic-grid">
        <a class="panel route-item guide-card" href="#guide/verbs">
          <span class="route-num" data-no-lookup>动</span>
          <span>
            <small data-no-lookup>{{ levelLabel }} 附录 · {{ guideCounts.verbs }} 词</small>
            <strong>常用动词分类与活用整理</strong>
            <small data-no-lookup>按场景速记、三类活用、特殊一类与自他/反义对照</small>
          </span>
          <span class="push"></span>
          <AppIcon name="chev" />
        </a>
        <a class="panel route-item guide-card" href="#guide/adjectives">
          <span class="route-num" data-no-lookup>形</span>
          <span>
            <small data-no-lookup>{{ levelLabel }} 附录 · {{ guideCounts.adjs }} 词</small>
            <strong>常用形容词与反义词整理</strong>
            <small data-no-lookup>高频反义词配对、い/な形容词活用与假い形陷阱</small>
          </span>
          <span class="push"></span>
          <AppIcon name="chev" />
        </a>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.topic-empty {
  display: grid;
  gap: 6px;
  padding: 16px 18px;

  strong {
    font-size: 15px;
    font-weight: 660;
    color: var(--text-primary);
  }

  p {
    margin: 0;
    font-size: 13px;
    line-height: 1.55;
    color: var(--text-muted);
  }
}

.topic-appendix {
  display: grid;
  gap: 10px;
  margin-top: 20px;
}

.topic-appendix-title {
  margin: 0;
  font-size: 13px;
  font-weight: 650;
  color: var(--subtle-text);
  padding-left: 2px;
}
</style>
