// Pure Domain Engine for Wave 4 M3: Verb & Adjective Conjugation Dojo (N5–N2).
// Zero DOM / Vue / Store dependencies — consumes only wordGuide.ts, study.ts, and romaji.ts.
import {
  classifyWord,
  getWordGuideData,
  verbDictForm,
  type AdjSubKind,
  type VerbSubKind,
} from "./wordGuide.ts";
import { clean } from "./study.ts";
import { convertRomaji } from "./romaji.ts";

export type DojoStage = 0 | 1 | 2 | 3;
export type DojoCategory = "verb" | "adj" | "all";
export type VerbFormKey =
  | "masu" | "te" | "nai" | "ta" | "potential"
  | "volitional" | "passive" | "causative" | "conditional" | "imperative";
export type AdjFormKey = "negative" | "past" | "pastNegative" | "te" | "adverb";
export type DojoFormKey = VerbFormKey | AdjFormKey;

export interface DojoFormSpec<K extends string = string> {
  key: K;
  label: string;
  shortLabel: string;
  minStage: DojoStage;
}

export const VERB_FORM_SPECS: readonly DojoFormSpec<VerbFormKey>[] = [
  { key: "masu", label: "ます形", shortLabel: "ます", minStage: 0 },
  { key: "te", label: "て形", shortLabel: "て", minStage: 0 },
  { key: "nai", label: "ない形", shortLabel: "ない", minStage: 0 },
  { key: "ta", label: "た形", shortLabel: "た", minStage: 0 },
  { key: "potential", label: "可能形", shortLabel: "可能", minStage: 1 },
  { key: "volitional", label: "意向形", shortLabel: "意向", minStage: 1 },
  { key: "passive", label: "被动形", shortLabel: "被动", minStage: 1 },
  { key: "causative", label: "使役形", shortLabel: "使役", minStage: 1 },
  { key: "conditional", label: "ば形（假定）", shortLabel: "ば形", minStage: 1 },
  { key: "imperative", label: "命令形", shortLabel: "命令", minStage: 1 },
];

export const ADJ_FORM_SPECS: readonly DojoFormSpec<AdjFormKey>[] = [
  { key: "negative", label: "否定形", shortLabel: "否定", minStage: 0 },
  { key: "past", label: "过去形", shortLabel: "过去", minStage: 0 },
  { key: "pastNegative", label: "过去否定形", shortLabel: "过否", minStage: 0 },
  { key: "te", label: "て形（中顿）", shortLabel: "て形", minStage: 0 },
  { key: "adverb", label: "副词形", shortLabel: "副词", minStage: 0 },
];

export const ALL_VERB_FORMS: readonly VerbFormKey[] = VERB_FORM_SPECS.map((s) => s.key);
export const ALL_ADJ_FORMS: readonly AdjFormKey[] = ADJ_FORM_SPECS.map((s) => s.key);
export const ALL_DOJO_FORMS: readonly DojoFormKey[] = [
  ...new Set<DojoFormKey>([...ALL_VERB_FORMS, ...ALL_ADJ_FORMS]),
];

export interface DojoFormStat {
  ok: number;
  total: number;
}
export type DojoFormStats = Record<string, DojoFormStat>;
export interface DojoFormMastery {
  key: DojoFormKey;
  ok: number;
  total: number;
  rate: number | null;
  isWeak: boolean;
}
export const DOJO_STATS_STORAGE_KEY = "hiyori-dojo-stats";

const VERB_FORM_LABEL = Object.fromEntries(
  VERB_FORM_SPECS.map((s) => [s.key, s.label]),
) as Record<VerbFormKey, string>;
const ADJ_FORM_LABEL = Object.fromEntries(
  ADJ_FORM_SPECS.map((s) => [s.key, s.label]),
) as Record<AdjFormKey, string>;

export interface ConjugatedEntry {
  answer: string;
  kana: string;
  also: string[];
  ruleHint: string;
}

export type VerbConjugationMap = Record<VerbFormKey, ConjugatedEntry>;
export type AdjConjugationMap = Record<AdjFormKey, ConjugatedEntry>;

export interface DojoWordSeed {
  id?: number;
  jp: string;
  kana: string;
  meaning: string;
  pos: "verb" | "adj";
  sub: VerbSubKind | AdjSubKind;
  tricky?: string;
}

export interface DojoQuestion {
  id: string;
  wordId?: number;
  clip?: string;
  stage: DojoStage;
  category: "verb" | "adj";
  sub: VerbSubKind | AdjSubKind;
  tricky?: string;
  dict: string;
  reading: string;
  meaning: string;
  form: DojoFormKey;
  formLabel: string;
  answer: string;
  kana: string;
  also: readonly string[];
  ruleHint: string;
}

export type DojoErrorKind =
  | "empty"
  | "tricky-godan-as-ichidan"
  | "tricky-na-as-i"
  | "irregular-iku"
  | "irregular-kuru"
  | "irregular-suru"
  | "irregular-aru"
  | "irregular-ii"
  | "irregular-kureru"
  | "u-onbin"
  | "keigo-godan"
  | "mismatch";

export interface DojoCheckResult {
  ok: boolean;
  normalizedInput: string;
  expected: string;
  expectedKana: string;
  accepted: readonly string[];
  explanation: string;
  errorKind?: DojoErrorKind;
}

export interface DojoSessionOptions {
  stage?: DojoStage | number;
  category?: DojoCategory;
  forms?: readonly DojoFormKey[];
  count?: number;
  trapOnly?: boolean;
  /** Optional stage-local `[jp, kana, meaning]` rows (aligned with getWordGuideData local IDs). */
  words?: readonly (readonly [string, string, string] | null | undefined)[];
  /** Optional deterministic RNG for unit testing. */
  rng?: () => number;
}

// [a, i, e, o, te, ta, teRuleNote]
const GODAN_ROWS: Record<string, readonly [string, string, string, string, string, string, string]> = {
  う: ["わ", "い", "え", "お", "って", "った", "う/つ/る结尾发生促音变"],
  く: ["か", "き", "け", "こ", "いて", "いた", "く结尾发生い音便"],
  ぐ: ["が", "ぎ", "げ", "ご", "いで", "いだ", "ぐ结尾发生浊化い音便"],
  す: ["さ", "し", "せ", "そ", "して", "した", "す结尾直接变し"],
  つ: ["た", "ち", "て", "と", "って", "った", "う/つ/る结尾发生促音变"],
  ぬ: ["な", "に", "ね", "の", "んで", "んだ", "ぶ/む/ぬ结尾发生拨音变"],
  ぶ: ["ば", "び", "べ", "ぼ", "んで", "んだ", "ぶ/む/ぬ结尾发生拨音变"],
  む: ["ま", "み", "め", "も", "んで", "んだ", "ぶ/む/ぬ结尾发生拨音变"],
  る: ["ら", "り", "れ", "ろ", "って", "った", "う/つ/る结尾发生促音变"],
};

const TRICKY_GODAN_DICT_SET = new Set<string>(
  "帰る 切る 走る 入る 知る 要る 減る 滑る しゃべる 喋る 焦る 限る 蹴る 参る 握る 練る 散る 照る 混じる 裏切る 横切る 遮る 覆る 蘇る 陥る 茂る 湿る 捻る 罵る".split(
    " ",
  ),
);
const TRICKY_NA_ADJ_SET = new Set<string>(
  "きれい 綺麗 嫌い きらい 得意 幸い 曖昧 有名 丁寧".split(" "),
);

const U_ONBIN_RE = /(?:請う|問う|乞う|厭う)$/;
const U_ONBIN_KANA_RE = /^(?:こう|とう|いとう)$/;
const KEIGO_GODAN_RE = /(?:いらっしゃる|おっしゃる|くださる|なさる|ござる|下さる|為さる)$/;
const KEIGO_GODAN_KANA_RE = /(?:いらっしゃる|おっしゃる|くださる|なさる|ござる)$/;
const KURERU_VERB_RE = /(?:^|[てで])(?:くれる|呉れる)$/;
const TRUE_II_ADJ_RE =
  /(?:^|が)(?:いい|良い|よい)$|(?:かっこ|格好|気持ち|きもち|心地|ここち|居心地|いごこち|頭|あたま|仲|なか|都合|つごう|具合|ぐあい|調子|ちょうし)(?:いい|良い|よい)$/;
const TRUE_IKU_VERB_RE = /(?:^行く$|行く$|^いく$|[てで]いく$)/;

function uniqNonEmpty(items: readonly string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of items) {
    const t = raw.trim();
    if (t && !seen.has(t)) {
      seen.add(t);
      out.push(t);
    }
  }
  return out;
}

function verbKanaDictForm(dict: string, kanaRaw: string, sub: VerbSubKind): string {
  const kana = (kanaRaw || dict).trim();
  if (!kana.endsWith("ます")) return kana;
  if (sub === "v3") {
    if (dict.endsWith("来る") && kana.endsWith("きます")) return kana.slice(0, -3) + "くる";
    if (dict.endsWith("する") && kana.endsWith("します")) return kana.slice(0, -3) + "する";
    if (dict.endsWith("ずる") && kana.endsWith("じます")) return kana.slice(0, -3) + "ずる";
  }
  return verbDictForm(kana, sub);
}

function makeEntry(
  answer: string,
  kana: string,
  ruleHint: string,
  extraAlso: readonly string[] = [],
): ConjugatedEntry {
  return {
    answer,
    kana,
    also: uniqNonEmpty([kana, ...extraAlso]).filter((s) => s !== answer),
    ruleHint,
  };
}

export function isTrickyGodanVerb(dict: string, sub: VerbSubKind): boolean {
  return sub === "v1" && TRICKY_GODAN_DICT_SET.has(dict);
}

export function isTrickyNaAdj(dict: string, sub: AdjSubKind): boolean {
  if (sub !== "adj-na") return false;
  const stem = dict.endsWith("な") ? dict.slice(0, -1) : dict;
  return TRICKY_NA_ADJ_SET.has(stem) || stem.endsWith("い");
}

/** Conjugate any Japanese verb (v1 Godan / v2 Ichidan / v3 Irregular) into all 10 forms. */
export function conjugateVerbAll(
  jp: string,
  kanaRaw: string,
  sub: VerbSubKind,
): VerbConjugationMap {
  const dict = verbDictForm(jp.trim(), sub);
  const dictKana = verbKanaDictForm(dict, kanaRaw, sub);

  // 1. Irregular 来る / 〜来る (v3)
  if (
    sub === "v3" &&
    (dict === "来る" ||
      dict.endsWith("来る") ||
      dict === "くる" ||
      dictKana === "くる" ||
      (dict.endsWith("くる") && kanaRaw.endsWith("きます")))
  ) {
    const stem = dict.slice(0, -2);
    const kStem = dictKana.slice(0, -2);
    const useKanji = dict.endsWith("来る");
    const mk = (kSuf: string, hSuf: string, hint: string) =>
      makeEntry(useKanji ? stem + kSuf : kStem + hSuf, kStem + hSuf, hint);
    return {
      masu: mk("来ます", "きます", "三类カ变动词「来る」ます形读作 きます。"),
      te: mk("来て", "きて", "三类カ变动词「来る」て形读作 きて。"),
      nai: mk("来ない", "こない", "三类カ变动词「来る」ない形词干变 こ → 来ない（こない）。"),
      ta: mk("来た", "きた", "三类カ变动词「来る」た形读作 きた。"),
      potential: mk("来られる", "こられる", "三类カ变动词「来る」可能形词干变 こ → 来られる（こられる）。"),
      volitional: mk("来よう", "こよう", "三类カ变动词「来る」意向形词干变 こ → 来よう（こよう）。"),
      passive: mk("来られる", "こられる", "三类カ变动词「来る」被动形词干变 こ → 来られる（こられる）。"),
      causative: mk("来させる", "こさせる", "三类カ变动词「来る」使役形词干变 こ → 来させる（こさせる）。"),
      conditional: mk("来れば", "くれば", "三类カ变动词「来る」ば形词干保持 く → 来れば（くれば）。"),
      imperative: mk("来い", "こい", "三类カ变动词「来る」命令形为不规则 来い（こい）。"),
    };
  }

  // 2. Special Godan: 愛する (sa-row Godan — check before generic する so both v1/v3 callers get 愛さない)
  if (dict === "愛する" || dict === "あいする") {
    const kStem = "あい";
    const stem = dict === "愛する" ? "愛" : "あい";
    return {
      masu: makeEntry(stem + "します", kStem + "します", "「愛する」按一类サ行五段变形 → 愛します。"),
      te: makeEntry(stem + "して", kStem + "して", "「愛する」て形 → 愛して。"),
      nai: makeEntry(stem + "さない", kStem + "さない", "「愛する」按サ行五段变形 → 愛さない。"),
      ta: makeEntry(stem + "した", kStem + "した", "「愛する」た形 → 愛した。"),
      potential: makeEntry(stem + "せる", kStem + "せる", "「愛する」可能形 → 愛せる。"),
      volitional: makeEntry(stem + "そう", kStem + "そう", "「愛する」意向形 → 愛そう。"),
      passive: makeEntry(stem + "される", kStem + "される", "「愛する」被动形 → 愛される。"),
      causative: makeEntry(stem + "させる", kStem + "させる", "「愛する」使役形 → 愛させる。"),
      conditional: makeEntry(stem + "せば", kStem + "せば", "「愛する」ば形 → 愛せば。"),
      imperative: makeEntry(stem + "せ", kStem + "せ", "「愛する」命令形 → 愛せ。"),
    };
  }

  // 3. Irregular する / 〜する (v3)
  if (sub === "v3" && dict.endsWith("する")) {
    const stem = dict.slice(0, -2);
    const kStem = dictKana.endsWith("する") ? dictKana.slice(0, -2) : dictKana;
    const isOneKanjiSuru =
      stem.length === 1 && /^[\u4e00-\u9fff]$/.test(stem) && kStem.length > 0;
    return {
      masu: makeEntry(stem + "します", kStem + "します", "三类サ变动词「する」ます形 → します。"),
      te: makeEntry(stem + "して", kStem + "して", "三类サ变动词「する」て形 → して。"),
      nai: makeEntry(stem + "しない", kStem + "しない", "三类サ变动词「する」ない形 → しない。"),
      ta: makeEntry(stem + "した", kStem + "した", "三类サ变动词「する」た形 → した。"),
      potential: isOneKanjiSuru
        ? makeEntry(
            stem + "し得る",
            kStem + "しうる",
            `一字汉字サ变动词「${dict}」可能形写作「${stem}し得る」（不可作${stem}できる）。`,
            [stem + "しうる", stem + "しえる", kStem + "しえる"],
          )
        : makeEntry(stem + "できる", kStem + "できる", "三类サ变动词「する」可能形直接变为「できる」。", [stem + "出来る"]),
      volitional: makeEntry(stem + "しよう", kStem + "しよう", "三类サ变动词「する」意向形 → しよう。"),
      passive: makeEntry(stem + "される", kStem + "される", "三类サ变动词「する」被动形 → される。"),
      causative: makeEntry(stem + "させる", kStem + "させる", "三类サ变动词「する」使役形 → させる。"),
      conditional: makeEntry(stem + "すれば", kStem + "すれば", "三类サ变动词「する」ば形 → すれば。"),
      imperative: isOneKanjiSuru
        ? makeEntry(stem + "せよ", kStem + "せよ", `一字汉字サ变动词「${dict}」命令形为「${stem}せよ」（不可作${stem}しろ）。`)
        : makeEntry(stem + "しろ", kStem + "しろ", "三类サ变动词「する」命令形为「しろ」（书面亦可作「せよ」）。", [stem + "せよ", kStem + "せよ"]),
    };
  }

  // 3. Irregular 〜ずる (v3)
  if (sub === "v3" && dict.endsWith("ずる")) {
    const stem = dict.slice(0, -2);
    const kStem = dictKana.slice(0, -2);
    return {
      masu: makeEntry(stem + "じます", kStem + "じます", "三类「〜ずる」动词ます形 → じます。"),
      te: makeEntry(stem + "じて", kStem + "じて", "三类「〜ずる」动词て形 → じて。"),
      nai: makeEntry(stem + "じない", kStem + "じない", "三类「〜ずる」动词ない形 → じない。"),
      ta: makeEntry(stem + "じた", kStem + "じた", "三类「〜ずる」动词た形 → じた。"),
      potential: makeEntry(stem + "じられる", kStem + "じられる", "三类「〜ずる」动词可能形 → じられる。"),
      volitional: makeEntry(stem + "じよう", kStem + "じよう", "三类「〜ずる」动词意向形 → じよう。"),
      passive: makeEntry(stem + "じられる", kStem + "じられる", "三类「〜ずる」动词被动形 → じられる。"),
      causative: makeEntry(stem + "じさせる", kStem + "じさせる", "三类「〜ずる」动词使役形 → じさせる。"),
      conditional: makeEntry(stem + "ずれば", kStem + "ずれば", "三类「〜ずる」动词ば形 → ずれば。"),
      imperative: makeEntry(stem + "じろ", kStem + "じろ", "三类「〜ずる」动词命令形 → じろ（书面 ぜよ）。", [stem + "ぜよ", kStem + "ぜよ"]),
    };
  }

  // 4. Ichidan (二类一段动词 / v2)
  if (sub === "v2") {
    const stem = dict.slice(0, -1);
    const kStem = dictKana.slice(0, -1);
    const isKureru = KURERU_VERB_RE.test(dict) || KURERU_VERB_RE.test(dictKana);
    return {
      masu: makeEntry(stem + "ます", kStem + "ます", "二类一段动词直接去掉词尾る，加ます。"),
      te: makeEntry(stem + "て", kStem + "て", "二类一段动词直接去掉词尾る，加て。"),
      nai: makeEntry(stem + "ない", kStem + "ない", "二类一段动词直接去掉词尾る，加ない。"),
      ta: makeEntry(stem + "た", kStem + "た", "二类一段动词直接去掉词尾る，加た。"),
      potential: makeEntry(stem + "られる", kStem + "られる", "二类一段动词去掉る，加られる（规范形不可省略ら）。"),
      volitional: makeEntry(stem + "よう", kStem + "よう", "二类一段动词去掉る，加よう。"),
      passive: makeEntry(stem + "られる", kStem + "られる", "二类一段动词去掉る，加られる。"),
      causative: makeEntry(stem + "させる", kStem + "させる", "二类一段动词去掉る，加させる。"),
      conditional: makeEntry(stem + "れば", kStem + "れば", "二类一段动词去掉る，加れば。"),
      imperative: isKureru
        ? makeEntry(stem, kStem, `二类特例「${dict}」的命令形为「${stem}」（不可作${stem}ろ）。`)
        : makeEntry(stem + "ろ", kStem + "ろ", "二类一段动词去掉る，加ろ（书面亦可用よ）。", [stem + "よ", kStem + "よ"]),
    };
  }

  // 6. Godan (一类五段动词 / v1) + all Godan irregular exceptions
  const last = dict.slice(-1);
  const stem = dict.slice(0, -1);
  const kStem = dictKana.slice(0, -1);
  const [aChar, iChar, eChar, oChar, teSuf, taSuf, teNote] =
    GODAN_ROWS[last] || [last, last, last, last, "て", "た", "一类五段变形"];

  const isAru = dict === "ある" || dict === "有る" || dict === "在る" || dictKana === "ある";
  const isIku = TRUE_IKU_VERB_RE.test(dict) || TRUE_IKU_VERB_RE.test(dictKana);
  const isUOnbin = U_ONBIN_RE.test(dict) || U_ONBIN_KANA_RE.test(dictKana);
  const isKeigo = KEIGO_GODAN_RE.test(dict) || KEIGO_GODAN_KANA_RE.test(dictKana);
  const pre = isTrickyGodanVerb(dict, "v1") ? `「${dict}」虽以る结尾但属于特殊一类五段动词，` : "";

  return {
    masu: isKeigo
      ? makeEntry(stem + "います", kStem + "います", `敬语五段特例「${dict}」ます形词尾る变为い → ${stem}います。`)
      : makeEntry(stem + iChar + "ます", kStem + iChar + "ます", `${pre}一类动词词尾${last}变い段${iChar}，加ます。`),
    te: isIku
      ? makeEntry(stem + "って", kStem + "って", `一类特例「${dict}」て形不发生い音便，而是发生促音变 → ${stem}って。`)
      : isUOnbin
        ? makeEntry(stem + "うて", kStem + "うて", `特殊ウ音便五段动词「${dict}」て形发生ウ音便 → ${stem}うて（不作${stem}って）。`)
        : makeEntry(stem + teSuf, kStem + teSuf, `${pre}一类动词${teNote} → ${stem}${teSuf}。`),
    nai: isAru
      ? makeEntry("ない", "ない", "「ある」的否定形为特例「ない」（不可作あらない）。")
      : makeEntry(stem + aChar + "ない", kStem + aChar + "ない", `${pre}一类动词词尾${last}变あ段${aChar}（う变わ），加ない。`),
    ta: isIku
      ? makeEntry(stem + "った", kStem + "った", `一类特例「${dict}」た形不发生い音便，而是发生促音变 → ${stem}った。`)
      : isUOnbin
        ? makeEntry(stem + "うた", kStem + "うた", `特殊ウ音便五段动词「${dict}」た形发生ウ音便 → ${stem}うた（不作${stem}った）。`)
        : makeEntry(stem + taSuf, kStem + taSuf, `${pre}一类动词${teNote} → ${stem}${taSuf}。`),
    potential: isAru
      ? makeEntry("ありえる", "ありえる", "「ある」的可能表达为「ありえる」（あり得る）。", ["あり得る", "ありうる", "あれる"])
      : makeEntry(stem + eChar + "る", kStem + eChar + "る", `${pre}一类动词词尾${last}变え段${eChar}，加る。`),
    volitional: makeEntry(stem + oChar + "う", kStem + oChar + "う", `${pre}一类动词词尾${last}变お段${oChar}，加う。`),
    passive: makeEntry(stem + aChar + "れる", kStem + aChar + "れる", `${pre}一类动词词尾${last}变あ段${aChar}（う变わ），加れる。`),
    causative: makeEntry(stem + aChar + "せる", kStem + aChar + "せる", `${pre}一类动词词尾${last}变あ段${aChar}（う变わ），加せる。`),
    conditional: makeEntry(stem + eChar + "ば", kStem + eChar + "ば", `${pre}一类动词词尾${last}变え段${eChar}，加ば。`),
    imperative: isKeigo
      ? makeEntry(stem + "い", kStem + "い", `敬语五段特例「${dict}」命令形词尾る变为い → ${stem}い。`, dict === "くださる" ? ["下さい"] : [])
      : makeEntry(stem + eChar, kStem + eChar, `${pre}一类动词词尾${last}直接变为え段${eChar}。`),
  };
}

export function conjugateVerbForm(
  jp: string,
  kana: string,
  sub: VerbSubKind,
  form: VerbFormKey,
): ConjugatedEntry {
  return conjugateVerbAll(jp, kana, sub)[form];
}

/** Conjugate any い-adjective or な-adjective into all 5 forms. */
export function conjugateAdjAll(
  jp: string,
  kanaRaw: string,
  sub: AdjSubKind,
): AdjConjugationMap {
  const dict = jp.trim();
  const dictKana = (kanaRaw || dict).trim();

  if (sub === "adj-na") {
    const stem = dict.endsWith("な") ? dict.slice(0, -1) : dict;
    const kStem = dictKana.endsWith("な") ? dictKana.slice(0, -1) : dictKana;
    const pre = isTrickyNaAdj(stem, "adj-na")
      ? `「${stem}」虽以い结尾但属于な形容词（假い形），`
      : "な形容词";
    return {
      negative: makeEntry(stem + "じゃない", kStem + "じゃない", `${pre}否定形直接在词干后加じゃない（或ではない）。`, [
        stem + "ではない", kStem + "ではない",
        stem + "じゃありません", kStem + "じゃありません",
        stem + "ではありません", kStem + "ではありません",
      ]),
      past: makeEntry(stem + "だった", kStem + "だった", `${pre}过去形直接在词干后加だった（礼貌体でした）。`, [
        stem + "でした", kStem + "でした",
      ]),
      pastNegative: makeEntry(stem + "じゃなかった", kStem + "じゃなかった", `${pre}过去否定形在词干后加じゃなかった（或ではなかった）。`, [
        stem + "ではなかった", kStem + "ではなかった",
        stem + "じゃありませんでした", kStem + "じゃありませんでした",
        stem + "ではありませんでした", kStem + "ではありませんでした",
      ]),
      te: makeEntry(stem + "で", kStem + "で", `${pre}て形（中顿）直接在词干后加で。`),
      adverb: makeEntry(stem + "に", kStem + "に", `${pre}副词形直接在词干后加に。`),
    };
  }

  // Irregular い-adjective: いい / 良い / よい & true 〜いい compounds (NOT かわいい!)
  if (TRUE_II_ADJ_RE.test(dict) || TRUE_II_ADJ_RE.test(dictKana)) {
    const isKanjiYoi = dict.endsWith("良い");
    const stem = dict.slice(0, -2);
    const kStem = dictKana.slice(0, -2);
    const base = isKanjiYoi ? stem + "良" : stem + "よ";
    const kBase = kStem + "よ";
    const altBase = isKanjiYoi ? stem + "よ" : stem + "良";
    return {
      negative: makeEntry(base + "くない", kBase + "くない", `特例い形容词「${dict}」所有变形均以「よ」为词干 → ${base}くない。`, [altBase + "くない"]),
      past: makeEntry(base + "かった", kBase + "かった", `特例い形容词「${dict}」所有变形均以「よ」为词干 → ${base}かった。`, [altBase + "かった"]),
      pastNegative: makeEntry(base + "くなかった", kBase + "くなかった", `特例い形容词「${dict}」所有变形均以「よ」为词干 → ${base}くなかった。`, [altBase + "くなかった"]),
      te: makeEntry(base + "くて", kBase + "くて", `特例い形容词「${dict}」所有变形均以「よ」为词干 → ${base}くて。`, [altBase + "くて"]),
      adverb: makeEntry(base + "く", kBase + "く", `特例い形容词「${dict}」副词形以「よ」为词干 → ${base}く。`, [altBase + "く"]),
    };
  }

  const stem = dict.slice(0, -1);
  const kStem = dictKana.slice(0, -1);
  return {
    negative: makeEntry(stem + "くない", kStem + "くない", "い形容词去掉词尾い，加くない。"),
    past: makeEntry(stem + "かった", kStem + "かった", "い形容词去掉词尾い，加かった。"),
    pastNegative: makeEntry(stem + "くなかった", kStem + "くなかった", "い形容词去掉词尾い，加くなかった。"),
    te: makeEntry(stem + "くて", kStem + "くて", "い形容词去掉词尾い，加くて。"),
    adverb: makeEntry(stem + "く", kStem + "く", "い形容词去掉词尾い，加く。"),
  };
}

export function conjugateAdjForm(
  jp: string,
  kana: string,
  sub: AdjSubKind,
  form: AdjFormKey,
): ConjugatedEntry {
  return conjugateAdjAll(jp, kana, sub)[form];
}

// Compact built-in pure-domain seed deck per stage (used when caller omits `words`).
type SeedTuple = readonly [string, string, string, "verb" | "adj", VerbSubKind | AdjSubKind, string?];
const BUILTIN_STAGE_SEEDS: Record<DojoStage, readonly SeedTuple[]> = {
  0: [
    ["行く", "いく", "去", "verb", "v1", "促音特例"],
    ["来る", "くる", "来", "verb", "v3", "カ变"],
    ["する", "する", "做", "verb", "v3", "サ变"],
    ["ある", "ある", "有、存在", "verb", "v1", "否定特例"],
    ["帰る", "かえる", "回去", "verb", "v1", "特殊一类"],
    ["切る", "きる", "切", "verb", "v1", "特殊一类"],
    ["走る", "はしる", "跑", "verb", "v1", "特殊一类"],
    ["入る", "はいる", "进入", "verb", "v1", "特殊一类"],
    ["知る", "しる", "知道", "verb", "v1", "特殊一类"],
    ["要る", "いる", "需要", "verb", "v1", "特殊一类"],
    ["書く", "かく", "写", "verb", "v1"],
    ["泳ぐ", "およぐ", "游泳", "verb", "v1"],
    ["話す", "はなす", "说", "verb", "v1"],
    ["待つ", "まつ", "等待", "verb", "v1"],
    ["飲む", "のむ", "喝", "verb", "v1"],
    ["遊ぶ", "あそぶ", "玩", "verb", "v1"],
    ["買う", "かう", "买", "verb", "v1"],
    ["食べる", "たべる", "吃", "verb", "v2"],
    ["見る", "みる", "看", "verb", "v2"],
    ["起きる", "おきる", "起床", "verb", "v2"],
    ["いい", "いい", "好", "adj", "adj-i", "よ词干特例"],
    ["新しい", "あたらしい", "新", "adj", "adj-i"],
    ["大きい", "おおきい", "大", "adj", "adj-i"],
    ["暑い", "あつい", "热", "adj", "adj-i"],
    ["きれい", "きれい", "漂亮、干净", "adj", "adj-na", "假い形"],
    ["嫌い", "きらい", "讨厌", "adj", "adj-na", "假い形"],
    ["静か", "しずか", "安静", "adj", "adj-na"],
    ["好き", "すき", "喜欢", "adj", "adj-na"],
  ],
  1: [
    ["いらっしゃる", "いらっしゃる", "去/来/在（敬语）", "verb", "v1", "敬语一类"],
    ["おっしゃる", "おっしゃる", "说（敬语）", "verb", "v1", "敬语一类"],
    ["くださる", "くださる", "给（敬语）", "verb", "v1", "敬语一类"],
    ["なさる", "なさる", "做（敬语）", "verb", "v1", "敬语一类"],
    ["滑る", "すべる", "滑", "verb", "v1", "特殊一类"],
    ["減る", "へる", "减少", "verb", "v1", "特殊一类"],
    ["参る", "まいる", "去/来（自谦）", "verb", "v1", "特殊一类"],
    ["くれる", "くれる", "给（我）", "verb", "v2", "命令特例"],
    ["探す", "さがす", "寻找", "verb", "v1"],
    ["運ぶ", "はこぶ", "搬运", "verb", "v1"],
    ["届ける", "とどける", "送到", "verb", "v2"],
    ["準備する", "じゅんびする", "准备", "verb", "v3"],
    ["かっこいい", "かっこいい", "帅气", "adj", "adj-i", "よ词干特例"],
    ["優しい", "やさしい", "温柔", "adj", "adj-i"],
    ["厳しい", "きびしい", "严格", "adj", "adj-i"],
    ["丁寧", "ていねい", "礼貌、细致", "adj", "adj-na", "假い形"],
    ["有名", "ゆうめい", "有名", "adj", "adj-na"],
    ["複雑", "ふくざつ", "复杂", "adj", "adj-na"],
  ],
  2: [
    ["しゃべる", "しゃべる", "聊天、说", "verb", "v1", "特殊一类"],
    ["焦る", "あせる", "焦急", "verb", "v1", "特殊一类"],
    ["限る", "かぎる", "限定", "verb", "v1", "特殊一类"],
    ["握る", "にぎる", "握住", "verb", "v1", "特殊一类"],
    ["蹴る", "ける", "踢", "verb", "v1", "特殊一类"],
    ["散る", "ちる", "飘落", "verb", "v1", "特殊一类"],
    ["問う", "とう", "询问、追究", "verb", "v1", "ウ音便"],
    ["気づく", "きづく", "注意到", "verb", "v1"],
    ["認める", "みとめる", "承认", "verb", "v2"],
    ["参加する", "さんかする", "参加", "verb", "v3"],
    ["得意", "とくい", "擅长", "adj", "adj-na", "假い形"],
    ["幸い", "さいわい", "幸运", "adj", "adj-na", "假い形"],
    ["懐かしい", "なつかしい", "令人怀念", "adj", "adj-i"],
    ["悔しい", "くやしい", "懊悔、不甘心", "adj", "adj-i"],
  ],
  3: [
    ["請う", "こう", "请求", "verb", "v1", "ウ音便"],
    ["問う", "とう", "追究、质问", "verb", "v1", "ウ音便"],
    ["乞う", "こう", "乞求", "verb", "v1", "ウ音便"],
    ["厭う", "いとう", "厌烦、顾惜", "verb", "v1", "ウ音便"],
    ["裏切る", "うらぎる", "背叛", "verb", "v1", "特殊一类"],
    ["遮る", "さえぎる", "遮挡、打断", "verb", "v1", "特殊一类"],
    ["覆る", "くつがえる", "颠覆、推翻", "verb", "v1", "特殊一类"],
    ["練る", "ねる", "推敲、打磨", "verb", "v1", "特殊一类"],
    ["補う", "おぎなう", "弥补", "verb", "v1"],
    ["掲げる", "かかげる", "举起、提出", "verb", "v2"],
    ["検討する", "けんとうする", "讨论研究", "verb", "v3"],
    ["曖昧", "あいまい", "模糊、暧昧", "adj", "adj-na", "假い形"],
    ["鋭い", "するどい", "敏锐、锋利", "adj", "adj-i"],
    ["乏しい", "とぼしい", "匮乏", "adj", "adj-i"],
  ],
};

function clampStage(stage: number | undefined): DojoStage {
  return stage === 1 || stage === 2 || stage === 3 ? stage : 0;
}

function shuffleWith<T>(arr: readonly T[], rng: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function collectStageSeeds(
  stage: DojoStage,
  words?: readonly (readonly [string, string, string] | null | undefined)[],
): DojoWordSeed[] {
  const guide = getWordGuideData(stage);
  const seeds: DojoWordSeed[] = [];
  const seen = new Set<string>();
  const pushSeed = (seed: DojoWordSeed) => {
    const key = `${seed.pos}:${seed.jp}`;
    if (!seen.has(key)) {
      seen.add(key);
      seeds.push(seed);
    }
  };

  if (words && words.length > 0) {
    const trickyVerbSet = new Set(guide.verbTrickyList);
    const trickyAdjSet = new Set(guide.adjTrickyNaList);
    for (let id = 0; id < words.length; id++) {
      const row = words[id];
      if (!row || !row[0]) continue;
      const cls = classifyWord(stage, id, row);
      if (cls.pos === "verb" && (cls.sub === "v1" || cls.sub === "v2" || cls.sub === "v3")) {
        const sub: VerbSubKind = cls.sub;
        const dict = verbDictForm(row[0], sub);
        const dictKana = verbKanaDictForm(dict, row[1], sub);
        const isIrreg =
          dict === "来る" || dict.endsWith("来る") || dict === "行く" || dict.endsWith("行く") ||
          dict === "ある" || dict === "する" || KURERU_VERB_RE.test(dict) ||
          KEIGO_GODAN_RE.test(dict) || KEIGO_GODAN_KANA_RE.test(dictKana);
        const tricky =
          cls.tricky ||
          (U_ONBIN_RE.test(dict)
            ? "ウ音便"
            : trickyVerbSet.has(id) || isTrickyGodanVerb(dict, sub)
              ? "特殊一类"
              : isIrreg
                ? "不规则特例"
                : undefined);
        pushSeed({ id, jp: dict, kana: dictKana, meaning: row[2] || "", pos: "verb", sub, tricky });
      } else if (cls.pos === "adj" && (cls.sub === "adj-i" || cls.sub === "adj-na")) {
        const sub: AdjSubKind = cls.sub;
        const jp = row[0].trim();
        const kana = (row[1] || jp).trim();
        const tricky =
          cls.tricky ||
          (trickyAdjSet.has(id) || isTrickyNaAdj(jp, sub)
            ? "假い形"
            : TRUE_II_ADJ_RE.test(jp) || TRUE_II_ADJ_RE.test(kana)
              ? "よ词干特例"
              : undefined);
        pushSeed({ id, jp, kana, meaning: row[2] || "", pos: "adj", sub, tricky });
      }
    }
  } else {
    for (const [jp, kana, meaning, pos, sub, tricky] of BUILTIN_STAGE_SEEDS[stage]) {
      pushSeed({ jp, kana, meaning, pos, sub, tricky });
    }
  }

  for (const [jp, kana, meaning] of guide.commonSuruNouns) {
    if (jp.endsWith("する")) pushSeed({ jp, kana, meaning, pos: "verb", sub: "v3" });
  }
  return seeds;
}

const NON_ADJ_I_DOJO_PHRASES = new Set<string>([
  "違いない", "いけない", "たまらない", "とんでもない", "すまない",
  "やむをえない", "しょうがない", "申し訳ない", "思いがけない",
]);

function isUnnaturalVerbFormCombo(dict: string, form: VerbFormKey): boolean {
  if (
    (dict === "ある" || dict === "有る" || dict === "在る") &&
    (form === "passive" || form === "causative" || form === "imperative" || form === "volitional")
  ) return true;
  if (dict.endsWith("ござる") && form !== "masu" && form !== "te" && form !== "nai" && form !== "ta") return true;
  if ((KEIGO_GODAN_RE.test(dict) || KEIGO_GODAN_KANA_RE.test(dict)) && (form === "passive" || form === "causative")) return true;
  return false;
}

function isUnnaturalAdjFormCombo(dict: string, form: AdjFormKey): boolean {
  return (
    NON_ADJ_I_DOJO_PHRASES.has(dict) &&
    (form === "negative" || form === "pastNegative")
  );
}

const DEFAULT_DOJO_COUNT = 10;
const MAX_DOJO_COUNT = 50;

/** Strip parenthetical conjugation hints like "(I类 → 触って)" so prompts never leak answers. */
function sanitizeDojoMeaning(raw: string): string {
  const s = String(raw || "").trim();
  const cleaned = s
    .replace(/\s*[（(][^()（）]*(?:→|->|て形|た形|ない形|ます形|I类|II类|III类|一类|二类|三类|五段|一段)[^()（）]*[）)]/g, "")
    .trim();
  return cleaned || s;
}

/** Generate a Conjugation Dojo training session. */
export function generateDojoSession(options: DojoSessionOptions = {}): DojoQuestion[] {
  const stage = clampStage(options.stage);
  const category: DojoCategory = options.category || "all";
  const rawCount = options.count;
  const count =
    typeof rawCount === "number" && Number.isFinite(rawCount)
      ? Math.min(MAX_DOJO_COUNT, Math.max(1, Math.floor(rawCount)))
      : DEFAULT_DOJO_COUNT;
  const trapOnly = Boolean(options.trapOnly);
  const rng = options.rng || Math.random;

  const requested = options.forms?.length ? new Set(options.forms) : null;
  const verbForms: VerbFormKey[] = requested
    ? ALL_VERB_FORMS.filter((f) => requested.has(f))
    : VERB_FORM_SPECS.filter((s) => s.minStage <= stage).map((s) => s.key);
  const adjForms: AdjFormKey[] = requested
    ? ALL_ADJ_FORMS.filter((f) => requested.has(f))
    : [...ALL_ADJ_FORMS];

  let pool = collectStageSeeds(stage, options.words).filter((s) => {
    if (category === "verb" && s.pos !== "verb") return false;
    if (category === "adj" && s.pos !== "adj") return false;
    return s.pos === "verb" ? verbForms.length > 0 : adjForms.length > 0;
  });
  if (trapOnly) {
    const traps = pool.filter((s) => Boolean(s.tricky));
    if (traps.length) pool = traps;
  }
  if (!pool.length) return [];

  const validFormsFor = (seed: DojoWordSeed): readonly DojoFormKey[] =>
    seed.pos === "verb"
      ? verbForms.filter((f) => !isUnnaturalVerbFormCombo(seed.jp, f))
      : adjForms.filter((f) => !isUnnaturalAdjFormCombo(seed.jp, f));

  const picked: Array<{ seed: DojoWordSeed; form: DojoFormKey }> = [];
  const used = new Set<string>();
  for (const seed of shuffleWith(pool, rng)) {
    if (picked.length >= count) break;
    const vf = validFormsFor(seed);
    if (!vf.length) continue;
    const form = vf[Math.floor(rng() * vf.length)];
    const k = `${seed.pos}:${seed.jp}:${form}`;
    if (!used.has(k)) {
      used.add(k);
      picked.push({ seed, form });
    }
  }
  if (picked.length < count) {
    const rest = pool.flatMap((seed) => validFormsFor(seed).map((form) => ({ seed, form })));
    for (const cand of shuffleWith(rest, rng)) {
      if (picked.length >= count) break;
      const k = `${cand.seed.pos}:${cand.seed.jp}:${cand.form}`;
      if (!used.has(k)) {
        used.add(k);
        picked.push(cand);
      }
    }
  }

  return picked.map(({ seed, form }, idx) => {
    const clip =
      stage === 0 && typeof seed.id === "number" && Number.isInteger(seed.id) && seed.id >= 0
        ? "w" + seed.id
        : undefined;
    if (seed.pos === "verb") {
      const vf = form as VerbFormKey;
      const res = conjugateVerbForm(seed.jp, seed.kana, seed.sub as VerbSubKind, vf);
      return {
        id: `dojo-${stage}-v-${idx}-${seed.jp}-${vf}`,
        ...(typeof seed.id === "number" ? { wordId: seed.id } : {}),
        ...(clip ? { clip } : {}),
        stage,
        category: "verb",
        sub: seed.sub,
        tricky: seed.tricky,
        dict: seed.jp,
        reading: seed.kana,
        meaning: sanitizeDojoMeaning(seed.meaning),
        form: vf,
        formLabel: VERB_FORM_LABEL[vf],
        answer: res.answer,
        kana: res.kana,
        also: res.also,
        ruleHint: res.ruleHint,
      };
    }
    const af = form as AdjFormKey;
    const res = conjugateAdjForm(seed.jp, seed.kana, seed.sub as AdjSubKind, af);
    return {
      id: `dojo-${stage}-a-${idx}-${seed.jp}-${af}`,
      ...(typeof seed.id === "number" ? { wordId: seed.id } : {}),
      ...(clip ? { clip } : {}),
      stage,
      category: "adj",
      sub: seed.sub,
      tricky: seed.tricky,
      dict: seed.jp,
      reading: seed.kana,
      meaning: sanitizeDojoMeaning(seed.meaning),
      form: af,
      formLabel: ADJ_FORM_LABEL[af],
      answer: res.answer,
      kana: res.kana,
      also: res.also,
      ruleHint: res.ruleHint,
    };
  });
}

function diagnoseMistake(
  q: DojoQuestion,
  got: string,
): { errorKind: DojoErrorKind; explanation: string } {
  const ansDisp = q.answer === q.kana ? q.answer : `${q.answer}（${q.kana}）`;

  if (q.category === "verb") {
    const sub = q.sub as VerbSubKind;
    const vf = q.form as VerbFormKey;
    if (isTrickyGodanVerb(q.dict, sub)) {
      const wrongV2 = conjugateVerbForm(q.dict, q.reading, "v2", vf);
      if (got === clean(wrongV2.answer) || got === clean(wrongV2.kana)) {
        return {
          errorKind: "tricky-godan-as-ichidan",
          explanation: `「${q.dict}（${q.reading}）」虽以る结尾，但属于一类五段动词（特殊一类），不可按二类直接去る；${q.formLabel}应为 ${ansDisp}。`,
        };
      }
    }
    if (TRUE_IKU_VERB_RE.test(q.dict) && (vf === "te" || vf === "ta")) {
      const suf = vf === "te" ? "いて" : "いた";
      if (got === clean(q.dict.slice(0, -1) + suf) || got === clean(q.reading.slice(0, -1) + suf)) {
        return {
          errorKind: "irregular-iku",
          explanation: `「${q.dict}」是促音变特例，不按く行い音便变「${suf}」，${q.formLabel}应为 ${ansDisp}。`,
        };
      }
    }
    if (U_ONBIN_RE.test(q.dict) && (vf === "te" || vf === "ta")) {
      const suf = vf === "te" ? "って" : "った";
      if (got === clean(q.dict.slice(0, -1) + suf) || got === clean(q.reading.slice(0, -1) + suf)) {
        return {
          errorKind: "u-onbin",
          explanation: `「${q.dict}（${q.reading}）」属于特殊ウ音便五段动词，${q.formLabel}不发生促音变，应为 ${ansDisp}。`,
        };
      }
    }
    if ((KEIGO_GODAN_RE.test(q.dict) || KEIGO_GODAN_KANA_RE.test(q.reading)) && (vf === "masu" || vf === "imperative")) {
      const suf = vf === "masu" ? "ります" : "れ";
      if (got === clean(q.dict.slice(0, -1) + suf) || got === clean(q.reading.slice(0, -1) + suf)) {
        return {
          errorKind: "keigo-godan",
          explanation: `敬语一类特例「${q.dict}」在${q.formLabel}中词尾る变为い，不作「${suf}」，应为 ${ansDisp}。`,
        };
      }
    }
    if (sub === "v3" && (q.dict === "来る" || q.dict.endsWith("来る"))) {
      return {
        errorKind: "irregular-kuru",
        explanation: `三类カ变动词「${q.dict}」词干读音随形态变化（き/く/こ），${q.formLabel}应为 ${ansDisp}。`,
      };
    }
    if (q.dict === "ある" && vf === "nai") {
      return { errorKind: "irregular-aru", explanation: "「ある」的否定形为特例「ない」（不可作「あらない」）。" };
    }
    if ((KURERU_VERB_RE.test(q.dict) || KURERU_VERB_RE.test(q.reading)) && vf === "imperative") {
      return { errorKind: "irregular-kureru", explanation: `二类特例「${q.dict}」的命令形为「${q.answer}」（不可作「${q.answer}ろ」）。` };
    }
    if (sub === "v3" && q.dict.endsWith("する")) {
      return { errorKind: "irregular-suru", explanation: `三类サ变动词「${q.dict}」${q.formLabel}应为 ${ansDisp}。${q.ruleHint}` };
    }
  } else {
    const sub = q.sub as AdjSubKind;
    const af = q.form as AdjFormKey;
    const iSuf = { negative: "くない", past: "かった", pastNegative: "くなかった", te: "くて", adverb: "く" }[af];
    if (isTrickyNaAdj(q.dict, sub)) {
      const s = q.dict.endsWith("い") ? q.dict.slice(0, -1) : q.dict;
      const ks = q.reading.endsWith("い") ? q.reading.slice(0, -1) : q.reading;
      if (got === clean(s + iSuf) || got === clean(ks + iSuf)) {
        return {
          errorKind: "tricky-na-as-i",
          explanation: `「${q.dict}」虽以い结尾，但属于な形容词（假い形），不能去掉い按い形容词变形；${q.formLabel}应为 ${ansDisp}。`,
        };
      }
    }
    if (sub === "adj-i" && (TRUE_II_ADJ_RE.test(q.dict) || TRUE_II_ADJ_RE.test(q.reading))) {
      if (got === clean(q.dict.slice(0, -1) + iSuf) || got === clean(q.reading.slice(0, -1) + iSuf)) {
        return {
          errorKind: "irregular-ii",
          explanation: `「${q.dict}」变形时不可保留「い」词干，需统一改用「よ」词干 → ${ansDisp}。`,
        };
      }
    }
  }

  return { errorKind: "mismatch", explanation: `参考答案：${ansDisp}。${q.ruleHint}` };
}

/** Grade a learner's Dojo answer (accepts canonical kanji, pure kana, valid alternates, and romaji). */
export function checkDojoAnswer(question: DojoQuestion, rawInput: string): DojoCheckResult {
  const trimmed = String(rawInput ?? "").trim();
  const accepted = uniqNonEmpty([question.answer, question.kana, ...question.also]);
  if (!trimmed) {
    return {
      ok: false,
      normalizedInput: "",
      expected: question.answer,
      expectedKana: question.kana,
      accepted,
      errorKind: "empty",
      explanation: "请先输入变形结果（支持汉字、假名或罗马音）。",
    };
  }
  const converted = /[a-zA-ZＡ-Ｚａ-ｚ]/.test(trimmed) ? convertRomaji(trimmed, false) : trimmed;
  const gotRaw = clean(trimmed);
  const gotConv = clean(converted);
  const acceptedClean = new Set(accepted.map((a) => clean(a)));
  if (acceptedClean.has(gotRaw) || acceptedClean.has(gotConv)) {
    return {
      ok: true,
      normalizedInput: acceptedClean.has(gotRaw) ? trimmed : converted,
      expected: question.answer,
      expectedKana: question.kana,
      accepted,
      explanation: question.ruleHint,
    };
  }
  const diag = diagnoseMistake(question, gotConv || gotRaw);
  return {
    ok: false,
    normalizedInput: converted,
    expected: question.answer,
    expectedKana: question.kana,
    accepted,
    errorKind: diag.errorKind,
    explanation: diag.explanation,
  };
}

const FORBIDDEN_STAT_KEYS = new Set<string>(["__proto__", "constructor", "prototype"]);
const VALID_DOJO_FORM_SET = new Set<string>(ALL_DOJO_FORMS);
const MAX_DOJO_STAT_COUNT = 99999;

/** Sanitize untrusted per-form Dojo mastery stats against prototype pollution & invalid bounds. */
export function sanitizeDojoStats(raw: unknown): DojoFormStats {
  const out: DojoFormStats = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  const src = raw as Record<string, unknown>;
  for (const key of Object.keys(src)) {
    if (FORBIDDEN_STAT_KEYS.has(key) || !VALID_DOJO_FORM_SET.has(key)) continue;
    const entry = src[key];
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const rec = entry as Record<string, unknown>;
    const rawTotal = Number(rec.total);
    const total = Number.isFinite(rawTotal) ? Math.min(MAX_DOJO_STAT_COUNT, Math.max(0, Math.floor(rawTotal))) : 0;
    if (total <= 0) continue;
    const rawOk = Number(rec.ok);
    const ok = Number.isFinite(rawOk) ? Math.min(total, Math.max(0, Math.floor(rawOk))) : 0;
    out[key] = { ok, total };
  }
  return out;
}

/** Immutably record a single Dojo grading outcome for a valid form key. */
export function recordDojoResult(stats: DojoFormStats, formKey: string, ok: boolean): DojoFormStats {
  const base = sanitizeDojoStats(stats);
  if (typeof formKey !== "string" || FORBIDDEN_STAT_KEYS.has(formKey) || !VALID_DOJO_FORM_SET.has(formKey)) return base;
  const prev = base[formKey] || { ok: 0, total: 0 };
  const total = Math.min(MAX_DOJO_STAT_COUNT, prev.total + 1);
  return { ...base, [formKey]: { ok: Math.min(total, prev.ok + (ok ? 1 : 0)), total } };
}

/** Produce per-form mastery summaries across all valid Dojo form keys. */
export function summarizeDojoMastery(stats: DojoFormStats): DojoFormMastery[] {
  const cleanStats = sanitizeDojoStats(stats);
  return ALL_DOJO_FORMS.map((key) => {
    const rec = cleanStats[key];
    const total = rec ? rec.total : 0;
    const ok = rec ? rec.ok : 0;
    const rate = total > 0 ? ok / total : null;
    return { key, ok, total, rate, isWeak: total >= 3 && rate !== null && rate < 0.75 };
  });
}

/** Return weak Dojo form keys sorted by lowest accuracy first, then higher attempts first. */
export function pickWeakForms(stats: DojoFormStats, minAttempts = 3, maxRate = 0.8): string[] {
  const cleanStats = sanitizeDojoStats(stats);
  const minReq = typeof minAttempts === "number" && Number.isFinite(minAttempts) ? Math.max(1, Math.floor(minAttempts)) : 3;
  const rateCap = typeof maxRate === "number" && Number.isFinite(maxRate) ? Math.min(1, Math.max(0, maxRate)) : 0.8;
  return ALL_DOJO_FORMS.map((key, idx) => {
    const rec = cleanStats[key];
    const total = rec ? rec.total : 0;
    return { key, idx, total, rate: total > 0 ? rec.ok / total : 1 };
  })
    .filter((item) => item.total >= minReq && item.rate < rateCap)
    .sort((a, b) => a.rate - b.rate || b.total - a.total || a.idx - b.idx)
    .map((item) => item.key);
}

export const ConjugationDojo = {
  VERB_FORM_SPECS,
  ADJ_FORM_SPECS,
  ALL_VERB_FORMS,
  ALL_ADJ_FORMS,
  ALL_DOJO_FORMS,
  DOJO_STATS_STORAGE_KEY,
  isTrickyGodanVerb,
  isTrickyNaAdj,
  conjugateVerbAll,
  conjugateVerbForm,
  conjugateAdjAll,
  conjugateAdjForm,
  generateDojoSession,
  checkDojoAnswer,
  sanitizeDojoStats,
  recordDojoResult,
  summarizeDojoMastery,
  pickWeakForms,
};
