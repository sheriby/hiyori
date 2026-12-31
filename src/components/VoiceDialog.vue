<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import AppIcon from "./AppIcon.vue";
import { platform } from "../stores/useAppStore.ts";
import { useDialogFocus } from "../composables/useDialogFocus.ts";
import {
  audioState,
  closeVoiceDialog,
  previewCastClip,
  previewKeyboardSoundDraft,
  resetDraftVoices,
  saveVoices,
  setDraftVolume,
  setKeyboardHapticDraft,
  setKeyboardSoundStyleDraft,
  setKeyboardSoundVolumeDraft,
  setPlaybackRate,
  speeds,
  toggleAutoReadDraft,
  toggleKeyboardSoundDraft,
  toggleMuteDraft,
  voiceDialogState,
} from "../stores/useAudioStore.ts";

const dialogRef = ref<HTMLDialogElement | null>(null);
const {
  captureTrigger,
  focusInitial,
  onKeydown: onDialogKeydown,
  restoreFocus,
} = useDialogFocus(dialogRef, {
  initialFocusSelector: ".voice-close",
});
const isMobile = computed(() => platform.mobile);
const hapticOptions = [
  ["off", "关"],
  ["light", "轻"],
  ["medium", "中"],
  ["strong", "强"],
] as const;
const soundStyleOptions = [
  ["ios", "iOS 哒哒"],
  ["crisp", "清脆轴"],
  ["thock", "麻将音"],
  ["wood", "柔和木"],
] as const;

const castSamples = [
  {
    key: "kohane",
    name: "心羽",
    avatar: "assets/avatar-kohane.jpg",
    clip: "s0-2",
  },
  {
    key: "yuzuha",
    name: "柚叶",
    avatar: "assets/avatar-yuzuha.jpg",
    clip: "s0-3",
  },
  {
    key: "nanase",
    name: "七濑学姐",
    avatar: "assets/avatar-nanase.jpg",
    clip: "s2-4",
  },
  {
    key: "miori",
    name: "美织",
    avatar: "assets/avatar-miori.jpg",
    clip: "s2-5",
  },
  {
    key: "teacher_f",
    name: "星野老师",
    avatar: "assets/avatar-hoshino.jpg",
    clip: "s1-3",
  },
  {
    key: "shopkeeper",
    name: "木下先生",
    avatar: "assets/avatar-kinoshita.jpg",
    clip: "s13-2",
  },
];

function isPlayingCast(key: string) {
  return audioState.activePreview === "cast-" + key;
}

function onSpeedChange(v: number) {
  voiceDialogState.draft.speed = v;
  setPlaybackRate(v);
}

function onSubmit() {
  saveVoices();
  if (dialogRef.value?.open) dialogRef.value.close();
  restoreFocus();
}

function close() {
  closeVoiceDialog();
  if (dialogRef.value?.open) dialogRef.value.close();
  restoreFocus();
}

function onBackdrop(e: MouseEvent) {
  if (e.target === dialogRef.value) close();
}

function onNativeClose() {
  if (voiceDialogState.open) closeVoiceDialog();
  restoreFocus();
}

watch(
  () => voiceDialogState.open,
  (open) => {
    const d = dialogRef.value;
    if (!d) return;
    if (open) {
      if (!d.open) {
        captureTrigger();
        d.showModal();
      }
      nextTick(() => {
        if (voiceDialogState.open && !d.open) {
          captureTrigger();
          d.showModal();
        }
        focusInitial();
      });
    } else if (d.open) {
      d.close();
      restoreFocus();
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
    @keydown="onDialogKeydown"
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
          :aria-pressed="voiceDialogState.draft.volume === 0"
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
          @input="setDraftVolume(+($event.target as HTMLInputElement).value)"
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
            <span>{{ v === 1 ? "1.0×" : v + "×" }}</span>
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
          :aria-checked="voiceDialogState.draftAutoRead"
          @click="toggleAutoReadDraft"
        >
          <span class="ios-switch-thumb"></span>
        </button>
      </div>

      <section v-if="isMobile" class="kb-feedback-group" aria-label="内置键盘手感">
        <div class="kb-head">
          <span>内置键盘手感</span>
          <small>罗马音键盘音效与振动</small>
        </div>
        <div class="kb-card">
          <div class="kb-row">
            <strong>按键音效</strong>
            <button
              type="button"
              class="ios-switch"
              role="switch"
              aria-label="按键音效"
              :aria-checked="voiceDialogState.draftKeyboard.sound"
              @click="toggleKeyboardSoundDraft"
            >
              <span class="ios-switch-thumb"></span>
            </button>
          </div>
          <div v-if="voiceDialogState.draftKeyboard.sound" class="kb-haptic-row">
            <span>音效风格</span>
            <div class="kb-haptic-pills" role="radiogroup" aria-label="键盘音效风格">
              <button
                v-for="[val, label] in soundStyleOptions"
                :key="val"
                type="button"
                role="radio"
                :aria-checked="voiceDialogState.draftKeyboard.soundStyle === val"
                :class="{ active: voiceDialogState.draftKeyboard.soundStyle === val }"
                @click="setKeyboardSoundStyleDraft(val)"
              >
                {{ label }}
              </button>
            </div>
          </div>
          <div v-if="voiceDialogState.draftKeyboard.sound" class="kb-vol-row">
            <label for="kb-sound-volume">音效音量</label>
            <input
              id="kb-sound-volume"
              type="range"
              min="0"
              max="100"
              :value="voiceDialogState.draftKeyboard.soundVolume"
              :style="{ '--level': voiceDialogState.draftKeyboard.soundVolume + '%' }"
              :aria-valuetext="voiceDialogState.draftKeyboard.soundVolume + '%'"
              @input="setKeyboardSoundVolumeDraft(+($event.target as HTMLInputElement).value)"
              @change="previewKeyboardSoundDraft"
            />
            <output for="kb-sound-volume">{{ voiceDialogState.draftKeyboard.soundVolume }}%</output>
          </div>
          <div class="kb-haptic-row">
            <span>按键振动</span>
            <div class="kb-haptic-pills" role="radiogroup" aria-label="按键振动强度">
              <button
                v-for="[val, label] in hapticOptions"
                :key="val"
                type="button"
                role="radio"
                :aria-checked="voiceDialogState.draftKeyboard.haptic === val"
                :class="{ active: voiceDialogState.draftKeyboard.haptic === val }"
                @click="setKeyboardHapticDraft(val)"
              >
                {{ label }}
              </button>
            </div>
          </div>
        </div>
      </section>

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
            :aria-pressed="isPlayingCast(c.key)"
            :aria-label="'试听 ' + c.name"
            @click="previewCastClip(c.clip, c.key)"
          >
            <img :src="c.avatar" :alt="c.name" class="cast-avatar" />
            <span class="cast-meta">
              <strong>{{ c.name }}</strong>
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
