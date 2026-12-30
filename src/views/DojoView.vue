<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import AppIcon from "../components/AppIcon.vue";
import {
  ADJ_FORM_SPECS,
  ALL_ADJ_FORMS,
  ALL_VERB_FORMS,
  DOJO_STATS_STORAGE_KEY,
  VERB_FORM_SPECS,
  checkDojoAnswer,
  generateDojoSession,
  pickWeakForms,
  recordDojoResult,
  sanitizeDojoStats,
  summarizeDojoMastery,
} from "../domain/conjugationDojo.ts";
import { pickCompletionNote } from "../domain/studyCelebration.ts";
import { bindRomajiInput } from "../utils/romajiInput.ts";
import { pad } from "../utils/text.js";
import {
  inStage,
  offsets,
  onStageLoaded,
  STAGES,
  WORDS,
} from "../stores/courseStore.js";
import {
  activity,
  platform,
  platformMobileRef,
  stageRef,
  toast,
  uiState,
} from "../stores/useAppStore.ts";
import { goBackOr, resolveBackTarget } from "../router/navHistory";

const route = useRoute();
const router = useRouter();

const rootRef = ref(null);
const inputRef = ref(null);
const feedbackRef = ref(null);

let romajiHandle = null;
const stagePackTick = ref(0);
const offStageLoaded =
  typeof onStageLoaded === "function"
    ? onStageLoaded(() => {
        stagePackTick.value++;
      })
    : null;

const isMobile = computed(() => {
  void uiState.renderTick;
  return platformMobileRef.value || platform.mobile;
});

const activeStage = computed(() => {
  const s = stageRef.value;
  return Number.isInteger(s) && s >= 0 && s <= 3 ? s : 0;
});

const levelLabel = computed(() => STAGES[activeStage.value] || "N5");

const routeArg = computed(() =>
  String(route.params.arg || uiState.arg || "").toLowerCase(),
);

const backTarget = computed(() => resolveBackTarget("/practice", "练习"));

function handleBack() {
  goBackOr(router, "/practice");
}

// ── Configuration State ─────────────────────────────────────
const category = ref("all"); // "all" | "verb" | "adj"
const selectedForms = ref([]); // DojoFormKey[]; empty => stage defaults
const trapOnly = ref(false);
const count = ref(10);
const COUNT_OPTIONS = [10, 15, 20];

const CATEGORY_OPTIONS = [
  { key: "all", label: "综合" },
  { key: "verb", label: "动词" },
  { key: "adj", label: "形容词" },
];

const showVerbForms = computed(() => category.value !== "adj");
const showAdjForms = computed(() => category.value !== "verb");

// ── Per-Form Mastery Persistence (hiyori-dojo-stats) ────────
const VERB_ONLY_SET = new Set(ALL_VERB_FORMS.filter((k) => !ALL_ADJ_FORMS.includes(k)));
const ADJ_ONLY_SET = new Set(ALL_ADJ_FORMS.filter((k) => !ALL_VERB_FORMS.includes(k)));

function loadDojoStats() {
  if (typeof localStorage === "undefined") return {};
  try {
    const raw = localStorage.getItem(DOJO_STATS_STORAGE_KEY);
    return raw ? sanitizeDojoStats(JSON.parse(raw)) : {};
  } catch {
    return {};
  }
}

const dojoStats = ref(loadDojoStats());

function saveDojoStats(next) {
  const cleanStats = sanitizeDojoStats(next);
  dojoStats.value = cleanStats;
  if (typeof localStorage === "undefined") return;
  try {
    if (!Object.keys(cleanStats).length) localStorage.removeItem(DOJO_STATS_STORAGE_KEY);
    else localStorage.setItem(DOJO_STATS_STORAGE_KEY, JSON.stringify(cleanStats));
  } catch {}
}

function onStorageSync(e) {
  if (e.key === DOJO_STATS_STORAGE_KEY || e.key === null) dojoStats.value = loadDojoStats();
}

const masteryList = computed(() => summarizeDojoMastery(dojoStats.value));
const masteryByKey = computed(() => Object.fromEntries(masteryList.value.map((m) => [m.key, m])));
const hasAnyStats = computed(() => masteryList.value.some((m) => m.total > 0));
const weakForms = computed(() => pickWeakForms(dojoStats.value));

function startWeakPreset() {
  const targets = weakForms.value;
  if (!targets.length) return;
  const hasVerbOnly = targets.some((k) => VERB_ONLY_SET.has(k));
  const hasAdjOnly = targets.some((k) => ADJ_ONLY_SET.has(k));
  const hasSharedTe = targets.includes("te");
  category.value =
    hasVerbOnly && !hasAdjOnly && !hasSharedTe
      ? "verb"
      : hasAdjOnly && !hasVerbOnly && !hasSharedTe
        ? "adj"
        : "all";
  trapOnly.value = false;
  selectedForms.value = [...targets];
  startSession();
}

function resetDojoStats() {
  saveDojoStats({});
  toast("已重置活用统计");
}

function toggleForm(key) {
  const set = new Set(selectedForms.value);
  if (set.has(key)) set.delete(key);
  else set.add(key);
  selectedForms.value = [...set];
}

function setCategory(next) {
  category.value = next;
  const allowed = new Set([
    ...(next !== "adj" ? VERB_FORM_SPECS.map((s) => s.key) : []),
    ...(next !== "verb" ? ADJ_FORM_SPECS.map((s) => s.key) : []),
  ]);
  selectedForms.value = selectedForms.value.filter((k) => allowed.has(k));
}

// ── Active Session State ────────────────────────────────────
const phase = ref("setup"); // "setup" | "active" | "result"
const sessionSeq = ref(0);
const questions = ref([]);
const records = ref([]); // { question, input, result }
const idx = ref(0);
const composing = ref(false);
const currentResult = ref(null);
const streak = ref(0);
const bestStreak = ref(0);

const currentQ = computed(() => questions.value[idx.value] || null);
const isLastQuestion = computed(
  () => questions.value.length > 0 && idx.value + 1 >= questions.value.length,
);

const progressWidth = computed(() => {
  if (!questions.value.length) return "0%";
  return `${(100 * (idx.value + 1)) / questions.value.length}%`;
});

const sourceFormLabel = computed(() => {
  const q = currentQ.value;
  if (!q) return "";
  if (q.category === "verb") return "辞书形";
  return q.sub === "adj-na" ? "な形容词" : "い形容词";
});

const missedItems = computed(() =>
  records.value
    .map((rec, i) => ({
      index: i,
      num: pad(i + 1),
      question: rec.question,
      input: rec.input,
      result: rec.result,
    }))
    .filter((item) => !item.result.ok),
);

const correctCount = computed(
  () => records.value.length - missedItems.value.length,
);

const scorePct = computed(() =>
  records.value.length ? (correctCount.value / records.value.length) * 100 : 0,
);

const completionNote = computed(() => {
  if (phase.value !== "result" || !records.value.length) return null;
  return pickCompletionNote({
    kind: "dojo",
    stage: activeStage.value,
    score: correctCount.value,
    total: records.value.length,
    streak: bestStreak.value,
  });
});

function buildStageWordRows(s) {
  void stagePackTick.value;
  const off = offsets[s]?.w || 0;
  const ids = inStage("w", s);
  let maxLocal = -1;
  for (const id of ids) {
    const loc = id - off;
    if (loc >= 0 && loc < 5000 && loc > maxLocal) maxLocal = loc;
  }
  if (maxLocal < 0) return [];
  const rows = new Array(maxLocal + 1).fill(null);
  for (const id of ids) {
    const loc = id - off;
    if (loc >= 0 && loc <= maxLocal) rows[loc] = WORDS[id] || null;
  }
  return rows;
}

function beginWithQuestions(list) {
  cleanupInputBindings();
  sessionSeq.value++;
  questions.value = list;
  records.value = [];
  idx.value = 0;
  composing.value = false;
  currentResult.value = null;
  streak.value = 0;
  bestStreak.value = 0;
  phase.value = list.length ? "active" : "setup";
  if (!list.length) {
    toast("当前筛选条件下暂无可用题目，请调整变形或关闭仅陷阱");
  }
}

function startSession() {
  const qs = generateDojoSession({
    stage: activeStage.value,
    category: category.value,
    forms: selectedForms.value.length ? selectedForms.value : undefined,
    count: count.value,
    trapOnly: trapOnly.value,
    words: buildStageWordRows(activeStage.value),
  });
  beginWithQuestions(qs);
}

function retryMissed() {
  const missed = missedItems.value.map((item) => item.question);
  if (!missed.length) {
    startSession();
    return;
  }
  const shuffled = [...missed];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  beginWithQuestions(shuffled);
}

function openSetup() {
  cleanupInputBindings();
  phase.value = "setup";
}

function applyRoutePreset(arg) {
  if (arg === "verbs") {
    category.value = "verb";
    selectedForms.value = [];
    trapOnly.value = false;
    startSession();
  } else if (arg === "adjectives") {
    category.value = "adj";
    selectedForms.value = [];
    trapOnly.value = false;
    startSession();
  } else if (arg === "traps") {
    category.value = "all";
    selectedForms.value = [];
    trapOnly.value = true;
    startSession();
  } else {
    category.value = "all";
    selectedForms.value = [];
    trapOnly.value = false;
    phase.value = "setup";
  }
}

watch(
  [routeArg, activeStage],
  ([arg]) => {
    applyRoutePreset(arg);
  },
  { immediate: true },
);

// ── Input, IME Composition & Grading ────────────────────────
function cleanupInputBindings() {
  if (romajiHandle) {
    romajiHandle.dispose();
    romajiHandle = null;
  }
  const root = rootRef.value;
  if (!root) return;
  for (const el of root.querySelectorAll(".romaji-pad, .romaji-switch")) {
    el.remove();
  }
}

function syncActiveInput() {
  cleanupInputBindings();
  if (phase.value !== "active" || !currentQ.value) return;

  if (currentResult.value) {
    if (isMobile.value) {
      feedbackRef.value?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
    return;
  }

  const input = inputRef.value;
  if (!input) return;
  romajiHandle = bindRomajiInput(input, false);
  platform.setupRomajiPad(input);
  if (isMobile.value && rootRef.value) {
    const padEl = rootRef.value.querySelector(".romaji-pad");
    if (padEl && padEl.parentElement !== rootRef.value) {
      rootRef.value.append(padEl);
    }
  }
  input.focus({ preventScroll: true });
}

watch(
  [phase, idx, sessionSeq, currentResult, isMobile, inputRef],
  async () => {
    await nextTick();
    syncActiveInput();
  },
  { flush: "post" },
);

function onCompositionStart() {
  composing.value = true;
}

function onCompositionEnd() {
  composing.value = false;
}

function submitAnswer() {
  if (phase.value !== "active" || !currentQ.value || currentResult.value) return;
  const raw = inputRef.value?.value ?? "";
  const result = checkDojoAnswer(currentQ.value, raw);
  if (result.errorKind === "empty") {
    toast("请先输入变形结果");
    inputRef.value?.focus({ preventScroll: true });
    return;
  }
  if (inputRef.value && result.normalizedInput) {
    inputRef.value.value = result.normalizedInput;
  }
  finalizeAnswer(result.normalizedInput || raw.trim(), result);
}

function revealSkip() {
  if (phase.value !== "active" || !currentQ.value || currentResult.value) return;
  const q = currentQ.value;
  const ansDisp = q.answer === q.kana ? q.answer : `${q.answer}（${q.kana}）`;
  finalizeAnswer("", {
    ok: false,
    normalizedInput: "",
    expected: q.answer,
    expectedKana: q.kana,
    accepted: [q.answer, q.kana, ...q.also],
    errorKind: "mismatch",
    explanation: `参考答案：${ansDisp}。${q.ruleHint}`,
  });
}

function finalizeAnswer(shownInput, result) {
  currentResult.value = result;
  if (result.ok) {
    streak.value++;
    if (streak.value > bestStreak.value) bestStreak.value = streak.value;
  } else {
    streak.value = 0;
  }
  if (currentQ.value?.form) {
    saveDojoStats(
      recordDojoResult(dojoStats.value, currentQ.value.form, Boolean(result.ok)),
    );
  }
  records.value.push({
    question: currentQ.value,
    input: shownInput,
    result,
  });
  activity();
}

function nextQuestion() {
  if (phase.value !== "active" || !currentResult.value) return;
  if (idx.value + 1 >= questions.value.length) {
    cleanupInputBindings();
    phase.value = "result";
    return;
  }
  idx.value++;
  composing.value = false;
  currentResult.value = null;
}

function handleFormSubmit() {
  if (composing.value) return;
  if (currentResult.value) nextQuestion();
  else submitAnswer();
}

function onInputEnter(e) {
  if (e.isComposing || e.keyCode === 229 || composing.value) return;
  e.preventDefault();
  handleFormSubmit();
}

function onGlobalKeydown(e) {
  if (phase.value !== "active") return;
  if (e.code !== "Enter" || e.repeat) return;
  if (e.isComposing || e.keyCode === 229 || composing.value) return;
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (document.querySelector("dialog[open]")) return;
  if (e.target === inputRef.value) return;
  if (e.target?.closest?.("a,button")) return;
  e.preventDefault();
  handleFormSubmit();
}

onMounted(() => {
  document.addEventListener("keydown", onGlobalKeydown);
  window.addEventListener("storage", onStorageSync);
  syncActiveInput();
});

onBeforeUnmount(() => {
  document.removeEventListener("keydown", onGlobalKeydown);
  window.removeEventListener("storage", onStorageSync);
  offStageLoaded?.();
  cleanupInputBindings();
});
</script>

<template>
  <div ref="rootRef" class="narrow dojo-stage" data-vue-managed="1">
    <template v-if="isMobile">
      <div class="study-bar practice-bar dojo-mobile-bar">
        <a
          class="back"
          :href="'#' + backTarget.href"
          :aria-label="'返回' + backTarget.label"
          @click.prevent="handleBack"
        >
          <AppIcon name="chev" />
        </a>
        <h1>活用特训台</h1>
        <button
          v-if="phase !== 'setup'"
          type="button"
          class="dojo-bar-btn"
          @click="openSetup"
        >
          配置
        </button>
      </div>
    </template>
    <template v-else>
      <a
        class="back"
        :href="'#' + backTarget.href"
        :aria-label="'返回' + backTarget.label"
        @click.prevent="handleBack"
      >
        <AppIcon name="arrow" />{{ backTarget.label }}
      </a>
      <div class="titleline">
        <div class="heading">
          <h1>活用特训台</h1>
          <span class="en">{{ levelLabel }} · DOJO</span>
        </div>
        <button
          v-if="phase !== 'setup'"
          type="button"
          class="btn dojo-config-btn"
          @click="openSetup"
        >
          调整配置
        </button>
      </div>
    </template>

    <!-- ── 1. Setup Surface ─────────────────────────────────── -->
    <section v-if="phase === 'setup'" class="panel dojo-setup">
      <div v-if="weakForms.length > 0 || hasAnyStats" class="dojo-weak-bar">
        <button v-if="weakForms.length > 0" type="button" class="dojo-weak-preset" @click="startWeakPreset">
          专攻薄弱变形 · {{ weakForms.length }} 项
        </button>
        <span v-else class="dojo-weak-status">已记录练习正确率，当前暂无薄弱变形</span>
        <button type="button" class="dojo-reset-stats" @click="resetDojoStats">重置统计</button>
      </div>

      <div class="dojo-group">
        <div class="dojo-group-head">
          <h2>练习词类</h2>
          <span class="dojo-hint">{{ levelLabel }} 词库</span>
        </div>
        <div class="dojo-seg" role="tablist" aria-label="词类选择">
          <button
            v-for="opt in CATEGORY_OPTIONS"
            :key="opt.key"
            type="button"
            role="tab"
            class="dojo-seg-btn"
            :class="{ active: category === opt.key }"
            :aria-selected="String(category === opt.key)"
            @click="setCategory(opt.key)"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>

      <div v-if="showVerbForms" class="dojo-group">
        <div class="dojo-group-head">
          <h2>动词活用形</h2>
          <span class="dojo-hint">
            {{ selectedForms.length ? "可多选" : `默认按 ${levelLabel} 进度自动出题` }}
          </span>
        </div>
        <div class="dojo-chips">
          <button
            v-for="spec in VERB_FORM_SPECS"
            :key="spec.key"
            type="button"
            class="dojo-chip"
            :class="{ active: selectedForms.includes(spec.key) }"
            :aria-pressed="String(selectedForms.includes(spec.key))"
            @click="toggleForm(spec.key)"
          >
            <span>{{ spec.label }}</span>
            <span v-if="masteryByKey[spec.key]?.total >= 3 && masteryByKey[spec.key]?.rate !== null" class="dojo-form-acc" :class="{ 'is-weak': masteryByKey[spec.key].isWeak }">{{ Math.round(masteryByKey[spec.key].rate * 100) }}%</span>
          </button>
        </div>
      </div>

      <div v-if="showAdjForms" class="dojo-group">
        <div class="dojo-group-head">
          <h2>形容词活用形</h2>
          <span class="dojo-hint">い形 · な形</span>
        </div>
        <div class="dojo-chips">
          <button
            v-for="spec in ADJ_FORM_SPECS"
            :key="spec.key"
            type="button"
            class="dojo-chip"
            :class="{ active: selectedForms.includes(spec.key) }"
            :aria-pressed="String(selectedForms.includes(spec.key))"
            @click="toggleForm(spec.key)"
          >
            <span>{{ spec.label }}</span>
            <span v-if="masteryByKey[spec.key]?.total >= 3 && masteryByKey[spec.key]?.rate !== null" class="dojo-form-acc" :class="{ 'is-weak': masteryByKey[spec.key].isWeak }">{{ Math.round(masteryByKey[spec.key].rate * 100) }}%</span>
          </button>
        </div>
      </div>

      <div class="dojo-group dojo-options-row">
        <button
          type="button"
          class="dojo-chip dojo-trap-toggle"
          :class="{ active: trapOnly }"
          :aria-pressed="String(trapOnly)"
          @click="trapOnly = !trapOnly"
        >
          仅练特殊一类与易错陷阱
        </button>
        <div class="dojo-count-group" role="group" aria-label="题目数量">
          <button
            v-for="n in COUNT_OPTIONS"
            :key="n"
            type="button"
            class="dojo-count-btn"
            :class="{ active: count === n }"
            :aria-pressed="String(count === n)"
            @click="count = n"
          >
            {{ n }} 题
          </button>
        </div>
      </div>

      <div class="actions center dojo-start-row">
        <button
          type="button"
          class="btn primary"
          data-do="dojo-start"
          @click="startSession"
        >
          <AppIcon name="play" />开始特训
        </button>
      </div>
    </section>

    <!-- ── 2. Active Question Surface ───────────────────────── -->
    <template v-else-if="phase === 'active' && currentQ">
      <div class="progresslabel">
        <span class="dojo-progress-meta">
          <span>{{ levelLabel }} · {{ currentQ.formLabel }}</span>
          <span v-if="streak >= 2" class="dojo-streak">连击 ×{{ streak }}</span>
        </span>
        <span>{{ idx + 1 }} / {{ questions.length }}</span>
      </div>
      <div class="progressbar">
        <i :style="{ width: progressWidth }"></i>
      </div>

      <form class="panel drill dojo-card" @submit.prevent="handleFormSubmit">
        <div class="dojo-badges">
          <span class="dojo-badge">{{ sourceFormLabel }}</span>
          <span class="dojo-arrow" aria-hidden="true">→</span>
          <span class="dojo-badge target">{{ currentQ.formLabel }}</span>
        </div>

        <h2 class="dojo-word" lang="ja">{{ currentQ.dict }}</h2>
        <p class="dojo-meaning">
          <span v-if="currentQ.reading && currentQ.reading !== currentQ.dict" lang="ja">
            {{ currentQ.reading }}
          </span>
          <span
            v-if="currentQ.reading && currentQ.reading !== currentQ.dict"
            aria-hidden="true"
          >
            ·
          </span>
          <span>{{ currentQ.meaning }}</span>
        </p>

        <input
          :key="currentQ.id + ':' + sessionSeq"
          ref="inputRef"
          lang="ja"
          class="drill-input"
          aria-label="输入活用变形答案"
          placeholder="输入日语、假名或罗马音"
          autocomplete="off"
          spellcheck="false"
          :readonly="Boolean(currentResult)"
          @compositionstart="onCompositionStart"
          @compositionend="onCompositionEnd"
          @keydown.enter="onInputEnter"
        />

        <div
          v-if="currentResult"
          ref="feedbackRef"
          class="drill-result"
          :data-correct="String(currentResult.ok)"
        >
          <div class="dojo-result-head">
            <b>
              {{ currentResult.ok ? "正确" : "参考答案" }}　<span lang="ja">{{ currentQ.answer }}</span>
              <span
                v-if="currentQ.kana && currentQ.kana !== currentQ.answer"
                class="dojo-result-kana"
                lang="ja"
              >
                （{{ currentQ.kana }}）
              </span>
            </b>
            <span v-if="currentQ.tricky" class="dojo-trap-tag">
              {{ currentQ.tricky }}
            </span>
          </div>
          <p>{{ currentResult.explanation }}</p>
        </div>

        <div v-if="!isMobile" class="actions center">
          <button
            v-if="currentResult"
            type="button"
            class="btn primary"
            data-do="dojo-next"
            @click="nextQuestion"
          >
            {{ isLastQuestion ? "查看结果" : "下一题" }}
          </button>
          <template v-else>
            <button type="button" class="btn" @click="revealSkip">不会</button>
            <button type="submit" class="btn primary" data-do="dojo-check">
              检查
            </button>
          </template>
        </div>
      </form>

      <div v-if="isMobile" class="actions center practice-actions">
        <button
          v-if="currentResult"
          type="button"
          class="btn primary"
          data-do="dojo-next"
          @click="nextQuestion"
        >
          {{ isLastQuestion ? "查看结果" : "下一题" }}
        </button>
        <template v-else>
          <button type="button" class="btn" @click="revealSkip">不会</button>
          <button
            type="button"
            class="btn primary"
            data-do="dojo-check"
            @click="submitAnswer"
          >
            检查
          </button>
        </template>
      </div>
    </template>

    <!-- ── 3. Result & Mistake Review Surface ───────────────── -->
    <div v-else-if="phase === 'result'" class="panel studybox session-result">
      <div class="session-summary">
        <div class="score-ring" :style="{ '--score': scorePct + '%' }">
          <strong>{{ correctCount }}<small>{{ " / " + records.length }}</small></strong>
        </div>
        <h2>{{ missedItems.length ? "特训完成" : "全部答对" }}</h2>
        <p v-if="bestStreak >= 3" class="dojo-best-streak">
          最高连击 ×{{ bestStreak }}
        </p>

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

        <details v-if="missedItems.length" open>
          <summary>错题剖析 · {{ missedItems.length }}</summary>
          <article v-for="item in missedItems" :key="item.index">
            <div>
              <span>{{ item.num }}</span>
              <strong lang="ja">
                {{ item.question.dict }} → {{ item.question.formLabel }}
              </strong>
            </div>
            <p>
              <template v-if="item.input">
                <del lang="ja">{{ item.input }}</del>{{ " → " }}
              </template>
              <b lang="ja">
                {{ item.question.answer }}
                <template v-if="item.question.kana && item.question.kana !== item.question.answer">
                  （{{ item.question.kana }}）
                </template>
              </b>
            </p>
            <small>{{ item.result.explanation }}</small>
          </article>
        </details>
      </div>

      <div class="actions center">
        <button
          v-if="missedItems.length"
          type="button"
          class="btn primary"
          @click="retryMissed"
        >
          重练错题 · {{ missedItems.length }}
        </button>
        <button
          type="button"
          class="btn"
          :class="{ primary: !missedItems.length }"
          @click="startSession"
        >
          再来一组
        </button>
        <button type="button" class="btn" @click="openSetup">调整配置</button>
        <a class="btn" href="#practice">返回练习</a>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.dojo-stage { min-width: 0; }
.dojo-mobile-bar {
  grid-template-columns: 56px 1fr 56px !important;
  align-items: center;
}
.dojo-bar-btn {
  justify-self: end; min-height: 40px; padding: 0 var(--gap-sm);
  white-space: nowrap; flex-shrink: 0;
  border-radius: var(--radius-full); background: transparent;
  color: var(--accent-text); font-size: var(--font-size-control); font-weight: 600;
}
.dojo-config-btn { margin-left: auto; min-height: 40px; }
.dojo-setup { display: grid; gap: var(--gap-xl); }
.dojo-group { display: grid; gap: var(--gap-sm); }
.dojo-group-head {
  display: flex; align-items: baseline; justify-content: space-between; gap: var(--gap-sm);
  h2 { margin: 0; font-size: var(--font-size-md); font-weight: 600; color: var(--text-primary); }
}
.dojo-hint { font-size: var(--font-size-caption); color: var(--text-muted); }
.dojo-seg {
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--gap-xs); padding: var(--gap-xs);
  border-radius: var(--radius-md); background: var(--control-track);
}
.dojo-seg-btn {
  min-height: 40px; border-radius: var(--radius-sm); background: transparent;
  color: var(--text-secondary); font-size: var(--font-size-control); font-weight: 600;
  transition: background var(--dur-fast) var(--ease-standard), color var(--dur-fast) var(--ease-standard);
  &.active { background: var(--control-thumb); color: var(--text-primary); box-shadow: var(--shadow-pill); }
}
.dojo-chips { display: flex; flex-wrap: wrap; gap: var(--gap-sm); }
.dojo-chip {
  display: inline-flex; align-items: center; justify-content: center; gap: var(--gap-xs);
  min-height: 40px; padding: 0 var(--gap-md);
  border: 1px solid var(--border); border-radius: var(--radius-full);
  background: var(--surface-raised); color: var(--text-secondary);
  font-size: var(--font-size-sm); font-weight: 500;
  transition: background var(--dur-fast) var(--ease-standard),
    border-color var(--dur-fast) var(--ease-standard),
    color var(--dur-fast) var(--ease-standard);
  &.active { border-color: var(--border-accent); background: var(--accent-soft); color: var(--accent-text); font-weight: 600; }
}
.dojo-form-acc {
  padding: 1px 6px; border-radius: var(--radius-full);
  background: var(--surface-subtle); color: var(--text-muted);
  font-size: var(--font-size-caption); font-weight: 600; font-variant-numeric: tabular-nums;
  &.is-weak { background: var(--warm-soft); color: var(--warm); }
}
.dojo-weak-bar {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
  gap: var(--gap-sm); padding-bottom: var(--gap-sm); border-bottom: 1px solid var(--border-subtle);
}
.dojo-weak-preset {
  display: inline-flex; align-items: center; justify-content: center;
  min-height: 40px; padding: 0 var(--gap-md);
  border: 1px solid var(--warm-border); border-radius: var(--radius-full);
  background: var(--warm-soft); color: var(--warm);
  font-size: var(--font-size-sm); font-weight: 600;
}
.dojo-weak-status { font-size: var(--font-size-caption); color: var(--text-muted); }
.dojo-reset-stats {
  min-height: 40px; padding: 0 var(--gap-sm); border-radius: var(--radius-md);
  background: transparent; color: var(--text-muted);
  font-size: var(--font-size-caption); font-weight: 500;
}
.dojo-options-row {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
  gap: var(--gap-md); padding-top: var(--gap-xs); border-top: 1px solid var(--border-subtle);
}
.dojo-count-group {
  display: inline-flex; gap: var(--gap-xs); padding: var(--gap-xs);
  border-radius: var(--radius-md); background: var(--control-track);
}
.dojo-count-btn {
  min-height: 36px; min-width: 56px; padding: 0 var(--gap-sm);
  border-radius: var(--radius-sm); background: transparent;
  color: var(--text-secondary); font-size: var(--font-size-sm); font-weight: 600;
  font-variant-numeric: tabular-nums;
  &.active { background: var(--control-thumb); color: var(--text-primary); box-shadow: var(--shadow-pill); }
}
.dojo-start-row { margin-top: var(--gap-xs); }
.dojo-progress-meta { display: inline-flex; align-items: center; gap: var(--gap-sm); }
.dojo-streak {
  padding: 1px 8px; border-radius: var(--radius-full);
  background: var(--positive-soft); color: var(--positive);
  font-size: var(--font-size-caption); font-weight: 600; font-variant-numeric: tabular-nums;
}
.dojo-badges {
  display: flex; align-items: center; justify-content: center;
  gap: var(--gap-sm); margin-bottom: var(--gap-md);
}
.dojo-badge {
  display: inline-flex; align-items: center; padding: 3px 10px;
  border-radius: var(--radius-full); background: var(--surface-raised);
  color: var(--text-secondary); font-size: var(--font-size-caption); font-weight: 600;
  &.target { background: var(--accent-soft); color: var(--accent-text); }
}
.dojo-arrow { color: var(--text-muted); font-size: var(--font-size-sm); }
.dojo-word {
  margin: 0; text-align: center; font-family: var(--sans-ja);
  font-size: clamp(26px, 6vw, 34px); font-weight: 700; color: var(--text-primary); line-height: 1.3;
}
.dojo-meaning {
  display: flex; flex-wrap: wrap; justify-content: center; gap: var(--gap-xs);
  margin: var(--gap-sm) 0 var(--gap-lg); color: var(--text-muted);
  font-size: var(--font-size-control); text-align: center;
}
.dojo-result-head {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--gap-sm);
}
.dojo-result-kana { font-weight: 500; color: var(--text-secondary); }
.dojo-trap-tag {
  padding: 2px 8px; border-radius: var(--radius-full);
  background: var(--warm-soft); color: var(--warm);
  font-size: var(--font-size-caption); font-weight: 600;
}
.dojo-best-streak { margin: var(--gap-xs) 0 0; font-size: var(--font-size-caption); color: var(--positive); font-weight: 600; }
.celebration-note {
  display: flex; align-items: center; gap: var(--gap-md); max-width: 460px;
  margin: var(--gap-md) auto var(--gap-xs); padding: var(--gap-xs);
  text-align: left; background: transparent;
}
.celebration-avatar {
  width: 36px; height: 36px; flex: none;
  border-radius: var(--radius-full); object-fit: cover; border: 1px solid var(--border);
}
.celebration-copy { min-width: 0; }
.celebration-jp { margin: 0; font-family: var(--sans-ja); font-size: var(--font-size-control); color: var(--text-primary); line-height: 1.55; }
.celebration-zh {
  margin: 2px 0 0; display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--gap-xs);
  font-size: var(--font-size-caption); color: var(--text-muted); line-height: 1.45;
}
.celebration-speaker { font-weight: 600; color: var(--text-secondary); }
</style>
