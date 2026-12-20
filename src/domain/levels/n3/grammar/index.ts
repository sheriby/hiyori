// N3 grammar guide registry (101 entries across u01..u12).
import type { LevelGrammarGuide } from "../../../grammarGuide/types.ts";
import { N3_U01_GRAMMAR_ENTRIES } from "./u01.ts";
import { N3_U02_GRAMMAR_ENTRIES } from "./u02.ts";
import { N3_U03_GRAMMAR_ENTRIES } from "./u03.ts";
import { N3_U04_GRAMMAR_ENTRIES } from "./u04.ts";
import { N3_U05_GRAMMAR_ENTRIES } from "./u05.ts";
import { N3_U06_GRAMMAR_ENTRIES } from "./u06.ts";
import { N3_U07_GRAMMAR_ENTRIES } from "./u07.ts";
import { N3_U08_GRAMMAR_ENTRIES } from "./u08.ts";
import { N3_U09_GRAMMAR_ENTRIES } from "./u09.ts";
import { N3_U10_GRAMMAR_ENTRIES } from "./u10.ts";
import { N3_U11_GRAMMAR_ENTRIES } from "./u11.ts";
import { N3_U12_GRAMMAR_ENTRIES } from "./u12.ts";

export const N3_LEVEL_GUIDE: LevelGrammarGuide = {
  chapters: [
  { id: "u01", num: "01", title: "わけ・もの表达", desc: "N3 第 01 课（G0–G7）核心文法", ids: [0, 1, 2, 3, 4, 5, 6, 7] },
  { id: "u02", num: "02", title: "こと表达与状态预兆", desc: "N3 第 02 课（G8–G15）核心文法", ids: [8, 9, 10, 11, 12, 13, 14, 15] },
  { id: "u03", num: "03", title: "视角、依据与并列递进", desc: "N3 第 03 课（G16–G24）核心文法", ids: [16, 17, 18, 19, 20, 21, 22, 23, 24] },
  { id: "u04", num: "04", title: "特征、比喻与主观确信", desc: "N3 第 04 课（G25–G32）核心文法", ids: [25, 26, 27, 28, 29, 30, 31, 32] },
  { id: "u05", num: "05", title: "伴随、时间节点与极端程度", desc: "N3 第 05 课（G33–G41）核心文法", ids: [33, 34, 35, 36, 37, 38, 39, 40, 41] },
  { id: "u06", num: "06", title: "强调、立场评价与替代", desc: "N3 第 06 课（G42–G50）核心文法", ids: [42, 43, 44, 45, 46, 47, 48, 49, 50] },
  { id: "u07", num: "07", title: "伴随变化、频率与因果", desc: "N3 第 07 课（G51–G59）核心文法", ids: [51, 52, 53, 54, 55, 56, 57, 58, 59] },
  { id: "u08", num: "08", title: "瞬间转折与强烈感情", desc: "N3 第 08 课（G60–G67）核心文法", ids: [60, 61, 62, 63, 64, 65, 66, 67] },
  { id: "u09", num: "09", title: "条件假设、转述与定义修正", desc: "N3 第 09 课（G68–G76）核心文法", ids: [68, 69, 70, 71, 72, 73, 74, 75, 76] },
  { id: "u10", num: "10", title: "评价落差、期间回忆与用途", desc: "N3 第 10 课（G77–G84）核心文法", ids: [77, 78, 79, 80, 81, 82, 83, 84] },
  { id: "u11", num: "11", title: "倾向状态与复合动词", desc: "N3 第 11 课（G85–G92）核心文法", ids: [85, 86, 87, 88, 89, 90, 91, 92] },
  { id: "u12", num: "12", title: "义务、极限与收官表达", desc: "N3 第 12 课（G93–G100）核心文法", ids: [93, 94, 95, 96, 97, 98, 99, 100] },
  ],
  entries: [
  ...N3_U01_GRAMMAR_ENTRIES,
  ...N3_U02_GRAMMAR_ENTRIES,
  ...N3_U03_GRAMMAR_ENTRIES,
  ...N3_U04_GRAMMAR_ENTRIES,
  ...N3_U05_GRAMMAR_ENTRIES,
  ...N3_U06_GRAMMAR_ENTRIES,
  ...N3_U07_GRAMMAR_ENTRIES,
  ...N3_U08_GRAMMAR_ENTRIES,
  ...N3_U09_GRAMMAR_ENTRIES,
  ...N3_U10_GRAMMAR_ENTRIES,
  ...N3_U11_GRAMMAR_ENTRIES,
  ...N3_U12_GRAMMAR_ENTRIES,
  ],
};
