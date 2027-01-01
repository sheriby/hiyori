<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import AppIcon from "../components/AppIcon.vue";
import PitchAccent from "../components/PitchAccent.vue";
import PitchClinicTab from "../components/study/PitchClinicTab.vue";
import { goBackOr } from "../router/navHistory";
import { activity, db, progressVersion, toast, uiState } from "../stores/useAppStore.ts";
import { stampKanaLabReset, stampKanaLabUpdated } from "../stores/companionSync.ts";
import { requestConfirm } from "../stores/useConfirmStore.ts";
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
  buildDynamicPitchPool,
  buildPitchClinicQuiz,
  type DynamicPitchPool,
  type PitchClinicQuestion,
} from "../domain/pitchClinic.ts";
import { ensurePitchLoaded, getPitchTable, pitchVersion } from "../utils/pitch.ts";
import { inStage, WORDS } from "../stores/courseStore.ts";
import {
  createEmptyKanaLabStats,
  KANA_LAB_STATS_KEY,
  recordKanaLabAttempt,
  sanitizeKanaLabStats,
  summarizeKanaLabStats,
  type KanaLabMode,
  type KanaLabStats,
} from "../domain/kanaLabStats.ts";

type LabTab = "confusable" | "pairs" | "pitch" | "quiz";
type ActiveQuizMode = KanaLabMode;
type LabQuestion = KanaLabQuestion | PitchClinicQuestion;

const route = useRoute();
const router = useRouter();

const LAB_TABS: readonly { key: LabTab; label: string; statMode: KanaLabMode }[] = [
  { key: "confusable", label: "形近诊所", statMode: "confusable" },
  { key: "pairs", label: "听辨对立", statMode: "minimal-pair" },
  { key: "pitch", label: "音调诊所", statMode: "pitch" },
  { key: "quiz", label: "平↔片互认", statMode: "cross-script" },
];

const QUIZ_MODES: readonly { key: ActiveQuizMode; label: string }[] = [
  { key: "cross-script", label: "平↔片互认" },
  { key: "confusable", label: "形近辨认" },
  { key: "minimal-pair", label: "听辨对立" },
  { key: "pitch", label: "音调听辨" },
];

function loadLabStats(): KanaLabStats {
  try {
    if (typeof localStorage === "undefined") return createEmptyKanaLabStats();
    const raw = localStorage.getItem(KANA_LAB_STATS_KEY);
    if (!raw) return createEmptyKanaLabStats();
    return sanitizeKanaLabStats(JSON.parse(raw));
  } catch {
    return createEmptyKanaLabStats();
  }
}

function saveLabStats(next: KanaLabStats, isReset = false): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(KANA_LAB_STATS_KEY, JSON.stringify(next));
    }
  } catch {}
  if (isReset) stampKanaLabReset();
  else stampKanaLabUpdated();
}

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

void ensurePitchLoaded();

const dynamicPitchPool = computed<DynamicPitchPool | null>(() => {
  void pitchVersion.value;
  const table = getPitchTable();
  if (!table) return null;
  const n5Ids = inStage("w", 0);
  const validClips = new Set<string>(n5Ids.map((id: number) => `w${id}`));
  const n5Words: Array<readonly [string, string, string] | null> = [];
  for (const id of n5Ids) {
    n5Words[id] = WORDS[id] || null;
  }
  return buildDynamicPitchPool(n5Words, table, validClips);
});

const quizMode = ref<ActiveQuizMode>(initialQuizMode);
const quizQuestions = ref<LabQuestion[]>(
  initialQuizMode === "pitch"
    ? buildPitchClinicQuiz(10, Math.random, dynamicPitchPool.value)
    : buildKanaLabQuiz(initialQuizMode, 10),
);
const quizIndex = ref(0);
const selectedIndex = ref<number | null>(null);
const quizCorrect = ref(0);
const quizFinished = ref(false);
const missedRecords = ref<Array<{ question: LabQuestion; chosen: string }>>([]);
const labStats = ref<KanaLabStats>(loadLabStats());
const labSummary = computed(() => summarizeKanaLabStats(labStats.value));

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
      ? buildPitchClinicQuiz(10, Math.random, dynamicPitchPool.value)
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
  const isOk = idx === q.answerIndex;
  if (isOk) quizCorrect.value++;
  else missedRecords.value.push({ question: q, chosen: q.options[idx] });
  labStats.value = recordKanaLabAttempt(labStats.value, quizMode.value, isOk);
  saveLabStats(labStats.value);
  if (q.audioClip && !q.audioOnly) playClip(q.audioClip);
}

async function resetLabStats(): Promise<void> {
  const ok = await requestConfirm({
    title: "重置实验室统计",
    message: "确定清空形近辨认、听辨对立、音调诊所和平片互认的全部累计统计吗？此操作无法撤销。",
    confirmText: "重置统计",
    cancelText: "取消",
    danger: true,
  });
  if (!ok) return;
  labStats.value = createEmptyKanaLabStats();
  saveLabStats(labStats.value, true);
  toast("已重置五十音实验室统计");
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
        <span v-if="labSummary.byMode[tab.statMode].total >= 3" class="lab-tab-acc">
          {{ labSummary.byMode[tab.statMode].rate }}%
        </span>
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
      :pool-size="dynamicPitchPool?.totalWords"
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
          <span v-if="labSummary.byMode[m.key].total >= 3" class="lab-tab-acc">
            {{ labSummary.byMode[m.key].rate }}%
          </span>
        </button>
      </div>

      <div v-if="!quizFinished && currentQuestion" class="quiz-stage">
        <div class="quiz-progress-row">
          <span>第 {{ quizIndex + 1 }} / {{ quizQuestions.length }} 题</span>
          <span class="quiz-score">已答对 {{ quizCorrect }}</span>
        </div>
        <div class="quiz-bar" aria-hidden="true">
          <div class="quiz-bar-fill" :style="{ transform: 'scaleX(' + quizProgressPct / 100 + ')' }"></div>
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

        <div v-if="labSummary.total > 0" class="lab-mastery-bar">
          <span>累计已练 {{ labSummary.total }} 题 · 总正确率 {{ labSummary.rate }}%</span>
          <button type="button" class="lab-reset-btn" @click="resetLabStats">重置统计</button>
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

<style scoped lang="scss" src="./kanaLabView.scss"></style>
