<script setup lang="ts">
import { computed } from "vue";
import {
  buildPitchMorae,
  ensurePitchLoaded,
  lookupPitch,
  pitchBadge,
  pitchVersion,
} from "../utils/pitch.ts";

const props = defineProps<{
  word: string;
  reading?: string;
  compact?: boolean;
}>();

void ensurePitchLoaded();

const kana = computed(() => props.reading || props.word || "");
const accent = computed(() => {
  void pitchVersion.value;
  return lookupPitch(props.word, kana.value);
});
const badge = computed(() => pitchBadge(accent.value));
const morae = computed(() =>
  accent.value != null && !props.compact
    ? buildPitchMorae(kana.value, accent.value)
    : [],
);
</script>

<template>
  <span
    v-if="accent != null"
    class="pitch-accent"
    :class="{ 'is-compact': compact }"
    :title="`东京音调：${accent}型`"
    data-no-lookup
  >
    <span v-if="!compact && morae.length" class="pitch-morae" lang="ja">
      <span
        v-for="(m, i) in morae"
        :key="i"
        class="pitch-mora"
        :class="{ 'is-high': m.high, 'is-drop': m.drop }"
      >{{ m.text }}</span>
    </span>
    <span class="pitch-num" aria-hidden="true">{{ badge }}</span>
  </span>
</template>
