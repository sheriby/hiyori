<script setup>
import { nextTick, ref, watch } from "vue";
import AppIcon from "./AppIcon.vue";
import {
  audioState,
  closeVoiceDialog,
  previewCastClip,
  resetDraftVoices,
  saveVoices,
  setDraftVolume,
  speeds,
  stopSound,
  toggleAutoReadDraft,
  toggleMuteDraft,
  voiceDialogState,
} from "../stores/useAudioStore.ts";

const dialogRef = ref(null);

const castSamples = [
  {
    key: "kohane",
    name: "心羽",
    role: "高一 · 主角",
    avatar: "assets/avatar-kohane.jpg",
    clip: "s0-4",
  },
  {
    key: "yuzuha",
    name: "柚叶",
    role: "高一 · 同桌",
    avatar: "assets/avatar-yuzuha.jpg",
    clip: "s0-5",
  },
  {
    key: "nanase",
    name: "七濑学姐",
    role: "社长 · 领读",
    avatar: "assets/avatar-nanase.jpg",
    clip: "s7-1",
  },
  {
    key: "hoshino",
    name: "星野老师",
    role: "顾问老师",
    avatar: "assets/avatar-hoshino.jpg",
    clip: "s15-5",
  },
];

function isPlayingCast(key) {
  return audioState.activePreview === "cast-" + key;
}

function onSpeedChange(v) {
  voiceDialogState.draft.speed = v;
  stopSound();
}

function onSubmit() {
  saveVoices();
  if (dialogRef.value?.open) dialogRef.value.close();
}

function close() {
  closeVoiceDialog();
  if (dialogRef.value?.open) dialogRef.value.close();
}

function onBackdrop(e) {
  if (e.target === dialogRef.value) close();
}

function onNativeClose() {
  if (voiceDialogState.open) closeVoiceDialog();
}

watch(
  () => voiceDialogState.open,
  (open) => {
    const d = dialogRef.value;
    if (!d) return;
    if (open) {
      if (!d.open) d.showModal();
      nextTick(() => {
        if (voiceDialogState.open && !d.open) d.showModal();
        d.querySelector(".voice-close")?.focus({ preventScroll: true });
      });
    } else if (d.open) {
      d.close();
    }
  },
  { flush: "sync" },
);
</script>

<template>
  <dialog
    id="voice-dialog"
    ref="dialogRef"
    aria-label="播放设置"
    @click="onBackdrop"
    @close="onNativeClose"
  >
    <form v-if="voiceDialogState.open" id="voice-form" @submit.prevent="onSubmit">
      <div class="voice-title">
        <h2>播放设置</h2>
        <button
          type="button"
          class="voice-close"
          data-do="close-voices"
          aria-label="关闭"
          @click="close"
        >
          <AppIcon name="close" />
        </button>
      </div>

      <div class="volume-row">
        <label for="voice-volume">音量</label>
        <button
          type="button"
          class="volume-mute"
          aria-label="静音"
          :title="voiceDialogState.draft.volume ? '静音' : '恢复音量'"
          :aria-pressed="String(voiceDialogState.draft.volume === 0)"
          @click="toggleMuteDraft"
        >
          <AppIcon name="speaker" />
        </button>
        <input
          id="voice-volume"
          type="range"
          min="0"
          max="100"
          :value="voiceDialogState.draft.volume"
          :style="{ '--level': voiceDialogState.draft.volume + '%' }"
          :aria-valuetext="voiceDialogState.draft.volume + '%'"
          @input="setDraftVolume(+$event.target.value)"
        />
        <output for="voice-volume">{{ voiceDialogState.draft.volume }}%</output>
      </div>

      <fieldset class="speed-group">
        <legend>常用语速</legend>
        <div class="speeds">
          <label v-for="v in speeds" :key="v">
            <input
              type="radio"
              name="speed"
              :value="v"
              :checked="voiceDialogState.draft.speed === v"
              @change="onSpeedChange(v)"
            />
            <span>{{ v }}×</span>
          </label>
        </div>
      </fieldset>

      <div class="playback-toggle">
        <div class="playback-toggle-copy">
          <strong>词卡自动朗读</strong>
          <span>翻开词卡时自动播放读音</span>
        </div>
        <button
          type="button"
          class="ios-switch"
          role="switch"
          aria-label="词卡自动朗读"
          :aria-checked="String(voiceDialogState.draftAutoRead)"
          @click="toggleAutoReadDraft"
        >
          <span class="ios-switch-thumb"></span>
        </button>
      </div>

      <section class="cast-audition" aria-label="角色试听">
        <div class="cast-head">
          <span>角色试听</span>
          <small>按当前语速与音量试听</small>
        </div>
        <div class="cast-grid">
          <button
            v-for="c in castSamples"
            :key="c.key"
            type="button"
            class="cast-chip"
            :class="{ playing: isPlayingCast(c.key) }"
            :aria-pressed="String(isPlayingCast(c.key))"
            :aria-label="'试听 ' + c.name"
            @click="previewCastClip(c.clip, c.key)"
          >
            <img :src="c.avatar" :alt="c.name" class="cast-avatar" />
            <span class="cast-meta">
              <strong>{{ c.name }}</strong>
              <small>{{ c.role }}</small>
            </span>
            <span class="cast-play" aria-hidden="true">
              <template v-if="isPlayingCast(c.key)">■</template>
              <AppIcon v-else name="play" />
            </span>
          </button>
        </div>
      </section>

      <div class="voice-actions">
        <button type="button" class="reset-voices" @click="resetDraftVoices">
          恢复默认
        </button>
        <button class="btn primary" type="submit">保存设置</button>
      </div>
    </form>
  </dialog>
</template>
