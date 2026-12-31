<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import AppIcon from "./AppIcon.vue";
import { useDialogFocus } from "../composables/useDialogFocus.ts";
import { storyClipId, storyRef } from "../stores/courseStore.ts";
import { uiState } from "../stores/useAppStore.ts";
import { stopSound } from "../stores/useAudioStore.ts";
import { storyNames } from "../services/readerViews.ts";
import { aud, mixedText, passageText, sourceUrl } from "../utils/text.ts";

const dialogRef = ref<HTMLDialogElement | null>(null);
const payload = computed(() => uiState.studyDialog);
const {
  captureTrigger,
  focusInitial,
  onKeydown: onDialogKeydown,
  restoreFocus,
} = useDialogFocus(dialogRef, { initialFocusSelector: ".voice-close" });

const isApple =
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad|iPod/i.test(
    (navigator as any).userAgentData?.platform ||
      navigator.platform ||
      navigator.userAgent ||
      "",
  );
const isTauri =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

const modKey = isApple ? "⌘" : "Ctrl";
const shiftKey = isApple ? "⇧" : "Shift";

const shortcutGroups = computed(() => [
  {
    heading: "学习与答题",
    items: [
      { keys: ["Space"], label: "翻卡或播放 / 停止朗读" },
      { keys: ["Enter"], label: "确认、提交活用、下一题或记住了" },
      { keys: ["1–4"], label: "词卡四档评分（再练 / 模糊 / 记住 / 简单）或选择答案" },
      { keys: [modKey, "Z"], label: "撤销上一次词卡评分" },
      { keys: ["←", "→"], label: "切换句子、翻页或评定词卡" },
    ],
  },
  {
    heading: "影读、显示与收藏",
    items: [
      { keys: ["G"], label: "开启 / 关闭影读跟读模式" },
      { keys: ["L"], label: "开启 / 关闭单句循环复读" },
      { keys: ["F"], label: "翻转词卡或显示原文" },
      { keys: ["R"], label: "切换假名注音模式" },
      { keys: ["T"], label: "显示或隐藏译文" },
      { keys: ["S"], label: "收藏词条、例句或课文" },
    ],
  },
  {
    heading: "查词与导航",
    items: [
      { keys: ["/"], label: "聚焦当前页搜索框（目录 / 词汇书 / 词性指南 / 收藏 / 词典）" },
      { keys: [modKey, "K"], label: "打开日中查词（选中文本直查）" },
      { keys: ["Esc"], label: "关闭弹窗、收起拆句、返回活用配置或返回" },
      { keys: ["?"], label: "打开快捷键一览" },
      ...(isTauri
        ? [
            { keys: [modKey, shiftKey, "R"], label: "全局切换假名注音" },
            { keys: [modKey, shiftKey, "B"], label: "同步与备份" },
          ]
        : []),
    ],
  },
]);

const titles: Record<string, string> = {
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
  const display = (jp: string) =>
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

const descId = computed(() => {
  const p = payload.value;
  if (!p) return undefined;
  if (p.tool === "spoken" && spokenData.value) return "study-dialog-desc";
  if (p.tool === "reply" && replyData.value) return "study-dialog-desc";
  if (p.tool === "tips" && tipsData.value) return "study-dialog-desc";
  if (p.tool === "keys") return "study-dialog-desc";
  return undefined;
});

watch(
  () => uiState.studyDialog,
  (next) => {
    const d = dialogRef.value;
    if (!d) return;
    if (next) {
      if (!d.open) {
        captureTrigger();
        d.showModal();
      }
      nextTick(() => focusInitial());
    } else if (d.open) {
      d.close();
      restoreFocus();
    }
  },
  { flush: "sync" },
);

function close() {
  uiState.studyDialog = null;
  if (dialogRef.value?.open) dialogRef.value.close();
  restoreFocus();
}

function onBackdrop(e: MouseEvent) {
  if (e.target === dialogRef.value) close();
}

function onClose() {
  uiState.studyDialog = null;
  stopSound();
  restoreFocus();
}
</script>

<template>
  <dialog
    id="study-dialog"
    ref="dialogRef"
    tabindex="-1"
    aria-labelledby="tool-name"
    :aria-describedby="descId"
    @click="onBackdrop"
    @keydown="onDialogKeydown"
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
        <small id="study-dialog-desc" v-html="spokenData.labelHtml"></small>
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
        <p id="study-dialog-desc" v-html="replyData.promptHtml"></p>
        <p lang="ja" v-html="replyData.lineHtml"></p>
        <details>
          <summary>参考回答</summary>
          <p lang="ja" v-html="replyData.answerHtml"></p>
          <small v-html="replyData.zhHtml"></small>
        </details>
      </div>

      <div
        v-else-if="payload.tool === 'tips' && tipsData"
        id="study-dialog-desc"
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

      <div v-else-if="payload.tool === 'keys'" class="key-guide" data-no-lookup>
        <span id="study-dialog-desc" class="study-sr-only">
          桌面键盘快捷键一览，按 Tab 键切换按钮，按 Esc 键关闭并返回原位置。
        </span>
        <section
          v-for="group in shortcutGroups"
          :key="group.heading"
          class="key-group"
        >
          <h3>{{ group.heading }}</h3>
          <dl class="key-list">
            <div
              v-for="item in group.items"
              :key="item.label"
              class="key-row"
            >
              <dt class="key-combo">
                <kbd v-for="k in item.keys" :key="k">{{ k }}</kbd>
              </dt>
              <dd>{{ item.label }}</dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  </dialog>
</template>

<style scoped lang="scss">
.study-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}

.key-guide {
  display: grid;
  gap: 14px;
  max-height: min(68vh, 560px);
  overflow-y: auto;
  padding-right: 4px;
}

.key-group {
  display: grid;
  gap: 6px;
}

.key-group + .key-group {
  padding-top: 12px;
  border-top: 1px solid var(--line);
}

.key-group h3 {
  margin: 0;
  font-size: var(--font-size-caption);
  font-weight: 600;
  color: var(--muted);
  letter-spacing: 0.02em;
}

.key-list {
  display: grid;
  gap: 6px;
  margin: 0;
}

.key-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 28px;
}

.key-combo {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: none;
}

.key-combo kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: 24px;
  padding: 0 7px;
  border: 1px solid var(--line-dark);
  border-radius: var(--radius-xs);
  background: var(--surface-raised);
  color: var(--ink);
  font: 600 12px/1 var(--sans);
  font-variant-numeric: tabular-nums;
}

.key-row dd {
  margin: 0;
  font-size: var(--font-size-control);
  line-height: 1.45;
  color: var(--subtle-text);
  text-align: right;
}
</style>
