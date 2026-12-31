<script setup lang="ts">
import { computed } from "vue";
import AppIcon from "./AppIcon.vue";
import { pickCompletionNote } from "../domain/studyCelebration.ts";
import { mixedText, pad, passageText } from "../utils/text.ts";
import { LESSONS } from "../stores/courseStore.ts";
import { db, stageRef } from "../stores/useAppStore.ts";
import { audioState, sceneIds, toggleAudio } from "../stores/useAudioStore.ts";
import { answerExplanation } from "../services/studyFlow.ts";

function renderQuizText(text: unknown): string {
  const s = String(text || "");
  return /\{[^|{}]+\|[^{}]+\}/.test(s) ? passageText(s) : mixedText(s);
}

function decodeHtmlEntities(s: unknown): string {
  return String(s || "")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/&amp;/g, "&");
}

function renderReadingHtml(rawReading: unknown): string {
  if (!rawReading) return "";
  return String(rawReading)
    .split(/<br\s*\/?>/gi)
    .map((segment) => {
      const normalized = decodeHtmlEntities(
        segment.replace(
          /<ruby>([^<]*)<rt>([^<]*)<\/rt><\/ruby>/gi,
          "{$1|$2}",
        ),
      );
      return renderQuizText(normalized);
    })
    .join("<br>");
}

const props = withDefaults(
  defineProps<{
    session: Record<string, any>;
    training?: boolean;
    emptyTitle?: string;
    actions: Array<Record<string, any>>;
    kind?: string;
    stage?: number;
  }>(),
  {
    training: false,
    emptyTitle: "暂时没有到期训练",
    kind: "",
    stage: undefined,
  },
);

const total = computed(() => props.session?.qs?.length || 0);

const errors = computed(() => {
  const qs: any[] = props.session?.qs || [];
  const answers: any[] = props.session?.answers || [];
  const list: Array<{
    index: number;
    num: string;
    prompt: string;
    reading: string;
    clip: string;
    input: any;
    answer: any;
    why: string;
  }> = [];
  qs.forEach((q, i) => {
    const answer = props.training ? q.answer : q.ans;
    const input = props.training ? q.input : answers[i];
    const ok = props.training ? Boolean(q.ok) : answer === input;
    if (ok) return;
    const prompt = q.mode === "order" ? q.hint : q.stem;
    const reading = !props.training && q.reading ? renderReadingHtml(q.reading) : "";
    const clip =
      q.clip ||
      (q.w != null
        ? "w" + q.w
        : q.media != null && LESSONS[q.media]
          ? sceneIds(q.media).join(",")
          : "");
    list.push({
      index: i,
      num: pad(i + 1),
      prompt,
      reading,
      clip,
      input,
      answer,
      why: q.why ? answerExplanation(q) : "",
    });
  });
  return list;
});

const correct = computed(() => total.value - errors.value.length);

const scorePct = computed(() =>
  total.value ? (correct.value / total.value) * 100 : 0,
);

const completionNote = computed(() => {
  if (!total.value) return null;
  return pickCompletionNote({
    kind: props.kind || (props.training ? "drill" : props.session?.type || "quiz"),
    stage: props.stage ?? props.session?.stage ?? stageRef.value,
    score: correct.value,
    total: total.value,
    streak: Object.keys(db?.days || {}).length,
  });
});

const normalizedActions = computed<Array<Record<string, any>>>(() => {
  if (!total.value) {
    let list: Array<Record<string, any>> = props.actions.map((act) => ({ ...act }));
    if (props.training) {
      list = list.filter((act) => act.do !== "drill-again");
    }
    if (list.length) {
      list[0].primary = true;
    }
    return list;
  }

  const list: Array<Record<string, any>> = props.actions.map((act) => ({
    ...act,
    primary: Boolean(act.primary),
  }));

  const retry = list.find((act) => act.do === "drill-retry");
  if (retry) {
    for (const act of list) {
      act.primary = false;
    }
    retry.primary = true;
  }

  const wrong = list.find((act) => act.do === "wrong");
  if (wrong) {
    wrong.label = "全部错题重练";
    const primaryCount = list.filter((act) => act.primary).length;
    if (!errors.value.length || primaryCount > 1) {
      wrong.primary = false;
    }
  }

  if (list.length && !list.some((act) => act.primary)) {
    list[list.length - 1].primary = true;
  }

  return list;
});

const emit = defineEmits<{ (e: "action", actDo: string): void }>();

function isPlaying(clip: string): boolean {
  return (
    !audioState.activePreview &&
    Boolean(clip) &&
    (audioState.activeClip === clip || audioState.activeAudio === clip)
  );
}

function hrefFor(href: unknown): string {
  const target = String(href || "");
  return target.startsWith("#") ? target : "#" + target;
}
</script>

<template>
  <div class="panel studybox session-result" data-vue-managed="1">
    <template v-if="!total">
      <h2>{{ emptyTitle }}</h2>
      <div class="actions center">
        <template
          v-for="(act, idx) in normalizedActions"
          :key="(act.type || 'link') + ':' + (act.do || act.href || '') + ':' + idx"
        >
          <button
            v-if="act.type === 'button'"
            type="button"
            class="btn"
            :class="{ primary: act.primary }"
            :data-do="act.do"
            @click="emit('action', act.do)"
          >{{ act.label }}</button>
          <a
            v-else
            class="btn"
            :class="{ primary: act.primary }"
            :href="hrefFor(act.href)"
          >{{ act.label }}</a>
        </template>
      </div>
    </template>

    <template v-else>
      <div class="session-summary">
        <div class="score-ring" :style="{ '--score': scorePct + '%' }">
          <strong>{{ correct }}<small>{{ " / " + total }}</small></strong>
        </div>
        <h2>{{ errors.length ? "练习完成" : "全部答对" }}</h2>
        <div v-if="completionNote" class="celebration-note">
          <img
            class="celebration-avatar"
            :src="completionNote.avatar"
            :alt="completionNote.speaker"
            width="36"
            height="36"
            loading="lazy"
            decoding="async"
          />
          <div class="celebration-copy">
            <p class="celebration-jp" lang="ja">{{ completionNote.jp }}</p>
            <p class="celebration-zh">
              <span class="celebration-speaker">{{ completionNote.speaker }}</span>
              <span aria-hidden="true">·</span>
              <span>{{ completionNote.zh }}</span>
            </p>
          </div>
        </div>
        <details v-if="errors.length" open>
          <summary>错题回顾 · {{ errors.length }}</summary>
          <article v-for="err in errors" :key="err.index">
            <div>
              <span>{{ err.num }}</span>
              <strong v-html="renderQuizText(err.prompt)"></strong>
              <button
                v-if="err.clip"
                type="button"
                class="linkbtn"
                :class="{ playing: isPlaying(err.clip) }"
                :data-do="'audio:' + err.clip"
                data-vue-managed="1"
                aria-label="重听"
                :aria-pressed="isPlaying(err.clip)"
                @click.stop="toggleAudio(err.clip.split(','))"
              ><AppIcon name="speaker" /></button>
            </div>
            <p v-if="err.reading" class="result-reading" lang="ja" v-html="err.reading"></p>
            <p>
              <template v-if="err.input">
                <del v-html="renderQuizText(err.input)"></del>{{ " → " }}
              </template>
              <b v-html="renderQuizText(err.answer)"></b>
            </p>
            <small v-if="err.why" v-html="mixedText(err.why)"></small>
          </article>
        </details>
      </div>

      <div class="actions center">
        <template
          v-for="(act, idx) in normalizedActions"
          :key="(act.type || 'link') + ':' + (act.do || act.href || '') + ':' + idx"
        >
          <button
            v-if="act.type === 'button'"
            type="button"
            class="btn"
            :class="{ primary: act.primary }"
            :data-do="act.do"
            @click="emit('action', act.do)"
          >{{ act.label }}</button>
          <a
            v-else
            class="btn"
            :class="{ primary: act.primary }"
            :href="hrefFor(act.href)"
          >{{ act.label }}</a>
        </template>
      </div>
    </template>
  </div>
</template>

<style scoped lang="scss">
.result-reading {
  margin: 4px 0 6px;
  color: var(--subtle-text);
  font-size: var(--font-size-body);
  line-height: 1.65;
}
.celebration-note {
  display: flex;
  align-items: center;
  gap: var(--gap-md);
  max-width: 460px;
  margin: var(--gap-md) auto var(--gap-xs);
  padding: var(--gap-xs) var(--gap-xs);
  text-align: left;
  background: transparent;
}
.celebration-avatar {
  width: 36px;
  height: 36px;
  flex: none;
  border-radius: var(--radius-full);
  object-fit: cover;
  border: 1px solid var(--border);
}
.celebration-copy {
  min-width: 0;
}
.celebration-jp {
  margin: 0;
  font-family: var(--sans-ja);
  font-size: var(--font-size-control);
  color: var(--text-primary);
  line-height: 1.55;
}
.celebration-zh {
  margin: 2px 0 0;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--gap-xs);
  font-size: var(--font-size-caption);
  color: var(--text-muted);
  line-height: 1.45;
}
.celebration-speaker {
  font-weight: 600;
  color: var(--text-secondary);
}
</style>
