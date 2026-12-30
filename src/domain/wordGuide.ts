// Pure domain data and conjugation engine for N5..N2 verb & adjective reference.
import {
  N4_ADJ_I_IDS,
  N4_ADJ_NA_IDS,
  N4_ADJ_PAIR_GROUPS,
  N4_ADJ_TRICKY_NA_LIST,
  N4_COMMON_SURU_NOUNS,
  N4_KEIGO_GODAN_IDS,
  N4_TRICKY_GODAN_IDS,
  N4_TRICKY_NA_IDS,
  N4_VERB_PAIR_GROUPS,
  N4_VERB_SCENE_GROUPS,
  N4_VERB_TRICKY_LIST,
  N4_VERB_V1_IDS,
  N4_VERB_V2_IDS,
  N4_VERB_V3_IDS,
} from "./levels/n4/wordGuide.ts";
import {
  N3_ADJ_I_IDS,
  N3_ADJ_NA_IDS,
  N3_ADJ_PAIR_GROUPS,
  N3_ADJ_TRICKY_NA_LIST,
  N3_COMMON_SURU_NOUNS,
  N3_KEIGO_GODAN_IDS,
  N3_TRICKY_GODAN_IDS,
  N3_TRICKY_NA_IDS,
  N3_VERB_PAIR_GROUPS,
  N3_VERB_SCENE_GROUPS,
  N3_VERB_TRICKY_LIST,
  N3_VERB_V1_IDS,
  N3_VERB_V2_IDS,
  N3_VERB_V3_IDS,
} from "./levels/n3/wordGuide.ts";
import {
  N2_ADJ_I_IDS,
  N2_ADJ_NA_IDS,
  N2_ADJ_PAIR_GROUPS,
  N2_ADJ_TRICKY_NA_LIST,
  N2_COMMON_SURU_NOUNS,
  N2_KEIGO_GODAN_IDS,
  N2_TRICKY_GODAN_IDS,
  N2_TRICKY_NA_IDS,
  N2_VERB_PAIR_GROUPS,
  N2_VERB_SCENE_GROUPS,
  N2_VERB_TRICKY_LIST,
  N2_VERB_V1_IDS,
  N2_VERB_V2_IDS,
  N2_VERB_V3_IDS,
} from "./levels/n2/wordGuide.ts";

export type WordPosKind = "all" | "verb" | "adj" | "other";
export type VerbSubKind = "v1" | "v2" | "v3";
export type AdjSubKind = "adj-i" | "adj-na";
export type WordSubKind = VerbSubKind | AdjSubKind;

export interface WordClassification {
  pos: Exclude<WordPosKind, "all">;
  sub?: WordSubKind;
  badge?: string;
  tricky?: string;
}

export interface VerbForms {
  masu: string;
  te: string;
  nai: string;
  ta: string;
}

export interface AdjForms {
  neg: string;
  past: string;
  mod: string;
}

export interface WordPair {
  left: number;
  right: number;
  note?: string;
}

export interface WordGroupSpec {
  id: string;
  title: string;
  desc: string;
  ids: readonly number[];
}

export interface PairGroupSpec {
  id: string;
  title: string;
  pairs: readonly WordPair[];
}

// Verified against data/words.js (N5_WORDS indices 0..673) and JMdict POS tags.
export const N5_VERB_V1_IDS = new Set<number>([
  0, 7, 16, 37, 39, 40, 44, 47, 71, 79, 82, 102, 108, 133, 135, 144, 145, 146,
  147, 149, 153, 180, 196, 210, 220, 250, 263, 265, 285, 288, 302, 307, 320,
  323, 359, 360, 364, 376, 384, 387, 389, 436, 437, 442, 443, 448, 449, 457,
  458, 460, 470, 476, 478, 479, 484, 486, 490, 494, 498, 504, 508, 519, 520,
  539, 547, 579, 584, 591, 617, 627, 630, 644, 645, 668, 671, 672,
]);

export const N5_VERB_V2_IDS = new Set<number>([
  8, 9, 31, 70, 72, 80, 101, 107, 129, 134, 151, 169, 179, 197, 239, 289, 290,
  368, 385, 390, 391, 399, 401, 407, 459, 474, 510, 596, 604, 669,
]);

export const N5_VERB_V3_IDS = new Set<number>([214, 249, 322]);

export const N5_ADJ_I_IDS = new Set<number>([
  2, 4, 5, 17, 19, 21, 22, 23, 32, 33, 42, 53, 54, 77, 83, 93, 94, 95, 109, 131,
  132, 167, 170, 174, 178, 183, 211, 217, 268, 304, 311, 314, 329, 356, 363,
  373, 375, 392, 393, 394, 422, 447, 471, 505, 506, 521, 534, 545, 548, 564,
  566, 580, 588, 593, 608, 624, 625, 648, 667, 673,
]);

export const N5_ADJ_NA_IDS = new Set<number>([
  68, 74, 195, 198, 221, 225, 279, 298, 299, 309, 351, 352, 353, 463, 528, 552,
  559, 585, 635, 654,
]);

// Godan verbs ending in -iru / -eru that learners often mistake for Ichidan.
export const N5_TRICKY_GODAN_IDS = new Set<number>([
  71, // 要る (いる)
  146, // 帰る (かえる)
  196, // 切る (きる)
  302, // 知る (しる)
  484, // 入る (はいる)
  494, // 走る (はしる)
]);

// Na-adjectives ending in -i that learners often mistake for i-adjectives.
export const N5_TRICKY_NA_IDS = new Set<number>([
  195, // 嫌い (きらい)
  198, // きれい
]);

// Audited spelling sets for N5 v4 ADDITIONS verbs & adjectives (displayed in #words).
export const N5_EXTRA_VERB_V3 = new Set<string>([
  "買い物します",
  "研究します",
  "確認します",
  "心配します",
  "持って来ます",
  "運動します",
  "提出します",
  "運転します",
  "予約します",
  "連絡します",
  "失敗します",
  "修理します",
  "挨拶します",
  "緊張します",
  "故障します",
  "感謝します",
  "案内します",
  "説明します",
  "紹介します",
  "連れて来ます",
]);

export const N5_EXTRA_VERB_V2 = new Set<string>([
  "迎えます",
  "止めます",
  "乗り換えます",
  "遅れます",
  "捨てます",
  "集めます",
  "調べます",
  "負けます",
  "気をつけます",
  "くれます",
  "売れます",
  "片付けます",
]);

export const N5_EXTRA_VERB_V1 = new Set<string>([
  "終わります",
  "送ります",
  "もらいます",
  "手伝います",
  "運びます",
  "急ぎます",
  "曲がります",
  "触ります",
  "思い出します",
  "落とします",
  "拭きます",
  "持って行きます",
  "泊まります",
  "止みます",
  "直します",
  "思います",
  "勝ちます",
  "かぶります",
  "笑います",
  "探します",
  "回します",
  "動きます",
  "連れて行きます",
  "役に立ちます",
]);

export const N5_EXTRA_ADJ_I = new Set<string>([
  "ほしい",
  "温かい",
  "眠い",
  "すごい",
  "寂しい",
  "嬉しい",
  "優しい",
]);

export const N5_EXTRA_ADJ_NA = new Set<string>([
  "親切",
  "だめ",
  "簡単",
  "素敵",
]);

const GODAN_I_TO_U: Record<string, string> = {
  い: "う",
  き: "く",
  ぎ: "ぐ",
  し: "す",
  ち: "つ",
  に: "ぬ",
  び: "ぶ",
  み: "む",
  り: "る",
};

const GODAN_I: Record<string, string> = {
  う: "い",
  く: "き",
  ぐ: "ぎ",
  す: "し",
  つ: "ち",
  ぬ: "に",
  ぶ: "び",
  む: "み",
  る: "り",
};

const GODAN_A: Record<string, string> = {
  う: "わ",
  く: "か",
  ぐ: "が",
  す: "さ",
  つ: "た",
  ぬ: "な",
  ぶ: "ば",
  む: "ま",
  る: "ら",
};

const GODAN_TE: Record<string, [string, string]> = {
  う: ["って", "った"],
  つ: ["って", "った"],
  る: ["って", "った"],
  ぶ: ["んで", "んだ"],
  む: ["んで", "んだ"],
  ぬ: ["んで", "んだ"],
  く: ["いて", "いた"],
  ぐ: ["いで", "いだ"],
  す: ["して", "した"],
};

export function classifyN5Word(
  id: number,
  word?: readonly [string, string, string],
): WordClassification {
  if (N5_VERB_V1_IDS.has(id)) {
    return {
      pos: "verb",
      sub: "v1",
      badge: "一类",
      tricky: N5_TRICKY_GODAN_IDS.has(id) ? "特殊一类" : undefined,
    };
  }
  if (N5_VERB_V2_IDS.has(id)) {
    return { pos: "verb", sub: "v2", badge: "二类" };
  }
  if (N5_VERB_V3_IDS.has(id)) {
    return { pos: "verb", sub: "v3", badge: "三类" };
  }
  if (N5_ADJ_I_IDS.has(id)) {
    return { pos: "adj", sub: "adj-i", badge: "い形" };
  }
  if (N5_ADJ_NA_IDS.has(id)) {
    return {
      pos: "adj",
      sub: "adj-na",
      badge: "な形",
      tricky: N5_TRICKY_NA_IDS.has(id) ? "假い形" : undefined,
    };
  }
  const jp = word?.[0];
  if (jp) {
    if (N5_EXTRA_VERB_V1.has(jp)) {
      return { pos: "verb", sub: "v1", badge: "一类" };
    }
    if (N5_EXTRA_VERB_V2.has(jp)) {
      return { pos: "verb", sub: "v2", badge: "二类" };
    }
    if (N5_EXTRA_VERB_V3.has(jp)) {
      return { pos: "verb", sub: "v3", badge: "三类" };
    }
    if (N5_EXTRA_ADJ_I.has(jp)) {
      return { pos: "adj", sub: "adj-i", badge: "い形" };
    }
    if (N5_EXTRA_ADJ_NA.has(jp)) {
      return { pos: "adj", sub: "adj-na", badge: "な形" };
    }
  }
  return { pos: "other" };
}

export function verbDictForm(jp: string, sub: VerbSubKind): string {
  if (!jp.endsWith("ます")) return jp;
  if (sub === "v3") {
    if (jp.endsWith("来ます")) return jp.slice(0, -3) + "来る";
    if (jp.endsWith("します")) return jp.slice(0, -3) + "する";
  }
  if (sub === "v2") {
    return jp.slice(0, -2) + "る";
  }
  const iChar = jp.slice(-3, -2);
  const uChar = GODAN_I_TO_U[iChar];
  return uChar ? jp.slice(0, -3) + uChar : jp;
}

export function conjugateVerb(
  jp: string,
  kana: string,
  sub: VerbSubKind,
): VerbForms {
  const dict = verbDictForm(jp, sub);
  if (sub === "v3") {
    if (dict === "来る" || dict.endsWith("来る") || kana === "くる") {
      const stem = dict.slice(0, -2);
      return {
        masu: stem + "来ます",
        te: stem + "来て",
        nai: stem + "来ない",
        ta: stem + "来た",
      };
    }
    if (dict.endsWith("する")) {
      const stem = dict.slice(0, -2);
      return {
        masu: stem + "します",
        te: stem + "して",
        nai: stem + "しない",
        ta: stem + "した",
      };
    }
    if (dict.endsWith("ずる")) {
      const stem = dict.slice(0, -2);
      return {
        masu: stem + "じます",
        te: stem + "じて",
        nai: stem + "じない",
        ta: stem + "じた",
      };
    }
  }
  if (sub === "v2") {
    const stem = dict.slice(0, -1);
    return {
      masu: stem + "ます",
      te: stem + "て",
      nai: stem + "ない",
      ta: stem + "た",
    };
  }
  // Godan (v1)
  if (dict === "愛する") {
    return { masu: "愛します", te: "愛して", nai: "愛さない", ta: "愛した" };
  }
  if (dict === "ある" || (kana === "ある" && dict.length <= 2)) {
    return { masu: "あります", te: "あって", nai: "ない", ta: "あった" };
  }
  if (
    dict === "行く" ||
    dict.endsWith("行く") ||
    dict === "いく" ||
    dict.endsWith("ていく") ||
    dict.endsWith("でいく") ||
    kana === "いく"
  ) {
    const stem = dict.slice(0, -1);
    return {
      masu: stem + "きます",
      te: stem + "って",
      nai: stem + "かない",
      ta: stem + "った",
    };
  }
  // Special u-onbin Godan verbs (請う/問う/乞う/厭う): て形/た形 -> うて/うた (never って/った)
  if (/(?:請う|問う|乞う|厭う)$/.test(dict) || /^(?:こう|とう|いとう)$/.test(kana)) {
    const stem = dict.slice(0, -1);
    return {
      masu: stem + "います",
      te: stem + "うて",
      nai: stem + "わない",
      ta: stem + "うた",
    };
  }
  // Special honorific Godan verbs (いらっしゃる/おっしゃる/くださる/なさる/ござる): ます形 -> います
  if (/^(?:いらっしゃる|おっしゃる|くださる|下さる|なさる|為さる|ござる)$/.test(dict)) {
    const stem = dict.slice(0, -1);
    return {
      masu: stem + "います",
      te: stem + "って",
      nai: stem + "らない",
      ta: stem + "った",
    };
  }
  const last = dict.slice(-1);
  const stem = dict.slice(0, -1);
  const [te, ta] = GODAN_TE[last] || ["て", "た"];
  return {
    masu: stem + (GODAN_I[last] || last) + "ます",
    te: stem + te,
    nai: stem + (GODAN_A[last] || last) + "ない",
    ta: stem + ta,
  };
}

// Fixed negative expressions / verb negatives that must NEVER be auto-conjugated as adj-i (~なくない).
const NON_ADJ_I_PHRASES = new Set<string>([
  "違いない",
  "いけない",
  "たまらない",
  "とんでもない",
  "すまない",
  "やむをえない",
  "しょうがない",
  "申し訳ない",
  "思いがけない",
]);

// Nouns & の-adjectives whose standard pre-nominal form takes の rather than な
// (prevents conjugateAdj & Conjugation Dojo from generating ungrammatical 〜な＋名).
// Dual-use boundary note (P2-R4-02):
// - Pure の-adjectives / nouns (永遠/最高/最低/本当/専用/偶然/一般/無限 etc.) strictly take 〜の＋名.
// - "必死" is listed here (and excluded via N3_EXCLUDED_ADJ_NA_IDS #1333) because the current N3
//   glossary entry #1333 defines it as the noun sense「必死；必然的死亡」(必死の思い).
//   In modern Japanese, when used in the sense「拼命的」, both 必死の思い and 必死な姿 are
//   grammatical; if N3#1333 is expanded to the "desperate/frantic" sense in a future glossary pass,
//   re-evaluate admitting it to adj-na as a dual の/な modifier.
// - By contrast, true dual-use words whose primary textbook sense is な-adj (e.g. 特別・同様) remain
//   in adj-na so learners practice their standard 〜な＋名 conjugation.
const NO_ADJ_MOD_WORDS = new Set<string>([
  "永遠",
  "永久",
  "逆",
  "共通",
  "偶然",
  "最高",
  "最低",
  "同一",
  "秘密",
  "不可",
  "不足",
  "不平",
  "空っぽ",
  "逆さ",
  "逆さま",
  "斜め",
  "俄",
  "謙遜",
  "久しぶり",
  "必死", // N3#1333 current glossary sense is noun-oriented; dual の/な when meaning "desperate" (see note above)
  "普通",
  "別",
  "本当",
  "専用",
  "独自",
  "一般",
  "本来",
  "全体",
  "無限",
  "無数",
]);

const N4_EXCLUDED_ADJ_NA_IDS = new Set<number>([504, 522, 534]);
const N3_EXCLUDED_ADJ_I_IDS = new Set<number>([59, 991, 1017, 1176]);
const N3_PAIR_ADJ_IDS = new Set<number>(
  N3_ADJ_PAIR_GROUPS.flatMap((g) => g.pairs.flatMap((p) => [p.left, p.right])),
);
// Keep N3#1333 (必死) aligned with NO_ADJ_MOD_WORDS so classifyWord(2, id) and classifyWord(2, id, row)
// return identical classifications across all 5,006 N5-N2 entries.
const N3_EXCLUDED_ADJ_NA_IDS = new Set<number>(
  [141, 142, 365, 366, 388, 416, 524, 581, 585, 1118, 1333, 1345, 1366, 1380, 1394].filter(
    (id) => !N3_PAIR_ADJ_IDS.has(id),
  ),
);
const N3_ADDED_ADJ_NA_IDS = new Set<number>([1316]); // ハンサム
const N2_EXCLUDED_ADJ_I_IDS = new Set<number>([201, 739, 844, 1639, 1681]);
const N2_EXCLUDED_ADJ_NA_IDS = new Set<number>([323, 476, 584, 585, 1225, 1259, 1533]);

function filterSet(
  src: ReadonlySet<number>,
  excluded: ReadonlySet<number>,
  added?: ReadonlySet<number>,
): ReadonlySet<number> {
  if (!excluded.size && !added?.size) return src;
  const out = new Set<number>([...src].filter((id) => !excluded.has(id)));
  if (added) {
    for (const id of added) out.add(id);
  }
  return out;
}

const CLEAN_N4_ADJ_NA_IDS = filterSet(N4_ADJ_NA_IDS, N4_EXCLUDED_ADJ_NA_IDS);
const CLEAN_N3_ADJ_I_IDS = filterSet(N3_ADJ_I_IDS, N3_EXCLUDED_ADJ_I_IDS);
const CLEAN_N3_ADJ_NA_IDS = filterSet(N3_ADJ_NA_IDS, N3_EXCLUDED_ADJ_NA_IDS, N3_ADDED_ADJ_NA_IDS);
const CLEAN_N2_ADJ_I_IDS = filterSet(N2_ADJ_I_IDS, N2_EXCLUDED_ADJ_I_IDS);
const CLEAN_N2_ADJ_NA_IDS = filterSet(N2_ADJ_NA_IDS, N2_EXCLUDED_ADJ_NA_IDS);

export function conjugateAdj(
  jp: string,
  kana: string,
  sub: AdjSubKind,
): AdjForms {
  if (sub === "adj-na") {
    return {
      neg: jp + "じゃない",
      past: jp + "だった",
      mod: NO_ADJ_MOD_WORDS.has(jp) ? jp + "の＋名" : jp + "な＋名",
    };
  }
  if (NON_ADJ_I_PHRASES.has(jp)) {
    const stem = jp.slice(0, -1);
    return {
      neg: "—",
      past: stem + "かった",
      mod:
        jp === "思いがけない" || jp === "申し訳ない" || jp === "とんでもない"
          ? jp + "＋名"
          : "—",
    };
  }
  if (jp === "いい" || kana === "いい") {
    return { neg: "よくない", past: "よかった", mod: "いい＋名" };
  }
  const stem = jp.slice(0, -1);
  return {
    neg: stem + "くない",
    past: stem + "かった",
    mod: jp + "＋名",
  };
}

// Curated N5 Verb Guide: grouped by everyday life scenes (100% coverage of all 109 base verbs).
export const VERB_SCENE_GROUPS: readonly WordGroupSpec[] = [
  {
    id: "move",
    title: "出行与移动",
    desc: "去、来、回、乘车、户外与进出场所最常用的一组",
    ids: [47, 214, 146, 40, 494, 479, 134, 484, 407, 399, 387, 437, 579, 672, 16, 133, 436, 458, 476],
  },
  {
    id: "daily",
    title: "日常起居与穿戴",
    desc: "从起床、洗漱、穿衣到休息、生命与变化的高频动作",
    ids: [101, 474, 37, 31, 591, 197, 486, 470, 323, 360, 627, 385, 320, 498, 80, 285, 289, 307, 265, 460],
  },
  {
    id: "eat-shop",
    title: "饮食、购物与拥有",
    desc: "点餐、买东西、做饭、给予和表示存在与需要",
    ids: [368, 478, 389, 144, 82, 39, 70, 71, 147, 617, 384, 153, 169, 145, 9, 630, 671, 364, 449],
  },
  {
    id: "study-talk",
    title: "学习、交流与感官",
    desc: "课堂、图书室、职场与朋友聊天离不开的动词",
    ids: [604, 180, 504, 44, 645, 149, 107, 457, 129, 669, 668, 302, 239, 0, 584, 644, 79, 135, 151, 249, 250, 376, 391, 401, 490, 520, 596],
  },
  {
    id: "action",
    title: "开关、操作与天气",
    desc: "教室设备操作、动手整理和自然天气变化",
    ids: [7, 8, 288, 290, 390, 179, 220, 72, 359, 102, 108, 442, 443, 510, 210, 547, 322, 196, 263, 448, 459, 508, 519, 539],
  },
];

// High-frequency N5 verb pairs (antonyms & transitive/intransitive).
export const VERB_PAIR_GROUPS: readonly PairGroupSpec[] = [
  {
    id: "transitivity",
    title: "常见自他动词对（门窗与电器）",
    pairs: [
      { left: 7, right: 8, note: "自动（自己开）↔ 他动（人去开）" },
      { left: 288, right: 290, note: "自动（自己关）↔ 他动（人去关）" },
      { left: 179, right: 220, note: "自动（熄灭/消失）↔ 他动（关掉/擦掉）" },
      { left: 458, right: 459, note: "自动（排队）↔ 他动（摆放整齐）" },
      { left: 484, right: 72, note: "自动（进去）↔ 他动（放进去）" },
      { left: 407, right: 359, note: "自动（出来）↔ 他动（拿出来）" },
    ],
  },
  {
    id: "antonyms",
    title: "高频反义动词对",
    pairs: [
      { left: 47, right: 214, note: "去 ↔ 来" },
      { left: 484, right: 407, note: "进去 ↔ 出去" },
      { left: 479, right: 134, note: "上车 ↔ 下车" },
      { left: 101, right: 474, note: "起床 ↔ 睡觉" },
      { left: 144, right: 82, note: "买 ↔ 卖" },
      { left: 153, right: 169, note: "借出 ↔ 借入" },
      { left: 107, right: 457, note: "教 ↔ 学" },
      { left: 129, right: 669, note: "记住 ↔ 忘记" },
      { left: 490, right: 135, note: "开始 ↔ 结束" },
      { left: 360, right: 323, note: "站立 ↔ 坐下" },
      { left: 197, right: 470, note: "穿（上衣）↔ 脱" },
      { left: 72, right: 359, note: "放入 ↔ 拿出" },
    ],
  },
];

// Curated N5 Adjective Antonym Pair Groups.
export const ADJ_PAIR_GROUPS: readonly PairGroupSpec[] = [
  {
    id: "size",
    title: "大小、长短与空间",
    pairs: [
      { left: 95, right: 373 }, // 大きい ↔ 小さい
      { left: 534, right: 329 }, // 広い ↔ 狭い
      { left: 447, right: 593 }, // 長い ↔ 短い
      { left: 356, right: 521 }, // 高い ↔ 低い
      { left: 545, right: 566 }, // 太い ↔ 細い
      { left: 21, right: 77 }, // 厚い ↔ 薄い
      { left: 375, right: 422 }, // 近い ↔ 遠い
      { left: 131, right: 170 }, // 重い ↔ 軽い
      { left: 94, right: 311 }, // 多い ↔ 少ない
    ],
  },
  {
    id: "temp-light",
    title: "温度、光线与新旧",
    pairs: [
      { left: 22, right: 268 }, // 暑い ↔ 寒い
      { left: 23, right: 393 }, // 熱い ↔ 冷たい
      { left: 17, right: 314 }, // 暖かい ↔ 涼しい
      { left: 5, right: 211 }, // 明るい ↔ 暗い
      { left: 19, right: 548 }, // 新しい ↔ 古い
      { left: 304, right: 217 }, // 白い ↔ 黒い
    ],
  },
  {
    id: "eval",
    title: "评价、难易与速度",
    pairs: [
      { left: 42, right: 673 }, // いい ↔ 悪い
      { left: 356, right: 625 }, // 高い ↔ 安い
      { left: 608, right: 624 }, // 難しい ↔ 易しい
      { left: 93, right: 580 }, // おいしい ↔ まずい
      { left: 132, right: 392 }, // おもしろい ↔ つまらない
      { left: 505, right: 109 }, // 早い ↔ 遅い
      { left: 506, right: 109 }, // 速い ↔ 遅い
      { left: 33, right: 167 }, // 甘い ↔ 辛い
      { left: 394, right: 648 }, // 強い ↔ 弱い
      { left: 198, right: 183 }, // きれい ↔ 汚い
    ],
  },
  {
    id: "na-pairs",
    title: "常用な形容词对照",
    pairs: [
      { left: 309, right: 195 }, // 好き ↔ 嫌い
      { left: 298, right: 552 }, // 上手 ↔ 下手
      { left: 279, right: 463 }, // 静か ↔ 賑やか
      { left: 53, right: 528 }, // 忙しい ↔ 暇
      { left: 83, right: 279 }, // 煩い ↔ 静か
    ],
  },
];

export const VERB_TRICKY_LIST: readonly number[] = [146, 484, 196, 494, 302, 71];
export const ADJ_TRICKY_NA_LIST: readonly number[] = [198, 195];
export const COMMON_SURU_NOUNS: readonly [string, string, string][] = [
  ["勉強する", "べんきょうする", "学习"],
  ["練習する", "れんしゅうする", "练习"],
  ["散歩する", "さんぽする", "散步"],
  ["掃除する", "そうじする", "打扫"],
  ["料理する", "りょうりする", "做饭"],
  ["洗濯する", "せんたくする", "洗衣服"],
  ["買い物する", "かいものする", "购物"],
  ["旅行する", "りょこうする", "旅行"],
  ["質問する", "しつもんする", "提问"],
  ["結婚する", "けっこんする", "结婚"],
];

export function classifyN4Word(localId: number): WordClassification {
  if (N4_VERB_V1_IDS.has(localId)) {
    return {
      pos: "verb",
      sub: "v1",
      badge: "一类",
      tricky: N4_KEIGO_GODAN_IDS.has(localId)
        ? "敬语一类"
        : N4_TRICKY_GODAN_IDS.has(localId)
          ? "特殊一类"
          : undefined,
    };
  }
  if (N4_VERB_V2_IDS.has(localId)) {
    return { pos: "verb", sub: "v2", badge: "二类" };
  }
  if (N4_VERB_V3_IDS.has(localId)) {
    return { pos: "verb", sub: "v3", badge: "三类" };
  }
  if (N4_ADJ_I_IDS.has(localId)) {
    return { pos: "adj", sub: "adj-i", badge: "い形" };
  }
  if (CLEAN_N4_ADJ_NA_IDS.has(localId)) {
    return {
      pos: "adj",
      sub: "adj-na",
      badge: "な形",
      tricky: N4_TRICKY_NA_IDS.has(localId) ? "假い形" : undefined,
    };
  }
  return { pos: "other" };
}

export function classifyN3Word(localId: number): WordClassification {
  if (N3_VERB_V1_IDS.has(localId)) {
    return {
      pos: "verb",
      sub: "v1",
      badge: "一类",
      tricky: N3_KEIGO_GODAN_IDS.has(localId)
        ? "敬语一类"
        : N3_TRICKY_GODAN_IDS.has(localId)
          ? "特殊一类"
          : undefined,
    };
  }
  if (N3_VERB_V2_IDS.has(localId)) {
    return { pos: "verb", sub: "v2", badge: "二类" };
  }
  if (N3_VERB_V3_IDS.has(localId)) {
    return { pos: "verb", sub: "v3", badge: "三类" };
  }
  if (CLEAN_N3_ADJ_I_IDS.has(localId)) {
    return { pos: "adj", sub: "adj-i", badge: "い形" };
  }
  if (CLEAN_N3_ADJ_NA_IDS.has(localId)) {
    return {
      pos: "adj",
      sub: "adj-na",
      badge: "な形",
      tricky: N3_TRICKY_NA_IDS.has(localId) ? "假い形" : undefined,
    };
  }
  return { pos: "other" };
}

export function classifyN2Word(localId: number): WordClassification {
  if (N2_VERB_V1_IDS.has(localId)) {
    return {
      pos: "verb",
      sub: "v1",
      badge: "一类",
      tricky: N2_KEIGO_GODAN_IDS.has(localId)
        ? "敬语一类"
        : N2_TRICKY_GODAN_IDS.has(localId)
          ? "特殊一类"
          : undefined,
    };
  }
  if (N2_VERB_V2_IDS.has(localId)) {
    return { pos: "verb", sub: "v2", badge: "二类" };
  }
  if (N2_VERB_V3_IDS.has(localId)) {
    return { pos: "verb", sub: "v3", badge: "三类" };
  }
  if (CLEAN_N2_ADJ_I_IDS.has(localId)) {
    return { pos: "adj", sub: "adj-i", badge: "い形" };
  }
  if (CLEAN_N2_ADJ_NA_IDS.has(localId)) {
    return {
      pos: "adj",
      sub: "adj-na",
      badge: "な形",
      tricky: N2_TRICKY_NA_IDS.has(localId) ? "假い形" : undefined,
    };
  }
  return { pos: "other" };
}

export function classifyWord(
  stage: number,
  localId: number,
  word?: readonly [string, string, string],
): WordClassification {
  const jp = word?.[0];
  let cls: WordClassification;
  if (stage === 0) cls = classifyN5Word(localId, word);
  else if (stage === 1) cls = classifyN4Word(localId);
  else if (stage === 2) cls = classifyN3Word(localId);
  else if (stage === 3) cls = classifyN2Word(localId);
  else return { pos: "other" };
  if (jp) {
    if (cls.sub === "adj-i" && NON_ADJ_I_PHRASES.has(jp)) return { pos: "other" };
    if (
      cls.sub === "adj-na" &&
      NO_ADJ_MOD_WORDS.has(jp) &&
      !(stage === 2 && N3_PAIR_ADJ_IDS.has(localId))
    ) {
      return { pos: "other" };
    }
  }
  return cls;
}

export function hasWordGuide(stage: number): boolean {
  return stage >= 0 && stage <= 3;
}

export interface WordGuideData {
  stage: number;
  levelLabel: string;
  adjIIds: ReadonlySet<number>;
  adjNaIds: ReadonlySet<number>;
  verbSceneGroups: readonly WordGroupSpec[];
  verbPairGroups: readonly PairGroupSpec[];
  verbTrickyList: readonly number[];
  adjPairGroups: readonly PairGroupSpec[];
  adjTrickyNaList: readonly number[];
  commonSuruNouns: readonly [string, string, string][];
}

export function getWordGuideData(stage: number): WordGuideData {
  if (stage === 3) {
    return {
      stage: 3,
      levelLabel: "N2",
      adjIIds: CLEAN_N2_ADJ_I_IDS,
      adjNaIds: CLEAN_N2_ADJ_NA_IDS,
      verbSceneGroups: N2_VERB_SCENE_GROUPS,
      verbPairGroups: N2_VERB_PAIR_GROUPS,
      verbTrickyList: N2_VERB_TRICKY_LIST,
      adjPairGroups: N2_ADJ_PAIR_GROUPS,
      adjTrickyNaList: N2_ADJ_TRICKY_NA_LIST,
      commonSuruNouns: N2_COMMON_SURU_NOUNS,
    };
  }
  if (stage === 2) {
    return {
      stage: 2,
      levelLabel: "N3",
      adjIIds: CLEAN_N3_ADJ_I_IDS,
      adjNaIds: CLEAN_N3_ADJ_NA_IDS,
      verbSceneGroups: N3_VERB_SCENE_GROUPS,
      verbPairGroups: N3_VERB_PAIR_GROUPS,
      verbTrickyList: N3_VERB_TRICKY_LIST,
      adjPairGroups: N3_ADJ_PAIR_GROUPS,
      adjTrickyNaList: N3_ADJ_TRICKY_NA_LIST,
      commonSuruNouns: N3_COMMON_SURU_NOUNS,
    };
  }
  if (stage === 1) {
    return {
      stage: 1,
      levelLabel: "N4",
      adjIIds: N4_ADJ_I_IDS,
      adjNaIds: CLEAN_N4_ADJ_NA_IDS,
      verbSceneGroups: N4_VERB_SCENE_GROUPS,
      verbPairGroups: N4_VERB_PAIR_GROUPS,
      verbTrickyList: N4_VERB_TRICKY_LIST,
      adjPairGroups: N4_ADJ_PAIR_GROUPS,
      adjTrickyNaList: N4_ADJ_TRICKY_NA_LIST,
      commonSuruNouns: N4_COMMON_SURU_NOUNS,
    };
  }
  return {
    stage: 0,
    levelLabel: "N5",
    adjIIds: N5_ADJ_I_IDS,
    adjNaIds: N5_ADJ_NA_IDS,
    verbSceneGroups: VERB_SCENE_GROUPS,
    verbPairGroups: VERB_PAIR_GROUPS,
    verbTrickyList: VERB_TRICKY_LIST,
    adjPairGroups: ADJ_PAIR_GROUPS,
    adjTrickyNaList: ADJ_TRICKY_NA_LIST,
    commonSuruNouns: COMMON_SURU_NOUNS,
  };
}
