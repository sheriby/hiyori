// Aggregator & pure lookup helpers for the TRY! N5-grade structured grammar book (G00..G80).
// Zero DOM, storage, Vue, or upward layer imports.
import type { N5GrammarChapter, N5GrammarGuideEntry } from "./n5Grammar/types.ts";
import { CH1_ENTRIES } from "./n5Grammar/ch1.ts";
import { CH2_ENTRIES } from "./n5Grammar/ch2.ts";
import { CH3_ENTRIES } from "./n5Grammar/ch3.ts";
import { CH4_ENTRIES } from "./n5Grammar/ch4.ts";
import { CH5_ENTRIES } from "./n5Grammar/ch5.ts";
import { CH6_ENTRIES } from "./n5Grammar/ch6.ts";
import { CH7_ENTRIES } from "./n5Grammar/ch7.ts";

export type {
  GrammarCheckItem,
  GrammarContrast,
  GrammarExample,
  GrammarFormRow,
  N5GrammarChapter,
  N5GrammarGuideEntry,
} from "./n5Grammar/types.ts";

export const N5_GRAMMAR_CHAPTERS: readonly N5GrammarChapter[] = [
  {
    id: "ch1-basic",
    num: "01",
    title: "判断、指示与疑问不定",
    desc: "です/だ/过去否定、こ・そ・あ・ど 指示词与句末疑问/确认/不定表达",
    ids: [26, 27, 28, 29, 74, 75, 76, 19, 20, 21, 73, 72],
  },
  {
    id: "ch2-particles",
    num: "02",
    title: "基础助词与存在句",
    desc: "は/が/を、に 五大用法、へ/で 辨析与 ある/いる 存在句",
    ids: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 59],
  },
  {
    id: "ch3-scope",
    num: "03",
    title: "并列、范围、时间与程度",
    desc: "と/や/か/も/の、起止 から・まで、数量 だけ・くらい・ごろ 与否定副词",
    ids: [11, 12, 13, 14, 15, 16, 17, 18, 69, 70, 71, 67, 68],
  },
  {
    id: "ch4-adj",
    num: "04",
    title: "形容词全态、比较与变化",
    desc: "い/な形容词肯否过去、并列连接、好恶擅长与比较级/最高级/变化",
    ids: [77, 78, 79, 57, 58, 22, 23, 24, 25, 63],
  },
  {
    id: "ch5-verb-base",
    num: "05",
    title: "动词时态、邀约、愿望与点单",
    desc: "ます四态、普通体 ない/た、提议邀请与 たい/ほしい/ください/にする",
    ids: [30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 64],
  },
  {
    id: "ch6-te-nai",
    num: "06",
    title: "て形・ない形家族",
    desc: "请求、许可、禁止、义务、免除、进行/状态、先后与 まだ/もう",
    ids: [42, 43, 44, 45, 46, 47, 48, 49, 50, 65, 66],
  },
  {
    id: "ch7-complex",
    num: "07",
    title: "经历、先后、同时与复句表达",
    desc: "たり、经历、前に/後で、ながら、目的、原因/转折/推测与 という",
    ids: [51, 52, 53, 54, 55, 56, 60, 61, 62, 80],
  },
];

const ALL_ENTRIES: N5GrammarGuideEntry[] = [
  ...CH1_ENTRIES,
  ...CH2_ENTRIES,
  ...CH3_ENTRIES,
  ...CH4_ENTRIES,
  ...CH5_ENTRIES,
  ...CH6_ENTRIES,
  ...CH7_ENTRIES,
];

export const N5_GRAMMAR_GUIDE: Record<number, N5GrammarGuideEntry> =
  Object.fromEntries(ALL_ENTRIES.map((entry) => [entry.id, entry]));

const READING_ORDER: readonly number[] = N5_GRAMMAR_CHAPTERS.flatMap(
  (ch) => ch.ids,
);

const CHAPTER_BY_ID: Record<number, N5GrammarChapter> = Object.fromEntries(
  N5_GRAMMAR_CHAPTERS.flatMap((ch) => ch.ids.map((id) => [id, ch])),
);

export function getN5GrammarEntry(id: number): N5GrammarGuideEntry | null {
  return N5_GRAMMAR_GUIDE[id] || null;
}

export function getN5GrammarChapter(id: number): N5GrammarChapter | null {
  return CHAPTER_BY_ID[id] || null;
}

export function getN5GrammarNeighbors(id: number): {
  prev: number | null;
  next: number | null;
} {
  const idx = READING_ORDER.indexOf(id);
  if (idx < 0) return { prev: null, next: null };
  return {
    prev: idx > 0 ? READING_ORDER[idx - 1] : null,
    next: idx < READING_ORDER.length - 1 ? READING_ORDER[idx + 1] : null,
  };
}
