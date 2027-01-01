<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import { useRoute } from "vue-router";
import AppIcon from "../AppIcon.vue";
import { esc, mixedText, passageText, plain } from "../../utils/text.ts";
import {
  cleanRuleHeading,
  cleanRuleTab,
  pointUrl,
  resolvePackTheme,
} from "../../utils/studyPackFormat.ts";
import {
  dialogueCount,
  episodes,
  isPreviewStage,
  localId,
  packForLesson,
  packLocalLesson,
} from "../../stores/courseStore.ts";
import {
  activity,
  db,
  platformMobileRef,
  progressVersion,
  rememberSection,
  uiState,
} from "../../stores/useAppStore.ts";
import { audioState, stopSound } from "../../stores/useAudioStore.ts";
import { n5ContentVersion } from "../../utils/n5ContentLoader.ts";
import { runSectionPhase } from "../../services/studyFlow.ts";
import { groupTest } from "../../features/quiz/quizLogic.ts";
import { pruneSliders, syncSlider } from "../../composables/useSegmentedSlider.ts";
import { getGrammarEntry } from "../../domain/grammarGuide/index.ts";
import {
  resolveLessonGrammarMapping,
  resolveMappingSpans,
} from "../../domain/lessonGrammarMap.ts";
import GrammarGuideBody from "./GrammarGuideBody.vue";
import CompareTablesCard from "./CompareTablesCard.vue";

const props = withDefaults(
  defineProps<{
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

const route = useRoute();
const sliderRef = ref<HTMLElement | null>(null);
const sheetBodyRef = ref<HTMLElement | null>(null);
const ruleIndex = ref(0);
const notesOpen = ref(!platformMobileRef.value);
const guideTab = ref("explain");

const dlgCount = computed(() => dialogueCount(props.lessonId));
const packSection = computed(() =>
  props.section != null && props.section >= 0 && props.section < dlgCount.value
    ? props.section
    : 0,
);
const sectionEpisodes = computed(() => {
  void n5ContentVersion.value;
  return episodes(props.lessonId);
});
const packStory = computed(() => {
  void n5ContentVersion.value;
  return sectionEpisodes.value[packSection.value] || null;
});
const packRules = computed(() => {
  void n5ContentVersion.value;
  return packStory.value?.rules || [];
});

watch(
  [
    () => props.lessonId,
    packSection,
    () => props.session,
    () => route.params.rule,
    () => route.fullPath,
  ],
  () => {
    const subParam = uiState.route === "lesson" ? uiState.sectionSub || String(route.params.sub || "") : "";
    const raw =
      uiState.route === "lesson"
        ? subParam !== ""
          ? Number(subParam)
          : props.session?.ruleIndex != null
            ? Number(props.session.ruleIndex)
            : 0
        : props.session
          ? props.session.ruleIndex
          : Number(route.params.rule ?? location.hash.split("/")[4]);
    const list = packRules.value;
    ruleIndex.value = Number.isInteger(raw) && list[raw] ? raw : 0;
  },
  { immediate: true, flush: "sync" },
);

watch([() => props.lessonId, packSection], () => {
  stopSound();
  nextTick(() => {
    sheetBodyRef.value?.scrollTo?.(0, 0);
    sheetBodyRef.value?.querySelector(".rule-main")?.scrollTo?.(0, 0);
    sheetBodyRef.value?.querySelector(".rule-examples")?.scrollTo?.(0, 0);
  });
});

watch([() => props.lessonId, packSection, ruleIndex, platformMobileRef], () => {
  notesOpen.value = !platformMobileRef.value;
});

watch([() => props.lessonId, packSection, ruleIndex], () => {
  guideTab.value = "explain";
});

const packRule = computed(() => packRules.value[ruleIndex.value] || null);
const packInfo = computed(() => packForLesson(props.lessonId));
const stageAudioAvailable = computed(() => !isPreviewStage(packInfo.value?.stage ?? 0));
const localLesson = computed(() => packLocalLesson(props.lessonId));
const lessonCompareTables = computed(
  () =>
    packStory.value?.compareTables ||
    packInfo.value?.lessonCompareTables?.[localLesson.value] ||
    [],
);
const packPrefix = computed(() => packInfo.value?.prefix || "");
const n5Mapping = computed(() =>
  packInfo.value?.stage === 0
    ? resolveLessonGrammarMapping(localLesson.value, packSection.value, ruleIndex.value, packInfo.value.stage)
    : null,
);
const resolvedGrammarId = computed(() =>
  packInfo.value?.stage === 0
    ? (n5Mapping.value?.g ?? null)
    : (packRule.value?.g ?? null),
);
const guideEntry = computed(() => {
  const g = resolvedGrammarId.value;
  if (g == null || g < 0) return null;
  const stage = packInfo.value?.stage ?? 0;
  return getGrammarEntry(stage === 0 ? g : localId("g", g), stage);
});

function cleanTab(raw: string) {
  return cleanRuleTab(raw);
}

const packRuleParts = computed(() => {
  const rule = packRule.value;
  if (!rule) return null;
  const [lead = "", ...notes] = rule.notes || [];
  const [form, ...intro] = lead.split("　");
  const heading = cleanRuleHeading(intro.length ? form : rule.tab);
  const explanation = intro.length ? intro.join("　") : lead;
  const topics = ruleIndex.value === 0 ? packStory.value?.topics || [] : [];
  const allNotes = [...notes, ...topics];
  const sourceIdx =
    n5Mapping.value?.line != null
      ? n5Mapping.value.line
      : packInfo.value?.stage === 0 && n5Mapping.value?.g === null
        ? -1
        : rule.source;
  const source = sourceIdx >= 0 ? packStory.value?.lines?.[sourceIdx] || null : null;
  const sourceClip =
    source != null
      ? `${packPrefix.value}s${6 * localLesson.value + packSection.value}-${sourceIdx}`
      : "";
  const sourcePhrase =
    n5Mapping.value?.highlight ||
    (packInfo.value?.stage === 0 && n5Mapping.value?.g === null ? "" : rule.phrase || "");
  const sourceHighlights =
    source != null && n5Mapping.value
      ? resolveMappingSpans(plain(source[0]), n5Mapping.value)
      : [];
  return {
    rule,
    heading,
    explanation,
    allNotes,
    source,
    sourceClip,
    sourcePhrase,
    sourceHighlights,
  };
});

const packTheme = computed(() =>
  ruleIndex.value === 0 ? resolvePackTheme(packInfo.value, localLesson.value) : null,
);

function packExampleClip(j: number) {
  return `${packPrefix.value}e${6 * localLesson.value + packSection.value}-${ruleIndex.value}-${j}`;
}

function packTabHref(k: number) {
  return k < dlgCount.value
    ? "#" + pointUrl(props.lessonId, k)
    : `#lesson/${props.lessonId}/${k}`;
}

function onTurnRule(index: number) {
  if (index === ruleIndex.value || !packRules.value[index]) return;
  stopSound();
  ruleIndex.value = index;
  if (props.session) {
    props.session.ruleIndex = index;
    rememberSection(props.lessonId);
    activity();
  }
  if (uiState.route === "lesson") {
    history.replaceState(
      history.state,
      "",
      `#lesson/${props.lessonId}/${packSection.value}/grammar/${index}`,
    );
  } else if (!props.session) {
    history.replaceState(
      history.state,
      "",
      "#" + pointUrl(props.lessonId, packSection.value) + "/" + index,
    );
  }
  nextTick(() => {
    sheetBodyRef.value?.scrollTo?.(0, 0);
    sheetBodyRef.value?.querySelector(".rule-main")?.scrollTo?.(0, 0);
    sheetBodyRef.value?.querySelector(".rule-examples")?.scrollTo?.(0, 0);
  });
}

function updateSlider() {
  const el = sliderRef.value;
  if (!el) return;
  const sKey = `rule:${props.lessonId}:${packSection.value}:${props.session ? "s" : "b"}`;
  const nodes = sheetBodyRef.value
    ? [...sheetBodyRef.value.querySelectorAll<HTMLElement>(".rule-main, .rule-examples")]
    : [];
  syncSlider(el, "button", '[aria-pressed="true"]', sKey, nodes);
}

watch(
  [() => props.lessonId, packSection, ruleIndex, platformMobileRef],
  updateSlider,
  { flush: "post" },
);

onMounted(() => {
  updateSlider();
  window.addEventListener("resize", updateSlider);
});

onBeforeUnmount(() => {
  window.removeEventListener("resize", updateSlider);
  pruneSliders((k) => k.startsWith("rule:"));
});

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

function cellHtml(cell: unknown) {
  return mixedText(String(cell || "").replace(/<br>/g, " "));
}
</script>

<template>
  <div
    v-if="packRuleParts"
    class="narrow lesson-sheet"
    :class="{ 'has-guide-sheet': Boolean(guideEntry) }"
    data-study-title="文法"
    data-vue-managed="1"
  >
    <div v-if="!session && !inLessonWorkspace" class="chapter-bar">
      <div class="story-tabs">
        <a
          v-for="(ep, k) in sectionEpisodes"
          :key="k"
          :class="{ chosen: packSection === k }"
          :href="packTabHref(k)"
          v-html="esc(ep.label)"
        ></a>
      </div>
    </div>

    <div
      v-if="packRules.length >= 2"
      ref="sliderRef"
      class="rule-slider"
      role="group"
      aria-label="本节语法点"
    >
      <button
        v-for="(r, j) in (packRules as any[])"
        :key="j"
        type="button"
        :data-do="'rule-page:' + j"
        data-no-lookup
        :aria-pressed="j === ruleIndex"
        @click.stop="onTurnRule(j)"
      >{{ cleanTab(r.tab) }}</button>
    </div>

    <div ref="sheetBodyRef" class="sheet-body" :class="{ 'has-guide': Boolean(guideEntry) }">
      <div v-if="guideEntry" class="rule-main gp-embedded-wrap">
        <GrammarGuideBody
          :grammar-id="resolvedGrammarId"
          :stage="packInfo?.stage ?? 0"
          :source-line="packRuleParts.source"
          :source-clip="packRuleParts.sourceClip"
          :source-phrase="packRuleParts.sourcePhrase"
          :source-highlights="packRuleParts.sourceHighlights"
          :pack-theme="packTheme"
          :hide-audio="!stageAudioAvailable"
          embedded
          @tab-change="(tab) => (guideTab = tab)"
        />
        <CompareTablesCard
          v-if="guideTab === 'explain' && lessonCompareTables.length"
          :tables="lessonCompareTables"
          :focus-pattern="packRuleParts.heading"
        />
      </div>
      <section v-else class="lesson-rule">
        <div class="rule-main">
          <div class="panel-head">
            <h2 v-html="mixedText(packRuleParts.heading)"></h2>
            <button
              v-if="resolvedGrammarId != null"
              type="button"
              class="linkbtn"
              :class="{ on: isStarred('g' + resolvedGrammarId) }"
              :data-do="'star:g' + resolvedGrammarId"
              :aria-label="isStarred('g' + resolvedGrammarId) ? '取消收藏' : '收藏'"
              :aria-pressed="isStarred('g' + resolvedGrammarId)"
            ><AppIcon name="bookmark" /></button>
          </div>

          <div v-if="packTheme" class="theme-backlink">
            <a class="section-link" :href="packTheme.href">
              <span
                style="display: contents"
                data-no-lookup
                v-html="esc(packTheme.label)"
              ></span><AppIcon name="chev" />
            </a>
          </div>

          <p v-if="packRuleParts.explanation" v-html="mixedText(packRuleParts.explanation)"></p>

          <table v-if="packRuleParts.rule.table?.length">
            <tr v-for="(row, r) in packRuleParts.rule.table" :key="r">
              <component
                :is="r === 0 ? 'th' : 'td'"
                v-for="(cell, c) in row"
                :key="c"
                v-html="cellHtml(cell)"
              />
            </tr>
          </table>

          <p
            v-if="packRuleParts.allNotes.length === 1"
            class="rule-note"
            v-html="mixedText(packRuleParts.allNotes[0])"
          ></p>
          <div
            v-else-if="packRuleParts.allNotes.length > 1"
            class="rule-notes-drawer"
            :class="{ 'is-open': notesOpen }"
          >
            <button
              type="button"
              class="rule-notes-toggle"
              data-no-lookup
              :aria-expanded="notesOpen"
              @click.stop="notesOpen = !notesOpen"
            >
              <span>{{ notesOpen ? '收起详解' : '展开详解' }} · {{ packRuleParts.allNotes.length }} 条</span>
              <AppIcon name="chev" />
            </button>
            <div v-show="notesOpen" class="rule-note-list">
              <p
                v-for="(note, ni) in packRuleParts.allNotes"
                :key="ni"
                v-html="mixedText(note)"
              ></p>
            </div>
          </div>

          <div v-if="packRuleParts.source" class="rule-source">
            <div class="rule-example">
              <div
                lang="ja"
                v-html="passageText(packRuleParts.source[0], packRuleParts.sourceHighlights.length ? packRuleParts.sourceHighlights : (packRuleParts.sourcePhrase ? [packRuleParts.sourcePhrase] : []))"
              ></div>
              <button
                v-if="stageAudioAvailable"
                type="button"
                class="linkbtn"
                :class="{ playing: isClipPlaying(packRuleParts.sourceClip) }"
                :data-do="'audio:' + packRuleParts.sourceClip"
                data-vue-managed="1"
                aria-label="重听课文"
                :aria-pressed="isClipPlaying(packRuleParts.sourceClip)"
              ><AppIcon name="speaker" /></button>
              <small v-html="esc(packRuleParts.source[1])"></small>
            </div>
          </div>

          <CompareTablesCard
            v-if="lessonCompareTables.length"
            :tables="lessonCompareTables"
            :focus-pattern="packRuleParts.heading"
          />
        </div>

        <div class="rule-examples">
          <div
            v-for="([jp, zh], j) in (packRuleParts.rule.examples as [string, string][])"
            :key="j"
            class="rule-example"
          >
            <div lang="ja" v-html="passageText(jp)"></div>
            <button
              v-if="stageAudioAvailable"
              type="button"
              class="linkbtn"
              :class="{ playing: isClipPlaying(packExampleClip(j)) }"
              :data-do="'audio:' + packExampleClip(j)"
              data-vue-managed="1"
              aria-label="朗读例句"
              :aria-pressed="isClipPlaying(packExampleClip(j))"
            ><AppIcon name="speaker" /></button>
            <small v-if="zh" v-html="esc(zh)"></small>
          </div>
        </div>
      </section>
    </div>

    <div class="actions sheet-footer">
      <button
        v-if="session"
        type="button"
        class="btn"
        data-do="section-reading"
        @click="runSectionPhase('section-reading', groupTest, lessonId, packSection)"
      >回到课文</button>
      <a
        v-else
        class="btn"
        data-do="section-reading"
        :href="'#lesson/' + lessonId + '/' + packSection"
        @click="uiState.route === 'lesson' && ($event.preventDefault(), runSectionPhase('section-reading', groupTest, lessonId, packSection))"
      >回到课文</a>

      <button
        v-if="ruleIndex + 1 < packRules.length"
        type="button"
        class="btn primary"
        :data-do="'rule-page:' + (ruleIndex + 1)"
        @click.stop="onTurnRule(ruleIndex + 1)"
      >
        <span data-no-lookup v-html="esc(cleanTab(packRules[ruleIndex + 1].tab))"></span><AppIcon name="arrow" />
      </button>
      <button
        v-else-if="(session || inLessonWorkspace) && stageAudioAvailable"
        type="button"
        class="btn primary"
        data-do="section-listen"
        @click="runSectionPhase('section-listen', groupTest, lessonId, packSection)"
      >本节盲听<AppIcon name="arrow" /></button>
      <button
        v-else-if="session || inLessonWorkspace"
        type="button"
        class="btn primary"
        data-do="start-section"
        @click="runSectionPhase('start-section', groupTest, lessonId, packSection)"
      >本节小测<AppIcon name="arrow" /></button>
      <a
        v-else-if="stageAudioAvailable"
        class="btn primary"
        :href="'#listen/' + lessonId + '/' + packSection"
      >本节盲听<AppIcon name="arrow" /></a>
      <a
        v-else-if="packSection + 1 < sectionEpisodes.length"
        class="btn primary"
        :href="packTabHref(packSection + 1)"
      >{{ sectionEpisodes[packSection + 1].label }}<AppIcon name="arrow" /></a>
      <a
        v-else
        class="btn primary"
        :href="'#quiz/read/' + lessonId"
      >整课测验<AppIcon name="arrow" /></a>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use "mixins" as *;

.gp-embedded-wrap {
  min-width: 0;
  padding-top: 8px;
}

@media (min-width: 961px) {
  .lesson-sheet.has-guide-sheet .rule-slider {
    align-self: center;
    width: 100%;
    max-width: 840px;
  }

  .sheet-body.has-guide {
    display: block !important;
    flex: 1 1 0%;
    min-height: 0;
    width: 100%;
    max-width: none;
    overflow-x: hidden !important;
    overflow-y: auto !important;
    overscroll-behavior: contain;
    padding: 0 4px 16px;
    @include sleek-scrollbar;
  }

  .sheet-body.has-guide > .gp-embedded-wrap {
    max-width: 840px;
    width: 100%;
    margin: 0 auto;
    max-height: none;
    overflow: visible;
    padding: 26px 32px;
  }
}
</style>
