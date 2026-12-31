<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, toRaw, watch } from "vue";
import { useRouter } from "vue-router";
import AppIcon from "../../components/AppIcon.vue";
import SessionResult from "../../components/SessionResult.vue";
import { goBackOr, resolveBackTarget } from "../../router/navHistory";
import { Drills } from "../../domain/drills.ts";
import { bindRomajiInput } from "../../utils/romajiInput.ts";
import { mixedText, passageText } from "../../utils/text.ts";
import {
  isPreviewStage,
  LESSONS,
  onStageLoaded,
  owners,
  STAGES,
  unitName,
} from "../../stores/courseStore.ts";
import { platform, stageRef, toast, uiState } from "../../stores/useAppStore.ts";
import { audioState, stopSound, toggleAudio, voices } from "../../stores/useAudioStore.ts";
import { checkDrill, moveDrillTile, newDrill } from "../../services/drills.ts";
import { syncViewEffects } from "../../router/routeCoordinator.ts";
import { wordScene } from "../../services/readerViews.ts";

const router = useRouter();
const narrowRef = ref<HTMLElement | null>(null);
const inputRef = ref<HTMLInputElement | null>(null);
const resultRef = ref<HTMLElement | null>(null);

const qKeys = new WeakMap<object, number>();
const boundInputs = new WeakSet<HTMLElement>();
let seq = 0;

function keyForQuestion(q: object | null) {
  if (!q) return 0;
  const raw = toRaw(q);
  let id = qKeys.get(raw);
  if (id == null) {
    id = ++seq;
    qKeys.set(raw, id);
  }
  return id;
}

const isMobile = computed(() => platform.mobile);
const stagePackTick = ref(0);
const offStageLoaded =
  typeof onStageLoaded === "function"
    ? onStageLoaded(() => {
        stagePackTick.value++;
      })
    : null;

const isLocal = computed(
  () =>
    uiState.arg === "lesson" &&
    /^\d+$/.test(uiState.part) &&
    Boolean(LESSONS[+uiState.part]),
);

const activeStage = computed(() => {
  const raw = isLocal.value ? owners.l[+uiState.part] : stageRef.value;
  return Number.isInteger(raw) && raw >= 0 && raw <= 3 ? raw : 0;
});

const stageHasAudio = computed(() => !isPreviewStage(activeStage.value));

const mode = computed(() =>
  isLocal.value
    ? "lesson"
    : Object.hasOwn(Drills.modes, uiState.arg)
      ? uiState.arg
      : stageHasAudio.value
        ? "hear"
        : "recall",
);

watch(
  () => [
    uiState.route,
    uiState.arg,
    uiState.part,
    uiState.drill,
    activeStage.value,
    stagePackTick.value,
  ],
  () => {
    if (uiState.route !== "train") return;
    const stageMismatch =
      Boolean(uiState.drill) &&
      !isLocal.value &&
      uiState.drill?.stage != null &&
      uiState.drill?.stage !== activeStage.value;
    if (!uiState.drill || stageMismatch) {
      uiState.drill = newDrill(mode.value, activeStage.value);
    }
  },
  { immediate: true, flush: "sync" },
);

const drill = computed(() => uiState.drill);
const title = computed(() =>
  isLocal.value ? "本课巩固" : (Drills.modes as Record<string, string>)[mode.value] || "",
);
const subtitle = computed(() =>
  isLocal.value ? unitName(+uiState.part) : STAGES[activeStage.value],
);
const destination = computed(() =>
  isLocal.value ? "lesson/" + uiState.part : "practice",
);
const label = computed(() => (isLocal.value ? "回看课文" : "练习"));
const backFallbackPath = computed(() => "/" + destination.value);
const backTarget = computed(() =>
  resolveBackTarget(backFallbackPath.value, label.value),
);
function handleBack() {
  goBackOr(router, backFallbackPath.value);
}
const verbLocked = computed(
  () =>
    activeStage.value === 0 &&
    mode.value === "verb" &&
    Boolean(drill.value) &&
    !drill.value?.qs?.length,
);

const currentQ = computed(() => {
  const d = drill.value;
  return d ? (d.qs[d.idx] ?? null) : null;
});

const answered = computed(() => currentQ.value?.ok != null);
const questionKey = computed(() => keyForQuestion(currentQ.value));

const isWordInput = computed(() =>
  Boolean(currentQ.value && HiyoriCore.isWordInput(currentQ.value)),
);

const progressLabel = computed(() => {
  const q = currentQ.value;
  if (!q) return "";
  const modeLabel = (Drills.modes as Record<string, string>)[q.mode] || "";
  return modeLabel === title.value ? "" : modeLabel;
});

const progressWidth = computed(() => {
  const d = drill.value;
  if (!d || !d.qs.length) return "0%";
  return (100 * (d.idx + 1)) / d.qs.length + "%";
});

const bankIndices = computed(() => {
  const q = currentQ.value;
  const d = drill.value;
  if (!q || !d || q.mode !== "order" || !Array.isArray(q.tiles)) return [];
  return (q.tiles as string[]).map((_, k) => k).filter((k) => !d.used.includes(k));
});

const inputPlaceholder = computed(() => {
  const q = currentQ.value;
  if (!q) return "";
  if (q.mode === "particle") return "输入助词";
  return isWordInput.value ? "输入罗马音或日语" : "输入日语或假名";
});

const exampleHtml = computed(() => {
  const q = currentQ.value;
  if (!answered.value || !q || !HiyoriCore.isWordInput(q)) return "";
  return wordScene(q.w);
});

const resultActions = computed(() => {
  const d = drill.value;
  if (!d) return [];
  const list: Array<Record<string, any>> = [];
  if (d.qs.some((x: any) => x.ok === false)) {
    list.push({ type: "button", label: "重练错题", do: "drill-retry" });
  }
  list.push({
    type: "button",
    label: "再来一组",
    do: "drill-again",
    primary: true,
  });
  list.push({
    type: "link",
    label: label.value,
    href: destination.value,
  });
  return list;
});

function cleanupRomajiUI() {
  const root = narrowRef.value;
  if (!root) return;
  for (const el of root.querySelectorAll(".romaji-pad, .romaji-switch")) {
    el.remove();
  }
}

onBeforeUnmount(() => {
  offStageLoaded?.();
  cleanupRomajiUI();
});

let lastPlayedKey = 0;

function syncQuestionUI() {
  cleanupRomajiUI();
  const q = currentQ.value;
  if (!q) return;

  if (answered.value) {
    if (isMobile.value) {
      resultRef.value?.scrollIntoView({ block: "nearest" });
    }
    return;
  }

  const input = inputRef.value;
  if (input && q.mode !== "order") {
    if (!boundInputs.has(input)) {
      boundInputs.add(input);
      bindRomajiInput(input, HiyoriCore.usesKatakana(q));
    }
    platform.setupRomajiPad(input);
    if (isMobile.value && narrowRef.value) {
      const pad = narrowRef.value.querySelector(".romaji-pad");
      if (pad && pad.parentElement !== narrowRef.value) {
        narrowRef.value.append(pad);
      }
    }
  }

  input?.focus({ preventScroll: true });

  if (
    q.mode === "hear" &&
    stageHasAudio.value &&
    questionKey.value !== lastPlayedKey &&
    !audioState.activeClip
  ) {
    lastPlayedKey = questionKey.value;
    toggleAudio(["w" + q.w], voices.speed, "", true);
  }
}

onMounted(syncQuestionUI);

function onTileClick(e: MouseEvent, k: number, toPlaced: boolean) {
  if (answered.value || !uiState.drill) return;
  moveDrillTile(e.currentTarget, k, toPlaced);
}

function onDrillHint() {
  const hint = uiState.drill?.qs?.[uiState.drill.idx]?.hint;
  if (hint) toast(hint);
}

function onDrillCheck(skip: boolean) {
  if (uiState.drill) checkDrill(skip);
}

function onDrillNext() {
  if (!uiState.drill) return;
  uiState.drill.idx++;
  uiState.drill.used = [];
  stopSound();
  syncViewEffects();
}

function onResultAction(actDo: string) {
  if (actDo === "drill-again") {
    stopSound();
    uiState.drill = newDrill(mode.value, activeStage.value);
    syncViewEffects();
  } else if (actDo === "drill-retry" && uiState.drill) {
    stopSound();
    uiState.drill = HiyoriCore.retryDrill(uiState.drill);
    syncViewEffects();
  }
}

watch(
  [questionKey, answered, isMobile, inputRef],
  syncQuestionUI,
  { flush: "post" },
);
</script>

<template>
  <div ref="narrowRef" class="narrow" data-vue-managed="1">
    <template v-if="isMobile">
      <div class="study-bar practice-bar">
        <a
          class="back"
          :href="'#' + backTarget.href"
          :aria-label="'返回' + backTarget.label"
          @click.prevent="handleBack"
        >
          <AppIcon name="chev" />
        </a>
        <h1>{{ title }}</h1>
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
          <h1>{{ title }}</h1>
          <span class="en">{{ subtitle }}</span>
        </div>
      </div>
    </template>

    <div v-if="verbLocked" class="studybox">
      <h2>第 4 课开始学习动词变形</h2>
      <div class="actions center">
        <a
          class="btn primary"
          href="#flash/lesson/3"
          v-html="mixedText('学习ます形')"
        ></a>
      </div>
    </div>

    <SessionResult
      v-else-if="drill && !currentQ"
      :session="drill"
      :training="true"
      :stage="activeStage"
      empty-title="暂时没有到期训练"
      :actions="resultActions"
      @action="onResultAction"
    />

    <template v-else-if="drill && currentQ">
      <div class="progresslabel">
        <span>{{ progressLabel }}</span>
        <span>{{ drill.idx + 1 }} / {{ drill.qs.length }}</span>
      </div>
      <div class="progressbar">
        <i :style="{ width: progressWidth }"></i>
      </div>

      <section class="panel drill">
        <h2>
          <span v-html="mixedText(currentQ.stem)"></span>
          <button
            v-if="currentQ.mode === 'hear' && stageHasAudio"
            type="button"
            class="linkbtn"
            :data-do="'audio:w' + currentQ.w"
            aria-label="再听一次"
          >
            <AppIcon name="speaker" />
          </button>
        </h2>

        <p v-if="currentQ.hint && currentQ.mode !== 'recall'">
          {{ currentQ.hint }}
        </p>

        <template v-if="currentQ.mode === 'order'">
          <div class="tiles placed">
            <button
              v-for="k in drill.used"
              :key="k"
              type="button"
              lang="ja"
              :data-do="'tile-out:' + k"
              :aria-disabled="answered ? 'true' : undefined"
              @click="onTileClick($event, k, false)"
              v-html="passageText(currentQ.tiles[k])"
            ></button>
          </div>
          <div class="tiles">
            <button
              v-for="k in bankIndices"
              :key="k"
              type="button"
              lang="ja"
              :data-do="'tile-in:' + k"
              :aria-disabled="answered ? 'true' : undefined"
              @click="onTileClick($event, k, true)"
              v-html="passageText(currentQ.tiles[k])"
            ></button>
          </div>
        </template>

        <input
          v-else
          :key="questionKey"
          ref="inputRef"
          lang="ja"
          class="drill-input"
          aria-label="输入答案"
          :value="currentQ.input || ''"
          :placeholder="inputPlaceholder"
          autocomplete="off"
          spellcheck="false"
          :readonly="answered"
        >

        <div
          v-if="answered"
          ref="resultRef"
          class="drill-result"
          :data-correct="String(currentQ.ok)"
        >
          <b>
            {{ currentQ.ok ? "正确" : "参考答案" }}　<span v-html="passageText(currentQ.answer)"></span>
          </b>
          <button
            v-if="isWordInput && stageHasAudio"
            type="button"
            class="linkbtn"
            :data-do="'audio:w' + currentQ.w"
            aria-label="播放发音"
          >
            <AppIcon name="speaker" />
          </button>
          <p v-html="mixedText(currentQ.why)"></p>
          <div
            v-if="isWordInput && exampleHtml"
            style="display: contents"
            v-html="exampleHtml"
          ></div>
        </div>

        <div v-if="!isMobile" class="actions center">
          <button
            v-if="answered"
            type="button"
            class="btn primary"
            data-do="drill-next"
            @click="onDrillNext"
          >
            继续
          </button>
          <template v-else>
            <button
              v-if="currentQ.mode === 'recall'"
              type="button"
              class="btn"
              data-do="drill-hint"
              @click="onDrillHint"
            >
              提示
            </button>
            <button type="button" class="btn" data-do="drill-skip" @click="onDrillCheck(true)">不会</button>
            <button type="button" class="btn primary" data-do="drill-check" @click="onDrillCheck(false)">
              检查
            </button>
          </template>
        </div>
      </section>

      <div v-if="isMobile" class="actions center practice-actions">
        <button
          v-if="answered"
          type="button"
          class="btn primary"
          data-do="drill-next"
          @click="onDrillNext"
        >
          继续
        </button>
        <template v-else>
          <button
            v-if="currentQ.mode === 'recall'"
            type="button"
            class="btn"
            data-do="drill-hint"
            @click="onDrillHint"
          >
            提示
          </button>
          <button type="button" class="btn" data-do="drill-skip" @click="onDrillCheck(true)">不会</button>
          <button type="button" class="btn primary" data-do="drill-check" @click="onDrillCheck(false)">
            检查
          </button>
        </template>
      </div>
    </template>
  </div>
</template>
