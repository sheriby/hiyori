// Pure mapping from every N5 lesson rule (lessonIdx-sectionIdx-ruleIdx) to its
// canonical N5 grammar guide entry, verified dialogue line, and exact highlight spans.
// Zero DOM, storage, Vue, or upward layer imports.
import { extractGrammarHighlights } from "./n5GrammarHighlight.ts";

export interface TextSpan {
  at: number;
  len: number;
}

export interface HighlightSpec {
  highlight: string;
  context?: string;
}

export interface N5LessonGrammarMapping {
  g: number | null;
  line?: number;
  highlight?: string;
  context?: string;
  highlights?: HighlightSpec[];
  dialoguePatterns?: string[];
}

export function resolveHighlightRange(
  plainText: string,
  highlight?: string,
  context?: string,
): TextSpan[] {
  if (!plainText || !highlight) return [];
  if (context != null && context !== "") {
    const ctxAt = plainText.indexOf(context);
    const rel = context.indexOf(highlight);
    if (ctxAt >= 0 && rel >= 0) {
      return [{ at: ctxAt + rel, len: highlight.length }];
    }
    // Strict: never fall back to global indexOf when an explicit context fails.
    return [];
  }
  const at = plainText.indexOf(highlight);
  return at >= 0 ? [{ at, len: highlight.length }] : [];
}

export function resolveMappingSpans(
  plainText: string,
  mapping: N5LessonGrammarMapping | null | undefined,
): TextSpan[] {
  if (!plainText || !mapping) return [];
  if (mapping.highlights?.length) {
    const spans: TextSpan[] = [];
    for (const spec of mapping.highlights) {
      spans.push(...resolveHighlightRange(plainText, spec.highlight, spec.context));
    }
    return dedupeSpans(spans, plainText.length);
  }
  if (mapping.highlight) {
    return resolveHighlightRange(plainText, mapping.highlight, mapping.context);
  }
  return [];
}

function dedupeSpans(raw: TextSpan[], maxLen: number): TextSpan[] {
  const sorted = [...raw].sort((a, b) => a.at - b.at || b.len - a.len);
  const out: TextSpan[] = [];
  let cursor = -1;
  for (const sp of sorted) {
    if (sp.len <= 0 || sp.at < 0 || sp.at + sp.len > maxLen) continue;
    if (sp.at < cursor) continue;
    out.push(sp);
    cursor = sp.at + sp.len;
  }
  return out;
}

export const N5_LESSON_GRAMMAR_MAP: Record<string, N5LessonGrammarMapping> = {
  // L01
  "0-0-0": { g: 0, line: 2, highlight: "は", context: "わたしは" },
  "0-0-1": { g: 19, line: 0, highlight: "ですか" },
  "0-1-0": { g: 28, line: 1, highlight: "じゃありません" },
  "0-1-1": { g: 16, line: 0, highlight: "の", context: "星川高校の" },
  "0-2-0": { g: 15, line: 2, highlight: "も", context: "心羽さんも" },
  "0-3-0": { g: null, dialoguePatterns: ["だれですか", "何歳ですか"] },
  // L02
  "1-0-0": { g: 74, line: 0, highlight: "これ" },
  "1-0-1": { g: null, line: 1, highlight: "いいえ、それは図書室のです", dialoguePatterns: ["いいえ、それは図書室のです"] },
  "1-1-0": { g: null, line: 5, highlights: [{ highlight: "猫ですか" }, { highlight: "うさぎですか" }], dialoguePatterns: ["猫ですか。うさぎですか", "卵ですか、肉ですか"] },
  "1-1-1": { g: 14, line: 0, highlight: "か", context: "コーヒーか紅茶" },
  "1-2-0": { g: 75, line: 0, highlights: [{ highlight: "あの", context: "あのかばん" }, { highlight: "この", context: "この本" }] },
  "1-2-1": { g: 16, line: 3, highlight: "の", context: "柚葉さんの" },
  "1-3-0": { g: 16, line: 1, highlights: [{ highlight: "の", context: "英語の本" }, { highlight: "の", context: "日本語の雑誌" }] },
  "1-3-1": { g: 21, line: 1, highlight: "よ", context: "ですよ" },
  // L03
  "2-0-0": { g: 76, line: 0, highlight: "どこ" },
  "2-1-0": { g: null, dialoguePatterns: ["こちら", "そちら", "あちら", "どちら"] },
  "2-2-0": { g: null, line: 4, highlight: "インドの紅茶", dialoguePatterns: ["どこの", "日本のお菓子", "フランスのケーキ", "インドの紅茶"] },
  "2-3-0": { g: 41, line: 4, highlight: "をください" },
  // L04
  "3-0-0": { g: 17, line: 2, highlight: "から" },
  "3-1-0": { g: 3, line: 4, highlight: "に", context: "何時に" },
  "3-2-0": { g: 30, line: 6, highlights: [{ highlight: "起きました" }, { highlight: "起きます" }] },
  "3-3-0": { g: 11, line: 1, highlight: "と", context: "土曜日と" },
  // L05
  "4-0-0": { g: 8, line: 1, highlight: "へ", context: "どこへ" },
  "4-1-0": { g: 10, line: 0, highlight: "で", context: "自転車で" },
  "4-2-0": { g: 12, line: 2, highlight: "と", context: "家族と" },
  "4-3-0": { g: null, dialoguePatterns: ["行きました", "来ました", "帰りました", "行きませんでした", "四月何日", "二十七日", "四月十九日"] },
  // L06
  "5-0-0": { g: 2, line: 1, highlight: "を", context: "まんがを" },
  "5-1-0": { g: 64, line: 1, highlight: "にします" },
  "5-1-1": { g: 72, line: 5, highlights: [{ highlight: "何も" }, { highlight: "ませんでした" }] },
  "5-2-0": { g: 38, line: 0, highlight: "ませんか" },
  "5-3-0": { g: null, dialoguePatterns: ["いつも", "時々", "会います", "会いました", "会いませんか", "会いましょう"] },
  // L07
  "6-0-0": { g: 10, line: 0, highlight: "で", context: "はさみで" },
  "6-1-0": { g: 6, line: 1, highlight: "に", context: "美織さんに" },
  "6-2-0": { g: 6, line: 3, highlight: "に", context: "柚葉さんに" },
  "6-3-0": { g: 66, line: 0, highlights: [{ highlight: "もう" }, { highlight: "ました" }] },
  // L08
  "7-0-0": { g: null, line: 0, highlights: [{ highlight: "新しい" }, { highlight: "おいしい" }], dialoguePatterns: ["新しい", "おいしい", "大きい", "高い", "小さい", "安い"] },
  "7-1-0": { g: 67, line: 0, highlights: [{ highlight: "あまり" }, { highlight: "くない" }] },
  "7-2-0": { g: 78, line: 0, highlight: "な", context: "静かな" },
  "7-2-1": { g: null, dialoguePatterns: ["静かな", "きれいです", "にぎやかです"] },
  "7-3-0": { g: null, dialoguePatterns: ["どうですか", "どんな"] },
  // L09
  "8-0-0": { g: 57, line: 4, highlight: "が好き" },
  "8-1-0": { g: 58, line: 0, highlight: "が上手" },
  "8-2-0": { g: 68, line: 0, highlights: [{ highlight: "全然" }, { highlight: "ません" }] },
  "8-3-0": { g: 60, line: 0, highlight: "から", context: "ありますから" },
  // L10
  "9-0-0": { g: 59, line: 3, highlight: "があります" },
  "9-1-0": { g: 5, line: 5, highlight: "に", context: "前に" },
  "9-2-0": { g: null, dialoguePatterns: ["の間", "の上", "の下", "の中", "の隣", "の前", "の後ろ", "の近く", "の右", "の左"] },
  "9-3-0": { g: 13, line: 1, highlights: [{ highlight: "や", context: "本や" }, { highlight: "など" }] },
  // L11
  "10-0-0": { g: null, dialoguePatterns: ["一つ", "二つ", "三つ", "四つ", "五つ", "六つ", "七つ", "八つ", "九つ", "いくつ"] },
  "10-1-0": { g: 69, line: 5, highlight: "だけ" },
  "10-2-0": { g: 7, line: 0, highlight: "に", context: "一週間に" },
  "10-3-0": { g: null, dialoguePatterns: ["一人", "二人", "三人", "四人", "五人", "何人"] },
  // L12
  "11-0-0": { g: 29, line: 4, highlight: "でした" },
  "11-1-0": { g: 77, line: 0, highlights: [{ highlight: "暖かかった" }, { highlight: "くなかった" }] },
  "11-2-0": { g: 24, line: 0, highlights: [{ highlight: "と", context: "海と" }, { highlight: "と", context: "動物園と" }, { highlight: "どちらが" }] },
  "11-3-0": { g: 25, line: 0, highlight: "が一番" },
  // L13
  "12-0-0": { g: 40, line: 1, highlight: "がほしい" },
  "12-1-0": { g: 39, line: 1, highlight: "たい", context: "見たい" },
  "12-2-0": { g: 56, line: 1, highlight: "買いに行きます" },
  "12-3-0": { g: 73, line: 0, highlight: "何か" },
  // L14
  "13-0-0": { g: null, line: 0, highlight: "座って", dialoguePatterns: ["座って", "待って", "取って", "並べて"] },
  "13-0-1": { g: 42, line: 0, highlight: "てください" },
  "13-1-0": { g: 48, line: 1, highlight: "ています" },
  "13-2-0": { g: 37, line: 0, highlight: "ましょうか" },
  "13-3-0": { g: 42, line: 3, highlight: "てください" },
  // L15
  "14-0-0": { g: 44, line: 0, highlight: "てもいい" },
  "14-1-0": { g: 48, line: 2, highlight: "ています" },
  "14-2-0": { g: 48, line: 0, highlight: "ています" },
  "14-3-0": { g: 65, line: 1, highlights: [{ highlight: "まだ" }, { highlight: "ていません" }] },
  // L16
  "15-0-0": { g: 49, line: 3, highlights: [{ highlight: "乗って" }, { highlight: "降りて" }, { highlight: "歩いて" }] },
  "15-1-0": { g: 50, line: 0, highlight: "てから" },
  "15-2-0": { g: 79, line: 0, highlights: [{ highlight: "くて", context: "広くて" }, { highlight: "で", context: "きれいで" }] },
  "15-3-0": { g: null, dialoguePatterns: ["まず", "それから", "入れて", "押してください", "出して"] },
  // L17
  "16-0-0": { g: 43, line: 2, highlight: "ないでください" },
  "16-1-0": { g: 46, line: 0, highlight: "なければなりません" },
  "16-2-0": { g: 47, line: 1, highlight: "なくてもいい" },
  "16-3-0": { g: null, dialoguePatterns: ["ないでください", "なくてもいいです", "てはいけません", "行かなければなりません"] },
  // L18
  "17-0-0": { g: null, dialoguePatterns: ["ことができます", "ことができません", "ことはできます", "できます"] },
  "17-1-0": { g: null, dialoguePatterns: ["ことです", "ことと、", "こともできます"] },
  "17-2-0": { g: 53, line: 0, highlight: "前に" },
  "17-3-0": { g: null, dialoguePatterns: ["ことができます", "できます", "ぜひ"] },
  // L19
  "18-0-0": { g: 52, line: 0, highlight: "たことがあります" },
  "18-1-0": { g: 51, line: 1, highlights: [{ highlight: "たり", context: "見たり" }, { highlight: "たり", context: "したり" }, { highlight: "します" }] },
  "18-2-0": { g: 54, line: 1, highlight: "後で" },
  "18-3-0": { g: 63, line: 0, highlight: "くなりました" },
  // L20
  "19-0-0": { g: null, line: 6, highlight: "ある", dialoguePatterns: ["ある？", "待つ？", "帰る。"] },
  "19-1-0": { g: null, dialoguePatterns: ["どうだった", "難しくなかった", "簡単じゃなかった", "難しかった", "好きじゃない", "暇？", "暇だ"] },
  "19-2-0": { g: null, line: 5, highlights: [{ highlight: "帰る？" }, { highlight: "置いてもいいですか" }], dialoguePatterns: ["止む？", "止んだよ", "帰る？", "帰るよ", "置いてもいいですか"] },
  "19-3-0": { g: null, line: 1, highlight: "僕", dialoguePatterns: ["僕", "君", "要ります", "要る？"] },
  // L21
  "20-0-0": { g: null, dialoguePatterns: ["と思います", "について"] },
  "20-1-0": { g: null, dialoguePatterns: ["と言いました", "と言っていました", "と言います", "と言って"] },
  "20-2-0": { g: 80, line: 1, highlight: "という" },
  "20-3-0": { g: 62, line: 1, highlight: "でしょう" },
  // L22
  "21-0-0": { g: null, line: 1, highlight: "駅で買ったリボン", dialoguePatterns: ["柚葉が作ったクッキー", "駅で買ったリボン", "昨日描いた看板"] },
  "21-1-0": { g: null, line: 1, highlight: "白いシャツを着ている人", dialoguePatterns: ["白いシャツを着ている人", "眼鏡をかけている人", "帽子をかぶっている人", "赤い靴をはいている人"] },
  "21-2-0": { g: null, line: 2, highlight: "心羽が笑っている写真", dialoguePatterns: ["心羽が笑っている写真", "一緒にいる時間"] },
  "21-3-0": { g: null, dialoguePatterns: ["東京に送る荷物", "家賃が安い部屋", "明日はく靴"] },
  // L23
  "22-0-0": { g: null, dialoguePatterns: ["とき"] },
  "22-1-0": { g: null, dialoguePatterns: ["押すと、", "回すと、", "引くと？"] },
  "22-2-0": { g: null, dialoguePatterns: ["渡ると、", "右に"] },
  "22-3-0": { g: null, dialoguePatterns: ["とき"] },
  // L24
  "23-0-0": { g: null, line: 3, highlight: "くれた", dialoguePatterns: ["くれます", "くれました", "くれた", "くれて"] },
  "23-1-0": { g: null, line: 6, highlight: "紹介してあげた", dialoguePatterns: ["あげます", "あげました", "てあげた", "あげて"] },
  "23-2-0": { g: null, line: 2, highlight: "教えてもらいました", dialoguePatterns: ["てもらいました", "てもらった", "もらいます", "もらいました"] },
  "23-3-0": { g: null, dialoguePatterns: [] }, // summary dialogue without explicit てくれる
  "23-3-1": { g: null, dialoguePatterns: [] }, // 3-perspective summary table
};

export function getN5LessonGrammarMapping(
  lessonIdx: number,
  sectionIdx: number,
  ruleIdx: number,
): N5LessonGrammarMapping | null {
  return N5_LESSON_GRAMMAR_MAP[`${lessonIdx}-${sectionIdx}-${ruleIdx}`] ?? null;
}

export function extractN5DialogueHighlights(
  lessonIdx: number,
  sectionIdx: number,
  lineIdx: number,
  plainLine: string,
): TextSpan[] {
  if (!plainLine) return [];
  const raw: TextSpan[] = [];
  for (let ruleIdx = 0; ruleIdx < 4; ruleIdx++) {
    const m = N5_LESSON_GRAMMAR_MAP[`${lessonIdx}-${sectionIdx}-${ruleIdx}`];
    if (!m) break;
    if (m.g != null) {
      if (m.line === lineIdx && (m.highlights?.length || m.highlight)) {
        raw.push(...resolveMappingSpans(plainLine, m));
      } else {
        raw.push(...extractGrammarHighlights(m.g, plainLine));
      }
    } else if (m.dialoguePatterns?.length) {
      const sorted = [...m.dialoguePatterns].sort((a, b) => b.length - a.length);
      for (const pat of sorted) {
        if (!pat) continue;
        let from = 0;
        while (from < plainLine.length) {
          const at = plainLine.indexOf(pat, from);
          if (at < 0) break;
          raw.push({ at, len: pat.length });
          from = at + pat.length;
        }
      }
    }
  }
  return dedupeSpans(raw, plainLine.length);
}
