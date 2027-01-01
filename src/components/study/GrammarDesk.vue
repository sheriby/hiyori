<script setup lang="ts">
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import AppIcon from "../AppIcon.vue";
import CompareTablesCard from "./CompareTablesCard.vue";
import GrammarPointView from "./GrammarPointView.vue";
import PackGrammarSheet from "./PackGrammarSheet.vue";
import { getGrammarEntry } from "../../domain/grammarGuide/index.ts";
import { goBackOr, resolveBackTarget } from "../../router/navHistory";
import { esc, mixedText, pad, passageText, plain, wordLabel } from "../../utils/text.ts";
import {
  episodes, GRAMMAR, isPreviewStage, LESSONS, levelOf, localId, offsets, owners,
  packForLesson, packForStage, packLocalLesson, passageClips, passageId, PLAN, sections, storyClips, unitName,
} from "../../stores/courseStore.ts";
import { db, platformMobileRef, progressVersion, uiState } from "../../stores/useAppStore.ts";
import { audioState, isPreviewClip, stopSound } from "../../stores/useAudioStore.ts";
import { applicationTitle, flowLabels, runSectionPhase, stepUrl } from "../../services/studyFlow.ts";
import { explainFocus, groupTest } from "../../features/quiz/quizLogic.ts";
import { usePageBook } from "../../composables/usePageBook.ts";

const props = withDefaults(
  defineProps<{
    mode: string;
    lessonId?: number;
    section?: number | null;
    grammarId?: number;
    session?: Record<string, any> | null;
    inLessonWorkspace?: boolean;
  }>(),
  {
    lessonId: 0,
    section: null,
    grammarId: 0,
    session: null,
    inLessonWorkspace: false,
  },
);

const VERB_FORMS = [
  ["買う", "買います", "買わない", "買って", "買った"],
  ["書く", "書きます", "書かない", "書いて", "書いた"],
  ["泳ぐ", "泳ぎます", "泳がない", "泳いで", "泳いだ"],
  ["話す", "話します", "話さない", "話して", "話した"],
  ["待つ", "待ちます", "待たない", "待って", "待った"],
  ["死ぬ", "死にます", "死なない", "死んで", "死んだ"],
  ["遊ぶ", "遊びます", "遊ばない", "遊んで", "遊んだ"],
  ["読む", "読みます", "読まない", "読んで", "読んだ"],
  ["帰る", "帰ります", "帰らない", "帰って", "帰った"],
  ["行く", "行きます", "行かない", "行って", "行った"],
  ["食べる", "食べます", "食べない", "食べて", "食べた"],
  ["見る", "見ます", "見ない", "見て", "見た"],
  ["する", "します", "しない", "して", "した"],
  ["来る", "来ます", "来ない", "来て", "来た"],
];

const router = useRouter();
const backTarget = computed(() => resolveBackTarget("/grammar", "语法手册"));
function handleBack() {
  goBackOr(router, "/grammar");
}

const examplesBodyRef = ref<HTMLElement | null>(null);

// --- Episode / First / Application modes ---
const deskLessonId = computed(() => (props.mode === "first" ? 0 : props.lessonId));
const activeSection = computed(() => props.section ?? uiState.patternIndex);
const showExplainNav = computed(() => props.section == null);

const explainNav = computed(() => {
  const i = deskLessonId.value;
  const rows = sections[i] || [];
  const labels = rows.map(({ scene, label }) => (scene ? applicationTitle(scene) : label));
  const count = PLAN[i]?.length || 0;
  const n = activeSection.value;
  return { labels, count, n, sceneTarget: n < count ? n : uiState.lastSceneIndex };
});

function onSelectPattern(idx: number) {
  const i = deskLessonId.value;
  if (!sections[i]?.[idx] || idx === uiState.patternIndex) return;
  if (!sections[i][idx].scene) uiState.lastSceneIndex = idx;
  uiState.patternIndex = idx;
  stopSound();
}

const firstData = computed(() => {
  if (props.mode !== "first" || typeof FIRST_PATTERNS === "undefined") return null;
  const n = activeSection.value;
  const pt = FIRST_PATTERNS[n];
  if (!pt) return null;
  const g = PLAN[0]?.[n]?.[1]?.[0];
  const examples = pt.examples.map(([s, j, hit, why]: [number, number, string, string]) => {
    const [jp, zh] = STORIES[s].lines[j];
    return { jpHtml: passageText(jp, [hit]), zh, whyHtml: mixedText(why), clip: `s${s}-${j}` };
  });
  return { pt, g, contrasts: pt.contrast.split("　") as string[], examples };
});

const episodeData = computed(() => {
  if (props.mode !== "episode") return null;
  const i = props.lessonId;
  const n = activeSection.value;
  const story = episodes(i)[n];
  const k = passageId(i, n);
  const lines: any[] = story?.lines ?? PASSAGES[k];
  const focus = story?.focus ?? PASSAGE_FOCUS[k];
  const gs: number[] = PLAN[i]?.[n]?.[1] || [];
  const examples = gs.flatMap((g, index) => {
    const term = focus[index];
    const j = lines.findIndex(([jp]) => plain(jp).includes(term));
    const [jp, zh] = lines[j];
    const clip = story ? storyClips(i * 6 + n)[j] : passageClips(k)[j];
    return [
      { jpHtml: passageText(jp, term ? [term] : []), zh, clip, whyHtml: "" },
      { jpHtml: passageText(GRAMMAR[g][3]), zh: GRAMMAR[g][2], clip: "g" + g, whyHtml: "" },
    ];
  });
  return { story, gs, examples };
});

const appData = computed(() => {
  if (props.mode !== "application") return null;
  const i = props.lessonId;
  const n = activeSection.value;
  const scene = sections[i]?.[n]?.scene;
  if (!scene) return null;
  const s = i * 6 + n;
  const j = scene.reading ? scene.split[0] : scene.reply[0];
  const indices = scene.reading ? [j] : [j, j + 1];
  const pref = packForLesson(i)?.prefix || "";
  return {
    scene,
    title: showExplainNav.value ? scene.label : applicationTitle(scene),
    chunks: scene.reading ? scene.split[1].split("/") : [],
    examples: indices.map((k) => {
      const [jp, zh] = scene.lines[k];
      return { jpHtml: passageText(jp), zh, clip: `${pref}s${s}-${k}` };
    }),
  };
});

const pagedDeck = computed(() => {
  if (props.mode === "first" && firstData.value) {
    return {
      book: "rule-" + activeSection.value,
      title: "课文例句",
      count: firstData.value.examples.length,
      audioLabel: "播放例句",
      showWhy: true,
      examples: firstData.value.examples,
    };
  }
  if (props.mode === "episode" && episodeData.value) {
    return {
      book: `grammar-${props.lessonId}-${activeSection.value}`,
      title: "原句与例句",
      count: null,
      audioLabel: "朗读",
      showWhy: false,
      examples: episodeData.value.examples,
    };
  }
  return null;
});

const { turn } = usePageBook(examplesBodyRef, () => [
  props.mode, deskLessonId.value, activeSection.value, platformMobileRef.value,
]);

// --- Lesson-legacy mode ---
const legacyData = computed(() => {
  if (props.mode !== "lesson-legacy") return null;
  const i = props.lessonId;
  const focus = typeof FOCUS !== "undefined" ? FOCUS[i] : null;
  if (!focus || !LESSONS[i]) return null;
  const [j, expr] = focus;
  const [sentence, zh] = LESSONS[i][3][j];
  const gi = LESSONS[i][2];
  const g = GRAMMAR[gi];
  const explained = explainFocus(i);
  const pair = typeof PAIRS !== "undefined" ? PAIRS[i] : null;
  const pairLinks = pair
    ? pair[4].map((id: number) => {
        const gid = offsets[owners.l[i]].g + id;
        const [pat, desc, gzh, gjp] = GRAMMAR[gid];
        return { gid, pat, desc, zh: gzh, jp: gjp };
      })
    : [];
  const rec = typeof RECALL !== "undefined" ? RECALL[i] : null;
  let recallInfo = null;
  if (rec) {
    const [previous, note, line = FOCUS[previous][0], rg] = rec;
    const [rjp, rzh] =
      rg == null ? LESSONS[previous][3][line] : [GRAMMAR[rg][3], GRAMMAR[rg][2]];
    recallInfo = {
      summary: `回听 ${unitName(previous)} · ${LESSONS[previous][0]}`,
      jpHtml: passageText(rjp),
      zh: rzh,
      clip: rg == null ? `l${previous}-${line}` : `g${rg}`,
      note,
    };
  }
  return { j, expr, sentence, zh, gi, g, explained, pair, pairLinks, recallInfo };
});

// --- Standalone point mode ---
const pointRow = computed(() =>
  props.mode === "point" ? GRAMMAR[props.grammarId] || null : null,
);
const pointGuideEntry = computed(() =>
  props.mode === "point" && props.grammarId >= 0
    ? getGrammarEntry(localId("g", props.grammarId), owners.g[props.grammarId] ?? 0)
    : null,
);

// --- Shared helpers ---
function isStarred(id: string) {
  void progressVersion.value;
  return Boolean(db?.stars?.includes(id));
}

function isClipPlaying(clipId: string) {
  return (
    !audioState.activePreview &&
    Boolean(clipId) &&
    (audioState.activeClip === clipId || audioState.activeAudio === clipId)
  );
}

function starAttrs(id: string, cls = "linkbtn") {
  const on = isStarred(id);
  return {
    type: "button" as const,
    class: [cls, { on }],
    "data-do": "star:" + id,
    "aria-label": on ? "取消收藏" : "收藏",
    "aria-pressed": on,
  };
}

function hasAudio(clipId: string) {
  return Boolean(clipId) && !isPreviewClip(clipId);
}

const showPointVerbTable = computed(
  () => (owners.g[props.grammarId] ?? 0) === 0 && props.grammarId >= 30 && props.grammarId <= 56,
);

const lessonHasAudio = computed(() => {
  const stage = owners.l[props.lessonId] ?? 0;
  return !isPreviewStage(stage);
});

const deskCompareTables = computed(() => {
  if (props.mode === "episode") {
    const pack = packForLesson(props.lessonId);
    return (
      episodeData.value?.story?.compareTables ||
      pack?.lessonCompareTables?.[packLocalLesson(props.lessonId)] ||
      []
    );
  }
  if (props.mode === "lesson-legacy") {
    const pack = packForLesson(props.lessonId);
    return pack?.lessonCompareTables?.[packLocalLesson(props.lessonId)] || [];
  }
  if (props.mode === "point" && !pointGuideEntry.value) {
    const stage = owners.g[props.grammarId] ?? 0;
    const pack = packForStage(stage);
    if (!pack || !Array.isArray(pack.stories)) return [];
    const localG = localId("g", props.grammarId);
    const match = pack.stories.find(
      (st: any) =>
        Array.isArray(st?.grammar) &&
        st.grammar.includes(localG) &&
        Array.isArray(st?.compareTables) &&
        st.compareTables.length > 0,
    );
    return match?.compareTables || [];
  }
  return [];
});

function audioAttrs(clipId: string, label = "播放发音") {
  const playing = isClipPlaying(clipId);
  return {
    type: "button" as const,
    class: ["linkbtn", { playing }],
    "data-do": "audio:" + clipId,
    "data-vue-managed": "1",
    "aria-label": label,
    "aria-pressed": playing,
  };
}
</script>

<template>
  <!-- Mode 1: Authored CoursePack grammar -->
  <PackGrammarSheet
    v-if="mode === 'pack'"
    :lesson-id="lessonId"
    :section="section"
    :grammar-id="grammarId"
    :session="session"
    :in-lesson-workspace="inLessonWorkspace"
  />

  <!-- Mode 2: Episode / First / Application grammar desk -->
  <div
    v-else-if="
      (mode === 'first' && firstData) ||
      (mode === 'episode' && episodeData) ||
      (mode === 'application' && appData)
    "
    class="narrow wide-study grammar-desk"
    :class="{ application: mode === 'application' }"
    data-vue-managed="1"
  >
    <div class="rule-column">
      <div v-if="showExplainNav" class="explain-nav" role="group" aria-label="文法">
        <div class="explain-types">
          <button
            type="button"
            class="btn"
            :class="{ chosen: explainNav.n < explainNav.count }"
            :data-do="'pattern:' + explainNav.sceneTarget"
            :aria-pressed="explainNav.n < explainNav.count"
            @click.stop="onSelectPattern(explainNav.sceneTarget)"
          >情景讲解</button>
          <button
            type="button"
            class="btn"
            :class="{ chosen: explainNav.n === explainNav.count }"
            :data-do="'pattern:' + explainNav.count"
            :aria-pressed="explainNav.n === explainNav.count"
            @click.stop="onSelectPattern(explainNav.count)"
          >{{ explainNav.labels[explainNav.count] }}</button>
          <button
            type="button"
            class="btn"
            :class="{ chosen: explainNav.n === explainNav.count + 1 }"
            :data-do="'pattern:' + (explainNav.count + 1)"
            :aria-pressed="explainNav.n === explainNav.count + 1"
            @click.stop="onSelectPattern(explainNav.count + 1)"
          >{{ explainNav.labels[explainNav.count + 1] }}</button>
        </div>
        <div v-if="explainNav.n < explainNav.count" class="story-tabs pattern-tabs">
          <button
            v-for="(label, j) in explainNav.labels.slice(0, explainNav.count)"
            :key="j"
            type="button"
            class="btn"
            :class="{ chosen: explainNav.n === j }"
            :data-do="'pattern:' + j"
            :aria-pressed="explainNav.n === j"
            @click.stop="onSelectPattern(j)"
          >{{ label }}</button>
        </div>
      </div>

      <section v-if="mode === 'first' && firstData" class="panel rule">
        <div class="panel-head">
          <h2 v-html="mixedText(firstData.pt.title)"></h2>
          <button v-bind="starAttrs('g' + firstData.g)"><AppIcon name="bookmark" /></button>
        </div>
        <strong class="pattern-form" v-html="mixedText(firstData.pt.formula)"></strong>
        <p v-html="mixedText(firstData.pt.rule)"></p>
        <div class="contrast">
          <p v-for="(part, pi) in firstData.contrasts" :key="pi" v-html="mixedText(part)"></p>
        </div>
      </section>

      <section v-else-if="mode === 'episode' && episodeData" class="panel rule">
        <template v-for="g in episodeData.gs" :key="g">
          <div class="panel-head">
            <h2 v-html="mixedText(GRAMMAR[g][0])"></h2>
            <button v-bind="starAttrs('g' + g)"><AppIcon name="bookmark" /></button>
          </div>
          <p v-html="mixedText(GRAMMAR[g][1])"></p>
        </template>
        <div
          v-if="episodeData.story?.tip"
          class="contrast"
          v-html="mixedText(episodeData.story.tip)"
        ></div>
        <CompareTablesCard
          v-if="deskCompareTables.length"
          :tables="deskCompareTables"
          :focus-pattern="episodeData.gs[0] != null ? GRAMMAR[episodeData.gs[0]]?.[0] || '' : ''"
        />
      </section>

      <section v-else-if="mode === 'application' && appData" class="panel rule">
        <h2 v-html="esc(appData.title)"></h2>
        <p v-if="appData.scene.reading" class="chunked" lang="ja">
          <span v-for="(chunk, ci) in appData.chunks" :key="ci" v-html="passageText(chunk)"></span>
        </p>
        <p v-else v-html="esc(appData.scene.cue)"></p>
        <div
          class="contrast"
          v-html="mixedText(appData.scene.explanation || appData.scene.speech)"
        ></div>
      </section>

      <div v-if="!platformMobileRef" class="actions story-next">
        <template v-if="!showExplainNav">
          <button type="button" class="btn" data-do="section-reading" @click="runSectionPhase('section-reading', groupTest)">回到课文</button>
          <button
            v-if="mode === 'application' && appData?.scene.reading"
            type="button"
            class="btn primary"
            data-do="start-section"
            @click="runSectionPhase('start-section', groupTest)"
          >阅读理解</button>
          <button v-else-if="!lessonHasAudio" type="button" class="btn primary" data-do="start-section" @click="runSectionPhase('start-section', groupTest)">
            本节测验<AppIcon name="arrow" />
          </button>
          <button v-else type="button" class="btn primary" data-do="section-listen" @click="runSectionPhase('section-listen', groupTest)">
            本节盲听<AppIcon v-if="mode !== 'application'" name="arrow" />
          </button>
        </template>
        <template v-else>
          <a class="btn" :href="'#lesson/' + deskLessonId + '/' + explainNav.n">回到课文</a>
          <a
            v-if="explainNav.n === explainNav.labels.length - 1"
            class="btn primary"
            :href="'#' + stepUrl(deskLessonId, 3)"
          >{{ flowLabels[3] }}<AppIcon name="arrow" /></a>
          <button
            v-else
            type="button"
            class="btn primary"
            :data-do="'pattern:' + (explainNav.n + 1)"
            @click.stop="onSelectPattern(explainNav.n + 1)"
          >{{ explainNav.labels[explainNav.n + 1] }}<AppIcon name="arrow" /></button>
        </template>
      </div>
    </div>

    <section v-if="pagedDeck" class="panel examples" :data-book="pagedDeck.book">
      <div class="book-title">
        <h3>
          {{ pagedDeck.title }}<template v-if="pagedDeck.count != null"> <small>{{ pagedDeck.count }}</small></template>
        </h3>
        <div class="page-turn">
          <button type="button" data-do="turn:-1" aria-label="上一页" @click.stop="turn(-1)">
            <AppIcon name="chev" />
          </button>
          <span aria-live="polite"></span>
          <button type="button" data-do="turn:1" aria-label="下一页" @click.stop="turn(1)">
            <AppIcon name="chev" />
          </button>
        </div>
      </div>
      <div ref="examplesBodyRef" class="page-body example-deck">
        <article v-for="(ex, j) in (pagedDeck.examples as any[])" :key="j">
          <small>{{ pad(j + 1) }}</small>
          <div>
            <div class="jp" lang="ja">
              <span v-html="ex.jpHtml"></span>
              <button v-if="hasAudio(ex.clip)" v-bind="audioAttrs(ex.clip, pagedDeck.audioLabel)"><AppIcon name="speaker" /></button>
            </div>
            <p v-html="esc(ex.zh)"></p>
            <p v-if="pagedDeck.showWhy" class="hint" v-html="ex.whyHtml"></p>
          </div>
        </article>
      </div>
    </section>

    <section v-else-if="mode === 'application' && appData" class="panel examples">
      <h3>{{ appData.scene.reading ? "原句" : "对话原声" }}</h3>
      <div class="page-body example-deck">
        <article v-for="(ex, j) in appData.examples" :key="j">
          <div>
            <div class="jp" lang="ja">
              <span v-html="ex.jpHtml"></span>
              <button v-if="hasAudio(ex.clip)" v-bind="audioAttrs(ex.clip, '朗读')"><AppIcon name="speaker" /></button>
            </div>
            <p v-html="esc(ex.zh)"></p>
          </div>
        </article>
      </div>
    </section>

    <div v-if="platformMobileRef" class="actions story-next">
      <template v-if="!showExplainNav">
        <button type="button" class="btn" data-do="section-reading" @click="runSectionPhase('section-reading', groupTest)">回到课文</button>
        <button
          v-if="mode === 'application' && appData?.scene.reading"
          type="button"
          class="btn primary"
          data-do="start-section"
          @click="runSectionPhase('start-section', groupTest)"
        >阅读理解</button>
        <button v-else-if="!lessonHasAudio" type="button" class="btn primary" data-do="start-section" @click="runSectionPhase('start-section', groupTest)">
          本节测验<AppIcon name="arrow" />
        </button>
        <button v-else type="button" class="btn primary" data-do="section-listen" @click="runSectionPhase('section-listen', groupTest)">
          本节盲听<AppIcon v-if="mode !== 'application'" name="arrow" />
        </button>
      </template>
      <template v-else>
        <a class="btn" :href="'#lesson/' + deskLessonId + '/' + explainNav.n">回到课文</a>
        <a
          v-if="explainNav.n === explainNav.labels.length - 1"
          class="btn primary"
          :href="'#' + stepUrl(deskLessonId, 3)"
        >{{ flowLabels[3] }}<AppIcon name="arrow" /></a>
        <button
          v-else
          type="button"
          class="btn primary"
          :data-do="'pattern:' + (explainNav.n + 1)"
          @click.stop="onSelectPattern(explainNav.n + 1)"
        >{{ explainNav.labels[explainNav.n + 1] }}<AppIcon name="arrow" /></button>
      </template>
    </div>
  </div>

  <!-- Mode 3: Legacy single-lesson grammar -->
  <div
    v-else-if="mode === 'lesson-legacy' && legacyData"
    class="narrow wide-study grammar-desk"
    data-vue-managed="1"
  >
    <div class="rule-column">
      <section class="panel rule">
        <div class="panel-head">
          <h2 lang="ja" v-html="mixedText(legacyData.g[0])"></h2>
          <button v-bind="starAttrs('g' + legacyData.gi)"><AppIcon name="bookmark" /></button>
        </div>
        <div class="dialogline">
          <div>
            <div
              class="jp"
              lang="ja"
              v-html="passageText(legacyData.sentence, [legacyData.expr], false)"
            ></div>
            <p class="hint" v-html="esc(legacyData.zh)"></p>
          </div>
          <button v-if="hasAudio(`l${lessonId}-${legacyData.j}`)" v-bind="audioAttrs(`l${lessonId}-${legacyData.j}`)"><AppIcon name="speaker" /></button>
        </div>
        <p v-html="mixedText(legacyData.explained)"></p>
        <p v-if="legacyData.explained !== legacyData.g[1]" v-html="esc(legacyData.g[1])"></p>
        <CompareTablesCard
          v-if="deskCompareTables.length"
          :tables="deskCompareTables"
          :focus-pattern="legacyData.g[0]"
        />
      </section>

      <div v-if="!platformMobileRef" class="actions story-next">
        <button type="button" class="btn" :data-do="'try-focus:' + lessonId">练习原句</button>
        <a class="btn primary" :href="'#' + stepUrl(lessonId, 3)">
          {{ flowLabels[3] }}<AppIcon name="arrow" />
        </a>
      </div>
    </div>

    <section class="panel grammar-links">
      <template v-if="legacyData.pair">
        <div class="compare">
          <h3 v-html="esc(legacyData.pair[0])"></h3>
          <p lang="ja" v-html="passageText(legacyData.pair[1])"></p>
          <p lang="ja" v-html="passageText(legacyData.pair[2])"></p>
          <small v-html="esc(legacyData.pair[3])"></small>
        </div>
        <details class="phonetics">
          <summary>相关语法 · {{ legacyData.pairLinks.length }}</summary>
          <div v-for="item in legacyData.pairLinks" :key="item.gid" class="related">
            <strong v-html="esc(item.pat)"></strong>
            <p v-html="mixedText(item.desc)"></p>
            <div lang="ja">
              <span style="display: contents" v-html="passageText(item.jp)"></span>
              <button v-if="hasAudio('g' + item.gid)" v-bind="audioAttrs('g' + item.gid)"><AppIcon name="speaker" /></button>
            </div>
            <small v-html="esc(item.zh)"></small>
          </div>
        </details>
      </template>

      <details v-if="legacyData.recallInfo" class="phonetics recall">
        <summary v-html="esc(legacyData.recallInfo.summary)"></summary>
        <div class="usage">
          <div lang="ja">
            <span style="display: contents" v-html="legacyData.recallInfo.jpHtml"></span>
            <button v-if="hasAudio(legacyData.recallInfo.clip)" v-bind="audioAttrs(legacyData.recallInfo.clip, '回听旧课')"><AppIcon name="speaker" /></button>
          </div>
          <small v-html="esc(legacyData.recallInfo.zh)"></small>
        </div>
        <p v-html="esc(legacyData.recallInfo.note)"></p>
      </details>

      <details class="phonetics">
        <summary>再看一个例句</summary>
        <p lang="ja">
          <span style="display: contents" v-html="passageText(legacyData.g[3])"></span>
          <button v-if="hasAudio('g' + legacyData.gi)" v-bind="audioAttrs('g' + legacyData.gi)"><AppIcon name="speaker" /></button>
        </p>
        <p v-html="esc(legacyData.g[2])"></p>
      </details>
    </section>

    <div v-if="platformMobileRef" class="actions story-next">
      <button type="button" class="btn" :data-do="'try-focus:' + lessonId">练习原句</button>
      <a class="btn primary" :href="'#' + stepUrl(lessonId, 3)">
        {{ flowLabels[3] }}<AppIcon name="arrow" />
      </a>
    </div>
  </div>

  <!-- Mode 4: Standalone grammar point (#point/:g) -->
  <GrammarPointView
    v-else-if="mode === 'point' && pointGuideEntry"
    :grammar-id="grammarId"
    :stage="owners.g[grammarId] ?? 0"
  />
  <div v-else-if="mode === 'point' && pointRow" class="narrow" data-vue-managed="1">
    <a
      class="back"
      :href="'#' + backTarget.href"
      :aria-label="'返回' + backTarget.label"
      @click.prevent="handleBack"
    ><AppIcon name="arrow" />{{ backTarget.label }}</a>
    <div class="titleline">
      <div class="heading">
        <h1>语法研习</h1>
        <span class="en">{{ levelOf("g", grammarId) }} · {{ pad(localId("g", grammarId) + 1) }}</span>
      </div>
    </div>
    <div class="panel">
      <div class="panel-head">
        <h2 v-html="mixedText(pointRow[0])"></h2>
        <button v-bind="starAttrs('g' + grammarId, 'round')"><AppIcon name="bookmark" /></button>
      </div>
      <p v-html="mixedText(pointRow[1])"></p>
      <div class="dialogline">
        <div>
          <div class="jp" v-html="passageText(pointRow[3])"></div>
          <p class="hint" v-html="esc(pointRow[2])"></p>
        </div>
        <button v-if="hasAudio('g' + grammarId)" v-bind="audioAttrs('g' + grammarId)"><AppIcon name="speaker" /></button>
      </div>

      <details v-if="showPointVerbTable" class="phonetics">
        <summary>动词变形速查</summary>
        <p>一类动词按词尾变化。二类动词去掉最后的「る」再接词尾。三类动词「する、来る」要单独记。</p>
        <div class="table-scroll">
          <table>
            <thead>
              <tr><th>辞书形</th><th>ます形</th><th>ない形</th><th>て形</th><th>た形</th></tr>
            </thead>
            <tbody>
              <template v-for="(row, ri) in VERB_FORMS" :key="ri">
                <tr v-if="ri === 0 || ri === 10 || ri === 12">
                  <th colspan="5">
                    {{ ri === 0 ? "一类 · 五段" : ri === 10 ? "二类 · 一段" : "三类 · 不规则" }}
                  </th>
                </tr>
                <tr>
                  <td v-for="(word, wi) in row" :key="wi" lang="ja" v-html="wordLabel(word, row[0])"></td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
        <p>「行く」的て形是「行って」。来る读 くる，来ます读 きます，来ない读 こない。</p>
      </details>

      <CompareTablesCard
        v-if="deskCompareTables.length"
        :tables="deskCompareTables"
        :focus-pattern="pointRow[0]"
      />

      <div class="above">
        <a class="btn primary" :href="'#quiz/point/' + grammarId">
          练习这个语法点<AppIcon name="arrow" />
        </a>
      </div>
    </div>
  </div>
</template>
