// Generic structured course types shared by N4, N3, N2 (and future levels).
// Pure TypeScript types — zero runtime dependencies.

export type TrySeason = "summer" | "autumn" | "winter" | "spring";

export interface TryUnitStub {
  unitNum: number;
  code: string;
  season: TrySeason;
  dateLabel: string;
  titleZh: string;
  grammarFamily: string;
  grammarCount: number;
  ready: boolean;
}

export interface TryVocabItem {
  id: string;
  jp: string;
  kana: string;
  zh: string;
  pos: string;
  forms: string;
  inDialogue: boolean;
}

export interface TryDialogueLine {
  num: string;
  speaker: string;
  speakerLabel: string;
  voiceId: number | string;
  jp: string;
  zh: string;
  tags: Array<{ badge: string; grammarId: number; label: string }>;
}

export type TryBreakdownChunk = [string, string, string, string];

export interface TrySceneSection {
  sec: number;
  code: string;
  shortLabel: string;
  title: string;
  subtitle: string;
  sceneNote: string;
  packTitle: string;
  words: TryVocabItem[];
  grammarIds: number[];
  dialogue: TryDialogueLine[];
  breakdowns: TryBreakdownChunk[][];
}

export interface TryCompareRow {
  aspect: string;
  left: string;
  right: string;
}

export interface TryCompareTable {
  id: string;
  title: string;
  leftLabel: string;
  rightLabel: string;
  rows: TryCompareRow[];
}

export interface TryClozeSegment {
  text?: string;
  blank?: number;
}

export interface TryClozeBlank {
  num: number;
  opts: string[];
  ans: number;
  why: string;
}

export interface TryCloze {
  title: string;
  author: string;
  segments: TryClozeSegment[];
  blanks: TryClozeBlank[];
  zh: string;
}

export interface TryReadingMaterial {
  heading: string;
  isChat?: boolean;
  lines: string[];
}

export interface TryReadingQuestion {
  id: string;
  stem: string;
  opts: string[];
  ans: number;
  evidence?: string;
  why: string;
}

export interface TryReadingPassage {
  id: string;
  kind: "mid" | "dual";
  tabLabel: string;
  title: string;
  charHint: string;
  materials: TryReadingMaterial[];
  questions: TryReadingQuestion[];
  zh: string;
}

export interface TryMcqItem {
  id: string;
  stem: string;
  opts: string[];
  ans: number;
  why: string;
}

export interface TryOrderItem {
  id: string;
  prefix: string;
  suffix: string;
  starIndex: number;
  chips: string[];
  order: number[];
  why: string;
}

export interface TryListenItem {
  id: string;
  script: Array<{ speaker: string; voiceId: number | string; text: string }>;
  stem: string;
  opts: string[];
  ans: number;
  why: string;
}

export interface TrySpeakItem {
  id: string;
  registerTag: string;
  partner: string;
  responder?: string;
  partnerLine: string;
  task: string;
  opts: string[];
  ans: number;
  why: string;
  swapPrompt: string;
  swapAnswer: string;
}

export interface TryUnit {
  stage: number;
  unitNum: number;
  code: string;
  season: TrySeason;
  dateLabel: string;
  titleJa: string;
  titleZh: string;
  grammarFamily: string;
  summary: string;
  grammarIds: number[];
  scenes: TrySceneSection[];
  compareTables: TryCompareTable[];
  reading: {
    cloze: TryCloze;
    passages: TryReadingPassage[];
  };
  summaryQuiz: {
    mcq: TryMcqItem[];
    order: TryOrderItem[];
    listen: TryListenItem[];
    speak: TrySpeakItem[];
  };
}

export interface TryReviewBlock {
  headings: string[];
  lines: string[];
}

export interface TryReviewTurn {
  speaker: string;
  voice: number | string;
  jp: string;
}

export interface TryReviewQuestion {
  ask: string;
  options: string[];
  answer: number;
  why: string;
  kind: string;
  hasBlocks: boolean;
  oral: boolean;
  turns?: TryReviewTurn[];
}

export interface TryReview {
  title: string;
  blocks: TryReviewBlock[];
  readingRange: [number, number];
  questions: TryReviewQuestion[];
}

export interface TryLessonMeta {
  readingTitle: string;
  readingLabel: string;
  speakingTitle: string;
  speakingLabel: string;
  catalogJa: string;
  cueToken: string;
  cueNote: string;
}
