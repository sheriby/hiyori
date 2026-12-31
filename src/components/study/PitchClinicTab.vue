<script setup lang="ts">
import AppIcon from "../AppIcon.vue";
import PitchAccent from "../PitchAccent.vue";
import { ensurePitchLoaded } from "../../utils/pitch.ts";
import {
  PITCH_CLASS_GUIDES,
  PITCH_HOMOPHONE_PAIRS,
} from "../../domain/pitchClinic.ts";

const props = defineProps<{
  activeClip: string;
  activeAudio: string;
  activePreview: string;
  poolSize?: number;
}>();

const emit = defineEmits<{
  (e: "play", clip: string): void;
  (e: "start-quiz"): void;
}>();

void ensurePitchLoaded();

function isPlaying(clip: string): boolean {
  return !props.activePreview && (props.activeClip === clip || props.activeAudio === clip);
}
</script>

<template>
  <section class="pitch-clinic" aria-label="音调高低诊所">
    <div class="pitch-section-head">
      <h2>日语 4 大音调型</h2>
      <p>东京标准音用「高 / 低」区分词义，点击任意词卡即听真人 SBV2 发音并对照高低折线。</p>
    </div>

    <div class="pitch-class-grid">
      <article
        v-for="cls in PITCH_CLASS_GUIDES"
        :key="cls.key"
        class="pitch-class-card"
        :data-pitch-class="cls.key"
      >
        <div class="pitch-class-head">
          <span class="pitch-class-badge">{{ cls.badge }}</span>
          <h3>{{ cls.label }}</h3>
        </div>
        <p class="pitch-class-desc">{{ cls.desc }}</p>
        <div class="pitch-class-samples">
          <button
            v-for="s in cls.samples"
            :key="s.clip"
            type="button"
            class="pitch-sample-btn"
            :class="{ playing: isPlaying(s.clip) }"
            :aria-label="'朗读 ' + s.word + '（' + s.kana + '）' + s.zh"
            :aria-pressed="isPlaying(s.clip)"
            @click="emit('play', s.clip)"
          >
            <span class="pitch-sample-word" lang="ja">{{ s.word }}</span>
            <PitchAccent :word="s.word" :reading="s.kana" />
            <span class="pitch-sample-zh">{{ s.zh }}</span>
            <AppIcon name="speaker" />
          </button>
        </div>
      </article>
    </div>

    <div class="pitch-section-head">
      <h2>7 组经典同音异调对比</h2>
      <p>假名完全相同，只因高低落点不同而变成两个词；左右交替点听，立刻建立语感。</p>
    </div>

    <div class="pitch-pair-grid">
      <article
        v-for="pair in PITCH_HOMOPHONE_PAIRS"
        :key="pair.id"
        class="pitch-pair-card"
        :data-pitch-pair="pair.id"
      >
        <div class="pitch-pair-head">
          <span class="pitch-pair-reading" lang="ja">{{ pair.reading }}</span>
          <h3>{{ pair.title }}</h3>
        </div>

        <div class="pitch-pair-sides">
          <button
            v-for="side in [pair.left, pair.right]"
            :key="side.clip"
            type="button"
            class="pitch-side-btn"
            :class="{ playing: isPlaying(side.clip) }"
            :aria-label="'朗读 ' + side.word + ' ' + side.zh + ' ' + side.pattern"
            :aria-pressed="isPlaying(side.clip)"
            @click="emit('play', side.clip)"
          >
            <span class="pitch-side-top">
              <strong lang="ja">{{ side.word }}</strong>
              <span class="pitch-side-zh">{{ side.zh }}</span>
              <AppIcon name="speaker" />
            </span>
            <PitchAccent :word="side.word" :reading="side.kana" />
            <small class="pitch-side-pattern">{{ side.pattern }}</small>
          </button>
        </div>

        <p class="pitch-pair-tip">{{ pair.tip }}</p>
      </article>
    </div>

    <div class="pitch-cta-wrap">
      <button
        type="button"
        class="btn primary pitch-quiz-cta"
        @click="emit('start-quiz')"
      >
        <AppIcon name="headphones" />
        {{ poolSize && poolSize > 30 ? `开始 10 题真声听辨测（${poolSize} 词动态题库）` : "开始 10 题真声听辨测" }}
      </button>
    </div>
  </section>
</template>

<style scoped lang="scss">
@use "../../styles/mixins" as *;

.pitch-clinic {
  display: grid;
  gap: 16px;
  min-width: 0;
}
.pitch-class-grid,
.pitch-pair-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  min-width: 0;
}
@media (max-width: 680px) {
  .pitch-class-grid,
  .pitch-pair-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
.pitch-class-card,
.pitch-pair-card {
  display: grid;
  gap: 10px;
  align-content: start;
  padding: 15px 16px;
  border-radius: var(--radius-lg);
  background: var(--surface);
  border: 1px solid var(--border);
  min-width: 0;
}
.pitch-class-head,
.pitch-pair-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  min-width: 0;
}
.pitch-class-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 10px;
  border-radius: var(--radius-full);
  background: var(--accent-soft);
  color: var(--accent-text);
  font-size: var(--font-size-caption);
  font-weight: 660;
  white-space: nowrap;
}
.pitch-class-card[data-pitch-class="atamadaka"] .pitch-class-badge,
.pitch-class-badge:is(.is-atamadaka, .is-head, .pitch-atamadaka, [data-pitch-class="atamadaka"], [data-class="atamadaka"]) {
  background: var(--warm-soft);
  color: var(--warm);
}
.pitch-class-card[data-pitch-class="nakadaka"] .pitch-class-badge,
.pitch-class-badge:is(.is-nakadaka, .is-mid, .pitch-nakadaka, [data-pitch-class="nakadaka"], [data-class="nakadaka"]) {
  background: var(--positive-soft);
  color: var(--positive);
}
.pitch-class-card[data-pitch-class="odaka"] .pitch-class-badge,
.pitch-class-badge:is(.is-odaka, .is-tail, .pitch-odaka, [data-pitch-class="odaka"], [data-class="odaka"]) {
  background: var(--purple-soft);
  color: var(--purple);
}
.pitch-class-desc {
  margin: 0;
  font-size: var(--font-size-sm);
  line-height: 1.55;
  color: var(--text-secondary);
}
.pitch-class-samples {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.pitch-sample-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 40px;
  padding: 6px 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-subtle);
  background: var(--surface-subtle);
  color: var(--text-primary);
  font-family: var(--sans-ja);
  font-size: var(--font-size-control);
  font-weight: 600;
  transition:
    background-color var(--dur-fast) var(--ease-standard),
    border-color var(--dur-fast) var(--ease-standard),
    color var(--dur-fast) var(--ease-standard);
}
.pitch-pair-reading {
  font-family: var(--sans-ja);
  font-size: var(--font-size-md);
  font-weight: 700;
  color: var(--accent-text);
}
.pitch-pair-sides {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  min-width: 0;
}
.pitch-side-btn {
  display: grid;
  gap: 4px;
  align-content: start;
  text-align: left;
  min-width: 0;
  min-height: 44px;
  padding: 10px 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-subtle);
  background: var(--surface-subtle);
  color: var(--text-primary);
  transition:
    background-color var(--dur-fast) var(--ease-standard),
    border-color var(--dur-fast) var(--ease-standard);
}
@include hover-only {
  .pitch-sample-btn:hover,
  .pitch-side-btn:hover {
    background: var(--surface-hover);
    border-color: var(--border-accent);
  }
}
.pitch-sample-btn:is(.playing, [aria-pressed="true"]),
.pitch-side-btn:is(.playing, [aria-pressed="true"]) {
  background: var(--accent-soft);
  border-color: var(--accent);
  color: var(--accent-text);
}
.pitch-pair-tip {
  margin: 0;
  padding-left: 10px;
  border-left: 2px solid var(--border-accent);
  font-size: var(--font-size-sm);
  line-height: 1.55;
  color: var(--text-secondary);
}
.pitch-quiz-cta {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  justify-self: center;
  min-height: 44px;
  padding: 0 22px;
  border-radius: var(--radius-full);
  background: var(--primary-fill);
  color: var(--text-on-accent);
  font-size: var(--font-size-control);
  font-weight: 650;
  white-space: nowrap;
  transition: background-color var(--dur-fast) var(--ease-standard);
}
@include hover-only {
  .pitch-quiz-cta:hover {
    background: var(--primary-hover);
  }
}
:is(.pitch-sample-btn, .pitch-side-btn, .pitch-quiz-cta):focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
@media (max-width: 340px) {
  .pitch-class-card,
  .pitch-pair-card {
    padding: 12px;
  }
  .pitch-pair-sides {
    gap: 6px;
  }
  .pitch-side-btn {
    padding: 8px 9px;
  }
}
</style>
