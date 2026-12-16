<script setup>
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import AppIcon from "../AppIcon.vue";
import { esc, mixedText, passageText } from "../../utils/text.js";
import {
  cleanRuleHeading,
  cleanRuleTab,
  pointUrl,
  resolvePackTheme,
} from "../../utils/studyPackFormat.ts";
import {
  episodes,
  packForLesson,
  packLocalLesson,
} from "../../stores/courseStore.js";
import {
  activity,
  db,
  platformMobileRef,
  progressVersion,
  rememberSection,
} from "../../stores/useAppStore.ts";
import { audioState, stopSound } from "../../stores/useAudioStore.ts";
import { pruneSliders, syncSlider } from "../../composables/useSegmentedSlider.js";

const props = defineProps({
  lessonId: {
    type: Number,
    default: 0,
  },
  section: {
    type: Number,
    default: null,
  },
  grammarId: {
    type: Number,
    default: 0,
  },
  session: {
    type: Object,
    default: null,
  },
});

const sliderRef = ref(null);
const sheetBodyRef = ref(null);
const ruleIndex = ref(0);
const notesOpen = ref(!platformMobileRef.value);

const packSection = computed(() =>
  [0, 1, 2, 3].includes(props.section) ? props.section : 0,
);
const sectionEpisodes = computed(() => episodes(props.lessonId));
const packStory = computed(() => sectionEpisodes.value[packSection.value] || null);
const packRules = computed(() => packStory.value?.rules || []);

watch(
  [() => props.lessonId, packSection, () => props.session],
  () => {
    const raw = props.session
      ? props.session.ruleIndex
      : Number(location.hash.split("/")[4]);
    const list = packRules.value;
    ruleIndex.value = Number.isInteger(raw) && list[raw] ? raw : 0;
  },
  { immediate: true, flush: "sync" },
);

watch([() => props.lessonId, packSection, ruleIndex, platformMobileRef], () => {
  notesOpen.value = !platformMobileRef.value;
});

const packRule = computed(() => packRules.value[ruleIndex.value] || null);
const packInfo = computed(() => packForLesson(props.lessonId));
const localLesson = computed(() => packLocalLesson(props.lessonId));
const packPrefix = computed(() => packInfo.value?.prefix || "");

function cleanTab(raw) {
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
  const source = packStory.value?.lines?.[rule.source] || null;
  const sourceClip =
    source != null
      ? `${packPrefix.value}s${6 * localLesson.value + packSection.value}-${rule.source}`
      : "";
  return { rule, heading, explanation, allNotes, source, sourceClip };
});

const packTheme = computed(() =>
  ruleIndex.value === 0 ? resolvePackTheme(packInfo.value, localLesson.value) : null,
);

const warmupRows = computed(() => {
  const pack = packInfo.value;
  if (
    pack?.stage ||
    localLesson.value ||
    packSection.value ||
    ruleIndex.value ||
    !pack?.warmup?.length
  ) {
    return [];
  }
  return [["例子", "拆拍慢读", "提醒"], ...pack.warmup];
});

function packExampleClip(j) {
  return `${packPrefix.value}e${6 * localLesson.value + packSection.value}-${ruleIndex.value}-${j}`;
}

function packTabHref(k) {
  return k < 4
    ? "#" + pointUrl(props.lessonId, k)
    : `#lesson/${props.lessonId}/${k}`;
}

function onTurnRule(index) {
  if (index === ruleIndex.value || !packRules.value[index]) return;
  stopSound();
  ruleIndex.value = index;
  if (props.session) {
    props.session.ruleIndex = index;
    rememberSection(props.lessonId);
    activity();
  } else {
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
    ? [...sheetBodyRef.value.querySelectorAll(".rule-main, .rule-examples")]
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

function isStarred(id) {
  void progressVersion.value;
  return Boolean(db?.stars?.includes(id));
}

function isClipPlaying(clipId) {
  return (
    !audioState.activePreview &&
    Boolean(clipId) &&
    (audioState.activeClip === clipId || audioState.activeAudio === clipId)
  );
}

function cellHtml(cell) {
  return mixedText(String(cell || "").replace(/<br>/g, " "));
}
</script>

<template>
  <div
    v-if="packRuleParts"
    class="narrow lesson-sheet"
    data-study-title="精讲"
    data-vue-managed="1"
  >
    <div v-if="!session" class="chapter-bar">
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
        v-for="(r, j) in packRules"
        :key="j"
        type="button"
        :data-do="'rule-page:' + j"
        data-no-lookup
        :aria-pressed="String(j === ruleIndex)"
        @click.stop="onTurnRule(j)"
      >{{ cleanTab(r.tab) }}</button>
    </div>

    <div ref="sheetBodyRef" class="sheet-body">
      <section class="lesson-rule">
        <div class="rule-main">
          <div class="panel-head">
            <h2 v-html="mixedText(packRuleParts.heading)"></h2>
            <button
              v-if="packRuleParts.rule.g != null"
              type="button"
              class="linkbtn"
              :class="{ on: isStarred('g' + packRuleParts.rule.g) }"
              :data-do="'star:g' + packRuleParts.rule.g"
              :aria-label="isStarred('g' + packRuleParts.rule.g) ? '取消收藏' : '收藏'"
              :aria-pressed="String(isStarred('g' + packRuleParts.rule.g))"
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

          <details v-if="warmupRows.length">
            <summary>发音入门速查</summary>
            <table>
              <tr v-for="(row, r) in warmupRows" :key="r">
                <component
                  :is="r === 0 ? 'th' : 'td'"
                  v-for="(cell, c) in row"
                  :key="c"
                  v-html="cellHtml(cell)"
                />
              </tr>
            </table>
          </details>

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
              :aria-expanded="String(notesOpen)"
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
                v-html="passageText(packRuleParts.source[0], [packRuleParts.rule.phrase])"
              ></div>
              <button
                type="button"
                class="linkbtn"
                :class="{ playing: isClipPlaying(packRuleParts.sourceClip) }"
                :data-do="'audio:' + packRuleParts.sourceClip"
                data-vue-managed="1"
                aria-label="重听课文"
                :aria-pressed="String(isClipPlaying(packRuleParts.sourceClip))"
              ><AppIcon name="speaker" /></button>
              <small v-html="esc(packRuleParts.source[1])"></small>
            </div>
          </div>
        </div>

        <div class="rule-examples">
          <div
            v-for="([jp, zh], j) in packRuleParts.rule.examples"
            :key="j"
            class="rule-example"
          >
            <div lang="ja" v-html="passageText(jp)"></div>
            <button
              type="button"
              class="linkbtn"
              :class="{ playing: isClipPlaying(packExampleClip(j)) }"
              :data-do="'audio:' + packExampleClip(j)"
              data-vue-managed="1"
              aria-label="朗读例句"
              :aria-pressed="String(isClipPlaying(packExampleClip(j)))"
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
      >回到课文</button>
      <a
        v-else
        class="btn"
        :href="'#lesson/' + lessonId + '/' + packSection"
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
        v-else-if="session"
        type="button"
        class="btn primary"
        data-do="section-listen"
      >本节盲听<AppIcon name="arrow" /></button>
      <a
        v-else
        class="btn primary"
        :href="'#listen/' + lessonId + '/' + packSection"
      >本节盲听<AppIcon name="arrow" /></a>
    </div>
  </div>
</template>
