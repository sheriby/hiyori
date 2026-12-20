import type { GrammarChapter, LevelGrammarGuide } from "../../../grammarGuide/types.ts";
import { N4_U01_GRAMMAR_ENTRIES } from "./u01.ts";
import { N4_U02_GRAMMAR_ENTRIES } from "./u02.ts";
import { N4_U03_GRAMMAR_ENTRIES } from "./u03.ts";
import { N4_U04_GRAMMAR_ENTRIES } from "./u04.ts";
import { N4_U05_GRAMMAR_ENTRIES } from "./u05.ts";
import { N4_U06_GRAMMAR_ENTRIES } from "./u06.ts";
import { N4_U07_GRAMMAR_ENTRIES } from "./u07.ts";
import { N4_U08_GRAMMAR_ENTRIES } from "./u08.ts";
import { N4_U09_GRAMMAR_ENTRIES } from "./u09.ts";
import { N4_U10_GRAMMAR_ENTRIES } from "./u10.ts";
import { N4_U11_GRAMMAR_ENTRIES } from "./u11.ts";
import { N4_U12_GRAMMAR_ENTRIES } from "./u12.ts";

export const N4_GRAMMAR_CHAPTERS: GrammarChapter[] = [
  {
    id: "u01",
    num: "01",
    title: "可能、决定与习惯养成",
    desc: "〜ことができる / 可能形 / ようになる / ことにする・なる / ようにする / ために・ように",
    ids: [25, 26, 49, 23, 24, 48, 46, 47],
  },
  {
    id: "u02",
    num: "02",
    title: "意向、计划与尝试准备",
    desc: "〜おう・よう / と思う / つもり / 予定 / ておく / てある / てみる / 〜でも",
    ids: [30, 31, 21, 22, 8, 10, 9, 89],
  },
  {
    id: "u03",
    num: "03",
    title: "动作过程、完了与时间边界",
    desc: "〜始める・終わる・続ける / ところだ / とき / 出す / てしまう / たばかり / ていく・てくる / 間・間に",
    ids: [67, 65, 11, 68, 7, 64, 5, 6, 12],
  },
  {
    id: "u04",
    num: "04",
    title: "原因、转折、解释与列举",
    desc: "〜んです / ので / て（原因） / し / けど / のに（转折・用途） / とか〜とか / など",
    ids: [57, 42, 43, 44, 45, 40, 41, 87, 88],
  },
  {
    id: "u05",
    num: "05",
    title: "条件四兄弟与让步建议",
    desc: "〜と / ば / たら / なら / ても・でも / ばよかった / たらどう / ほうがいい",
    ids: [38, 35, 36, 37, 39, 84, 85, 86],
  },
  {
    id: "u06",
    num: "06",
    title: "样态、传闻与推测家族",
    desc: "〜そうだ（样态・传闻） / らしい / ようだ / みたい / かもしれない / だろう / はずだ / はずがない",
    ids: [13, 14, 15, 16, 17, 53, 54, 55, 56],
  },
  {
    id: "u07",
    num: "07",
    title: "授受、请求与人情视角",
    desc: "あげる・くれる・もらう / てあげる・てくれる・てもらう / てほしい / てくれませんか・ていただけませんか / ても構わない",
    ids: [0, 1, 2, 3, 50, 96, 82],
  },
  {
    id: "u08",
    num: "08",
    title: "被动、使役、使役被动与命令禁止",
    desc: "被动形 / 使役形 / 使役被动形 / させてください / 命令形 / な（禁止） / なさい / ないといけない・なくちゃ",
    ids: [27, 28, 29, 76, 32, 33, 34, 75],
  },
  {
    id: "u09",
    num: "09",
    title: "引用、间接疑问、名词化与观察感受",
    desc: "〜かどうか / 疑问词+か / と思う / と言う / の・こと（名词化） / たがる / がる / かな・かしら",
    ids: [58, 59, 60, 61, 83, 51, 52, 95],
  },
  {
    id: "u10",
    num: "10",
    title: "性质、难易、程度与限定对比",
    desc: "〜すぎる / やすい・にくい / しか〜ない / ばかり / ほど〜ない / なかなか〜ない / も（强调） / 〜さ",
    ids: [18, 66, 62, 63, 69, 70, 72, 90],
  },
  {
    id: "u11",
    num: "11",
    title: "方式、频度、期限、感官与状态改变",
    desc: "〜方 / ずつ / までに / ことがある / 〜目 / おきに / くする・にする / がする / ないで",
    ids: [19, 71, 73, 74, 91, 92, 93, 94, 97],
  },
  {
    id: "u12",
    num: "12",
    title: "正式敬语（尊谦）与收官",
    desc: "尊敬语 / 谦让语 / お〜になる / お〜する / でございます / てくださる・ていただく / 〜中",
    ids: [77, 78, 79, 80, 81, 4, 20],
  },
];

export const N4_LEVEL_GUIDE: LevelGrammarGuide = {
  chapters: N4_GRAMMAR_CHAPTERS,
  entries: [
    ...N4_U01_GRAMMAR_ENTRIES,
    ...N4_U02_GRAMMAR_ENTRIES,
    ...N4_U03_GRAMMAR_ENTRIES,
    ...N4_U04_GRAMMAR_ENTRIES,
    ...N4_U05_GRAMMAR_ENTRIES,
    ...N4_U06_GRAMMAR_ENTRIES,
    ...N4_U07_GRAMMAR_ENTRIES,
    ...N4_U08_GRAMMAR_ENTRIES,
    ...N4_U09_GRAMMAR_ENTRIES,
    ...N4_U10_GRAMMAR_ENTRIES,
    ...N4_U11_GRAMMAR_ENTRIES,
    ...N4_U12_GRAMMAR_ENTRIES,
  ],
};
