<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import AppIcon from "../components/AppIcon.vue";
import PitchAccent from "../components/PitchAccent.vue";
import PitchClinicTab from "../components/study/PitchClinicTab.vue";
import { goBackOr } from "../router/navHistory";
import { activity, db, progressVersion, uiState } from "../stores/useAppStore.ts";
import { audioState, stopSound, toggleAudio } from "../stores/useAudioStore.ts";
import {
  buildKanaLabQuiz,
  CONFUSABLE_GROUPS,
  countMasteredKana,
  KANA_TOTAL,
  MINIMAL_PAIR_CATEGORIES,
  MINIMAL_PAIRS,
  type KanaLabQuestion,
  type KanaLabQuizMode,
  type KanaScript,
  type MinimalPairCategory,
} from "../domain/kanaLab.ts";
import {
  buildPitchClinicQuiz,
  type PitchClinicQuestion,
} from "../domain/pitchClinic.ts";

type LabTab = "confusable" | "pairs" | "pitch" | "quiz";
type ActiveQuizMode = KanaLabQuizMode | "pitch";
type LabQuestion = KanaLabQuestion | PitchClinicQuestion;

const route = useRoute();
const router = useRouter();

const LAB_TABS: readonly { key: LabTab; label: string }[] = [
  { key: "confusable", label: "形近诊所" },
  { key: "pairs", label: "听辨对立" },
  { key: "pitch", label: "音调诊所" },
  { key: "quiz", label: "平↔片互认" },
];

const QUIZ_MODES: readonly { key: ActiveQuizMode; label: string }[] = [
  { key: "cross-script", label: "平↔片互认" },
  { key: "confusable", label: "形近辨认" },
  { key: "minimal-pair", label: "听辨对立" },
  { key: "pitch", label: "音调听辨" },
];

function resolveInitialTab(rawArg: unknown): LabTab {
  const s = String(rawArg || "").toLowerCase();
  if (s === "pairs" || s === "minimal-pair") return "pairs";
  if (s === "pitch") return "pitch";
  if (s === "quiz" || s === "cross-script" || s === "pitch-quiz" || s === "confusable-quiz") return "quiz";
  return "confusable";
}

function resolveInitialQuizMode(rawArg: unknown): ActiveQuizMode {
  const s = String(rawArg || "").toLowerCase();
  if (s === "pitch-quiz") return "pitch";
  if (s === "confusable-quiz") return "confusable";
  if (s === "minimal-pair") return "minimal-pair";
  return "cross-script";
}

const initialArg = route.params.arg || uiState.arg;
const initialQuizMode = resolveInitialQuizMode(initialArg);
const activeTab = ref<LabTab>(resolveInitialTab(initialArg));
const scriptFilter = ref<"all" | KanaScript>("all");
const pairCategory = ref<"all" | MinimalPairCategory>("all");

const quizMode = ref<ActiveQuizMode>(initialQuizMode);
const quizQuestions = ref<LabQuestion[]>(
  initialQuizMode === "pitch" ? buildPitchClinicQuiz(10) : buildKanaLabQuiz(initialQuizMode, 10),
);
const quizIndex = ref(0);
const selectedIndex = ref<number | null>(null);
const quizCorrect = ref(0);
const quizFinished = ref(false);
const missedRecords = ref<Array<{ question: LabQuestion; chosen: string }>>([]);

const masteredCount = computed(() => {
  void progressVersion.value;
  return countMasteredKana(db?.heard);
});

const filteredGroups = computed(() =>
  scriptFilter.value === "all"
    ? CONFUSABLE_GROUPS
    : CONFUSABLE_GROUPS.filter((g) => g.script === scriptFilter.value),
);

const filteredPairs = computed(() =>
  pairCategory.value === "all"
    ? MINIMAL_PAIRS
    : MINIMAL_PAIRS.filter((p) => p.category === pairCategory.value),
);

const activePairMeta = computed(() =>
  pairCategory.value === "all"
    ? null
    : MINIMAL_PAIR_CATEGORIES.find((c) => c.key === pairCategory.value) || null,
);

const currentQuestion = computed<LabQuestion | null>(
  () => quizQuestions.value[quizIndex.value] || null,
);
const currentPitchInfo = computed(() => {
  const q = currentQuestion.value;
  return q && "pitchInfo" in q ? q.pitchInfo : null;
});
const answered = computed(() => selectedIndex.value !== null);
const isAnswerCorrect = computed(
  () => answered.value && currentQuestion.value !== null && selectedIndex.value === currentQuestion.value.answerIndex,
);
const quizProgressPct = computed(() => {
  const total = quizQuestions.value.length || 1;
  const done = quizFinished.value ? total : quizIndex.value + (answered.value ? 1 : 0);
  return Math.round((done / total) * 100);
});
const quizAccuracy = computed(() =>
  Math.round((quizCorrect.value / (quizQuestions.value.length || 1)) * 100),
);

watch(
  () => route.params.arg || uiState.arg,
  (val) => {
    const raw = String(val || "").toLowerCase();
    if (!raw) return;
    if (raw === "pairs") activeTab.value = "pairs";
    else if (raw === "pitch") activeTab.value = "pitch";
    else if (raw === "pitch-quiz") launchQuizTab("pitch");
    else if (raw === "quiz" || raw === "cross-script") launchQuizTab("cross-script");
    else if (raw === "minimal-pair") launchQuizTab("minimal-pair");
    else if (raw === "confusable-quiz") launchQuizTab("confusable");
    else if (raw === "confusable") activeTab.value = "confusable";
  },
);

function goBack(): void {
  stopSound();
  goBackOr(router, "/kana");
}

function isPlaying(clip?: string): boolean {
  if (!clip) return false;
  return !audioState.activePreview && (audioState.activeClip === clip || audioState.activeAudio === clip);
}

function playClip(clip?: string, script?: KanaScript): void {
  if (!clip) return;
  if (clip.startsWith("k") && db && Array.isArray(db.heard)) {
    const key = clip + (script === "katakana" ? "-1" : "-0");
    if (!db.heard.includes(key)) {
      db.heard.push(key);
      activity();
    }
  }
  toggleAudio([clip]);
}

function startQuiz(mode: ActiveQuizMode, customQuestions?: LabQuestion[]): void {
  stopSound();
  quizMode.value = mode;
  quizQuestions.value = customQuestions?.length
    ? customQuestions
    : mode === "pitch"
      ? buildPitchClinicQuiz(10)
      : buildKanaLabQuiz(mode, 10);
  quizIndex.value = 0;
  selectedIndex.value = null;
  quizCorrect.value = 0;
  quizFinished.value = false;
  missedRecords.value = [];
  if (quizQuestions.value[0]?.audioOnly && quizQuestions.value[0]?.audioClip) {
    playClip(quizQuestions.value[0].audioClip);
  }
}

function launchQuizTab(mode: ActiveQuizMode): void {
  activeTab.value = "quiz";
  startQuiz(mode);
}

function chooseOption(idx: number): void {
  const q = currentQuestion.value;
  if (!q || answered.value || idx < 0 || idx >= q.options.length) return;
  selectedIndex.value = idx;
  if (idx === q.answerIndex) quizCorrect.value++;
  else missedRecords.value.push({ question: q, chosen: q.options[idx] });
  if (q.audioClip && !q.audioOnly) playClip(q.audioClip);
}

function nextQuestion(): void {
  if (!answered.value) return;
  stopSound();
  if (quizIndex.value + 1 >= quizQuestions.value.length) {
    quizFinished.value = true;
    activity();
    return;
  }
  quizIndex.value++;
  selectedIndex.value = null;
  const next = currentQuestion.value;
  if (next?.audioOnly && next.audioClip) playClip(next.audioClip);
}

function retryMissed(): void {
  const retryList = missedRecords.value.map((m) => m.question);
  if (retryList.length) startQuiz(quizMode.value, retryList);
}

function onKeydown(e: KeyboardEvent): void {
  if (activeTab.value !== "quiz" || quizFinished.value) return;
  if (e.defaultPrevented || e.repeat || e.isComposing || e.keyCode === 229) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (typeof document !== "undefined" && document.querySelector("dialog[open]")) return;
  const target = e.target as HTMLElement | null;
  if (target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable)) return;
  const q = currentQuestion.value;
  if (!q) return;
  if (!answered.value && e.key >= "1" && e.key <= String(q.options.length)) {
    e.preventDefault();
    chooseOption(Number(e.key) - 1);
  } else if (answered.value && (e.key === "Enter" || e.key === " ")) {
    const interactive = target?.closest("button, a");
    if (interactive && !(interactive as HTMLButtonElement).disabled) return;
    e.preventDefault();
    nextQuestion();
  } else if ((e.key === "r" || e.key === "R") && q.audioClip) {
    e.preventDefault();
    playClip(q.audioClip);
  }
}

onMounted(() => window.addEventListener("keydown", onKeydown));
onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKeydown);
  stopSound();
});
</script>

<template>
  <div class="kana-lab" data-no-lookup>
    <div class="lab-topbar">
      <button type="button" class="lab-back" aria-label="返回五十音" @click="goBack">
        <AppIcon name="chev" class="lab-back-icon" />
        <span>返回五十音</span>
      </button>
      <span class="lab-mastery" aria-live="polite">
        已听读 {{ masteredCount }} / {{ KANA_TOTAL }}
      </span>
    </div>

    <div class="lab-header">
      <h1>五十音实验室</h1>
      <p>形近假名笔顺 · 音拍听辨对立 · 东京音调诊所 · 平↔片互认</p>
    </div>

    <div class="lab-tabs" role="tablist" aria-label="五十音实验室板块">
      <button
        v-for="tab in LAB_TABS"
        :key="tab.key"
        type="button"
        role="tab"
        class="lab-tab"
        :class="{ active: activeTab === tab.key }"
        :aria-selected="activeTab === tab.key"
        :data-lab-tab="tab.key"
        @click="activeTab = tab.key"
      >
        {{ tab.label }}
      </button>
    </div>

    <!-- Tab 1: 形近诊所 -->
    <section v-if="activeTab === 'confusable'" class="lab-section" aria-label="形近假名诊所">
      <div class="lab-filter-row">
        <button
          v-for="[key, label] in ([['all', '全部 10 组'], ['katakana', '片假名 5 组'], ['hiragana', '平假名 5 组']] as const)"
          :key="key"
          type="button"
          class="lab-pill"
          :class="{ active: scriptFilter === key }"
          @click="scriptFilter = key"
        >
          {{ label }}
        </button>
      </div>

      <div class="clinic-grid">
        <article v-for="group in filteredGroups" :key="group.id" class="clinic-card">
          <div class="clinic-head">
            <span class="clinic-badge">{{ group.script === "katakana" ? "片假名" : "平假名" }}</span>
            <h2 lang="ja">{{ group.title }}</h2>
          </div>
          <p class="clinic-summary">{{ group.summary }}</p>

          <div class="clinic-items" :class="{ three: group.items.length >= 3 }">
            <button
              v-for="item in group.items"
              :key="item.kana"
              type="button"
              class="glyph-tile"
              :class="{ playing: isPlaying(item.clip) }"
              :aria-label="'朗读 ' + item.kana + '（' + item.romaji + '）'"
              :aria-pressed="isPlaying(item.clip)"
              @click="playClip(item.clip, group.script)"
            >
              <div class="glyph-top">
                <span class="glyph-char" lang="ja">{{ item.kana }}</span>
                <span class="glyph-aud" aria-hidden="true"><AppIcon name="speaker" /></span>
              </div>
              <div class="glyph-meta">
                <strong class="glyph-romaji">{{ item.romaji }}</strong>
                <span class="glyph-pair" lang="ja">
                  {{ group.script === "katakana" ? "平" : "片" }} {{ item.counterpart }}
                </span>
                <span class="glyph-origin">源「{{ item.origin }}」</span>
              </div>
              <p class="glyph-hint">{{ item.strokeHint }}</p>
            </button>
          </div>
        </article>
      </div>

      <div class="lab-cta-bar">
        <button type="button" class="btn primary" @click="launchQuizTab('confusable')">
          <AppIcon name="play" />开始形近辨认测验（10 题）
        </button>
      </div>
    </section>

    <!-- Tab 2: 听辨对立 -->
    <section v-else-if="activeTab === 'pairs'" class="lab-section" aria-label="最小对立对听辨">
      <div class="lab-filter-row">
        <button
          type="button"
          class="lab-pill"
          :class="{ active: pairCategory === 'all' }"
          @click="pairCategory = 'all'"
        >
          全部 {{ MINIMAL_PAIRS.length }} 组
        </button>
        <button
          v-for="cat in MINIMAL_PAIR_CATEGORIES"
          :key="cat.key"
          type="button"
          class="lab-pill"
          :class="{ active: pairCategory === cat.key }"
          @click="pairCategory = cat.key"
        >
          {{ cat.label }}
        </button>
      </div>

      <p v-if="activePairMeta" class="lab-cat-note">{{ activePairMeta.subtitle }}</p>

      <div class="pairs-list">
        <article v-for="pair in filteredPairs" :key="pair.id" class="pair-card">
          <div class="pair-head">
            <span class="clinic-badge">{{ pair.categoryLabel }}</span>
            <h2 lang="ja">{{ pair.focus }}</h2>
          </div>

          <div class="pair-ab">
            <button
              v-for="side in [pair.left, pair.right]"
              :key="side.clip + side.display"
              type="button"
              class="pair-side"
              :class="{ playing: isPlaying(side.clip) }"
              :aria-label="'朗读 ' + side.display + ' ' + side.zh"
              :aria-pressed="isPlaying(side.clip)"
              @click="playClip(side.clip)"
            >
              <div class="pair-side-top">
                <span class="pair-word" lang="ja">{{ side.display }}</span>
                <AppIcon name="speaker" class="pair-aud-icon" />
              </div>
              <span v-if="side.display !== side.kana" class="pair-kana" lang="ja">{{ side.kana }}</span>
              <span class="pair-mora" lang="ja">{{ side.mora }}</span>
              <span class="pair-zh">{{ side.zh }}</span>
            </button>
          </div>

          <p class="pair-tip">{{ pair.tip }}</p>
        </article>
      </div>

      <div class="lab-cta-bar">
        <button type="button" class="btn primary" @click="launchQuizTab('minimal-pair')">
          <AppIcon name="headphones" />开始听辨对立测验（10 题）
        </button>
      </div>
    </section>

    <!-- Tab 3: 音调诊所 -->
    <PitchClinicTab
      v-else-if="activeTab === 'pitch'"
      :active-clip="audioState.activeClip"
      :active-audio="audioState.activeAudio"
      :active-preview="audioState.activePreview"
      @play="playClip"
      @start-quiz="launchQuizTab('pitch')"
    />

    <!-- Tab 4: 平↔片互认 & 靶向自测台 -->
    <section v-else class="lab-section" aria-label="五十音靶向自测">
      <div class="lab-filter-row">
        <button
          v-for="m in QUIZ_MODES"
          :key="m.key"
          type="button"
          class="lab-pill"
          :class="{ active: quizMode === m.key }"
          :data-quiz-mode="m.key"
          @click="startQuiz(m.key)"
        >
          {{ m.label }}
        </button>
      </div>

      <div v-if="!quizFinished && currentQuestion" class="quiz-stage">
        <div class="quiz-progress-row">
          <span>第 {{ quizIndex + 1 }} / {{ quizQuestions.length }} 题</span>
          <span class="quiz-score">已答对 {{ quizCorrect }}</span>
        </div>
        <div class="quiz-bar" aria-hidden="true">
          <div class="quiz-bar-fill" :style="{ width: quizProgressPct + '%' }"></div>
        </div>

        <p class="quiz-prompt">{{ currentQuestion.prompt }}</p>

        <div class="quiz-cue-box">
          <template v-if="currentQuestion.audioOnly">
            <button
              type="button"
              class="quiz-listen-btn"
              :class="{ playing: isPlaying(currentQuestion.audioClip) }"
              :aria-pressed="isPlaying(currentQuestion.audioClip)"
              @click="playClip(currentQuestion.audioClip)"
            >
              <AppIcon name="speaker" />
              <span>{{ isPlaying(currentQuestion.audioClip) ? "正在朗读…" : "点击听辨发音" }}</span>
            </button>
            <span class="quiz-cue-sub" lang="ja">{{ currentQuestion.cue }}</span>
            <span v-if="currentQuestion.cueSub" class="quiz-cue-sub">{{ currentQuestion.cueSub }}</span>
          </template>
          <template v-else>
            <div class="quiz-cue-main" lang="ja">{{ currentQuestion.cue }}</div>
            <div class="quiz-cue-meta">
              <span v-if="currentQuestion.cueSub" class="quiz-cue-sub">{{ currentQuestion.cueSub }}</span>
              <button
                v-if="currentQuestion.audioClip"
                type="button"
                class="quiz-replay-btn"
                :class="{ playing: isPlaying(currentQuestion.audioClip) }"
                aria-label="播放参考发音"
                @click="playClip(currentQuestion.audioClip)"
              >
                <AppIcon name="speaker" /><span>听发音</span>
              </button>
            </div>
          </template>
        </div>

        <div
          class="quiz-options"
          :class="{
            pair: currentQuestion.options.length === 2,
            stack: currentQuestion.options.length === 3,
          }"
        >
          <button
            v-for="(opt, idx) in currentQuestion.options"
            :key="opt + '-' + idx"
            type="button"
            class="quiz-opt"
            :class="{
              correct: answered && idx === currentQuestion.answerIndex,
              wrong: answered && selectedIndex === idx && idx !== currentQuestion.answerIndex,
              dim: answered && idx !== currentQuestion.answerIndex && selectedIndex !== idx,
            }"
            :disabled="answered"
            @click="chooseOption(idx)"
          >
            <span class="quiz-opt-key" aria-hidden="true">{{ idx + 1 }}</span>
            <span class="quiz-opt-body">
              <strong class="quiz-opt-label" lang="ja">{{ opt }}</strong>
              <small v-if="currentQuestion.optionSubs?.[idx]" class="quiz-opt-sub">
                {{ currentQuestion.optionSubs[idx] }}
              </small>
            </span>
          </button>
        </div>

        <div
          v-if="answered"
          class="quiz-feedback"
          :class="isAnswerCorrect ? 'ok' : 'bad'"
          role="status"
          aria-live="polite"
        >
          <div class="feedback-head">
            <strong>{{ isAnswerCorrect ? "答对了" : "再辨认一次，记住关键差别" }}</strong>
            <span class="feedback-ans" lang="ja">
              正确：{{ currentQuestion.answer }}
              <PitchAccent
                v-if="currentPitchInfo"
                :word="currentPitchInfo.word"
                :reading="currentPitchInfo.kana"
              />
            </span>
          </div>
          <p class="feedback-exp">{{ currentQuestion.explanation }}</p>
          <div v-if="currentQuestion.compareClips?.length" class="feedback-clips">
            <button
              v-for="item in currentQuestion.compareClips"
              :key="item.clip + item.label"
              type="button"
              class="compare-chip"
              :class="{ playing: isPlaying(item.clip) }"
              @click="playClip(item.clip)"
            >
              <AppIcon name="speaker" /><span lang="ja">{{ item.label }}</span>
            </button>
          </div>
          <div class="feedback-actions">
            <button type="button" class="btn primary" @click="nextQuestion">
              {{ quizIndex + 1 >= quizQuestions.length ? "查看结果" : "下一题" }}
              <AppIcon name="arrow" />
            </button>
          </div>
        </div>
      </div>

      <!-- Quiz summary -->
      <div v-else class="quiz-summary">
        <div class="summary-score-row">
          <div class="summary-num">{{ quizCorrect }} / {{ quizQuestions.length }}</div>
          <div class="summary-meta">
            <strong>正确率 {{ quizAccuracy }}%</strong>
            <small>
              {{
                missedRecords.length === 0
                  ? "本轮易混项全部清晰拿下，状态很稳。"
                  : "点下方错题可直接对比发音与记忆口诀。"
              }}
            </small>
          </div>
        </div>

        <div class="summary-actions">
          <button type="button" class="btn primary" @click="startQuiz(quizMode)">再来一轮</button>
          <button v-if="missedRecords.length" type="button" class="btn" @click="retryMissed">
            重练错题（{{ missedRecords.length }} 题）
          </button>
        </div>

        <div v-if="missedRecords.length" class="missed-list">
          <h3>本轮易混复盘</h3>
          <article v-for="m in missedRecords" :key="m.question.id" class="missed-item">
            <div class="missed-top">
              <strong lang="ja">{{ m.question.answer }}</strong>
              <span class="missed-chosen">误选：{{ m.chosen }}</span>
              <button
                v-if="m.question.audioClip"
                type="button"
                class="compare-chip"
                :class="{ playing: isPlaying(m.question.audioClip) }"
                @click="playClip(m.question.audioClip)"
              >
                <AppIcon name="speaker" /><span>听发音</span>
              </button>
            </div>
            <p>{{ m.question.explanation }}</p>
          </article>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped lang="scss">
.kana-lab {
  max-width: 820px;
  margin: 0 auto;
  display: grid;
  gap: 16px;
  padding-bottom: 96px;
  min-width: 0;
}
@media (min-width: 961px) {
  .kana-lab { padding-top: 20px; }
}
.lab-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.lab-back {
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
  :deep(.lab-back-icon) { width: 16px; height: 16px; transform: rotate(180deg); }
}
.lab-mastery {
  display: inline-flex;
  align-items: center;
  min-height: 30px;
  padding: 0 11px;
  border-radius: var(--radius-full);
  background: var(--accent-soft);
  color: var(--accent-text);
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.lab-header {
  display: grid;
  gap: 6px;
  h1 { margin: 0; font-size: clamp(22px, 3vw, 28px); font-weight: 700; color: var(--ink); letter-spacing: -0.02em; }
  p { margin: 0; font-size: 14px; color: var(--subtle-text); line-height: 1.5; }
}
.lab-tabs {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 4px;
  padding: 3px;
  border-radius: var(--radius-lg);
  background: var(--control-track);
}
.lab-tab {
  min-height: 40px;
  padding: 8px 6px;
  border: 0;
  border-radius: calc(var(--radius-lg) - 3px);
  font-size: 13px;
  font-weight: 600;
  color: var(--subtle-text);
  background: transparent;
  white-space: nowrap;
  cursor: pointer;
  transition: background var(--dur-fast) var(--ease-standard), color var(--dur-fast) var(--ease-standard);
  &.active { background: var(--surface); color: var(--accent-text); box-shadow: var(--shadow-pill); }
}
@media (max-width: 420px) {
  .lab-tab { font-size: 12px; padding: 8px 4px; }
}
.lab-section { display: grid; gap: 14px; min-width: 0; }
.lab-filter-row { display: flex; flex-wrap: wrap; gap: 8px; }
.lab-pill {
  min-height: 40px;
  padding: 0 14px;
  border-radius: var(--radius-full);
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--subtle-text);
  font-size: 13px;
  font-weight: 560;
  cursor: pointer;
  transition: background var(--dur-fast) ease, border-color var(--dur-fast) ease, color var(--dur-fast) ease;
  &.active { background: var(--accent-soft); border-color: var(--border-accent); color: var(--accent-text); }
}
.lab-cat-note {
  margin: 0;
  padding: 8px 12px;
  border-left: 3px solid var(--accent);
  background: var(--accent-soft);
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  color: var(--ink);
  font-size: 13px;
  line-height: 1.5;
}
.clinic-grid, .pairs-list { display: grid; gap: 12px; min-width: 0; }
.clinic-card, .pair-card, .quiz-stage, .quiz-summary {
  display: grid;
  gap: 12px;
  padding: 16px;
  border-radius: var(--radius-lg);
  background: var(--surface);
  border: 1px solid var(--border);
  min-width: 0;
}
.clinic-head, .pair-head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  h2 { margin: 0; font-size: 17px; font-weight: 700; color: var(--ink); min-width: 0; overflow-wrap: anywhere; }
}
.clinic-badge {
  flex: none;
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: var(--radius-full);
  background: var(--surface-raised);
  color: var(--accent-text);
  font-size: 11px;
  font-weight: 600;
}
.clinic-summary, .pair-tip {
  margin: 0;
  padding-left: 10px;
  border-left: 2px solid var(--border-accent);
  font-size: 13px;
  line-height: 1.55;
  color: var(--subtle-text);
}
.clinic-items, .pair-ab {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.clinic-items.three { grid-template-columns: repeat(3, minmax(0, 1fr)); }
@media (max-width: 560px) {
  .clinic-items.three { grid-template-columns: 1fr; }
}
.glyph-tile, .pair-side {
  display: grid;
  gap: 5px;
  align-content: start;
  text-align: left;
  min-height: 44px;
  padding: 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-subtle);
  background: var(--surface-subtle);
  color: var(--ink);
  cursor: pointer;
  min-width: 0;
  transition: background var(--dur-fast) ease, border-color var(--dur-fast) ease;
  &:hover { background: var(--surface-hover); border-color: var(--border-accent); }
  &.playing { background: var(--accent-soft); border-color: var(--accent); }
}
.glyph-top, .pair-side-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.glyph-char { font-family: var(--sans-ja); font-size: clamp(32px, 5vw, 40px); font-weight: 700; line-height: 1.1; color: var(--ink); }
.glyph-aud {
  display: inline-grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: var(--radius-full);
  background: var(--surface);
  color: var(--accent-text);
  border: 1px solid var(--border);
  :deep(.icon) { width: 16px; height: 16px; }
}
.glyph-meta { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px; font-size: 12px; }
.glyph-romaji { font-family: var(--mono); font-size: 13px; color: var(--accent-text); }
.glyph-pair, .glyph-origin, .pair-mora, .quiz-cue-sub, .quiz-opt-sub { color: var(--text-muted); }
.glyph-hint { margin: 0; font-size: 12.5px; line-height: 1.5; color: var(--subtle-text); }
.pair-word { font-family: var(--sans-ja); font-size: clamp(19px, 3.6vw, 24px); font-weight: 700; color: var(--ink); overflow-wrap: anywhere; }
.pair-aud-icon { flex: none; width: 17px; height: 17px; color: var(--accent-text); }
.pair-kana { font-family: var(--sans-ja); font-size: 13px; color: var(--accent-text); }
.pair-mora, .quiz-opt-sub { font-size: 12px; }
.pair-zh { font-size: 13px; font-weight: 550; color: var(--subtle-text); }
.lab-cta-bar { display: flex; justify-content: center; padding-top: 4px; }
.quiz-progress-row { display: flex; align-items: center; justify-content: space-between; font-size: 13px; color: var(--text-muted); font-variant-numeric: tabular-nums; }
.quiz-score { color: var(--positive); font-weight: 600; }
.quiz-bar { height: 5px; border-radius: var(--radius-full); background: var(--surface-muted); overflow: hidden; }
.quiz-bar-fill { height: 100%; border-radius: var(--radius-full); background: var(--primary-fill); transition: width 220ms var(--ease-standard); }
.quiz-prompt { margin: 0; font-size: 14px; font-weight: 600; color: var(--subtle-text); }
.quiz-cue-box { display: grid; justify-items: center; gap: 8px; padding: 16px 12px; border-radius: var(--radius-md); background: var(--surface-subtle); }
.quiz-cue-main { font-family: var(--sans-ja); font-size: clamp(44px, 9vw, 60px); font-weight: 700; line-height: 1.1; color: var(--ink); }
.quiz-cue-meta { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 10px; }
.quiz-cue-sub { font-size: 13px; }
.quiz-listen-btn, .quiz-replay-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 18px;
  border-radius: var(--radius-full);
  border: 1px solid var(--border-accent);
  background: var(--accent-soft);
  color: var(--accent-text);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  &.playing { background: var(--primary-fill); border-color: var(--primary-fill); color: var(--text-on-accent); }
  :deep(.icon) { width: 18px; height: 18px; }
}
.quiz-replay-btn { min-height: 40px; padding: 0 12px; font-size: 13px; }
.quiz-options { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.quiz-options.stack { grid-template-columns: 1fr; }
@media (max-width: 420px) {
  .quiz-options.pair { grid-template-columns: 1fr; }
}
.quiz-opt {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 56px;
  padding: 10px 14px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--ink);
  text-align: left;
  cursor: pointer;
  min-width: 0;
  transition: background var(--dur-fast) ease, border-color var(--dur-fast) ease, opacity var(--dur-fast) ease;
  &:not(:disabled):hover { background: var(--surface-hover); border-color: var(--border-accent); }
  &.correct { background: var(--positive-soft); border-color: var(--positive-border); color: var(--positive); }
  &.wrong { background: var(--negative-soft); border-color: var(--negative-border); color: var(--negative); }
  &.dim { opacity: 0.52; }
}
.quiz-opt-key {
  flex: none;
  display: inline-grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: var(--radius-xs);
  background: var(--surface-raised);
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 600;
}
@media (max-width: 640px) { .quiz-opt-key { display: none; } }
.quiz-opt-body { display: grid; gap: 2px; min-width: 0; }
.quiz-opt-label { font-family: var(--sans-ja); font-size: clamp(20px, 4vw, 24px); font-weight: 700; line-height: 1.25; overflow-wrap: anywhere; }
.quiz-feedback {
  display: grid;
  gap: 10px;
  padding: 14px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  &.ok { background: var(--positive-soft); border-color: var(--positive-border); .feedback-head strong { color: var(--positive); } }
  &.bad { background: var(--negative-soft); border-color: var(--negative-border); .feedback-head strong { color: var(--negative); } }
}
.feedback-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 8px; font-size: 14px; }
.feedback-ans { font-family: var(--sans-ja); font-weight: 600; color: var(--ink); }
.feedback-exp { margin: 0; font-size: 13.5px; line-height: 1.55; color: var(--ink); }
.feedback-clips { display: flex; flex-wrap: wrap; gap: 8px; }
.compare-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 40px;
  padding: 0 12px;
  border-radius: var(--radius-full);
  border: 1px solid var(--border-strong);
  background: transparent;
  color: var(--ink);
  font-size: 13px;
  font-weight: 560;
  cursor: pointer;
  &.playing { border-color: var(--accent); color: var(--accent-text); }
  :deep(.icon) { width: 15px; height: 15px; }
}
.feedback-actions { display: flex; justify-content: flex-end; }
.summary-score-row { display: flex; flex-wrap: wrap; align-items: center; gap: 16px; }
.summary-num { font-size: 36px; font-weight: 760; color: var(--accent-text); font-variant-numeric: tabular-nums; }
.summary-meta {
  display: grid;
  gap: 4px;
  strong { font-size: 16px; color: var(--ink); }
  small { font-size: 13px; color: var(--subtle-text); }
}
.summary-actions { display: flex; flex-wrap: wrap; gap: 10px; }
.missed-list {
  display: grid;
  gap: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--border-subtle);
  h3 { margin: 0; font-size: 14px; font-weight: 650; color: var(--ink); }
}
.missed-item {
  display: grid;
  gap: 6px;
  padding: 10px 0;
  border-bottom: 1px solid var(--border-subtle);
  &:last-child { border-bottom: 0; padding-bottom: 0; }
  p { margin: 0; font-size: 13px; line-height: 1.5; color: var(--subtle-text); }
}
.missed-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  strong { font-family: var(--sans-ja); font-size: 18px; color: var(--ink); }
}
.missed-chosen { font-size: 12.5px; color: var(--negative); }
</style>
