<script setup>
import { computed, nextTick, ref, watch } from "vue";
import AppIcon from "./AppIcon.vue";
import { wordLabel } from "../utils/text.js";
import {
  audioState,
  cast,
  castGroups,
  closeVoiceDialog,
  pickVoiceTone,
  resetDraftVoices,
  saveVoices,
  selectVoiceRole,
  setDraftVolume,
  speeds,
  stopSound,
  toggleMuteDraft,
  toneLabel,
  useVoiceForRole,
  voiceDialogState,
} from "../stores/useAudioStore.ts";

const dialogRef = ref(null);
const roleList = [
  ["reader", "领读"],
  ["a", "对话 A"],
  ["b", "对话 B"],
];
const roleLabels = Object.fromEntries(roleList);
const styleById = new Map(cast.map((v) => [v.id, v]));
const castGroupEntries = [...castGroups.entries()];

const styleOf = (id) =>
  styleById.get(id) || cast[0] || { id, name: "", tone: "" };

const isPreviewingDialog = computed(
  () => audioState.activePreview === "dialog",
);

function pickedId(name, variants) {
  return voiceDialogState.picks[name] ?? variants[0]?.id;
}

function isPicked(name, variants, id) {
  return pickedId(name, variants) === id;
}

function isAssigned(name, variants) {
  return voiceDialogState.draft[voiceDialogState.role] === pickedId(name, variants);
}

function isAuditioning(id) {
  return audioState.activePreview === "style-" + id;
}

function useAriaLabel(name, variants) {
  const id = pickedId(name, variants);
  const label = isAssigned(name, variants) ? "已选用" : "选用";
  return (
    label +
    " " +
    name +
    " " +
    toneLabel(styleOf(id)) +
    " · " +
    roleLabels[voiceDialogState.role]
  );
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
        d.querySelector(".voice-roles button")?.focus({ preventScroll: true });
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
    aria-label="声线设置与音量"
    @click="onBackdrop"
    @close="onNativeClose"
  >
    <form v-if="voiceDialogState.open" id="voice-form" @submit.prevent="onSubmit">
      <div class="voice-title">
        <div>
          <span>VOICEVOX</span>
          <h2>声线试听</h2>
        </div>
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

      <div class="voice-roles">
        <button
          v-for="[key, label] in roleList"
          :key="key"
          type="button"
          :data-role="key"
          :aria-pressed="String(voiceDialogState.role === key)"
          :title="
            styleOf(voiceDialogState.draft[key]).name +
            ' · ' +
            toneLabel(styleOf(voiceDialogState.draft[key]))
          "
          @click="selectVoiceRole(key)"
        >
          <small>{{ label }}</small>
          <strong v-html="wordLabel(styleOf(voiceDialogState.draft[key]).name)"></strong>
          <span>{{ toneLabel(styleOf(voiceDialogState.draft[key])) }}</span>
        </button>
      </div>

      <div class="voice-tools">
        <button type="button" class="reset-voices" @click="resetDraftVoices">
          恢复默认声线
        </button>
        <button
          type="button"
          :aria-expanded="String(voiceDialogState.showOptions)"
          @click="voiceDialogState.showOptions = !voiceDialogState.showOptions"
        >
          {{ voiceDialogState.showOptions ? "返回试听" : "播放设置" }}
        </button>
      </div>

      <div class="voice-options" :hidden="!voiceDialogState.showOptions">
        <fieldset>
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
      </div>

      <div class="voice-grid" :hidden="voiceDialogState.showOptions">
        <section v-for="([name, variants], idx) in castGroupEntries" :key="name">
          <div>
            <strong lang="ja" v-html="wordLabel(name)"></strong>
            <button
              type="button"
              :data-use="idx"
              :disabled="isAssigned(name, variants)"
              :aria-label="useAriaLabel(name, variants)"
              @click="useVoiceForRole(name, variants)"
            >
              {{ isAssigned(name, variants) ? "已选用" : "选用" }}
            </button>
          </div>
          <div class="voice-tones">
            <button
              v-for="v in variants"
              :key="v.id"
              type="button"
              :data-do="'audition:' + v.id"
              :title="name + ' · ' + v.tone"
              :aria-label="'试听 ' + name + ' ' + toneLabel(v)"
              :class="{
                chosen: isPicked(name, variants, v.id),
                playing: isAuditioning(v.id),
              }"
              :aria-pressed="String(isAuditioning(v.id))"
              @click="pickVoiceTone(name, v.id)"
            >
              <i>
                <template v-if="isAuditioning(v.id)">■</template>
                <AppIcon v-else name="play" />
              </i>
              {{ toneLabel(v) }}
            </button>
          </div>
        </section>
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

      <div class="voice-actions">
        <button
          type="button"
          class="section-link"
          :class="{ playing: isPreviewingDialog }"
          :aria-pressed="String(isPreviewingDialog)"
          data-do="preview:dialog"
        >
          <template v-if="isPreviewingDialog">■ 停止试听</template>
          <template v-else><AppIcon name="headphones" />试听对话</template>
        </button>
        <button class="btn primary" type="submit">保存设置</button>
      </div>
    </form>
  </dialog>
</template>
