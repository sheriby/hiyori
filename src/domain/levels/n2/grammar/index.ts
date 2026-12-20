// N2 grammar guide registry (123 entries across u01..u15).
import type { LevelGrammarGuide } from "../../../grammarGuide/types.ts";
import { N2_U01_GRAMMAR_ENTRIES } from "./u01.ts";
import { N2_U02_GRAMMAR_ENTRIES } from "./u02.ts";
import { N2_U03_GRAMMAR_ENTRIES } from "./u03.ts";
import { N2_U04_GRAMMAR_ENTRIES } from "./u04.ts";
import { N2_U05_GRAMMAR_ENTRIES } from "./u05.ts";
import { N2_U06_GRAMMAR_ENTRIES } from "./u06.ts";
import { N2_U07_GRAMMAR_ENTRIES } from "./u07.ts";
import { N2_U08_GRAMMAR_ENTRIES } from "./u08.ts";
import { N2_U09_GRAMMAR_ENTRIES } from "./u09.ts";
import { N2_U10_GRAMMAR_ENTRIES } from "./u10.ts";
import { N2_U11_GRAMMAR_ENTRIES } from "./u11.ts";
import { N2_U12_GRAMMAR_ENTRIES } from "./u12.ts";
import { N2_U13_GRAMMAR_ENTRIES } from "./u13.ts";
import { N2_U14_GRAMMAR_ENTRIES } from "./u14.ts";
import { N2_U15_GRAMMAR_ENTRIES } from "./u15.ts";

export const N2_LEVEL_GUIDE: LevelGrammarGuide = {
  chapters: [
    { id: "u01", num: "01", title: "书面基准、伴随与范围", desc: "N2 第 01 课（G0–G7）核心文法", ids: [0, 1, 2, 3, 4, 5, 6, 7] },
    { id: "u02", num: "02", title: "围绕媒介、比喻与委婉/担忧", desc: "N2 第 02 课（G8–G15）核心文法", ids: [8, 9, 10, 11, 12, 13, 14, 15] },
    { id: "u03", num: "03", title: "必然、反问让步与感叹", desc: "N2 第 03 课（G16–G23）核心文法", ids: [16, 17, 18, 19, 20, 21, 22, 23] },
    { id: "u04", num: "04", title: "感情评价、前提与极端结果", desc: "N2 第 04 课（G24–G31）核心文法", ids: [24, 25, 26, 27, 28, 29, 30, 31] },
    { id: "u05", num: "05", title: "累加步骤、立场与判断角度", desc: "N2 第 05 课（G32–G40）核心文法", ids: [32, 33, 34, 35, 36, 37, 38, 39, 40] },
    { id: "u06", num: "06", title: "时机结果、逆接与程度递进", desc: "N2 第 06 课（G41–G49）核心文法", ids: [41, 42, 43, 44, 45, 46, 47, 48, 49] },
    { id: "u07", num: "07", title: "当然取舍、对比与伴随进行", desc: "N2 第 07 课（G50–G57）核心文法", ids: [50, 51, 52, 53, 54, 55, 56, 57] },
    { id: "u08", num: "08", title: "坚持可能、心理限制与起止", desc: "N2 第 08 课（G58–G66）核心文法", ids: [58, 59, 60, 61, 62, 63, 64, 65, 66] },
    { id: "u09", num: "09", title: "限定范围、条件与专长评价", desc: "N2 第 09 课（G67–G74）核心文法", ids: [67, 68, 69, 70, 71, 72, 73, 74] },
    { id: "u10", num: "10", title: "回应前提、让步与确信转折", desc: "N2 第 10 课（G75–G82）核心文法", ids: [75, 76, 77, 78, 79, 80, 81, 82] },
    { id: "u11", num: "11", title: "场合范围、不受限与目标省略", desc: "N2 第 11 课（G83–G90）核心文法", ids: [83, 84, 85, 86, 87, 88, 89, 90] },
    { id: "u12", num: "12", title: "倾注依据、定位与瞬时转折", desc: "N2 第 12 课（G91–G98）核心文法", ids: [91, 92, 93, 94, 95, 96, 97, 98] },
    { id: "u13", num: "13", title: "同时持续、强否与概括评价", desc: "N2 第 13 课（G99–G106）核心文法", ids: [99, 100, 101, 102, 103, 104, 105, 106] },
    { id: "u14", num: "14", title: "部分否定、联想与郑重号召", desc: "N2 第 14 课（G107–G114）核心文法", ids: [107, 108, 109, 110, 111, 112, 113, 114] },
    { id: "u15", num: "15", title: "担忧原因、名副其实与展望", desc: "N2 第 15 课（G115–G122）核心文法", ids: [115, 116, 117, 118, 119, 120, 121, 122] },
  ],
  entries: [
    ...N2_U01_GRAMMAR_ENTRIES,
    ...N2_U02_GRAMMAR_ENTRIES,
    ...N2_U03_GRAMMAR_ENTRIES,
    ...N2_U04_GRAMMAR_ENTRIES,
    ...N2_U05_GRAMMAR_ENTRIES,
    ...N2_U06_GRAMMAR_ENTRIES,
    ...N2_U07_GRAMMAR_ENTRIES,
    ...N2_U08_GRAMMAR_ENTRIES,
    ...N2_U09_GRAMMAR_ENTRIES,
    ...N2_U10_GRAMMAR_ENTRIES,
    ...N2_U11_GRAMMAR_ENTRIES,
    ...N2_U12_GRAMMAR_ENTRIES,
    ...N2_U13_GRAMMAR_ENTRIES,
    ...N2_U14_GRAMMAR_ENTRIES,
    ...N2_U15_GRAMMAR_ENTRIES,
  ],
};
