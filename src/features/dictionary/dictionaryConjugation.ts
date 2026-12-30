// Lightweight pure conjugation table builder for offline Japanese-Chinese dictionary entries.
// Reuses src/domain/conjugationDojo.ts for single-source-of-truth verb/adjective inflection rules.
import {
  conjugateAdjAll,
  conjugateVerbAll,
  type AdjFormKey,
  type VerbFormKey,
} from "../../domain/conjugationDojo.ts";

export interface DictionaryConjugationRow {
  readonly key: string;
  readonly label: string;
  readonly form: string;
}

export interface DictionaryConjugationTable {
  readonly kindLabel: string;
  readonly rows: readonly DictionaryConjugationRow[];
}

export interface DictionaryEntryLike {
  readonly word?: string;
  readonly kana?: string;
  readonly senses?: ReadonlyArray<readonly [string?, string?]>;
}

const GODAN_ENDINGS = new Set(["う", "く", "ぐ", "す", "つ", "ぬ", "ぶ", "む", "る"]);
const KEIGO_GODAN_RE = /(?:いらっしゃる|おっしゃる|くださる|なさる|ござる|下さる|為さる)$/;
const NA_ADJ_FALLBACK_WHITELIST = new Set(["大変", "暇", "一杯"]);
const SURU_BAD_NOUN_RE = /[\s、。！？「」『』（）()〜～…]|(?:する|ずる|ない|ます|ました|です|でした)$/;

const VERB_ROWS_SPEC: ReadonlyArray<readonly [VerbFormKey, string]> = [
  ["masu", "ます形"],
  ["te", "て形"],
  ["nai", "ない形"],
  ["ta", "た形"],
  ["potential", "可能形"],
  ["volitional", "意向形"],
  ["passive", "被动形"],
  ["causative", "使役形"],
  ["conditional", "条件ば形"],
  ["imperative", "命令形"],
];

const ADJ_ROWS_SPEC: ReadonlyArray<readonly [AdjFormKey, string]> = [
  ["negative", "否定"],
  ["past", "过去"],
  ["pastNegative", "过去否定"],
  ["te", "て形"],
  ["adverb", "副词修饰"],
];

type DetectedKind =
  | { kind: "v1"; label: string }
  | { kind: "v2"; label: string }
  | { kind: "v3"; label: string; appendSuru?: boolean }
  | { kind: "adj-i"; label: string }
  | { kind: "adj-na"; label: string };

function detectEntryKind(
  word: string,
  kana: string,
  primaryPos: string,
  top2Pos: string,
  allPos: string,
): DetectedKind | null {
  if (!word || !allPos) return null;
  const last = word.slice(-1);

  // 1. Explicit verb classes (check primary sense first, then fall back to all senses).
  const checkVerbPos = (pos: string): DetectedKind | null => {
    if (pos.includes("カ变动词")) {
      if (word.endsWith("来る") || word.endsWith("くる")) {
        return { kind: "v3", label: "カ变动词（Ⅲ类）" };
      }
      return null;
    }
    if (pos.includes("サ变动词")) {
      if (word === "愛する" || word === "あいする") {
        return { kind: "v1", label: "サ行五段动词" };
      }
      if (word.endsWith("する") || word.endsWith("ずる")) {
        return { kind: "v3", label: "サ变动词（Ⅲ类）" };
      }
      if (!SURU_BAD_NOUN_RE.test(word)) {
        return { kind: "v3", label: "サ变动词（名词＋する）", appendSuru: true };
      }
      return null;
    }
    if (pos.includes("一段动词")) {
      // JMdict occasionally tags literary 〜ずる verbs (e.g. 信ずる / 論ずる) under ichidan.
      if (word.endsWith("ずる") && kana.endsWith("ずる") && word.length >= 3) {
        return { kind: "v3", label: "サ变动词（〜ずる）" };
      }
      if (last === "る" && word.length >= 2) {
        return { kind: "v2", label: "一段动词（Ⅱ类）" };
      }
      return null;
    }
    if (pos.includes("五段动词")) {
      if (GODAN_ENDINGS.has(last) && word.length >= 2) {
        return { kind: "v1", label: "五段动词（Ⅰ类）" };
      }
      return null;
    }
    return null;
  };

  const explicitVerb = checkVerbPos(primaryPos) || checkVerbPos(allPos);
  if (explicitVerb) return explicitVerb;

  // 2. い-adjectives
  if (primaryPos.includes("い形容词") || allPos.includes("い形容词")) {
    if (last === "い" && word.length >= 2) {
      return { kind: "adj-i", label: "い形容词" };
    }
  }

  // 3. Disambiguate な-adjective vs サ変 noun (名词 · 他动词/自动词) by primary sense order.
  const naIdx = primaryPos.indexOf("な形容词");
  const suruVerbIdx = Math.min(
    primaryPos.includes("他动词") ? primaryPos.indexOf("他动词") : Infinity,
    primaryPos.includes("自动词") ? primaryPos.indexOf("自动词") : Infinity,
  );
  const hasSuruNoun =
    primaryPos.includes("名词") &&
    (primaryPos.includes("他动词") || primaryPos.includes("自动词"));

  if (naIdx >= 0 && (suruVerbIdx === Infinity || naIdx < suruVerbIdx)) {
    return { kind: "adj-na", label: "な形容词" };
  }
  if (hasSuruNoun && !SURU_BAD_NOUN_RE.test(word)) {
    return { kind: "v3", label: "サ变动词（名词＋する）", appendSuru: true };
  }
  if (
    NA_ADJ_FALLBACK_WHITELIST.has(word) ||
    (top2Pos.includes("な形容词") && !primaryPos.startsWith("副词"))
  ) {
    return { kind: "adj-na", label: "な形容词" };
  }

  return null;
}

/**
 * Build a read-only conjugation quick-reference table for a dictionary entry.
 * Returns null for non-verbs / non-adjectives (zero overhead on nouns, particles, etc.).
 */
export function buildDictionaryConjugations(
  entry: DictionaryEntryLike | null | undefined,
): DictionaryConjugationTable | null {
  if (!entry || !Array.isArray(entry.senses) || !entry.senses.length) return null;
  const word = String(entry.word || "").trim();
  const kana = String(entry.kana || word).trim();
  if (!word) return null;

  const primaryPos = String(entry.senses[0]?.[1] || "");
  const top2Pos = entry.senses
    .slice(0, 2)
    .map((s) => String(s?.[1] || ""))
    .join(" ");
  const allPos = entry.senses.map((s) => String(s?.[1] || "")).join(" ");
  const detected = detectEntryKind(word, kana, primaryPos, top2Pos, allPos);
  if (!detected) return null;

  if (detected.kind === "adj-i" || detected.kind === "adj-na") {
    const map = conjugateAdjAll(word, kana, detected.kind);
    return {
      kindLabel: detected.label,
      rows: ADJ_ROWS_SPEC.map(([key, label]) => ({
        key,
        label,
        form: map[key].answer,
      })),
    };
  }

  const appendSuru = detected.kind === "v3" && Boolean(detected.appendSuru);
  const targetWord = appendSuru ? word + "する" : word;
  const targetKana = appendSuru ? kana + "する" : kana;
  const map = conjugateVerbAll(targetWord, targetKana, detected.kind);

  // Preserve honorific godan exceptions for standalone & compound forms (e.g. 居らっしゃる / でござる / ご覧なさる).
  const isKeigoGodan =
    detected.kind === "v1" &&
    targetWord.endsWith("る") &&
    (KEIGO_GODAN_RE.test(targetWord) || KEIGO_GODAN_RE.test(targetKana));
  const keigoStem = isKeigoGodan ? targetWord.slice(0, -1) : "";

  return {
    kindLabel: detected.label,
    rows: VERB_ROWS_SPEC.map(([key, label]) => {
      let form = map[key].answer;
      if (isKeigoGodan && key === "masu") form = keigoStem + "います";
      else if (isKeigoGodan && key === "imperative") form = keigoStem + "い";
      return { key, label, form };
    }),
  };
}
