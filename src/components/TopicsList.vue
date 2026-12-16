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
  </div>
</template>
