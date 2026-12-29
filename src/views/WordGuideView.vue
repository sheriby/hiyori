<script setup>
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import AppIcon from "../components/AppIcon.vue";
import { goBackOr } from "../router/navHistory";
import ConjugationStrip from "../components/ConjugationStrip.vue";
import { isPreviewStage, offsets, WORDS } from "../stores/courseStore.js";
import { db, progressVersion, stageRef, uiState } from "../stores/useAppStore.ts";
import { wordLabel } from "../utils/text.js";
import {
  classifyWord,
  conjugateAdj,
  conjugateVerb,
  getWordGuideData,
} from "../domain/wordGuide.ts";

const route = useRoute();
const router = useRouter();
const kind = computed(() =>
  (route.params.arg || uiState.arg) === "adjectives" ? "adjectives" : "verbs",
);
const activeStage = computed(() =>
  stageRef.value >= 0 && stageRef.value <= 3 ? stageRef.value : 0,
);
const guideData = computed(() => getWordGuideData(activeStage.value));
const stageAudioAvailable = computed(() => !isPreviewStage(activeStage.value));
const levelLabel = computed(() => guideData.value.levelLabel);
const wordOffset = computed(() => offsets[activeStage.value]?.w || 0);
const dojoHref = computed(() =>
  kind.value === "verbs" ? "#dojo/verbs" : "#dojo/adjectives",
);

function goBack() {
  goBackOr(router, "/topics");
}

const tabs = computed(() =>
  kind.value === "verbs"
    ? [
        ["scenes", "按场景速记"],
        ["rules", "分类与易混"],
        ["pairs", "反义与自他"],
      ]
    : [
        ["pairs", "高频反义词"],
        ["adj-i", "い形容词"],
        ["adj-na", "な形容词"],
      ],
);

const activeTab = ref(tabs.value[0][0]);

watch(kind, () => {
  activeTab.value = tabs.value[0][0];
});

function buildWordItem(localId) {
  const id = localId + wordOffset.value;
  const entry = WORDS[id] || ["", "", ""];
  const [jp, kanaStr, gloss] = entry;
  const cls = classifyWord(activeStage.value, localId, entry);
  let forms = [];
  if (cls.pos === "verb" && cls.sub) {
    const f = conjugateVerb(jp, kanaStr, cls.sub);
    forms = [
      { key: "ます", value: f.masu },
      { key: "て", value: f.te },
      { key: "ない", value: f.nai },
      { key: "た", value: f.ta },
    ];
  } else if (cls.pos === "adj" && cls.sub) {
    const f = conjugateAdj(jp, kanaStr, cls.sub);
    forms = [
      { key: "否定", value: f.neg },
      { key: "过去", value: f.past },
      { key: "修饰", value: f.mod },
    ];
  }
  return {
    id,
    jp,
    kana: kanaStr,
    gloss,
    wordHtml: wordLabel(jp, jp, kanaStr),
    readingHtml: wordLabel(kanaStr, jp, kanaStr),
    badge: cls.badge || "",
    tricky: cls.tricky || "",
    forms,
    starred: db.stars.includes("w" + id),
  };
}

const verbSceneSections = computed(() => {
  void progressVersion.value;
  return guideData.value.verbSceneGroups.map((g) => ({
    ...g,
    items: g.ids.map(buildWordItem),
  }));
});

const verbTrickyItems = computed(() => {
  void progressVersion.value;
  return guideData.value.verbTrickyList.map(buildWordItem);
});

const verbPairSections = computed(() => {
  void progressVersion.value;
  return guideData.value.verbPairGroups.map((g) => ({
    ...g,
    rows: g.pairs.map((p) => ({
      left: buildWordItem(p.left),
      right: buildWordItem(p.right),
      note: p.note || "",
    })),
  }));
});

const adjPairSections = computed(() => {
  void progressVersion.value;
  return guideData.value.adjPairGroups.map((g) => ({
    ...g,
    rows: g.pairs.map((p) => ({
      left: buildWordItem(p.left),
      right: buildWordItem(p.right),
      note: p.note || "",
    })),
  }));
});

const adjIItems = computed(() => {
  void progressVersion.value;
  return [...guideData.value.adjIIds].map(buildWordItem);
});

const adjNaItems = computed(() => {
  void progressVersion.value;
  return [...guideData.value.adjNaIds].map(buildWordItem);
});

const adjTrickyItems = computed(() => {
  void progressVersion.value;
  return guideData.value.adjTrickyNaList.map(buildWordItem);
});

const commonSuruNouns = computed(() => guideData.value.commonSuruNouns);

const godanTeRules = [
  ["う · つ · る", "→ って / った", "会う→会って、待つ→待って、帰る→帰って"],
  ["ぶ · む · ぬ", "→ んで / んだ", "遊ぶ→遊んで、飲む→飲んで、死ぬ→死んで"],
  ["く（特例: 行く）", "→ いて / いた", "書く→書いて（行く→行って / 行った）"],
  ["ぐ", "→ いで / いだ", "泳ぐ→泳いで、脱ぐ→脱いで"],
  ["す", "→ して / した", "話す→話して、消す→消して"],
];
</script>

<template>
  <div class="guide-view">
    <div class="guide-topbar" data-no-lookup>
      <button type="button" class="guide-back" aria-label="返回上一页" @click="goBack">
        <AppIcon name="chev" class="guide-back-icon" />
        <span>返回</span>
      </button>
      <div class="guide-top-actions">
        <a
          class="guide-switch"
          :href="kind === 'verbs' ? '#guide/adjectives' : '#guide/verbs'"
        >
          {{ kind === "verbs" ? "形容词整理" : "动词整理" }}
        </a>
        <a class="btn primary guide-dojo-cta" :href="dojoHref">
          开始活用特训<AppIcon name="arrow" />
        </a>
      </div>
    </div>

    <div class="guide-header" data-no-lookup>
      <h1>{{ levelLabel }} {{ kind === "verbs" ? "常用动词整理" : "常用形容词整理" }}</h1>
      <p>
        {{
          kind === "verbs"
            ? activeStage === 0
              ? "按日常场景、三类活用与自他/反义对照整理 N5 高频动词，点击喇叭即可听读音。"
              : activeStage === 1
                ? "按变化、意外、移动、交流与敬语五大场景梳理 N4 核心动词，配齐自他/反义/尊谦对照。"
                : activeStage === 2
                  ? "按变化、处理、心理与社交四大场景梳理 N3 核心动词，配齐自他动词对与易混五段。"
                  : "按转变、处置、思考与组合四大场景梳理 N2 核心动词，含 〜ずる 动词与高频自他对照。"
            : activeStage === 0
              ? "汇总 N5 高频反义词配对、い/な形容词活用规则与假い形易错词。"
              : activeStage === 1
                ? "汇总 N4 高频い/な形容词、反义与语体对照及易误判假い形（丁寧）。"
                : activeStage === 2
                  ? "汇总 N3 高频い/な形容词、反义对照及易误判假い形（得意・容易等）。"
                  : "汇总 N2 高频い/な形容词、反义与近义对照及易误判假い形（あいまい・透明等）。"
        }}
      </p>
    </div>

    <div class="guide-tabs" role="tablist" data-no-lookup>
      <button
        v-for="[key, label] in tabs"
        :key="key"
        type="button"
        role="tab"
        class="guide-tab"
        :class="{ active: activeTab === key }"
        :aria-selected="String(activeTab === key)"
        @click="activeTab = key"
      >
        {{ label }}
      </button>
    </div>

    <!-- VERBS: Scene groups -->
    <div v-if="kind === 'verbs' && activeTab === 'scenes'" class="guide-body">
      <section
        v-for="sec in verbSceneSections"
        :key="sec.id"
        class="guide-section"
      >
        <div class="guide-sec-head" data-no-lookup>
          <h2>{{ sec.title }}</h2>
          <small>{{ sec.desc }}</small>
        </div>
        <div class="panel guide-list">
          <div v-for="w in sec.items" :key="w.id" class="guide-row">
            <div class="guide-main">
              <div class="guide-word-line">
                <span class="word" lang="ja" v-html="w.wordHtml"></span>
                <span class="guide-badge" data-no-lookup>{{ w.badge }}</span>
                <span v-if="w.tricky" class="guide-badge tricky" data-no-lookup>{{ w.tricky }}</span>
                <span class="reading" v-html="w.readingHtml"></span>
              </div>
              <span class="guide-gloss">{{ w.gloss }}</span>
            </div>
            <div class="guide-row-actions">
              <button
                v-if="stageAudioAvailable"
                type="button"
                class="linkbtn"
                :data-do="'audio:w' + w.id"
                aria-label="播放发音"
              >
                <AppIcon name="speaker" />
              </button>
              <button
                type="button"
                class="linkbtn"
                :class="{ on: w.starred }"
                :data-do="'star:w' + w.id"
                :aria-label="w.starred ? '取消收藏' : '收藏'"
                :aria-pressed="String(w.starred)"
              >
                <AppIcon name="bookmark" />
              </button>
            </div>
            <ConjugationStrip
              v-if="w.forms.length"
              :items="w.forms"
              class="guide-conj"
            />
          </div>
        </div>
      </section>
      <div class="guide-cta" data-no-lookup>
        <a v-if="activeStage === 0" class="btn primary" href="#train/verb">进入动词变形特训 →</a>
        <a v-else class="btn primary" href="#vocab">进入 {{ levelLabel }} 词汇书 →</a>
        <a class="btn" href="#words">回词库按词性浏览</a>
      </div>
    </div>

    <!-- VERBS: Rules & Tricky -->
    <div v-else-if="kind === 'verbs' && activeTab === 'rules'" class="guide-body">
      <section class="guide-section">
        <div class="guide-sec-head" data-no-lookup>
          <h2>{{ activeStage === 1 ? "特殊一类与敬语一类动词" : "特殊一类动词（最易误判为二类）" }}</h2>
          <small>{{ activeStage === 1 ? "滑る・参る按五段变形；いらっしゃる・おっしゃる・くださる・なさる 的 ます 形变为 います" : activeStage === 2 ? "減る・切る等虽以「い段/え段＋る」结尾，但全部按一类（五段）变形" : activeStage === 3 ? "以下高频动词虽似二类，均按一类（五段）规则变形" : "以「い段/え段＋る」结尾，但全部按一类（五段）变形" }}</small>
        </div>
        <div class="panel guide-list">
          <div v-for="w in verbTrickyItems" :key="w.id" class="guide-row">
            <div class="guide-main">
              <div class="guide-word-line">
                <span class="word" lang="ja" v-html="w.wordHtml"></span>
                <span class="guide-badge tricky" data-no-lookup>{{ w.tricky || "特殊一类" }}</span>
                <span class="reading" v-html="w.readingHtml"></span>
              </div>
              <span class="guide-gloss">{{ w.gloss }}</span>
            </div>
            <div class="guide-row-actions">
              <button
                v-if="stageAudioAvailable"
                type="button"
                class="linkbtn"
                :data-do="'audio:w' + w.id"
                aria-label="播放发音"
              >
                <AppIcon name="speaker" />
              </button>
              <button
                type="button"
                class="linkbtn"
                :class="{ on: w.starred }"
                :data-do="'star:w' + w.id"
                :aria-label="w.starred ? '取消收藏' : '收藏'"
                :aria-pressed="String(w.starred)"
              >
                <AppIcon name="bookmark" />
              </button>
            </div>
            <ConjugationStrip
              v-if="w.forms.length"
              :items="w.forms"
              class="guide-conj"
            />
          </div>
        </div>
      </section>

      <section class="guide-section">
        <div class="guide-sec-head" data-no-lookup>
          <h2>一类动词 て形 / た形 音便速查</h2>
          <small>二类直接去る加て/た；三类 来る→来て、する→して</small>
        </div>
        <div class="panel guide-rules">
          <div v-for="[end, to, ex] in godanTeRules" :key="end" class="guide-rule-row">
            <div class="guide-rule-top">
              <strong lang="ja">{{ end }}</strong>
              <span class="guide-rule-arrow" lang="ja">{{ to }}</span>
            </div>
            <small lang="ja">{{ ex }}</small>
          </div>
        </div>
      </section>

      <section class="guide-section">
        <div class="guide-sec-head" data-no-lookup>
          <h2>高频三类动词（动作名词＋する）</h2>
          <small>变形全部跟随 する → します / して / しない / した</small>
        </div>
        <div class="panel guide-suru-grid">
          <div v-for="[jp, kana, zh] in commonSuruNouns" :key="jp" class="guide-suru-item">
            <strong lang="ja">{{ jp }}</strong>
            <small lang="ja">{{ kana }}</small>
            <span>{{ zh }}</span>
          </div>
        </div>
      </section>

      <div class="guide-cta" data-no-lookup>
        <a v-if="activeStage === 0" class="btn primary" href="#train/verb">进入动词变形特训 →</a>
        <a v-else class="btn primary" href="#vocab">进入 {{ levelLabel }} 词汇书 →</a>
      </div>
    </div>

    <!-- VERBS: Pairs -->
    <div v-else-if="kind === 'verbs' && activeTab === 'pairs'" class="guide-body">
      <section v-for="sec in verbPairSections" :key="sec.id" class="guide-section">
        <div class="guide-sec-head" data-no-lookup>
          <h2>{{ sec.title }}</h2>
        </div>
        <div class="panel guide-pairs">
          <div v-for="(row, idx) in sec.rows" :key="idx" class="guide-pair-row">
            <div class="guide-pair-cols">
              <div class="guide-pair-side">
                <div class="guide-pair-text">
                  <span class="word" lang="ja" v-html="row.left.wordHtml"></span>
                  <small class="reading" v-html="row.left.readingHtml"></small>
                  <span class="guide-pair-gloss">{{ row.left.gloss }}</span>
                </div>
                <button
                  v-if="stageAudioAvailable"
                  type="button"
                  class="linkbtn"
                  :data-do="'audio:w' + row.left.id"
                  aria-label="播放发音"
                >
                  <AppIcon name="speaker" />
                </button>
              </div>
              <span class="guide-pair-sep" aria-hidden="true">↔</span>
              <div class="guide-pair-side">
                <div class="guide-pair-text">
                  <span class="word" lang="ja" v-html="row.right.wordHtml"></span>
                  <small class="reading" v-html="row.right.readingHtml"></small>
                  <span class="guide-pair-gloss">{{ row.right.gloss }}</span>
                </div>
                <button
                  v-if="stageAudioAvailable"
                  type="button"
                  class="linkbtn"
                  :data-do="'audio:w' + row.right.id"
                  aria-label="播放发音"
                >
                  <AppIcon name="speaker" />
                </button>
              </div>
            </div>
            <div v-if="row.note" class="guide-pair-note" data-no-lookup>{{ row.note }}</div>
          </div>
        </div>
      </section>
    </div>

    <!-- ADJECTIVES: Antonym pairs -->
    <div v-else-if="kind === 'adjectives' && activeTab === 'pairs'" class="guide-body">
      <section v-for="sec in adjPairSections" :key="sec.id" class="guide-section">
        <div class="guide-sec-head" data-no-lookup>
          <h2>{{ sec.title }}</h2>
        </div>
        <div class="panel guide-pairs">
          <div v-for="(row, idx) in sec.rows" :key="idx" class="guide-pair-row">
            <div class="guide-pair-cols">
              <div class="guide-pair-side">
                <div class="guide-pair-text">
                  <span class="word" lang="ja" v-html="row.left.wordHtml"></span>
                  <small class="reading" v-html="row.left.readingHtml"></small>
                  <span class="guide-pair-gloss">{{ row.left.gloss }}</span>
                </div>
                <button
                  v-if="stageAudioAvailable"
                  type="button"
                  class="linkbtn"
                  :data-do="'audio:w' + row.left.id"
                  aria-label="播放发音"
                >
                  <AppIcon name="speaker" />
                </button>
              </div>
              <span class="guide-pair-sep" aria-hidden="true">↔</span>
              <div class="guide-pair-side">
                <div class="guide-pair-text">
                  <span class="word" lang="ja" v-html="row.right.wordHtml"></span>
                  <small class="reading" v-html="row.right.readingHtml"></small>
                  <span class="guide-pair-gloss">{{ row.right.gloss }}</span>
                </div>
                <button
                  v-if="stageAudioAvailable"
                  type="button"
                  class="linkbtn"
                  :data-do="'audio:w' + row.right.id"
                  aria-label="播放发音"
                >
                  <AppIcon name="speaker" />
                </button>
              </div>
            </div>
            <div v-if="row.note" class="guide-pair-note" data-no-lookup>{{ row.note }}</div>
          </div>
        </div>
      </section>
    </div>

    <!-- ADJECTIVES: i-adjectives -->
    <div v-else-if="kind === 'adjectives' && activeTab === 'adj-i'" class="guide-body">
      <section class="guide-section">
        <div class="guide-tip" data-no-lookup>
          <strong>い形容词活用：</strong>去词尾 い ＋ <code>くない</code>（否定）/ <code>かった</code>（过去）。唯一特例：<strong lang="ja">いい → よくない / よかった</strong>。
        </div>
        <div class="panel guide-list">
          <div v-for="w in adjIItems" :key="w.id" class="guide-row">
            <div class="guide-main">
              <div class="guide-word-line">
                <span class="word" lang="ja" v-html="w.wordHtml"></span>
                <span class="guide-badge" data-no-lookup>い形</span>
                <span class="reading" v-html="w.readingHtml"></span>
              </div>
              <span class="guide-gloss">{{ w.gloss }}</span>
            </div>
            <div class="guide-row-actions">
              <button
                v-if="stageAudioAvailable"
                type="button"
                class="linkbtn"
                :data-do="'audio:w' + w.id"
                aria-label="播放发音"
              >
                <AppIcon name="speaker" />
              </button>
              <button
                type="button"
                class="linkbtn"
                :class="{ on: w.starred }"
                :data-do="'star:w' + w.id"
                :aria-label="w.starred ? '取消收藏' : '收藏'"
                :aria-pressed="String(w.starred)"
              >
                <AppIcon name="bookmark" />
              </button>
            </div>
            <ConjugationStrip
              v-if="w.forms.length"
              :items="w.forms"
              class="guide-conj"
            />
          </div>
        </div>
      </section>
    </div>

    <!-- ADJECTIVES: na-adjectives -->
    <div v-else class="guide-body">
      <section class="guide-section">
        <div class="guide-sec-head" data-no-lookup>
          <h2>假い形陷阱（以 い 结尾却是 な形容词）</h2>
          <small>{{ activeStage === 1 ? "修饰名词必须加「な」：丁寧な説明" : activeStage === 2 ? "修饰名词必须加「な」：得意な料理、容易な方法" : activeStage === 3 ? "修饰名词必须加「な」：あいまいな返事、透明なガラス" : "修饰名词必须加「な」：きれいな花、嫌いな食べ物" }}</small>
        </div>
        <div class="panel guide-list">
          <div v-for="w in adjTrickyItems" :key="w.id" class="guide-row">
            <div class="guide-main">
              <div class="guide-word-line">
                <span class="word" lang="ja" v-html="w.wordHtml"></span>
                <span class="guide-badge tricky" data-no-lookup>假い形</span>
                <span class="reading" v-html="w.readingHtml"></span>
              </div>
              <span class="guide-gloss">{{ w.gloss }}</span>
            </div>
            <div class="guide-row-actions">
              <button
                v-if="stageAudioAvailable"
                type="button"
                class="linkbtn"
                :data-do="'audio:w' + w.id"
                aria-label="播放发音"
              >
                <AppIcon name="speaker" />
              </button>
              <button
                type="button"
                class="linkbtn"
                :class="{ on: w.starred }"
                :data-do="'star:w' + w.id"
                :aria-label="w.starred ? '取消收藏' : '收藏'"
                :aria-pressed="String(w.starred)"
              >
                <AppIcon name="bookmark" />
              </button>
            </div>
            <ConjugationStrip
              v-if="w.forms.length"
              :items="w.forms"
              class="guide-conj"
            />
          </div>
        </div>
      </section>

      <section class="guide-section">
        <div class="guide-sec-head" data-no-lookup>
          <h2>{{ levelLabel }} 全部常用 な形容词（{{ adjNaItems.length }} 词）</h2>
          <small>接名词加「な」，否定用「じゃない / ではありません」，过去用「だった / でした」</small>
        </div>
        <div class="panel guide-list">
          <div v-for="w in adjNaItems" :key="w.id" class="guide-row">
            <div class="guide-main">
              <div class="guide-word-line">
                <span class="word" lang="ja" v-html="w.wordHtml"></span>
                <span class="guide-badge" data-no-lookup>な形</span>
                <span v-if="w.tricky" class="guide-badge tricky" data-no-lookup>{{ w.tricky }}</span>
                <span class="reading" v-html="w.readingHtml"></span>
              </div>
              <span class="guide-gloss">{{ w.gloss }}</span>
            </div>
            <div class="guide-row-actions">
              <button
                v-if="stageAudioAvailable"
                type="button"
                class="linkbtn"
                :data-do="'audio:w' + w.id"
                aria-label="播放发音"
              >
                <AppIcon name="speaker" />
              </button>
              <button
                type="button"
                class="linkbtn"
                :class="{ on: w.starred }"
                :data-do="'star:w' + w.id"
                :aria-label="w.starred ? '取消收藏' : '收藏'"
                :aria-pressed="String(w.starred)"
              >
                <AppIcon name="bookmark" />
              </button>
            </div>
            <ConjugationStrip
              v-if="w.forms.length"
              :items="w.forms"
              class="guide-conj"
            />
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped lang="scss">
.guide-view {
  max-width: 820px;
  margin: 0 auto;
  display: grid;
  gap: 16px;
  padding-bottom: 96px;
}

@media (min-width: 961px) {
  .guide-view {
    padding-top: 20px;
  }
}

.guide-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 12px;
}

.guide-top-actions {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  margin-left: auto;
}

.guide-dojo-cta {
  position: relative;
  min-height: 36px;
  padding: 6px 13px;
  border-radius: var(--radius-full);
  font-size: 13px;
  font-weight: 620;
  white-space: nowrap;

  &::after {
    content: "";
    position: absolute;
    inset: -4px 0;
  }
}

.guide-back {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  min-height: 40px;
  padding: 0 4px 0 0;
  border: 0;
  background: transparent;
  font-size: 14px;
  font-weight: 560;
  color: var(--accent-text);
  cursor: pointer;

  :deep(.guide-back-icon) {
    width: 16px;
    height: 16px;
    transform: rotate(180deg);
  }
}

.guide-switch {
  display: inline-flex;
  align-items: center;
  min-height: 40px;
  padding: 0 0 0 4px;
  font-size: 13px;
  font-weight: 560;
  color: var(--accent-text);
  text-decoration: none;

  &:hover {
    text-decoration: underline;
  }
}

.guide-header {
  display: grid;
  gap: 6px;

  h1 {
    margin: 0;
    font-size: clamp(22px, 3vw, 28px);
    font-weight: 700;
    color: var(--ink);
    letter-spacing: -0.02em;
  }

  p {
    margin: 0;
    font-size: 14px;
    color: var(--subtle-text);
    line-height: 1.55;
  }
}

.guide-tabs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
  padding: 3px;
  border-radius: var(--radius-lg);
  background: var(--control-track, var(--surface-raised));
}

.guide-tab {
  padding: 8px 10px;
  border-radius: calc(var(--radius-lg) - 3px);
  font-size: 13px;
  font-weight: 600;
  color: var(--subtle-text);
  background: transparent;
  white-space: nowrap;
  transition: background 0.15s ease, color 0.15s ease;

  &.active {
    background: var(--surface);
    color: var(--accent-text);
    box-shadow: var(--shadow-pill);
  }
}

.guide-body {
  display: grid;
  gap: 20px;
}

.guide-section {
  display: grid;
  gap: 10px;
}

.guide-sec-head {
  display: grid;
  gap: 2px;

  h2 {
    margin: 0;
    font-size: 16px;
    font-weight: 680;
    color: var(--ink);
  }

  small {
    font-size: 13px;
    color: var(--subtle-text);
    line-height: 1.45;
  }
}

.guide-list {
  padding: 2px 14px;
}

.guide-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 6px 10px;
  padding: 12px 0;
  border-bottom: 1px solid var(--line);

  &:last-child {
    border-bottom: 0;
  }
}

.guide-conj {
  grid-column: 1 / -1;
}

.guide-main {
  display: grid;
  gap: 3px;
  min-width: 0;
}

.guide-word-line {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 6px;

  .word {
    font-size: 17px;
    font-weight: 650;
    color: var(--ink);
  }

  .reading {
    font-size: 12px;
    color: var(--muted-dark);
  }
}

.guide-gloss {
  font-size: 13px;
  color: var(--subtle-text);
  line-height: 1.4;
}

.guide-row-actions {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex: none;
}

.guide-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: var(--radius-full);
  background: var(--accent-soft);
  color: var(--accent-text);
  font-size: 11px;
  font-weight: 600;
  line-height: 1.5;
  white-space: nowrap;

  &.tricky {
    background: var(--gold-soft);
    color: var(--gold);
  }
}

.guide-rules {
  padding: 4px 16px;
}

.guide-rule-row {
  display: grid;
  gap: 3px;
  padding: 11px 0;
  border-bottom: 1px solid var(--line);

  &:last-child {
    border-bottom: 0;
  }

  small {
    font-size: 13px;
    color: var(--subtle-text);
    line-height: 1.5;
  }
}

.guide-rule-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;

  strong {
    font-size: 14px;
    color: var(--ink);
  }
}

.guide-rule-arrow {
  font-size: 13px;
  font-weight: 650;
  color: var(--accent-text);
}

.guide-suru-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(145px, 1fr));
  gap: 10px;
  padding: 14px;
}

.guide-suru-item {
  display: grid;
  gap: 2px;
  padding: 8px 10px;
  border-radius: var(--radius-md);
  background: var(--surface-raised);

  strong {
    font-size: 14px;
    color: var(--ink);
  }

  small {
    font-size: 11px;
    color: var(--muted-dark);
  }

  span {
    font-size: 12px;
    color: var(--subtle-text);
  }
}

.guide-pairs {
  padding: 2px 14px;
}

.guide-pair-row {
  padding: 11px 0;
  border-bottom: 1px solid var(--line);
  display: grid;
  gap: 4px;

  &:last-child {
    border-bottom: 0;
  }
}

.guide-pair-cols {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 8px;
}

.guide-pair-side {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-width: 0;
}

.guide-pair-text {
  display: grid;
  min-width: 0;
  gap: 1px;

  .word {
    font-size: 15px;
    font-weight: 620;
    color: var(--ink);
  }

  .reading {
    font-size: 11px;
    color: var(--muted-dark);
  }
}

.guide-pair-gloss {
  font-size: 12px;
  color: var(--subtle-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.guide-pair-sep {
  font-size: 13px;
  color: var(--muted-dark);
  padding: 0 2px;
}

.guide-pair-note {
  font-size: 12px;
  color: var(--muted-dark);
}

.guide-tip {
  padding: 12px 14px;
  border-radius: var(--radius-lg);
  background: var(--accent-soft);
  color: var(--ink);
  font-size: 13px;
  line-height: 1.6;

  code {
    font-family: inherit;
    font-weight: 650;
    color: var(--accent-text);
  }
}

.guide-cta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  justify-content: center;
  padding-top: 4px;
}
</style>
