<script setup>
import { computed } from "vue";
import AppIcon from "./AppIcon.vue";
import { packForStage } from "../stores/courseStore.js";
import { db, progressVersion, uiState } from "../stores/useAppStore.ts";
import { buildTopicsListModel } from "../utils/studyPackFormat.ts";
import { mixedText } from "../utils/text.js";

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
</script>

<template>
  <div class="topic-overview">
    <div class="topic-grid">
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

    <div v-if="props.stage === 0" class="topic-appendix" data-no-lookup>
      <h3 class="topic-appendix-title">词类速查整理</h3>
      <div class="topic-grid">
        <a class="panel route-item guide-card" href="#guide/verbs">
          <span class="route-num" data-no-lookup>动</span>
          <span>
            <small data-no-lookup>N5 附录 · 109 词</small>
            <strong>常用动词分类与活用整理</strong>
            <small data-no-lookup>按场景速记、三类活用、特殊一类与自他/反义对照</small>
          </span>
          <span class="push"></span>
          <AppIcon name="chev" />
        </a>
        <a class="panel route-item guide-card" href="#guide/adjectives">
          <span class="route-num" data-no-lookup>形</span>
          <span>
            <small data-no-lookup>N5 附录 · 78 词</small>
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
