// Dictionary Lookup Transport & Course Cross-Reference Helpers.
import {
  levelOf,
  owners,
  passageId,
  spellings,
  unitName,
  WORDS,
  wordSection,
} from "../../stores/courseStore.js";

export const SAMPLES = [
  "食べてる",
  "看",
  "わかんない",
  "何してんの",
  "すげえ",
  "やべえ",
  "マジで",
  "ちゃった",
];

export function isOfflineMode() {
  return typeof window !== "undefined" && Boolean(window.offlineLookup);
}

export async function fetchLexicon(query) {
  if (typeof window !== "undefined" && window.offlineLookup) {
    return window.offlineLookup(query);
  }
  const response = await fetch("/api/lexicon?" + query);
  if (!response.ok) throw new Error("词库读取失败");
  return response.json();
}

export function courseId(x) {
  if (!x?.variants) return -1;
  const reads = x.variants
    .filter((s) => /^[ぁ-ヿー]+$/.test(s))
    .map(Hiyori.clean);
  return spellings.findIndex(
    (word, id) =>
      x.variants.includes(word) && reads.includes(Hiyori.clean(WORDS[id][1])),
  );
}

export function cardKey(x, w = courseId(x)) {
  return w >= 0 ? "w" + w : "x" + x.id;
}

export function entryLevel(x, w = courseId(x)) {
  return w >= 0 ? levelOf("w", w) : x.level;
}

export function courseExamples(x, w = courseId(x)) {
  const matches = [];
  const forms = new Set([
    x.word,
    ...(x.variants || []).filter(
      (t) => t.length >= 2 && /\p{Script=Han}/u.test(t),
    ),
  ]);
  const stories = typeof STORIES !== "undefined" ? STORIES : [];
  for (const [s, story] of stories.entries()) {
    for (const [j, [jp, zh, hits]] of story.lines.entries()) {
      if (
        (w >= 0 && hits?.[w]) ||
        N5_INDEX.lines[s][j].some((idx) => {
          const [, b, p] = N5_INDEX.tokens[idx];
          return (
            forms.has(b) &&
            (!["助词", "助动"].includes(p) ||
              x.senses.some(([, tag]) => tag && tag.includes("助")))
          );
        })
      ) {
        matches.push({
          jp,
          zh,
          clip: "s" + s + "-" + j,
          url: "lesson/" + Math.floor(s / 6) + "/" + (s % 6),
          name: unitName(Math.floor(s / 6)) + " · " + story.label,
        });
      }
    }
  }
  if (w >= 0 && owners.w[w] > 0) {
    const loc = wordSection(w);
    if (loc) {
      const [i, n] = loc;
      const k = passageId(i, n);
      const passages = typeof PASSAGES !== "undefined" ? PASSAGES[k] : null;
      if (passages) {
        passages.forEach(([jp, zh, hits], j) => {
          if (hits?.[w]) {
            matches.push({
              jp,
              zh,
              clip: "p" + k + "-" + j,
              url: "flash/lesson/" + i,
              name: unitName(i) + " · 第 " + (n + 1) + " 节",
            });
          }
        });
      }
    }
  }
  return matches;
}

export function courseLocation(w) {
  if (!(w >= 0)) return null;
  const loc = wordSection(w);
  if (!loc) return null;
  const [lessonIndex, groupIndex] = loc;
  return {
    wordId: w,
    lessonIndex,
    groupIndex,
    url: "flash/lesson/" + lessonIndex,
    label: unitName(lessonIndex) + " · 第 " + (groupIndex + 1) + " 节",
    meaning: WORDS[w]?.[2] || "",
  };
}
