<script setup>
import { computed, nextTick, ref, watch } from "vue";
import AppIcon from "./AppIcon.vue";
import { storyClipId, storyRef } from "../stores/courseStore.js";
import { uiState } from "../stores/useAppStore.ts";
import { stopSound } from "../stores/useAudioStore.ts";
import { storyNames } from "../services/readerViews.js";
import { aud, mixedText, passageText, sourceUrl } from "../utils/text.js";

const dialogRef = ref(null);
const payload = computed(() => uiState.studyDialog);
const lookupShortcut =
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || "")
    ? "⌘ K"
    : "Ctrl K";

const titles = {
  spoken: "口语对照",
  reply: "接话练习",
  tips: "学习提示",
  keys: "键盘快捷键",
};

const title = computed(() => (payload.value ? titles[payload.value.tool] || "" : ""));

const spokenData = computed(() => {
  const p = payload.value;
  if (!p || p.tool !== "spoken") return null;
  const row = typeof N5_SPOKEN !== "undefined" ? N5_SPOKEN[p.n] : null;
  if (!row) return null;
  const [s, j, formal, tip] = row;
  const story = typeof STORIES !== "undefined" ? STORIES[s] : null;
  if (!story) return null;
  const [jp, zh] = story.lines[j];
  return {
    labelHtml: mixedText("朋友之间 · " + story.label),
    casualHtml: passageText(jp) + aud("s" + s + "-" + j, "听原句"),
    formalHtml:
      passageText(formal) + aud("s" + s + "-" + (90 + j), "听礼貌说法"),
    zhHtml: mixedText(zh),
    tipHtml: mixedText(tip),
  };
});

const replyData = computed(() => {
  const p = payload.value;
  if (!p || p.tool !== "reply") return null;
  const scene = storyRef(p.n)?.story;
  const prompt = scene?.reply;
  if (!prompt) return null;
  const [j, task] = prompt;
  const lines = scene.lines;
  const role = scene.roles?.[j + 1] || storyNames[(j + 1) % 2];
  const display = (jp) =>
    "<span>" + passageText(jp, [], uiState.showRuby) + "</span>";
  return {
    promptHtml: mixedText(scene.cue ? "你是" + role + "，" + scene.cue : task),
    lineHtml: display(lines[j][0]) + aud(storyClipId(p.n, j), "听对方说"),
    answerHtml:
      display(lines[j + 1][0]) + aud(storyClipId(p.n, j + 1), "听参考回答"),
    zhHtml: mixedText(lines[j + 1][1]),
  };
});

const tipsData = computed(() => {
  const p = payload.value;
  if (!p || p.tool !== "tips") return null;
  const scene = storyRef(p.n)?.story;
  if (!scene) return null;
  const noteRaw = String(scene.note || "").trim();
  const tipRaw = String(scene.tip || "").trim();
  const showTip = Boolean(tipRaw) && tipRaw !== noteRaw;
  return {
    noteHtml: noteRaw ? mixedText(noteRaw) : "",
    tipHtml: showTip ? mixedText(tipRaw) : "",
    showSources: p.n === 0,
  };
});

watch(
  () => uiState.studyDialog,
  (next) => {
    const d = dialogRef.value;
    if (!d) return;
    if (next) {
      if (!d.open) d.showModal();
      nextTick(() => {
        if (!d.open) return;
        d.querySelector(".voice-close")?.focus({ preventScroll: true });
      });
    } else if (d.open) {
      d.close();
    }
  },
  { flush: "sync" },
);

function close() {
  uiState.studyDialog = null;
  if (dialogRef.value?.open) dialogRef.value.close();
}

function onBackdrop(e) {
  if (e.target === dialogRef.value) close();
}

function onClose() {
  uiState.studyDialog = null;
  stopSound();
}
</script>

<template>
  <dialog
    id="study-dialog"
    ref="dialogRef"
    aria-labelledby="tool-name"
    @click="onBackdrop"
    @close="onClose"
  >
    <div
      v-if="payload"
      :key="payload.tool + ':' + (payload.n ?? '')"
      class="tool-window"
      :data-book="payload.tool !== 'keys' ? '' : undefined"
    >
      <div class="voice-title">
        <h2 id="tool-name">{{ title }}</h2>
        <button
          type="button"
          class="voice-close"
          aria-label="关闭"
          data-do="dismiss-tool"
          @click="close"
        >
          <AppIcon name="close" />
        </button>
      </div>

      <div
        v-if="payload.tool === 'spoken' && spokenData"
        class="scene-tips spoken-pair"
      >
        <small v-html="spokenData.labelHtml"></small>
        <p lang="ja" v-html="spokenData.casualHtml"></p>
        <small>礼貌说法</small>
        <p lang="ja" v-html="spokenData.formalHtml"></p>
        <p v-html="spokenData.zhHtml"></p>
        <div class="focus-note" v-html="spokenData.tipHtml"></div>
      </div>

      <div
        v-else-if="payload.tool === 'reply' && replyData"
        class="scene-reply"
      >
        <p v-html="replyData.promptHtml"></p>
        <p lang="ja" v-html="replyData.lineHtml"></p>
        <details>
          <summary>参考回答</summary>
          <p lang="ja" v-html="replyData.answerHtml"></p>
          <small v-html="replyData.zhHtml"></small>
        </details>
      </div>

      <div
        v-else-if="payload.tool === 'tips' && tipsData"
        class="scene-tips"
      >
        <p v-if="tipsData.noteHtml" v-html="tipsData.noteHtml"></p>
        <p v-if="tipsData.tipHtml" v-html="tipsData.tipHtml"></p>
        <div v-if="tipsData.showSources" class="source-links">
          <a
            :href="sourceUrl + '/assets/data/starter/pdf/X_L01.pdf'"
            target="_blank"
            rel="noopener noreferrer"
          >《彩》问候练习 ↗</a>
          <a
            :href="sourceUrl + '/starter/audio/lesson1.html'"
            target="_blank"
            rel="noopener noreferrer"
          >基金会原声 ↗</a>
        </div>
      </div>

      <div v-else-if="payload.tool === 'keys'" class="scene-tips">
        <p>空格　播放或停止　　　Enter　继续</p>
        <p>← →　切换句子或词卡　　1–4　选择答案</p>
        <p>F　释义或原文　　R　假名　　T　译文</p>
        <p>S　收藏　　Esc　返回　　{{ lookupShortcut }}　查词　　?　快捷键</p>
      </div>
    </div>
  </dialog>
</template>
