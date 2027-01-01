<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import AppIcon from "./AppIcon.vue";
import {
  dialogueCount,
  episodes,
  GRAMMAR,
  LESSONS,
  sections,
  WORDS,
} from "../stores/courseStore.ts";
import {
  nextGroup,
  passed,
  progressVersion,
  uiState,
} from "../stores/useAppStore.ts";
import { selectSectionGroup, stepUrl } from "../services/studyFlow.ts";
import { mixedText, pad, passageText, wordLabel } from "../utils/text.ts";
import { useDialogFocus } from "../composables/useDialogFocus.ts";

const dialogRef = ref<HTMLDialogElement | null>(null);
const {
  captureTrigger,
  clearTrigger,
  focusInitial,
  onKeydown: onDialogKeydown,
  restoreFocus,
} = useDialogFocus(dialogRef, {
  initialFocusSelector: ".section-entry.current, .section-entry, .voice-close",
});
const payload = computed(() => uiState.indexDialog);

const courseData = computed(() => {
  void progressVersion.value;
  const p = payload.value;
  if (!p || p.mode !== "course") return null;
  const i = p.lesson;
  if (!LESSONS[i] || !sections[i]) return null;
  const current = nextGroup(i);
  const doneList = passed(i);
  const dlg = dialogueCount(i);
  const eps = episodes(i);
  const entries = sections[i].map((row, n) => {
    const name =
      typeof row.label === "string" ? row.label : "第 " + (n + 1) + " 节";
    const isApplied = n >= dlg;
    const isRead = Boolean(eps[n]?.reading);
    const kindIcon = isApplied ? (isRead ? "book" : "speaker") : null;
    const kindTag = isApplied ? (isRead ? "阅读" : "口语") : "";
    return {
      n,
      num: pad(n + 1),
      kindIcon,
      nameHtml: mixedText(kindTag ? `${kindTag} · ${name}` : name),
      done: doneList.includes(n),
      current: n === current,
      href: "#" + stepUrl(i) + "/" + n,
    };
  });
  return {
    titleHtml: mixedText(LESSONS[i][0]),
    wordsHref: "#flash/course/" + i,
    quizHref: "#" + stepUrl(i, 4),
    entries,
  };
});

const groupData = computed(() => {
  void progressVersion.value;
  const p = payload.value;
  if (!p || p.mode !== "group") return null;
  const i = p.lesson;
  if (!sections[i]) return null;
  const current = nextGroup(i);
  const doneList = passed(i);
  const eps = episodes(i);
  const rows = sections[i].map(({ words: ws = [], grammar: gs = [], scene }, j) => {
    const done = doneList.includes(j);
    const isCurrent = j === current;
    const epLabel = eps[j]?.label;
    const labelPart = epLabel ? mixedText(epLabel) + " " : "";
    const titleHtml =
      "第 " +
      (j + 1) +
      " 节 " +
      labelPart +
      (done ? "✓" : isCurrent ? "· 当前" : "");
    const bodyHtml = scene
      ? passageText(scene.title || "")
      : ws
          .map((w) => {
            const entry = WORDS[w];
            return entry ? wordLabel(entry[0], entry[0], entry[1]) : "";
          })
          .filter(Boolean)
          .join("　");
    const grammarHtmls = gs
      .map((g) => {
        const row = GRAMMAR[g];
        if (!row) return "";
        return (
          passageText(row[0]) +
          "　<small>" +
          mixedText(row[1]) +
          "</small>"
        );
      })
      .filter(Boolean);
    return {
      j,
      done,
      current: isCurrent,
      titleHtml,
      bodyHtml,
      grammarHtmls,
    };
  });
  return {
    lessonId: i,
    passedCount: doneList.length,
    totalCount: sections[i].length,
    wordsHref: "#flash/course/" + i,
    quizHref: "#" + stepUrl(i, 4),
    rows,
  };
});

watch(
  () => uiState.indexDialog,
  (next) => {
    const d = dialogRef.value;
    if (!d) return;
    if (next) {
      if (!d.open) {
        captureTrigger();
        d.showModal();
      }
      nextTick(() => {
        if (!d.open) return;
        if (next.mode === "group") {
          const activeCard = d.querySelectorAll(".related")[nextGroup(next.lesson)];
          activeCard?.scrollIntoView({ block: "nearest" });
          const target = activeCard?.querySelector<HTMLElement>("button");
          if (target) {
            target.focus({ preventScroll: true });
          } else {
            focusInitial(".voice-close");
          }
        } else {
          focusInitial(".section-entry.current, .section-entry, .voice-close");
        }
      });
    } else if (d.open) {
      d.close();
      restoreFocus();
    }
  },
  { flush: "sync" },
);

function close() {
  uiState.indexDialog = null;
  if (dialogRef.value?.open) dialogRef.value.close();
  restoreFocus();
}

function closeForNavigation() {
  clearTrigger();
  close();
}

function onBackdrop(e: MouseEvent) {
  if (e.target === dialogRef.value) close();
}

function onClose() {
  uiState.indexDialog = null;
  restoreFocus();
}
</script>

<template>
  <dialog
    id="index-dialog"
    ref="dialogRef"
    aria-label="本课目录"
    @click="onBackdrop"
    @keydown="onDialogKeydown"
    @close="onClose"
  >
    <template v-if="courseData">
      <div class="voice-title">
        <h2 v-html="courseData.titleHtml"></h2>
        <button
          type="button"
          class="voice-close"
          data-do="close-index"
          aria-label="关闭"
          @click="close"
        >
          <AppIcon name="close" />
        </button>
      </div>
      <div class="index-list course-index">
        <div class="course-shortcuts">
          <a class="btn" :href="courseData.wordsHref" @click="closeForNavigation">整课单词</a>
          <a class="btn" :href="courseData.quizHref" @click="closeForNavigation">整课测验</a>
        </div>
        <a
          v-for="entry in courseData.entries"
          :key="entry.n"
          :href="entry.href"
          class="route-item section-entry"
          :class="{ current: entry.current }"
          @click="closeForNavigation"
        >
          <span class="route-num">
            <AppIcon v-if="entry.kindIcon" :name="entry.kindIcon" />
            <template v-else>{{ entry.num }}</template>
          </span>
          <strong v-html="entry.nameHtml"></strong>
          <span class="push"></span>
          <small>
            <AppIcon v-if="entry.done" name="check" />
            <template v-else-if="entry.current">当前</template>
          </small>
          <AppIcon name="chev" />
        </a>
      </div>
    </template>

    <template v-else-if="groupData">
      <div class="voice-title">
        <h2>
          本课目录 · {{ groupData.passedCount }} / {{ groupData.totalCount }} 节
        </h2>
        <button
          type="button"
          class="voice-close"
          data-do="close-index"
          aria-label="关闭"
          @click="close"
        >
          <AppIcon name="close" />
        </button>
      </div>
      <div class="index-list">
        <div class="course-shortcuts">
          <a class="btn" :href="groupData.wordsHref" @click="closeForNavigation">整课单词</a>
          <a class="btn" :href="groupData.quizHref" @click="closeForNavigation">整课测验</a>
        </div>
        <div
          v-for="row in groupData.rows"
          :key="row.j"
          class="related"
          :class="{ current: row.current }"
        >
          <strong v-html="row.titleHtml"></strong>
          <p lang="ja" v-html="row.bodyHtml"></p>
          <p
            v-for="(gHtml, idx) in row.grammarHtmls"
            :key="idx"
            lang="ja"
            v-html="gHtml"
          ></p>
          <button type="button" class="btn" :data-do="'group:' + row.j" @click="selectSectionGroup(row.j, { lessonId: groupData.lessonId })">
            {{ row.done ? "再练一次" : "进入本节" }}
          </button>
        </div>
      </div>
    </template>
  </dialog>
</template>

<style scoped lang="scss">
.route-num .icon {
  width: 17px;
  height: 17px;
}
</style>
