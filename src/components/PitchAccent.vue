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
  headword?: boolean;
  badgeOnly?: boolean;
}>();

void ensurePitchLoaded();

const kana = computed(() => props.reading || props.word || "");
const accent = computed(() => {
  void pitchVersion.value;
  return lookupPitch(props.word, kana.value);
});
const badge = computed(() => pitchBadge(accent.value));
const morae = computed(() =>
  accent.value != null && !props.compact && !props.badgeOnly
    ? buildPitchMorae(kana.value, accent.value)
    : [],
);
</script>

<template>
  <span
    v-if="accent != null"
    class="pitch-accent"
    :class="{ 'is-compact': compact, 'is-headword': headword, 'is-badge-only': badgeOnly }"
    :title="`东京音调：${accent}型`"
    :data-no-lookup="headword ? undefined : ''"
  >
    <span
      v-if="!compact && !badgeOnly && morae.length"
      class="pitch-morae"
      lang="ja"
      :data-word="headword ? word : undefined"
      :data-reading="headword ? kana : undefined"
    >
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

<style scoped lang="scss">
.pitch-accent {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
  vertical-align: baseline;
}
.pitch-morae {
  display: inline-flex;
  align-items: baseline;
  letter-spacing: 0.02em;
}
.pitch-mora {
  display: inline-block;
  padding-top: 2px;
  border-top: 1.5px solid transparent;
  line-height: 1.35;

  &.is-high {
    border-top-color: var(--accent);
  }

  &.is-drop {
    position: relative;
    padding-right: 2px;
    margin-right: 1px;

    &::after {
      content: "";
      position: absolute;
      top: -1.5px;
      right: 0;
      width: 1.5px;
      height: 6px;
      background: var(--accent);
    }
  }
}
.pitch-num {
  font-size: 0.82em;
  font-weight: 500;
  color: var(--accent-text);
  line-height: 1;
}
.pitch-accent.is-compact {
  margin-left: 4px;

  .pitch-num {
    color: var(--muted);
    font-size: 0.92em;
  }
}
.pitch-accent.is-headword {
  align-items: center;
  gap: 8px;

  .pitch-morae {
    letter-spacing: 0.01em;
  }

  .pitch-mora {
    padding-top: 4px;
    border-top-width: 2px;
    line-height: 1.28;

    &.is-drop::after {
      top: -2px;
      width: 2px;
      height: 10px;
    }
  }

  .pitch-num {
    font-size: 0.44em;
    font-weight: 560;
    color: var(--accent-text);
    vertical-align: middle;
  }
}
.pitch-accent.is-badge-only .pitch-num {
  font-size: 0.92em;
  color: var(--muted);
}
</style>
