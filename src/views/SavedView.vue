<script setup>
import { computed, ref, watch } from "vue";
import {
  aud,
  esc,
  link,
  mixedText,
  pad,
  passageText,
  wordLabel,
} from "../utils/text.js";
import {
  coursePacks,
  GRAMMAR,
  LESSONS,
  levelOf,
  offsets,
  WORDS,
} from "../stores/courseStore.js";
import {
  db,
  platform,
  progressVersion,
  star,
  uiState,
} from "../stores/useAppStore.ts";
import { isPreviewClip, stopSound } from "../stores/useAudioStore.ts";
import { savedRowInnerHtml } from "../features/dictionary/dictionaryData.js";

const categories = { "": "全部", w: "词汇", g: "语法", l: "课文", s: "句子" };
const selectedGroup = ref("");

const isMobile = computed(() => {
  void uiState.renderTick;
  return platform.mobile;
});

function groupForKey(key) {
  if (typeof key !== "string" || !key) return "";
  if (key[0] === "x") return "w";
  if (/^n\d+-s/.test(key) || /^[lp]\d+-/.test(key)) return "s";
  return key[0];
}

const savedRows = computed(() => {
  void progressVersion.value;
  void uiState.renderTick;
  return (db?.stars || [])
    .map((key) => {
      if (typeof key !== "string" || !key) return null;
      const group = groupForKey(key);
      const audioBtn = isPreviewClip(key) ? "" : aud(key);
      if (key.startsWith("x")) {
        const innerHtml = savedRowInnerHtml(db, key);
        if (!innerHtml) return null;
        return { key, group, innerHtml };
      }
      if (/^[lp]\d+-/.test(key)) {
        const [i, j] = key.slice(1).split("-").map(Number);
        const pair =
          key[0] === "p"
            ? typeof PASSAGES !== "undefined"
              ? PASSAGES[i]?.[j]
              : null
            : LESSONS[i]?.[3]?.[j];
        if (!pair) return null;
        const [jp, zh] = pair;
        return {
          key,
          group,
          innerHtml: `<div><strong>${passageText(jp)}</strong><small class="reading">${esc(zh)}</small></div><span class="push"></span>${audioBtn}${star(key)}`,
        };
      }
      const storyMatch = /^((?:n\d+-)?)s(\d+)-(\d+)$/.exec(key);
      if (storyMatch) {
        const [, pref, sStr, jStr] = storyMatch;
        const s = +sStr,
          j = +jStr;
        const pack = Object.values(coursePacks()).find(
          (p) => (p.prefix || "") === pref,
        );
        const st = pack?.stories?.[s];
        const item = st?.lines?.[j];
        if (!pack || !item) return null;
        const globalLesson = (offsets[pack.stage]?.l || 0) + Math.floor(s / 6);
        return {
          key,
          group,
          innerHtml: `${link('<small class="tiny">' + pack.level + " · " + pad(Math.floor(s / 6) + 1) + " · " + st.label + "</small><strong>" + passageText(item[0], [], false) + '</strong><small class="reading">' + esc(item[1]) + "</small>", "listen/" + globalLesson + "/" + (s % 6) + "/" + j, "")}<span class="push"></span>${audioBtn}${star(key)}`,
        };
      }
      const t = key[0],
        i = Number(key.slice(1));
      if (!["w", "l", "g"].includes(t) || !Number.isInteger(i) || i < 0) {
        return null;
      }
      const entry = t === "w" ? WORDS[i] : t === "l" ? LESSONS[i] : GRAMMAR[i];
      if (!entry) return null;
      const lv = levelOf(t, i) || "",
        title = entry[0],
        sub = t === "w" ? entry[1] + " · " + entry[2] : entry[1];
      const titleHtml =
        t === "w"
          ? wordLabel(title, title, entry[1])
          : t === "g"
            ? passageText(title)
            : esc(title);
      const readingHtml =
        t === "w"
          ? wordLabel(entry[1], title, entry[1]) + " · " + esc(entry[2])
          : t === "l"
            ? passageText(sub)
            : mixedText(sub);
      const text = `<strong>${titleHtml}</strong><small class="level-tag" data-level="${esc(lv)}">${esc(lv)}</small><small class="reading">${readingHtml}</small>`;
      return {
        key,
        group,
        innerHtml:
          (t === "w"
            ? "<div>" + text + "</div>"
            : link(text, (t === "l" ? "lesson/" : "point/") + i, "")) +
          '<span class="push"></span>' +
          (t === "w" ? audioBtn : "") +
          star(key),
      };
    })
    .filter(Boolean);
});

const groupCounts = computed(() => {
  const map = new Map([["", savedRows.value.length]]);
  for (const row of savedRows.value) {
    map.set(row.group, (map.get(row.group) || 0) + 1);
  }
  return map;
});

const activeGroup = computed(() => {
  const counts = groupCounts.value;
  if (counts.size <= 2 || !counts.has(selectedGroup.value)) return "";
  return selectedGroup.value;
});

watch(groupCounts, (counts) => {
  if (selectedGroup.value && (counts.size <= 2 || !counts.has(selectedGroup.value))) {
    selectedGroup.value = "";
  }
});

const filterButtons = computed(() => {
  const counts = groupCounts.value;
  if (counts.size <= 2) return [];
  return Object.entries(categories)
    .filter(([key]) => counts.has(key))
    .map(([key, label]) => ({
      key,
      label,
      active: activeGroup.value === key,
    }));
});

const displayedCount = computed(() => {
  return groupCounts.value.get(activeGroup.value) || 0;
});

const hasWordStars = computed(() => {
  void progressVersion.value;
  void uiState.renderTick;
  return db.stars.some((s) => /^[wx]/.test(s));
});
const mistakeCount = computed(() => {
  void progressVersion.value;
  void uiState.renderTick;
  return Object.keys(db.mistakes).length;
});

function pickGroup(key) {
  stopSound();
  selectedGroup.value = key;
  const appEl = document.querySelector("#app");
  if (appEl) appEl.scrollTop = 0;
}
</script>

<template>
  <div class="panel">
    <div
      v-if="filterButtons.length"
      class="saved-filters"
      role="group"
      aria-label="收藏分类"
    >
      <button
        v-for="btn in filterButtons"
        :key="btn.key"
        type="button"
        :value="btn.key"
        :aria-pressed="String(btn.active)"
        @click="pickGroup(btn.key)"
      >
        {{ btn.label }}
      </button>
    </div>
    <div class="saved-tools">
      <span v-if="savedRows.length" class="count">共 {{ displayedCount }} 项</span>
      <div class="actions">
        <a v-if="hasWordStars" class="btn" href="#flash/saved">复习收藏词</a>
        <a v-if="mistakeCount" class="btn" href="#quiz/wrong">
          错题本 · {{ mistakeCount }}
        </a>
      </div>
    </div>
    <template v-if="savedRows.length">
      <div
        v-for="row in savedRows"
        :key="row.key"
        class="listrow"
        :data-group="row.group"
        :hidden="!!activeGroup && row.group !== activeGroup"
        v-html="row.innerHtml"
      ></div>
    </template>
    <div v-else class="empty">
      <img src="assets/saved-book.svg" width="96" height="88" alt="" />
      暂无收藏
      <a v-if="isMobile" href="#lessons">浏览课程</a>
    </div>
  </div>
</template>
