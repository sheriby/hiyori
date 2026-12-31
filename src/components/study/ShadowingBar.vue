<script setup lang="ts">
import { computed, onBeforeUnmount, watch } from "vue";
import {
  audioState,
  registerShadowingScope,
  setPlaybackRate,
  setShadowingEnabled,
  setShadowingGap,
  SHADOWING_MULTIPLIERS,
  shadowingState,
  skipShadowingGap,
  speeds,
  toggleLoopSingleClip,
  toggleShadowingPause,
} from "../../stores/useAudioStore.ts";

const props = withDefaults(
  defineProps<{
    clips?: string[];
    speed?: number | null;
    compact?: boolean;
  }>(),
  {
    clips: () => [],
    speed: null,
    compact: false,
  },
);

const emit = defineEmits<{ (e: "speed-change", rate: number): void }>();

let releaseScope: (() => void) | null = null;

function syncScope(list: string[]) {
  releaseScope?.();
  releaseScope =
    Array.isArray(list) && list.length > 0 ? registerShadowingScope(list) : null;
}

watch(
  () => props.clips,
  (list) => syncScope(list),
  { immediate: true },
);

onBeforeUnmount(() => {
  releaseScope?.();
  releaseScope = null;
});

const formatSpeed = (rate: number) => (rate === 1 ? "1.0×" : rate + "×");

const isLocalPlaying = computed(
  () =>
    !audioState.activePreview &&
    Boolean(audioState.activeClip) &&
    props.clips.includes(audioState.activeClip),
);

const liveSpeed = computed(() => {
  if (isLocalPlaying.value) return audioState.activeRate;
  if (props.speed != null && Number.isFinite(props.speed)) return props.speed;
  return audioState.preferredRate;
});

const isGapActive = computed(
  () =>
    isLocalPlaying.value &&
    shadowingState.phase === "gap" &&
    shadowingState.gapTotalMs > 0,
);

const gapProgressPct = computed(() => {
  if (!shadowingState.gapTotalMs) return 0;
  return Math.max(
    0,
    Math.min(
      100,
      Math.round((shadowingState.gapRemainMs / shadowingState.gapTotalMs) * 100),
    ),
  );
});

const gapRemainLabel = computed(
  () => (Math.max(0, shadowingState.gapRemainMs) / 1000).toFixed(1) + "s",
);

const gapLiveAnnouncement = computed(() => {
  if (!isGapActive.value) return "";
  return shadowingState.paused ? "跟读留白已暂停" : "轮到你跟读，可轻点跳过";
});

function onToggleShadowing() {
  setShadowingEnabled(!shadowingState.enabled);
}

function onSelectMultiplier(mult: number) {
  setShadowingGap(mult);
  if (!shadowingState.enabled) setShadowingEnabled(true);
}

function onToggleLoop() {
  toggleLoopSingleClip();
}

function onCycleSpeed() {
  const cur = liveSpeed.value;
  const idx = speeds.indexOf(cur);
  const next = speeds[idx >= 0 ? (idx + 1) % speeds.length : speeds.indexOf(1)];
  setPlaybackRate(next, true);
  emit("speed-change", next);
}
</script>

<template>
  <div
    class="shadow-bar"
    :class="{ compact }"
    role="toolbar"
    aria-label="影读与语速控制"
    data-no-lookup
    data-vue-managed="1"
  >
    <span class="sr-only" role="status" aria-live="polite" aria-atomic="true">{{ gapLiveAnnouncement }}</span>
    <div class="shadow-bar-row">
      <div class="shadow-bar-pills">
        <button
          type="button"
          class="shadow-pill"
          data-do="shadow-toggle"
          data-shortcut="shadow-toggle"
          data-vue-managed="1"
          :aria-pressed="shadowingState.enabled"
          :aria-label="shadowingState.enabled ? '关闭影读留白（快捷键 G）' : '开启影读留白（快捷键 G）'"
          @click.stop="onToggleShadowing"
        >影读</button>
        <button
          type="button"
          class="shadow-pill"
          data-do="loop-single"
          data-shortcut="loop-toggle"
          data-vue-managed="1"
          :aria-pressed="audioState.loopSingleClip"
          :aria-label="audioState.loopSingleClip ? '关闭单句复读（快捷键 L）' : '开启单句复读（快捷键 L）'"
          @click.stop="onToggleLoop"
        >单句复读</button>
        <button
          type="button"
          class="shadow-pill"
          data-do="speed-cycle"
          data-vue-managed="1"
          :aria-pressed="liveSpeed !== 1"
          :aria-label="'切换播放语速，当前 ' + formatSpeed(liveSpeed)"
          @click.stop="onCycleSpeed"
        >语速 {{ formatSpeed(liveSpeed) }}</button>
      </div>

      <div
        v-if="shadowingState.enabled"
        class="shadow-gap-segment"
        role="group"
        aria-label="影读留白倍率"
      >
        <button
          v-for="m in SHADOWING_MULTIPLIERS"
          :key="m"
          type="button"
          class="shadow-seg-btn"
          :data-gap-mult="m"
          :aria-pressed="shadowingState.gapMultiplier === m"
          :aria-label="'影读留白倍率 ' + formatSpeed(m)"
          @click.stop="onSelectMultiplier(m)"
        >{{ formatSpeed(m) }}</button>
      </div>
    </div>

    <div
      v-if="isGapActive"
      class="shadow-gap-cue"
      role="status"
      aria-live="off"
    >
      <div class="shadow-gap-main">
        <button
          type="button"
          class="shadow-skip-trigger"
          :aria-label="'跳过跟读留白，剩余 ' + gapRemainLabel"
          @click.stop="skipShadowingGap"
        >
          <i class="shadow-dot" :class="{ paused: shadowingState.paused }" aria-hidden="true"></i>
          <span class="shadow-cue-text">
            {{ shadowingState.paused ? "跟读留白已暂停" : "轮到你跟读…" }} · {{ gapRemainLabel }} · 轻点跳过
          </span>
        </button>
        <button
          type="button"
          class="shadow-pause-btn"
          :aria-pressed="shadowingState.paused"
          :aria-label="shadowingState.paused ? '继续跟读留白倒计时' : '暂停跟读留白倒计时'"
          @click.stop="toggleShadowingPause"
        >{{ shadowingState.paused ? "继续" : "暂停" }}</button>
      </div>
      <div class="shadow-breath" :class="{ paused: shadowingState.paused }" aria-hidden="true">
        <i :style="{ width: gapProgressPct + '%' }"></i>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.shadow-bar {
  flex: none;
  display: grid;
  gap: 8px;
  min-width: 0;
  max-width: 100%;

  &.compact {
    margin: 2px 0 10px;
  }
}

.shadow-bar-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.shadow-bar-pills {
  flex: 1 1 220px;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  min-width: 0;
}

.shadow-pill {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 0;
  min-height: 34px;
  padding: 6px 8px;
  border-radius: var(--radius-md);
  background: var(--surface-raised);
  color: var(--subtle-text);
  font-size: 12.5px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  line-height: 1.1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: background var(--dur-fast) var(--ease-standard), color var(--dur-fast) var(--ease-standard);

  &::after { content: ""; position: absolute; inset: -4px 0; }

  &[aria-pressed="true"] {
    background: var(--accent-soft);
    color: var(--accent-text);
    font-weight: 600;
  }

  &:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
}

.shadow-gap-segment {
  flex: 0 1 auto;
  display: inline-grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 2px;
  padding: 3px;
  border-radius: var(--radius-md);
  background: var(--control-track);
  min-width: 0;
}

.shadow-seg-btn {
  position: relative;
  min-width: 44px;
  min-height: 28px;
  padding: 4px 8px;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--subtle-text);
  font-size: 12px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  transition: background var(--dur-fast) var(--ease-standard), color var(--dur-fast) var(--ease-standard);

  &::after { content: ""; position: absolute; inset: -6px 0; }

  &[aria-pressed="true"] {
    background: var(--control-thumb);
    color: var(--accent-text);
    font-weight: 600;
    box-shadow: var(--shadow-pill);
  }
}

.shadow-gap-cue {
  display: grid;
  gap: 7px;
  padding: 9px 12px;
  border-radius: var(--radius-md);
  background: var(--accent-soft);
  min-width: 0;
}

.shadow-gap-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}

.shadow-skip-trigger {
  position: relative;
  flex: 1 1 auto;
  min-width: 0;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 2px 0;
  background: transparent;
  color: var(--accent-text);
  font-size: 12.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  text-align: left;

  &::after { content: ""; position: absolute; inset: -8px 0; }
}

.shadow-cue-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.shadow-dot {
  width: 7px;
  height: 7px;
  border-radius: var(--radius-full);
  background: var(--primary-fill);
  flex: none;
  animation: shadow-breathe 1.2s ease-in-out infinite;

  &.paused { animation: none; opacity: 0.45; }
}

.shadow-pause-btn {
  position: relative;
  flex: none;
  padding: 4px 10px;
  border-radius: var(--radius-sm);
  background: var(--control-thumb);
  color: var(--subtle-text);
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;

  &::after { content: ""; position: absolute; inset: -6px -2px; }
}

.shadow-breath {
  height: 3px;
  border-radius: var(--radius-full);
  background: color-mix(in srgb, var(--accent-text) 18%, transparent);
  overflow: hidden;

  > i {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: var(--primary-fill);
    transition: width 55ms linear;
    animation: shadow-breathe 1.4s ease-in-out infinite;
  }

  &.paused > i { animation: none; opacity: 0.55; }
}

@keyframes shadow-breathe {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.48; }
}

@media (max-width: 479px) {
  .shadow-gap-segment {
    flex: 1 0 100%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .shadow-dot,
  .shadow-breath > i {
    animation: none;
    transition: none;
  }
}
</style>
