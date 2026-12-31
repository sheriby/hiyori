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
