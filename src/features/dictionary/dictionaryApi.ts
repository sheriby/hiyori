// Dictionary Lookup Transport & Course Cross-Reference Helpers.
import { platformAdapter } from "../../platform/adapter.ts";
import { Hiyori } from "../../domain/study.ts";
import { lookupPitch } from "../../utils/pitch.ts";
import {
  isPreviewStage,
  levelOf,
  owners,
  passageId,
  spellings,
  unitName,
  WORDS,
  wordSection,
} from "../../stores/courseStore.ts";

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

export function isOfflineMode(): boolean {
  return platformAdapter.isOfflineLookup;
}

// Mobile single-pane lexicon layout is controlled strictly by mobile shell,
// NOT by offlineLookup (Tauri desktop uses offlineLookup in dual-pane desktop layout).
export function isCompactLexicon(): boolean {
  return platformAdapter.mobile;
}

export async function fetchLexicon(query: string): Promise<any> {
  return platformAdapter.lookup(query);
}

export function courseId(x: any): number {
  if (!x?.variants) return -1;
  const reads = x.variants
    .filter((s: string) => /^[ぁ-ヿー]+$/.test(s))
    .map(Hiyori.clean);
  return spellings.findIndex(
    (word, id) =>
      x.variants.includes(word) && reads.includes(Hiyori.clean(WORDS[id][1])),
  );
}

export function cardKey(x: any, w: number = courseId(x)): string {
  return w >= 0 ? "w" + w : "x" + x.id;
}

// Reuse bundled course audio `w<id>` whenever the entry maps to a released-stage course word.
// Return empty string for external/preview entries that have no offline MP3, preventing 404 errors.
export function audioClipKey(x: any, w: number = courseId(x)): string {
  if (w >= 0 && owners.w[w] != null && !isPreviewStage(owners.w[w])) {
    return "w" + w;
  }
  return "";
}

export function entryLevel(x: any, w: number = courseId(x)): string {
  return w >= 0 ? levelOf("w", w) : x.level;
}

// Resolve canonical headword/reading for pitch accent contour rendering.
// Prioritizes the dictionary entry's standard word/kana (so deinflected queries
// like 食べさせられた resolve pitch from 食べる/たべる), then falls back to the
// matched course word or JMdict variants when the headword uses a rare spelling.
export function resolveEntryPitch(
  x: any,
  w: number = courseId(x),
): { word: string; reading: string } | null {
  if (!x) return null;
  const word = String(x.word || "").trim();
  const kana = String(x.kana || word).trim();
  if (!word && !kana) return null;
  if (lookupPitch(word, kana) != null) {
    return { word, reading: kana };
  }
  if (w >= 0 && WORDS[w]) {
    const [cw, ck] = WORDS[w];
    if (lookupPitch(cw, ck) != null) {
      return { word: cw, reading: ck };
    }
  }
  if (Array.isArray(x.variants)) {
    for (const v of x.variants) {
      const cand = String(v || "").trim();
      if (cand && cand !== word && lookupPitch(cand, kana) != null) {
        return { word: cand, reading: kana };
      }
    }
  }
  return null;
}

export interface CourseExampleItem {
  jp: string;
  zh: string;
  clip: string;
  url: string;
  name: string;
}

export function courseExamples(x: any, w: number = courseId(x)): CourseExampleItem[] {
  const matches: CourseExampleItem[] = [];
  const forms = new Set<string>([
    x.word,
    ...(x.variants || []).filter(
      (t: string) => t.length >= 2 && /\p{Script=Han}/u.test(t),
    ),
  ]);
  const stories = typeof STORIES !== "undefined" ? STORIES : [];
  for (const [s, story] of stories.entries()) {
    for (const [j, [jp, zh, hits]] of story.lines.entries()) {
      const lineToks = typeof TOKEN_INDEX !== "undefined" ? TOKEN_INDEX.lines?.[s]?.[j] : null;
      if (
        (w >= 0 && hits?.[w]) ||
        (Array.isArray(lineToks) &&
          lineToks.some((idx: number) => {
            const [, b, p] = TOKEN_INDEX.tokens[idx];
            return (
              forms.has(b) &&
              (!["助词", "助动"].includes(p) ||
                x.senses.some(([, tag]: [unknown, string]) => tag && tag.includes("助")))
            );
          }))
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
        passages.forEach(([jp, zh, hits]: [string, string, Record<number, any>], j: number) => {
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

export function courseLocation(w: number) {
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
