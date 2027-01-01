<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from "vue";
import { mixedText, passageText, ruby } from "../../utils/text.ts";

interface ClozeBlank {
  num: number;
  opts: string[];
  ans: number;
  why: string;
}

interface ClozeData {
  title: string;
  author: string;
  segments: Array<{ text?: string; blank?: number }>;
  blanks: ClozeBlank[];
  zh: string;
}

const props = defineProps<{
  cloze: ClozeData;
  savedAnswers?: Record<number, number>;
}>();

const emit = defineEmits<{
  (e: "update:savedAnswers", value: Record<number, number>): void;
}>();

const activeBlank = ref<number>(props.cloze.blanks[0]?.num ?? 1);
const answers = reactive<Record<number, number>>({ ...(props.savedAnswers || {}) });
const showZh = ref(false);
const feedbackRef = ref<HTMLElement | null>(null);
const nextRowRef = ref<HTMLElement | null>(null);

function syncAnswersMap(source?: Record<number, number>) {
  const next = source || {};
  for (const k of Object.keys(answers)) {
    if (!(k in next)) delete answers[Number(k)];
  }
  for (const [k, v] of Object.entries(next)) {
    if (answers[Number(k)] !== v) answers[Number(k)] = v;
  }
}

watch(
  () => props.cloze,
  (nextCloze) => {
    activeBlank.value = nextCloze?.blanks?.[0]?.num ?? 1;
    showZh.value = false;
    syncAnswersMap(props.savedAnswers);
  },
);

watch(
  () => props.savedAnswers,
  (saved) => {
    syncAnswersMap(saved);
  },
  { deep: true },
);

const activeItem = computed(
  () => props.cloze.blanks.find((b) => b.num === activeBlank.value) || null,
);
const doneCount = computed(() => Object.keys(answers).length);

function slotState(num: number) {
  const pick = answers[num];
  const item = props.cloze.blanks.find((b) => b.num === num);
  return {
    "is-active": activeBlank.value === num,
    "is-right": pick != null && item != null && pick === item.ans,
    "is-wrong": pick != null && item != null && pick !== item.ans,
  };
}

function slotLabelHtml(num: number) {
  const pick = answers[num];
  const item = props.cloze.blanks.find((b) => b.num === num);
  if (pick == null || !item) return `(${num})`;
  return ruby(item.opts[pick]);
}

function pickOpt(num: number, optIdx: number) {
  if (answers[num] != null) return;
  answers[num] = optIdx;
  emit("update:savedAnswers", { ...answers });
  nextTick(() => {
    (nextRowRef.value || feedbackRef.value)?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
  });
}

function choiceClass(item: ClozeBlank, optIdx: number) {
  const pick = answers[item.num];
  if (pick == null) return "";
  if (optIdx === item.ans) return "correct";
  if (optIdx === pick) return "incorrect";
  return "is-dimmed";
}

function resetAll() {
  for (const k of Object.keys(answers)) delete answers[Number(k)];
  activeBlank.value = props.cloze.blanks[0]?.num ?? 1;
  showZh.value = false;
  emit("update:savedAnswers", {});
}

const nextUnanswered = computed<number | null>(() => {
  const blanks = props.cloze.blanks;
  const curIdx = blanks.findIndex((b) => b.num === activeBlank.value);
  for (let i = 1; i < blanks.length; i++) {
    const candidate = blanks[(curIdx + i) % blanks.length];
    if (answers[candidate.num] == null) return candidate.num;
  }
  return null;
});

function goNextUnanswered() {
  if (nextUnanswered.value != null) activeBlank.value = nextUnanswered.value;
}

function renderSegmentHtml(text: string): string {
  return String(text || "")
    .split("\n")
    .map((line) => (line ? passageText(line) : ""))
    .join("<br>");
}

defineExpose({ resetAll });
</script>

<template>
  <div class="cloze-sheet">
    <div class="cloze-left">
      <section class="lesson-rule cloze-paper">
        <p class="sheet-count" data-no-lookup>文章文法 · 已答 {{ doneCount }} / {{ cloze.blanks.length }}</p>
        <h2 lang="ja" v-html="passageText(cloze.title)"></h2>
        <div class="cloze-text jp" lang="ja">
          <template v-for="(seg, idx) in cloze.segments" :key="idx">
            <span v-if="seg.text" v-html="renderSegmentHtml(seg.text)"></span>
            <button
              v-else-if="seg.blank != null"
              type="button"
              class="cloze-blank"
              :class="slotState(seg.blank)"
              @click="activeBlank = seg.blank"
              v-html="slotLabelHtml(seg.blank)"
            ></button>
          </template>
        </div>
        <p class="cloze-author" lang="ja" data-no-lookup v-html="ruby(cloze.author)"></p>
      </section>

      <div class="cloze-zh" data-no-lookup>
        <button type="button" class="linkbtn" @click="showZh = !showZh">
          {{ showZh ? "收起译文" : doneCount === cloze.blanks.length ? "查看完整译文" : "提前查看译文" }}
        </button>
        <p v-if="showZh">{{ cloze.zh }}</p>
      </div>
    </div>

    <section v-if="activeItem" class="sheet-task cloze-right" data-no-lookup>
      <div class="cloze-head">
        <strong>空位（{{ activeItem.num }}）</strong>
        <div class="cloze-nav">
          <button
            v-for="b in cloze.blanks"
            :key="b.num"
            type="button"
            class="cloze-dot"
            :class="slotState(b.num)"
            @click="activeBlank = b.num"
          >{{ b.num }}</button>
        </div>
      </div>
      <div class="sheet-choices" :class="{ 'is-answered': answers[activeItem.num] != null }">
        <button
          v-for="(opt, oi) in activeItem.opts"
          :key="oi"
          type="button"
          class="choice"
          :class="choiceClass(activeItem, oi)"
          :data-do="'answer:' + oi"
          :disabled="answers[activeItem.num] != null"
          @click.stop="pickOpt(activeItem.num, oi)"
        >
          <b>{{ "ABCD"[oi] }}</b>
          <span lang="ja" data-no-lookup v-html="ruby(opt)"></span>
        </button>
      </div>
      <div
        v-if="answers[activeItem.num] != null"
        ref="feedbackRef"
        class="speak-feedback"
        :class="answers[activeItem.num] === activeItem.ans ? 'is-right' : 'is-wrong'"
      >
        <p :class="answers[activeItem.num] === activeItem.ans ? 'sheet-right' : 'sheet-wrong'">
          {{ answers[activeItem.num] === activeItem.ans ? "回答正确" : "再对照上下文" }}
        </p>
        <p v-html="mixedText(activeItem.why)"></p>
      </div>
      <div
        v-if="answers[activeItem.num] != null && nextUnanswered != null"
        ref="nextRowRef"
        class="cloze-next-row"
      >
        <button
          type="button"
          class="btn primary"
          data-do="next"
          @click.stop="goNextUnanswered"
        >
          下一空（{{ nextUnanswered }}） →
        </button>
      </div>
    </section>
  </div>
</template>

<style scoped lang="scss">
@use "mixins" as *;

.cloze-sheet {
  display: grid;
  gap: var(--gap-md);
  padding-top: 8px;
}

.cloze-right .sheet-choices.is-answered .choice.is-dimmed {
  padding: 8px 14px;
  opacity: 0.48;
  font-size: 14px;
}

.cloze-left {
  display: grid;
  gap: var(--gap-md);
  align-content: start;
}

.cloze-next-row {
  display: flex;
  justify-content: flex-end;
  margin-top: 14px;
}

@media (min-width: 961px) {
  .cloze-sheet {
    grid-column: 1 / -1;
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    gap: var(--sheet-gap, 20px);
    height: 100%;
    min-height: 0;
  }

  .cloze-left,
  .cloze-right {
    background: var(--surface);
    border: 1px solid var(--sheet-line, var(--border));
    border-radius: 18px;
    padding: var(--sheet-pad, 24px);
    min-width: 0;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    @include sleek-scrollbar;
  }

  .cloze-left .cloze-paper {
    padding: 0;
  }

  .cloze-left .cloze-zh {
    margin-top: 12px;
    padding-top: 12px;
    border-top: 1px solid var(--border);
  }
}

.cloze-text {
  font-size: var(--font-size-body);
  line-height: 2.35;
  color: var(--text-primary);
}

.cloze-blank {
  display: inline-block;
  min-height: 0;
  min-width: 0;
  height: auto;
  margin: 0 2px;
  padding: 0 6px;
  border: 0;
  border-bottom: 2px solid var(--border-strong);
  border-radius: 4px 4px 0 0;
  background: var(--surface-raised);
  color: var(--accent-text);
  font-size: 0.9em;
  font-weight: 600;
  line-height: 1.4;
  vertical-align: baseline;

  &.is-active {
    border-bottom-color: var(--accent);
    background: var(--accent-soft);
  }

  &.is-right {
    border-bottom-color: var(--positive);
    background: var(--positive-soft);
    color: var(--positive);
  }

  &.is-wrong {
    border-bottom-color: var(--negative);
    background: var(--negative-soft);
    color: var(--negative);
  }

  :deep(ruby) {
    padding-top: 0.56em;
  }
}

.cloze-author {
  margin: 0;
  text-align: right;
  font-size: var(--font-size-caption);
  color: var(--text-muted);
}

.cloze-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.cloze-nav {
  display: flex;
  gap: 6px;
}

.cloze-dot {
  position: relative;
  width: 30px;
  height: 30px;
  min-height: 0;
  min-width: 0;
  padding: 0;
  border-radius: 50%;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 600;

  &::after {
    content: "";
    position: absolute;
    inset: -5px;
  }

  &.is-active {
    border-color: var(--accent);
    color: var(--accent-text);
    background: var(--accent-soft);
  }

  &.is-right {
    border-color: var(--positive-border);
    background: var(--positive-soft);
    color: var(--positive);
  }

  &.is-wrong {
    border-color: var(--negative-border);
    background: var(--negative-soft);
    color: var(--negative);
  }
}

.cloze-zh {
  display: grid;
  justify-items: start;
  gap: 6px;

  p {
    margin: 0;
    font-size: var(--font-size-sm);
    line-height: 1.65;
    color: var(--text-secondary);
    white-space: pre-line;
  }
}
</style>
