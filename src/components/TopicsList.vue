<script setup>
import { computed } from "vue";
import AppIcon from "./AppIcon.vue";
import { coverStyle, packForStage } from "../stores/courseStore.js";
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

const heroCoverStyle = computed(() => {
  const arg = model.value.coverStyleArg;
  return arg ? coverStyle(arg.id, arg.covers) : "";
});
</script>

<template>
  <div class="topic-overview">
    <div class="topic-hero">
      <i
        v-if="heroCoverStyle"
        aria-hidden="true"
        class="lesson-cover topic-cover"
        :style="heroCoverStyle"
      ></i>
      <div>
        <h2 data-no-lookup>{{ model.title }}</h2>
        <p data-no-lookup>{{ model.description }}</p>
      </div>
    </div>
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
