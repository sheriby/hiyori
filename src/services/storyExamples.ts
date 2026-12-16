// Leaf Service: Story Example Lookup, Story Feedback Formatting, and Word Scene Context.
// Pure leaf module depending ONLY on courseStore and utils/text — breaks the
// studyFlow <-> readerViews <-> quizLogic circular dependency triangle.
import {
  extensionFor,
  LESSONS,
  lessonWords,
  owners,
  packForStage,
  storyClipId,
  storyRef,
  storyWords as courseStoryWords,
  WORDS,
} from "../stores/courseStore.js";
import { aud, esc, mixedText, passageText, plain } from "../utils/text.js";

export type StorySource = [storyIndex: number, lineIndex: number];
export type TranscriptLine = readonly [jp: string, zh: string];
export type StoryLine = readonly [jp: string, zh: string, hits?: Record<number, unknown>];
export type WordRow = readonly [word: string, reading: string, meaning?: string];

export interface ExtensionWordEntry {
  id: number;
  example: readonly [jp: string, zh: string];
  usage: string;
}

export interface StoryFeedbackQuestion {
  transcript?: readonly TranscriptLine[] | null;
  source?: readonly [number, number] | null;
}

export interface StoryFeedbackTranscriptItem {
  jp: string;
  zh: string;
}

export interface StoryFeedbackSourceLine {
  jp: string;
  zh: string;
  clip: string;
}

export interface StoryFeedbackData {
  transcript: StoryFeedbackTranscriptItem[];
  sourceLine: StoryFeedbackSourceLine | null;
}

export const storyNames: readonly [string, string] = ["心羽", "柚叶"];

export function storyWords(): Map<number, StorySource> {
  return courseStoryWords() as Map<number, StorySource>;
}

export function extensionExample(entry: ExtensionWordEntry): string {
  const [jp, zh] = entry.example;
  return `<div class="usage extension-example">
    <div lang="ja">${passageText(jp, [WORDS[entry.id][0]])}${aud("extra-" + entry.id, "播放用例")}</div>
    <small>${esc(zh)}</small><p>${mixedText(entry.usage)}</p></div>`;
}

export function storyFeedbackData(
  q: StoryFeedbackQuestion | null | undefined,
): StoryFeedbackData {
  if (!q) return { transcript: [], sourceLine: null };
  if (q.transcript) {
    return {
      transcript: q.transcript.map(([jp, zh]) => ({ jp, zh: zh || "" })),
      sourceLine: null,
    };
  }
  if (!q.source) return { transcript: [], sourceLine: null };
  const [s, j] = q.source;
  const row = storyRef(s)?.story?.lines?.[j] as StoryLine | undefined;
  if (!row) return { transcript: [], sourceLine: null };
  const [jp, zh] = row;
  return {
    transcript: [],
    sourceLine: { jp, zh: zh || "", clip: storyClipId(s, j) },
  };
}

export function storyFeedback(q: StoryFeedbackQuestion | null | undefined): string {
  if (!q) return "";
  if (q.transcript) {
    return q.transcript
      .map(
        ([jp, zh]) =>
          `<div class="usage"><div lang="ja">${passageText(jp)}</div><small>${esc(zh)}</small></div>`,
      )
      .join("");
  }
  if (!q.source) return "";
  const [s, j] = q.source;
  const row = storyRef(s)?.story?.lines?.[j] as StoryLine | undefined;
  if (!row) return "";
  const [jp, zh] = row;
  return `<div class="usage"><div lang="ja">${passageText(jp)}${aud(storyClipId(s, j), "重听原句")}</div><small>${zh}</small></div>`;
}

export function storyExample(id: number): string {
  const source = storyWords().get(id);
  return source ? storyFeedback({ source }) : "";
}

export function wordScene(id: number, lesson?: number | null): string {
  const entry = extensionFor(id, lesson ?? undefined) as ExtensionWordEntry | undefined;
  if (entry) return extensionExample(entry);
  const stage = (owners as { w?: number[] }).w?.[id];
  if (stage != null && packForStage(stage)?.stories && storyWords().has(id)) {
    return storyExample(id);
  }
  const i =
    lesson != null && lessonWords[lesson]?.includes(id)
      ? lesson
      : lessonWords.findIndex((row: readonly number[]) => row.includes(id));
  if (i < 0) return "";
  const lines = LESSONS[i][3] as readonly StoryLine[];
  const [word, reading] = WORDS[id] as WordRow;
  const variants = [word, reading, word.slice(0, -1), reading.slice(0, -1)];
  if (lesson === 8 && word === "休む") variants.unshift("休みます");
  let j = -1;
  for (const v of variants) {
    if (!v) continue;
    j = lines.findIndex(([s]) => plain(s).includes(v));
    if (j >= 0) break;
  }
  if (j < 0) return "";
  const [jp, zh] = lines[j];
  return (
    '<div class="usage"><div lang="ja">' +
    passageText(jp) +
    aud("l" + i + "-" + j, "重听原句") +
    "</div><small>" +
    zh +
    "</small></div>"
  );
}
