// Pinia setup store wrapping the pure-JS course data module (courseStore.js).
// Keeps courseStore.js untouched for Node VM tests while giving Vue components
// and TS modules a typed Pinia interface + shared storyNames constant.
import { markRaw } from "vue";
import { defineStore } from "pinia";
import { ensurePinia } from "./pinia.ts";
// @ts-ignore Pure JS course data store kept untouched for Node VM tests.
import * as rawCourse from "./courseStore.js";

export interface CourseDataModule {
  STAGES: readonly string[];
  loadedLevels: Set<number>;
  packMounted: Set<number>;
  coursePacks(): Record<number, any>;
  packForStage(s: number): any;
  spellings: string[];
  lessonLengths: number[];
  offsets: Array<Record<string, number>>;
  owners: Record<string, number[]>;
  loadLevel(s: number): void;
  releaseLevels(current: number): void;
  isStageLoaded(s: number): boolean;
  ensureStageLoaded(s: number): Promise<any>;
  stagePackVersion(): number;
  onStageLoaded(fn: (s: number) => void): () => void;
  WORDS: any[];
  GRAMMAR: any[];
  LESSONS: any[];
  CLOZE: any[];
  CUES: any[];
  LISTEN: any[];
  extraVoices: Map<number, number>;
  extraIds: Array<number | null>;
  PLAN: any[];
  ACTIVE_STAGES: readonly string[];
  stages: readonly string[];
  isPreviewStage(s: number | string): boolean;
  packForLesson(i: number): any;
  packLocalLesson(i: number): number;
  chapters: readonly (readonly string[])[];
  localId(k: string, i: number): number;
  levelOf(k: string, i: number): string;
  unitName(i: number): string;
  kindOf: Record<string, string>;
  episodes(i: number): any[];
  dialogueCount(i: number): number;
  storyRef(n: number): any;
  storyClipId(n: number, j: number): string;
  storyClips(n: number): string[];
  inStage(k: string, s: number): number[];
  sections: any[][];
  courseWords(i: number): number[];
  courseGrammar(i: number): number[];
  stagePassageBase: number[];
  passageId(i: number, n: number): number;
  passageClips(k: number): string[];
  isDialogue(k: number): boolean;
  extensionWords: Map<any, any>;
  extensionFor(id: any, lesson?: number | null): any;
  vocabMap: Map<string, number>;
  wordSection(id: number): [number, number] | undefined;
  storyWords(): Map<number, [number, number]>;
  resetCourseCaches(): void;
  extrasMap: Map<string, string>;
  kana: any[][];
  lessonWords: number[][];
  firstWords: number[];
  n5Art: any[];
  coverStyle(id: number, covers?: any): string;
  lessonCover(i: number, isMobile?: boolean): string;
}

const course = rawCourse as unknown as CourseDataModule;

export const storyNames = ["心羽", "柚叶"] as const;

export const {
  STAGES, loadedLevels, packMounted, coursePacks, packForStage, spellings,
  lessonLengths, offsets, owners, loadLevel, releaseLevels, isStageLoaded,
  ensureStageLoaded, stagePackVersion, onStageLoaded, WORDS, GRAMMAR,
  LESSONS, CLOZE, CUES, LISTEN, extraVoices, extraIds, PLAN, ACTIVE_STAGES,
  stages, isPreviewStage, packForLesson, packLocalLesson, chapters, localId,
  levelOf, unitName, kindOf, episodes, dialogueCount, storyRef, storyClipId, storyClips,
  inStage, sections, courseWords, courseGrammar, stagePassageBase, passageId,
  passageClips, isDialogue, extensionWords, extensionFor, vocabMap, wordSection,
  storyWords, resetCourseCaches, extrasMap, kana, lessonWords, firstWords,
  n5Art, coverStyle, lessonCover,
} = course;

export const useCourseStore = defineStore("course", () => ({
  storyNames: markRaw(storyNames),
  STAGES: markRaw(STAGES),
  loadedLevels: markRaw(loadedLevels),
  packMounted: markRaw(packMounted),
  coursePacks, packForStage, spellings: markRaw(spellings),
  lessonLengths: markRaw(lessonLengths), offsets: markRaw(offsets),
  owners: markRaw(owners), loadLevel, releaseLevels,
  WORDS: markRaw(WORDS), GRAMMAR: markRaw(GRAMMAR), LESSONS: markRaw(LESSONS),
  CLOZE: markRaw(CLOZE), CUES: markRaw(CUES), LISTEN: markRaw(LISTEN),
  extraVoices: markRaw(extraVoices), extraIds: markRaw(extraIds),
  PLAN: markRaw(PLAN), ACTIVE_STAGES: markRaw(ACTIVE_STAGES),
  stages: markRaw(stages), isPreviewStage, packForLesson, packLocalLesson,
  chapters: markRaw(chapters), localId, levelOf, unitName,
  kindOf: markRaw(kindOf), episodes, dialogueCount, storyRef, storyClipId, storyClips,
  inStage, sections: markRaw(sections), courseWords, courseGrammar,
  stagePassageBase: markRaw(stagePassageBase), passageId, passageClips,
  isDialogue, extensionWords: markRaw(extensionWords), extensionFor,
  vocabMap: markRaw(vocabMap), wordSection, storyWords, resetCourseCaches,
  extrasMap: markRaw(extrasMap), kana: markRaw(kana),
  lessonWords: markRaw(lessonWords), firstWords: markRaw(firstWords),
  n5Art: markRaw(n5Art), coverStyle, lessonCover,
}));

export function getCourseStore() {
  return useCourseStore(ensurePinia());
}
