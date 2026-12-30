<script setup>
import { computed, onUnmounted, ref } from "vue";
import AppIcon from "../components/AppIcon.vue";
import WelcomeSheet from "../components/WelcomeSheet.vue";
import { Insights } from "../domain/insights.ts";
import { Review } from "../domain/review.ts";
import { day, indexDay, mixedText, passageText, plain, range, wordLabel } from "../utils/text.js";
import { dailyKey, stageMistakes } from "../features/quiz/quizLogic.js";
import {
  ACTIVE_STAGES, allStageWords, chapters, GRAMMAR, inStage, isPreviewStage,
  LESSONS, localId, owners, sections, STAGES, unitName, WORDS,
} from "../stores/courseStore.js";
import {
  clockMinuteRef, dailyGoalKey, dailyReviewSummary, db, dueGrammar, finished,
  nextGroup, nextStep, nextUnit, passed, platform, progressVersion,
  reviewDoneKey, selectStage, setDailyGoal, stageLoadingRef, stageRef,
  studyTimes, uiState,
} from "../stores/useAppStore.ts";
import { applicationTitle, flowLabels, stepUrl } from "../services/studyFlow.js";
import { skillsDue } from "../services/drills.js";

function sectionLabel(i) {
  const n = nextGroup(i);
  if (n < 0 || !sections[i]?.[n]) return "继续学习";
  const session = db.groups[i]?.sessions[n];
  const { words, scene } = sections[i][n];
  const phase =
    session?.phase === "comprehension"
      ? "阅读理解"
      : session?.quiz
        ? "测验"
        : session?.phase === "reply" || scene?.speaking
          ? "口语接话"
          : scene && session?.phase === "grammar"
            ? applicationTitle(scene)
            : session?.phase === "listen"
              ? "盲听"
              : session?.phase === "grammar"
                ? "文法"
                : scene?.reading
                  ? "深度阅读"
                  : scene || session?.pos >= words.length
                    ? "课文"
                    : "单词";
  return "继续第 " + (n + 1) + " 节 · " + phase;
}

const isMobile = computed(() => {
  void uiState.renderTick;
  return platform.mobile;
});

function hasLessonWork(i) {
  return (
    passed(i).length > 0 ||
    Object.values(db?.groups[i]?.sessions || {}).some(HiyoriCore.hasSectionWork)
  );
}

const heroData = computed(() => {
  void progressVersion.value;
  void uiState.renderTick;
  void clockMinuteRef.value;
  const s = stageRef.value;
  const stageUnits = inStage("l", s);
  const allStageDone = stageUnits.length > 0 && stageUnits.every(finished);
  const nextStageIdx =
    allStageDone &&
    s + 1 < STAGES.length &&
    ACTIVE_STAGES.includes(STAGES[s + 1])
      ? s + 1
      : -1;
  const i = nextUnit(s);
  const lesson = LESSONS[i];
  if (!lesson) {
    const stageName = STAGES[s] || "N5";
    const chapterName = chapters[s]?.[0] || stageName;
    const loading = stageLoadingRef.value;
    const fallbackSub = loading
      ? "正在获取本阶段课程内容"
      : "网络恢复后可点击重试加载";
    return {
      i,
      step: 0,
      nextStageIdx: -1,
      tag: `${stageName} · ${chapterName}`,
      titleHtml: loading ? `正在加载 ${stageName} 课程…` : `${stageName} 课程暂未就绪`,
      isLong: true,
      showSub: true,
      sub: fallbackSub,
      subHtml: fallbackSub,
      passedCount: 0,
      totalCount: 0,
      pct: 0,
      label: loading ? "加载中…" : "重试加载",
      href: "#home",
      preview: true,
      unavailable: true,
    };
  }
  const step = nextStep(i);
  const done = finished(i);
  const n = passed(i).length;
  const total = sections[i]?.length || 0;
  const label =
    nextStageIdx >= 0
      ? `进入 ${STAGES[nextStageIdx]} 课程`
      : done
        ? "重新学习"
        : step === 0
          ? hasLessonWork(i)
            ? sectionLabel(i)
            : "开始学习"
          : "继续" + flowLabels[step];
  const titleSrc = typeof lesson[1] === "string" ? lesson[1] : "";
  const subSrc = typeof lesson[0] === "string" ? lesson[0] : "";
  const titlePlain = plain(titleSrc).trim();
  const subPlain = plain(subSrc).trim();
  const localIdx = owners.l[i] != null ? localId("l", i) : 0;
  const chapterName = chapters[s]?.[Math.floor(localIdx / 3)] || STAGES[s];
  const lessonTag = owners.l[i] != null ? unitName(i) : STAGES[s];
  return {
    i,
    step,
    nextStageIdx,
    tag: `${lessonTag} · ${chapterName}`,
    titleHtml: passageText(titleSrc),
    isLong: titlePlain.length > 8,
    showSub: Boolean(subPlain) && subPlain !== titlePlain,
    sub: subSrc,
    subHtml: passageText(subSrc),
    passedCount: n,
    totalCount: total,
    pct: total ? (n / total) * 100 : 0,
    label,
    href: nextStageIdx >= 0 ? "#home" : "#" + stepUrl(i, step),
    preview: isPreviewStage(s),
    unavailable: false,
  };
});

function onHeroPrimaryClick(e) {
  if (heroData.value.unavailable) {
    e.preventDefault();
    selectStage(stageRef.value);
    return;
  }
  if (heroData.value.nextStageIdx >= 0) {
    e.preventDefault();
    selectStage(heroData.value.nextStageIdx);
  }
}

const reviewTasks = computed(() => {
  void progressVersion.value;
  void uiState.renderTick;
  void clockMinuteRef.value;
  const s = stageRef.value;
  const review = dailyReviewSummary(s);
  const wordCountLabel = !review.totalDue
    ? review.doneToday >= review.goal
      ? "今日已完成"
      : "背一组新词"
    : review.goalMet
      ? `今日已完成 · 余 ${review.totalDue}`
      : review.backlog > 0
        ? `今日 ${review.doneToday} / ${review.goal} · 积压 ${review.backlog}`
        : review.doneToday > 0
          ? `今日 ${review.doneToday} / ${review.doneToday + review.remainingToday}`
          : `${review.remainingToday} 个到期`;
  const grammar = dueGrammar(s).length;
  const skills = s === 0 ? skillsDue().length : 0;
  const wrong = stageMistakes(s).length;
  const leeches = Review.detectLeeches(db?.review, allStageWords(s), 6).length;
  return [
    {
      ic: "cards",
      name: "词汇复习",
      count: wordCountLabel,
      url: review.totalDue ? "flash/due" : "flash",
    },
    ...(leeches
      ? [
          {
            ic: "bookmark",
            name: "易忘词速清",
            count: leeches + " 个待练",
            url: "flash/leech",
          },
        ]
      : []),
    {
      ic: "grammar",
      name: "语法复习",
      count: grammar ? grammar + " 项到期" : "语法练习",
      url: grammar ? "quiz/revisit" : "quiz/grammar",
    },
    ...(s === 0
      ? [
          {
            ic: "headphones",
            name: "听写与回忆",
            count: skills ? skills + " 项到期" : "听写练习",
            url: skills ? "train/due" : "train/hear",
          },
        ]
      : [
          {
            ic: "headphones",
            name: "听力练习",
            count: isPreviewStage(s) ? "预览 · 文本练" : "听音选义",
            url: "quiz/listen",
          },
        ]),
    ...(wrong
      ? [
          {
            ic: "bookmark",
            name: "错题重练",
            count: wrong + " 道待练",
            url: "quiz/wrong",
          },
        ]
      : []),
    {
      ic: "pen",
      name: "每日巩固",
      count: db.daily[dailyKey(s)]?.completed ? "已完成" : "5 道题",
      url: "quiz/daily",
    },
  ];
});

const RING_CIRC = +(2 * Math.PI * 11).toFixed(2);
const goalSyncTick = ref(0);

function onGoalStorage(e) {
  if (e.key === dailyGoalKey && e.newValue != null) {
    setDailyGoal(Number(e.newValue));
  }
  if (e.key === dailyGoalKey || e.key === reviewDoneKey || e.key === null) {
    goalSyncTick.value++;
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", onGoalStorage);
}
onUnmounted(() => {
  if (typeof window !== "undefined") {
    window.removeEventListener("storage", onGoalStorage);
  }
});

const goalRing = computed(() => {
  void progressVersion.value;
  void uiState.renderTick;
  void clockMinuteRef.value;
  void goalSyncTick.value;
  const review = dailyReviewSummary(stageRef.value);
  const dailyGoal = Math.max(1, review.goal || 20);
  const doneToday = Math.max(0, review.doneToday || 0);
  const goalReached = doneToday >= dailyGoal;
  const ratio = Math.min(1, doneToday / dailyGoal);
  const ringOffset = +(RING_CIRC * (1 - ratio)).toFixed(2);
  return { doneToday, dailyGoal, goalReached, ringOffset };
});

const dailyAllDone = computed(() => {
  void progressVersion.value;
  void uiState.renderTick;
  void clockMinuteRef.value;
  const s = stageRef.value;
  const review = dailyReviewSummary(s);
  return Boolean(db?.daily?.[dailyKey(s)]?.completed) && review.goalMet;
});

const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];
const selectedForecastIdx = ref(-1);

function toggleForecastDay(idx) {
  selectedForecastIdx.value = selectedForecastIdx.value === idx ? -1 : idx;
}

const forecastData = computed(() => {
  void progressVersion.value;
  void uiState.renderTick;
  void clockMinuteRef.value;
  const s = stageRef.value;
  const days = Review.forecastDue(db?.review, allStageWords(s), 7, Date.now());
  const max = Math.max(1, ...days.map((d) => d.count));
  const total = days.reduce((acc, d) => acc + d.count, 0);
  const items = days.map((d, idx) => {
    const wd = WEEKDAYS[new Date(d.start).getDay()] || "";
    const shortLabel = idx === 0 ? "今" : idx === 1 ? "明" : wd;
    const fullLabel = idx === 0 ? "今天" : idx === 1 ? "明天" : "周" + wd;
    const pct = d.count > 0 ? Math.max(18, Math.round((d.count / max) * 100)) : 12;
    return {
      ...d,
      idx,
      shortLabel,
      fullLabel,
      pct,
      detail: `${fullLabel} · ${d.count ? d.count + " 词到期" : "暂无到期"}`,
    };
  });
  return { items, total };
});

const selectedForecastItem = computed(() => {
  const idx = selectedForecastIdx.value;
  return idx >= 0 ? forecastData.value.items[idx] || null : null;
});

const dailyPhrase = computed(() => {
  void progressVersion.value;
  void uiState.renderTick;
  void clockMinuteRef.value;
  const s = stageRef.value;
  const stageGrammar = inStage("g", s);
  const di = stageGrammar.length
    ? stageGrammar[indexDay() % stageGrammar.length]
    : indexDay() % GRAMMAR.length;
  const g = GRAMMAR[di];
  if (!g) {
    return { id: di, jpHtml: "", zh: "" };
  }
  return {
    id: di,
    jpHtml: passageText(g[3] || ""),
    zh: g[2] || "",
  };
});

const selectedHeatDate = ref("");

function toggleHeatCell(cell) {
  if (!cell || cell.future) return;
  selectedHeatDate.value =
    selectedHeatDate.value === cell.date ? "" : cell.date;
}

function onHeatKeydown(e, cell) {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    toggleHeatCell(cell);
  } else if (e.key === "Escape" && selectedHeatDate.value) {
    e.preventDefault();
    selectedHeatDate.value = "";
  }
}

const activityData = computed(() => {
  void progressVersion.value;
  void uiState.renderTick;
  void clockMinuteRef.value;
  const now = new Date();
  const key = day(now);
  const { cells, streak, todayActive } = Insights.calendar(db.days, studyTimes, +now, day);
  const minutes = (ms) =>
    ms < 60000 ? "不足 1 分钟" : Math.floor(ms / 60000) + " 分钟";
  return {
    streak,
    todayActive,
    todayText: studyTimes[key] ? minutes(studyTimes[key]) : "—",
    cells: cells.map((c) => ({
      ...c,
      isToday: c.date === key,
      title: c.future
        ? ""
        : c.date + " · " + (c.ms ? minutes(c.ms) : c.level ? "已学习" : "无记录"),
    })),
    heatScale: range(5),
  };
});

const selectedHeatCell = computed(() => {
  if (!selectedHeatDate.value) return null;
  return (
    activityData.value.cells.find(
      (c) => !c.future && c.date === selectedHeatDate.value,
    ) || null
  );
});

const progressRows = computed(() => {
  void progressVersion.value;
  void uiState.renderTick;
  void clockMinuteRef.value;
  const s = stageRef.value;
  const units = inStage("l", s);
  let unitMastered = 0;
  let unitLearning = 0;
  let unitTouched = 0;
  for (const id of units) {
    if (finished(id)) unitMastered++;
    else if (hasLessonWork(id)) unitLearning++;
    else if (db.groups[id] && Object.keys(db.groups[id].sessions || {}).length > 0) unitTouched++;
  }
  const makeRow = (name, url, counts, isUnit = false) => {
    const { total, mastered, learning, touched } = counts;
    const detail = isUnit
      ? learning
        ? `已完成 ${mastered} 课 · 进行中 ${learning} 课`
        : "已完成 " + mastered + " 课"
      : `已掌握 ${mastered} · 学习中 ${learning} · 已接触 ${touched}`;
    return {
      name,
      url,
      mastered,
      total,
      detail,
      widths: [mastered, learning, touched].map((n) =>
        total ? (100 * n) / total + "%" : "0%",
      ),
    };
  };
  return {
    stageName: STAGES[s],
    rows: [
      makeRow("单词", "words", Insights.progress(allStageWords(s), db.review)),
      makeRow(
        "语法",
        "grammar",
        Insights.progress(
          inStage("g", s),
          db.grammarReview,
          new Set(db.points),
        ),
      ),
      makeRow(
        "课程",
        "lessons",
        {
          mastered: unitMastered,
          total: units.length,
          learning: unitLearning,
          touched: unitTouched,
        },
        true,
      ),
    ],
  };
});

const weakItems = computed(() => {
  void progressVersion.value;
  void uiState.renderTick;
  const s = stageRef.value;
  return Object.entries(db.weak || {})
    .filter(([key]) => owners[key[0]]?.[+key.slice(1)] === s)
    .sort((a, b) => b[1].misses - a[1].misses)
    .slice(0, 6)
    .map(([key, stat]) => {
      const id = +key.slice(1);
      const isWord = key[0] === "w";
      if (isWord ? !WORDS[id] : !GRAMMAR[id]) return null;
      return {
        key,
        href: "#quiz/" + (isWord ? "word/" : "point/") + id,
        nameHtml: isWord
          ? wordLabel(WORDS[id][0], WORDS[id][0], WORDS[id][1])
          : mixedText(GRAMMAR[id][0]),
        misses: stat.misses,
      };
    })
    .filter(Boolean);
});
</script>

<template>
  <div class="dashboard">
    <WelcomeSheet />
    <div class="home-main">
      <section class="hero">
        <div class="hero-copy">
          <div class="eyebrow">
            <span class="tag">
              <AppIcon name="book" />
              <span>{{ heroData.tag }}</span>
            </span>
            <span v-if="isMobile && activityData.streak > 0" class="home-streak">
              连续 {{ activityData.streak }} 天
            </span>
          </div>
          <h1
            lang="ja"
            :class="{ long: heroData.isLong }"
            v-html="heroData.titleHtml"
          ></h1>
          <p v-if="heroData.showSub" class="hero-sub" v-html="heroData.subHtml"></p>
          <div class="lesson-completion">
            <span v-if="isMobile">
              {{ heroData.label }}　·　{{ heroData.passedCount }} / {{ heroData.totalCount }} 节
            </span>
            <span v-else>
              已完成 {{ heroData.passedCount }} / {{ heroData.totalCount }} 节
            </span>
            <div class="progressbar">
              <i :style="{ width: heroData.pct + '%' }"></i>
            </div>
          </div>
          <div class="actions">
            <a
              class="btn primary"
              :href="heroData.href"
              :aria-label="isMobile ? heroData.label : undefined"
              @click="onHeroPrimaryClick"
            >
              <AppIcon name="play" /><template v-if="!isMobile">{{ heroData.label }}</template>
            </a>
            <button
              v-if="!heroData.preview"
              class="btn softplay"
              data-do="scene-audio"
              :aria-label="isMobile ? '试听' : undefined"
            >
              <AppIcon name="headphones" /><template v-if="!isMobile"> 试听</template>
            </button>
          </div>
        </div>
      </section>

      <section class="panel home-review">
        <div class="home-heading">
          <div class="home-review-title">
            <h2>今日复习</h2>
            <div
              class="goal-ring-wrap"
              :class="{ 'goal-ring-done': goalRing.goalReached }"
              :title="`今日复习目标：已完成 ${goalRing.doneToday} / ${goalRing.dailyGoal} 词`"
            >
              <svg
                class="goal-ring"
                :class="{ 'goal-ring-done': goalRing.goalReached }"
                viewBox="0 0 28 28"
                role="img"
                :aria-label="`今日复习目标进度 ${goalRing.doneToday} / ${goalRing.dailyGoal} 词`"
              >
                <circle class="goal-ring-track" cx="14" cy="14" r="11" />
                <circle
                  class="goal-ring-arc"
                  cx="14"
                  cy="14"
                  r="11"
                  :stroke-dasharray="RING_CIRC"
                  :stroke-dashoffset="goalRing.ringOffset"
                  :style="goalRing.doneToday === 0 ? { opacity: 0 } : undefined"
                />
                <path
                  v-if="goalRing.goalReached"
                  d="M9.5 14.3l2.9 2.9 6.1-6.4"
                  fill="none"
                  stroke-width="2.2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
              <span
                class="goal-ring-text"
                :class="{ 'goal-ring-done': goalRing.goalReached }"
              >{{ goalRing.doneToday }}/{{ goalRing.dailyGoal }}</span>
            </div>
          </div>
          <a class="section-link" href="#practice">
            全部练习<AppIcon name="chev" />
          </a>
        </div>
        <a
          v-for="task in reviewTasks"
          :key="task.url"
          class="home-task"
          :href="'#' + task.url"
        >
          <span class="task-icon" :class="task.ic"><AppIcon :name="task.ic" /></span>
          <strong>{{ task.name }}</strong>
          <span>{{ task.count }}</span>
          <AppIcon name="chev" />
        </a>
        <p v-if="dailyAllDone" class="home-closure-note" role="status">
          心羽：今日の分、お疲れさま！明天也一起加油吧。
        </p>
      </section>
    </div>

    <section class="daily-phrase">
      <h2>每日一句</h2>
      <div class="daily-copy">
        <a
          class="quotejp"
          :href="'#point/' + dailyPhrase.id"
          v-html="dailyPhrase.jpHtml"
        ></a>
        <p>{{ dailyPhrase.zh }}</p>
      </div>
      <button
        class="linkbtn"
        :data-do="'audio:g' + dailyPhrase.id"
        aria-label="播放每日一句"
      >
        <AppIcon name="speaker" />
      </button>
    </section>

    <div class="home-stats">
      <section class="panel home-activity">
        <div class="home-heading">
          <h2>学习记录</h2>
          <span
            v-if="selectedHeatCell"
            class="heat-detail"
            role="status"
            aria-live="polite"
            @click="selectedHeatDate = ''"
          >{{ selectedHeatCell.title }}</span>
          <span v-else>近 16 周</span>
        </div>
        <div class="activity-summary">
          <dl>
            <div>
              <dt>连续学习</dt>
              <dd>{{ activityData.streak }} 天</dd>
            </div>
            <div>
              <dt>今日学习</dt>
              <dd>{{ activityData.todayText }}</dd>
            </div>
          </dl>
          <div class="heat-block">
            <div class="heatmap">
              <template v-for="(cell, idx) in activityData.cells" :key="idx">
                <i v-if="cell.future"></i>
                <i
                  v-else
                  role="button"
                  tabindex="0"
                  :data-heat="cell.level"
                  :data-date="cell.date"
                  :data-selected="selectedHeatDate === cell.date ? 'true' : undefined"
                  :title="cell.title"
                  :aria-label="cell.title"
                  :aria-pressed="String(selectedHeatDate === cell.date)"
                  :aria-current="cell.isToday ? 'date' : undefined"
                  @click="toggleHeatCell(cell)"
                  @keydown="onHeatKeydown($event, cell)"
                ></i>
              </template>
            </div>
            <div class="heat-key">
              少<i
                v-for="n in activityData.heatScale"
                :key="n"
                :data-heat="n"
              ></i
              >多
            </div>
          </div>
        </div>
      </section>

      <section class="panel home-progress">
        <div class="home-heading">
          <h2>{{ progressRows.stageName }} 学习进度</h2>
          <a class="section-link" href="#lessons">
            全部课程<AppIcon name="chev" />
          </a>
        </div>
        <a
          v-for="r in progressRows.rows"
          :key="r.url"
          class="stage-row"
          :href="'#' + r.url"
        >
          <span :title="r.detail">{{ r.name }}</span>
          <span
            class="stage-meter"
            :title="r.detail"
            :aria-label="r.detail"
          >
            <i v-for="(w, wi) in r.widths" :key="wi" :style="{ width: w }"></i>
          </span>
          <span><b>{{ r.mastered }}</b> / {{ r.total }}</span>
        </a>
        <div class="meter-key">
          <span>已掌握</span><span>学习中</span><span>已接触</span>
        </div>
        <div class="forecast-strip" data-no-lookup>
          <div class="forecast-head">
            <span>未来 7 日待复习</span>
            <span class="forecast-pill" role="status" aria-live="polite">
              {{
                selectedForecastItem
                  ? selectedForecastItem.detail
                  : forecastData.total
                    ? `共 ${forecastData.total} 词`
                    : "暂无待复习"
              }}
            </span>
          </div>
          <div class="forecast-bars" role="group" aria-label="未来 7 日待复习负载">
            <button
              v-for="d in forecastData.items"
              :key="d.date"
              type="button"
              class="forecast-col"
              :class="{ 'is-today': d.idx === 0, 'is-empty': d.count === 0 }"
              :title="d.detail"
              :aria-label="d.detail"
              :aria-pressed="String(selectedForecastIdx === d.idx)"
              @click="toggleForecastDay(d.idx)"
            >
              <span class="forecast-track" aria-hidden="true">
                <i class="forecast-fill" :style="{ height: d.pct + '%' }"></i>
              </span>
              <span>{{ d.shortLabel }}</span>
            </button>
          </div>
        </div>
      </section>
    </div>

    <section v-if="weakItems.length" class="panel home-weak">
      <h2>重点巩固</h2>
      <a
        v-for="item in weakItems"
        :key="item.key"
        class="weak-link"
        :href="item.href"
      >
        <span style="display: contents" v-html="item.nameHtml"></span>
        <small>{{ item.misses }} 次失误</small>
        <AppIcon name="chev" />
      </a>
    </section>
  </div>
</template>

<style scoped lang="scss">
.home-review-title {
  display: inline-flex;
  align-items: center;
  gap: var(--gap-sm);
  min-width: 0;
}

.activity-summary,
.meter-key,
.heat-key,
.home-weak,
.weak-link {
  display: flex;
  align-items: center;
}

.heat-key,
.meter-key {
  font-size: var(--font-size-caption);
  color: var(--muted);
}

.activity-summary {
  justify-content: space-between;
  gap: var(--gap-lg);
  padding-top: 6px;

  dl {
    display: grid;
    gap: 13px;
    margin: 0;
    min-width: 105px;
  }

  dt {
    color: var(--muted);
    font-size: 13px;
  }

  dd {
    margin: 0;
    font-size: 21px;
    font-weight: 650;
  }
}

.heat-block {
  width: 70%;
  max-width: 363px;
}

.heatmap {
  display: grid;
  grid-template-rows: repeat(7, 1fr);
  grid-auto-flow: column;
  gap: var(--gap-xs);

  [aria-current] {
    outline: 1.5px solid var(--accent);
    outline-offset: 0;
  }

  [data-heat] {
    cursor: pointer;
  }

  [data-heat]:hover,
  [data-heat]:focus-visible {
    outline: 2px solid var(--accent-strong);
  }
}

.home-heading > .heat-detail {
  display: inline-flex;
  align-items: center;
  padding: 3px 10px;
  border-radius: var(--radius-full);
  background: var(--accent-soft);
  color: var(--accent-text);
  font-size: var(--font-size-caption);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1.4;
  white-space: nowrap;
  cursor: pointer;
}

.heatmap i,
.heat-key i {
  aspect-ratio: 1;
  border-radius: var(--radius-2xs);
}

[data-heat="0"] { background: var(--surface-raised); }
[data-heat="1"] { background: var(--accent-soft); }
[data-heat="2"] { background: color-mix(in srgb, var(--accent) 45%, var(--surface)); }
[data-heat="3"] { background: color-mix(in srgb, var(--accent) 72%, var(--surface)); }
[data-heat="4"] { background: var(--accent); }

.heat-key {
  margin-top: 7px;
  justify-content: flex-end;
  gap: var(--gap-xs);
  i { width: 11px; border-radius: 3px; }
}

.home-progress { display: flex; flex-direction: column; }

.stage-row {
  display: grid;
  align-items: center;
  flex: 1;
  min-height: 35px;
  grid-template-columns: auto 1fr minmax(74px, auto);
  gap: 18px;
  font-size: var(--font-size-control);
  font-weight: 550;

  &:hover {
    color: var(--blue);
  }

  > span:last-child {
    text-align: right;
    font-size: 13px;
    font-weight: 400;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }

  b {
    font-size: 15px;
    color: var(--ink);
  }
}

.stage-meter {
  display: flex;
  height: 9px;
  border-radius: 10px;
  background: var(--surface-raised);
  overflow: hidden;
}

.meter-key {
  gap: var(--gap-lg);
  margin-top: 8px;
  justify-content: flex-end;

  span:before {
    display: inline-block;
    content: "";
    width: 9px;
    height: 9px;
    margin-right: 5px;
    border-radius: 3px;
  }
}

.stage-meter i:first-child,
.meter-key span:first-child:before { background: var(--accent); }
.stage-meter i:nth-child(2),
.meter-key span:nth-child(2):before { background: var(--positive); }
.stage-meter i:last-child,
.meter-key span:last-child:before { background: var(--accent-soft); }

.home-weak {
  flex-wrap: wrap;
  gap: var(--gap-md);
  h2 { margin-right: 6px; }
}

.weak-link {
  background: var(--surface-raised);
  gap: 10px;
  padding: 7px 12px;
  border-radius: 10px;
  &:hover { background: var(--accent-soft); }
  small { font-size: var(--font-size-caption); color: var(--muted); }
  :deep(.icon) { width: 14px; }
}

@media (max-width: 1050px) {
  .heatmap { gap: 3px; i { border-radius: 2px; } }
}

@media (min-width: 831px) and (max-height: 830px) {
  .heat-block { max-width: 315px; }
  .activity-summary { padding-top: 0; }
}
</style>
