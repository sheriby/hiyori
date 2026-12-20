<script setup>
import { computed } from "vue";
import AppIcon from "./AppIcon.vue";
import { esc, mixedText, pad, passageText } from "../utils/text.js";

function renderQuizText(text) {
  const s = String(text || "");
  return /\{[^|{}]+\|[^{}]+\}/.test(s) ? passageText(s) : mixedText(s);
}
import { audioState, toggleAudio } from "../stores/useAudioStore.ts";
import { answerExplanation } from "../services/studyFlow.js";

const props = defineProps({
  session: {
    type: Object,
    required: true,
  },
  training: {
    type: Boolean,
    default: false,
  },
  emptyTitle: {
    type: String,
    default: "暂时没有到期训练",
  },
  actions: {
    type: Array,
    required: true,
  },
});

const total = computed(() => props.session?.qs?.length || 0);

const errors = computed(() => {
  const qs = props.session?.qs || [];
  const answers = props.session?.answers || [];
  const list = [];
  qs.forEach((q, i) => {
    const answer = props.training ? q.answer : q.ans;
    const input = props.training ? q.input : answers[i];
    const ok = props.training ? Boolean(q.ok) : answer === input;
    if (ok) return;
    const prompt = q.mode === "order" ? q.hint : q.stem;
    const clip = q.clip || (q.w != null ? "w" + q.w : "");
    list.push({
      index: i,
      num: pad(i + 1),
      prompt,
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

const normalizedActions = computed(() => {
  if (!total.value) {
    let list = props.actions.map((act) => ({ ...act }));
    if (props.training) {
      list = list.filter((act) => act.do !== "drill-again");
    }
    if (list.length) {
      list[0].primary = true;
    }
    return list;
  }

  const list = props.actions.map((act) => ({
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

function isPlaying(clip) {
  return (
    !audioState.activePreview &&
    Boolean(clip) &&
    (audioState.activeClip === clip || audioState.activeAudio === clip)
  );
}

function hrefFor(href) {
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
                :aria-pressed="String(isPlaying(err.clip))"
                @click.stop="toggleAudio(err.clip.split(','))"
              ><AppIcon name="speaker" /></button>
            </div>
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
