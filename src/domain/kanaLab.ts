// Pure Kana Mastery Lab domain module — zero DOM, Vue, Pinia, or storage dependencies.
// Covers 10 high-confusion kana groups, 4 minimal-pair phonetic categories, and 3 targeted quiz modes.

export type KanaScript = "hiragana" | "katakana";
export type MinimalPairCategory = "voicing" | "long-vowel" | "sokuon" | "youon";
export type KanaLabQuizMode = "confusable" | "cross-script" | "minimal-pair";

export interface SeionKanaEntry {
  readonly id: string;
  readonly h: string;
  readonly k: string;
  readonly r: string;
}

export interface ConfusableKanaItem {
  readonly kana: string;
  readonly counterpart: string;
  readonly romaji: string;
  readonly clip: string;
  readonly origin: string;
  readonly strokeHint: string;
}

export interface ConfusableGroup {
  readonly id: string;
  readonly script: KanaScript;
  readonly title: string;
  readonly summary: string;
  readonly items: readonly ConfusableKanaItem[];
}

export interface MinimalPairSide {
  readonly display: string;
  readonly kana: string;
  readonly romaji: string;
  readonly zh: string;
  readonly mora: string;
  readonly clip: string;
}

export interface MinimalPair {
  readonly id: string;
  readonly category: MinimalPairCategory;
  readonly categoryLabel: string;
  readonly focus: string;
  readonly tip: string;
  readonly left: MinimalPairSide;
  readonly right: MinimalPairSide;
}

export interface MinimalPairCategoryMeta {
  readonly key: MinimalPairCategory;
  readonly label: string;
  readonly subtitle: string;
}

export interface KanaLabCompareClip {
  readonly label: string;
  readonly clip: string;
}

export interface KanaLabQuestion {
  readonly id: string;
  readonly mode: KanaLabQuizMode;
  readonly prompt: string;
  readonly cue: string;
  readonly cueSub?: string;
  readonly audioClip?: string;
  readonly audioOnly?: boolean;
  readonly options: readonly string[];
  readonly optionSubs?: readonly string[];
  readonly answerIndex: number;
  readonly answer: string;
  readonly explanation: string;
  readonly compareClips?: readonly KanaLabCompareClip[];
}

export const KANA_TOTAL = 104;

// Full 46 seion kana table aligned 1:1 with data/n5.js KANA_GROUPS[0] (k0-0 .. k0-45).
export const SEION_KANA: readonly SeionKanaEntry[] = [
  { id: "k0-0", h: "あ", k: "ア", r: "a" },
  { id: "k0-1", h: "い", k: "イ", r: "i" },
  { id: "k0-2", h: "う", k: "ウ", r: "u" },
  { id: "k0-3", h: "え", k: "エ", r: "e" },
  { id: "k0-4", h: "お", k: "オ", r: "o" },
  { id: "k0-5", h: "か", k: "カ", r: "ka" },
  { id: "k0-6", h: "き", k: "キ", r: "ki" },
  { id: "k0-7", h: "く", k: "ク", r: "ku" },
  { id: "k0-8", h: "け", k: "ケ", r: "ke" },
  { id: "k0-9", h: "こ", k: "コ", r: "ko" },
  { id: "k0-10", h: "さ", k: "サ", r: "sa" },
  { id: "k0-11", h: "し", k: "シ", r: "shi" },
  { id: "k0-12", h: "す", k: "ス", r: "su" },
  { id: "k0-13", h: "せ", k: "セ", r: "se" },
  { id: "k0-14", h: "そ", k: "ソ", r: "so" },
  { id: "k0-15", h: "た", k: "タ", r: "ta" },
  { id: "k0-16", h: "ち", k: "チ", r: "chi" },
  { id: "k0-17", h: "つ", k: "ツ", r: "tsu" },
  { id: "k0-18", h: "て", k: "テ", r: "te" },
  { id: "k0-19", h: "と", k: "ト", r: "to" },
  { id: "k0-20", h: "な", k: "ナ", r: "na" },
  { id: "k0-21", h: "に", k: "ニ", r: "ni" },
  { id: "k0-22", h: "ぬ", k: "ヌ", r: "nu" },
  { id: "k0-23", h: "ね", k: "ネ", r: "ne" },
  { id: "k0-24", h: "の", k: "ノ", r: "no" },
  { id: "k0-25", h: "は", k: "ハ", r: "ha" },
  { id: "k0-26", h: "ひ", k: "ヒ", r: "hi" },
  { id: "k0-27", h: "ふ", k: "フ", r: "fu" },
  { id: "k0-28", h: "へ", k: "ヘ", r: "he" },
  { id: "k0-29", h: "ほ", k: "ホ", r: "ho" },
  { id: "k0-30", h: "ま", k: "マ", r: "ma" },
  { id: "k0-31", h: "み", k: "ミ", r: "mi" },
  { id: "k0-32", h: "む", k: "ム", r: "mu" },
  { id: "k0-33", h: "め", k: "メ", r: "me" },
  { id: "k0-34", h: "も", k: "モ", r: "mo" },
  { id: "k0-35", h: "や", k: "ヤ", r: "ya" },
  { id: "k0-36", h: "ゆ", k: "ユ", r: "yu" },
  { id: "k0-37", h: "よ", k: "ヨ", r: "yo" },
  { id: "k0-38", h: "ら", k: "ラ", r: "ra" },
  { id: "k0-39", h: "り", k: "リ", r: "ri" },
  { id: "k0-40", h: "る", k: "ル", r: "ru" },
  { id: "k0-41", h: "れ", k: "レ", r: "re" },
  { id: "k0-42", h: "ろ", k: "ロ", r: "ro" },
  { id: "k0-43", h: "わ", k: "ワ", r: "wa" },
  { id: "k0-44", h: "を", k: "ヲ", r: "wo" },
  { id: "k0-45", h: "ん", k: "ン", r: "n" },
];

// 10 highest-confusion kana groups (5 katakana + 5 hiragana) with stroke-direction mnemonics.
export const CONFUSABLE_GROUPS: readonly ConfusableGroup[] = [
  {
    id: "kata-shi-tsu",
    script: "katakana",
    title: "シ / ツ",
    summary: "两点排列与长笔方向相反：シ 两点偏横且竖排、长笔从左下往上提；ツ 两点偏竖且横排、长笔从右上往下撇。",
    items: [
      {
        kana: "シ",
        counterpart: "し",
        romaji: "shi",
        clip: "k0-11",
        origin: "之",
        strokeHint: "三笔：左侧两点上下竖排，第三笔自左下往右上提（与平假名 し 向上勾同向）。",
      },
      {
        kana: "ツ",
        counterpart: "つ",
        romaji: "tsu",
        clip: "k0-17",
        origin: "川",
        strokeHint: "三笔：上方两点左右横排，第三笔自右上往左下撇（与平假名 つ 向下收同向）。",
      },
    ],
  },
  {
    id: "kata-so-n",
    script: "katakana",
    title: "ソ / ン",
    summary: "与 ツ / シ 完全同规律：ソ 短点偏竖、长笔从上往下撇；ン 短点偏横、长笔从下往上提。",
    items: [
      {
        kana: "ソ",
        counterpart: "そ",
        romaji: "so",
        clip: "k0-14",
        origin: "曽",
        strokeHint: "两笔：首笔近竖向短顿，第二笔自右上往左下扫（与 ツ 同系向下撇）。",
      },
      {
        kana: "ン",
        counterpart: "ん",
        romaji: "n",
        clip: "k0-45",
        origin: "尔",
        strokeHint: "两笔：首笔近横向短点，第二笔自左下往右上提（与 シ 同系向上提）。",
      },
    ],
  },
  {
    id: "kata-ku-ke-ta",
    script: "katakana",
    title: "ク / ケ / タ",
    summary: "以 ク 为原型对比：腹空两笔是 ク；横画右伸、从横中下撇是 ケ；腹中加一点成「夕」是 タ。",
    items: [
      {
        kana: "ク",
        counterpart: "く",
        romaji: "ku",
        clip: "k0-7",
        origin: "久",
        strokeHint: "两笔：短撇接横撇，内部留白无点，横向不向外多伸。",
      },
      {
        kana: "ケ",
        counterpart: "け",
        romaji: "ke",
        clip: "k0-8",
        origin: "介",
        strokeHint: "三笔：左撇后一横向右伸长，第三笔从横笔中段向下撇（形似竹字头左半）。",
      },
      {
        kana: "タ",
        counterpart: "た",
        romaji: "ta",
        clip: "k0-15",
        origin: "多",
        strokeHint: "三笔：在 ク 的弯腹中间多加一点，像汉字「夕」（源自「多」的一半）。",
      },
    ],
  },
  {
    id: "kata-wa-u-fu",
    script: "katakana",
    title: "ワ / ウ / フ",
    summary: "逐笔做加法：一笔敞口是 フ；加左竖成半框是 ワ；头顶再加一短竖是 ウ。",
    items: [
      {
        kana: "ワ",
        counterpart: "わ",
        romaji: "wa",
        clip: "k0-43",
        origin: "和",
        strokeHint: "两笔：先写左侧短竖，再写横撇封住左上角，头顶光平无短竖。",
      },
      {
        kana: "ウ",
        counterpart: "う",
        romaji: "u",
        clip: "k0-2",
        origin: "宇",
        strokeHint: "三笔：比 ワ 头顶正中多一短竖，像汉字宝盖头「宀」（源自「宇」）。",
      },
      {
        kana: "フ",
        counterpart: "ふ",
        romaji: "fu",
        clip: "k0-27",
        origin: "不",
        strokeHint: "一笔：只有横折撇，左边完全敞开，既无左竖也无顶竖。",
      },
    ],
  },
  {
    id: "kata-a-ma",
    script: "katakana",
    title: "ア / マ",
    summary: "第一笔都是横折，决胜在第二笔：向下弯出长竖撇是 ア；右下斜顿短点收住是 マ。",
    items: [
      {
        kana: "ア",
        counterpart: "あ",
        romaji: "a",
        clip: "k0-0",
        origin: "阿",
        strokeHint: "两笔：横折钩下方接一笔舒展的竖撇，整体呈高瘦梯形。",
      },
      {
        kana: "マ",
        counterpart: "ま",
        romaji: "ma",
        clip: "k0-30",
        origin: "末",
        strokeHint: "两笔：横折斜向内收，第二笔只需在下方点一短斜点即可。",
      },
    ],
  },
  {
    id: "hira-nu-me",
    script: "hiragana",
    title: "ぬ / め",
    summary: "前半笔路几乎相同，只盯右下角收尾：ぬ 末尾绕个小圆结；め 顺势敞开甩尾不打结。",
    items: [
      {
        kana: "ぬ",
        counterpart: "ヌ",
        romaji: "nu",
        clip: "k0-22",
        origin: "奴",
        strokeHint: "两笔：第二笔画圆弧到右下角时回绕打一个小圆结（联想「又」的收尾）。",
      },
      {
        kana: "め",
        counterpart: "メ",
        romaji: "me",
        clip: "k0-33",
        origin: "女",
        strokeHint: "两笔：第二笔画大圆弧后直接利落收笔，右下角没有小圆结。",
      },
    ],
  },
  {
    id: "hira-wa-re-ne",
    script: "hiragana",
    title: "わ / れ / ね",
    summary: "左边都是同一道竖画，三字分界全在右尾：わ 向里圆包，れ 向外轻翘，ね 底端打结。",
    items: [
      {
        kana: "わ",
        counterpart: "ワ",
        romaji: "wa",
        clip: "k0-43",
        origin: "和",
        strokeHint: "两笔：右半圆润饱满地向内收拢，像温柔怀抱的半圆。",
      },
      {
        kana: "れ",
        counterpart: "レ",
        romaji: "re",
        clip: "k0-41",
        origin: "礼",
        strokeHint: "两笔：右半斜下后在底端向外轻轻上翘甩出，不往里兜也不打结。",
      },
      {
        kana: "ね",
        counterpart: "ネ",
        romaji: "ne",
        clip: "k0-23",
        origin: "祢",
        strokeHint: "两笔：右半落到底端后向右下回绕打一个小圆结（与 ぬ 的结相似）。",
      },
    ],
  },
  {
    id: "hira-ha-ho",
    script: "hiragana",
    title: "は / ほ",
    summary: "数右边横画并看竖画顶部：は 右边一横、竖画穿过横笔出头；ほ 右边两横、竖画顶齐上横不出头。",
    items: [
      {
        kana: "は",
        counterpart: "ハ",
        romaji: "ha",
        clip: "k0-25",
        origin: "波",
        strokeHint: "三笔：左竖弧后，右侧只有一横，右竖从横画上方穿过并在底部打结。",
      },
      {
        kana: "ほ",
        counterpart: "ホ",
        romaji: "ho",
        clip: "k0-29",
        origin: "保",
        strokeHint: "四笔：右侧有上下两横，右竖紧贴第一横起笔不向上冲出，底部同样打结。",
      },
    ],
  },
  {
    id: "hira-ru-ro",
    script: "hiragana",
    title: "る / ろ",
    summary: "都是一笔写成的「3」字骨架：る 底部收一个小圆圈；ろ 底部干脆敞开不打圈。",
    items: [
      {
        kana: "る",
        counterpart: "ル",
        romaji: "ru",
        clip: "k0-40",
        origin: "留",
        strokeHint: "一笔：横折画大圆弧后，在最底端向内绕出一个清晰小圈。",
      },
      {
        kana: "ろ",
        counterpart: "ロ",
        romaji: "ro",
        clip: "k0-42",
        origin: "呂",
        strokeHint: "一笔：形似数字 3，大圆弧直接收尾，底部不留小圈。",
      },
    ],
  },
  {
    id: "hira-sa-ki-chi",
    script: "hiragana",
    title: "さ / き / ち",
    summary: "先数横画再看圆肚方向：さ 一横、き 两横（均斜向右下再收底弧）；ち 一横后竖偏左，像数字 5 鼓肚向右。",
    items: [
      {
        kana: "さ",
        counterpart: "サ",
        romaji: "sa",
        clip: "k0-10",
        origin: "左",
        strokeHint: "三笔（印刷体常连写）：顶部仅有一横，斜竖右下行后接底部平弧。",
      },
      {
        kana: "き",
        counterpart: "キ",
        romaji: "ki",
        clip: "k0-6",
        origin: "幾",
        strokeHint: "四笔（印刷体常连写）：结构同 さ，但顶部有上下两横（像两道齿的钥匙）。",
      },
      {
        kana: "ち",
        counterpart: "チ",
        romaji: "chi",
        clip: "k0-16",
        origin: "知",
        strokeHint: "两笔：先写一横，第二笔竖画靠左落下后向右鼓出圆肚，酷似数字 5。",
      },
    ],
  },
];

export const MINIMAL_PAIR_CATEGORIES: readonly MinimalPairCategoryMeta[] = [
  { key: "voicing", label: "清浊音", subtitle: "声带不振动（清音）vs 声带振动（浊音 / 半浊音）" },
  { key: "long-vowel", label: "长短音", subtitle: "多拉 1 整拍母音，词义立刻大变" },
  { key: "sokuon", label: "促音", subtitle: "小 っ 停顿憋气占 1 拍，区别于直连与大 つ" },
  { key: "youon", label: "拗音", subtitle: "小 ゃ・ゅ・ょ 与前音紧拼成 1 拍，切忌拆成 2 拍" },
];

// 20 verified phonetic minimal pairs across 4 categories.
// Every clip ID maps directly to an audited MP3 in assets/n5-audio.json & assets/voices/{0|2}/.
export const MINIMAL_PAIRS: readonly MinimalPair[] = [
  // 1. 清浊音 (6 pairs)
  {
    id: "voice-ka-ga",
    category: "voicing",
    categoryLabel: "清浊音",
    focus: "か（清） vs が（浊）",
    tip: "发 か 时喉结不振动、气流较轻；发 が 时声带立刻振动，手轻摸喉部可感到颤动。",
    left: { display: "か", kana: "か", romaji: "ka", zh: "清音 ka", mora: "か（1拍）", clip: "k0-5" },
    right: { display: "が", kana: "が", romaji: "ga", zh: "浊音 ga", mora: "が（1拍）", clip: "k1-0" },
  },
  {
    id: "voice-ta-da",
    category: "voicing",
    categoryLabel: "清浊音",
    focus: "た（清） vs だ（浊）",
    tip: "同样是舌尖抵上齿龈弹放：た 不带声带振动，だ 带清晰浊音声带振动。",
    left: { display: "た", kana: "た", romaji: "ta", zh: "清音 ta", mora: "た（1拍）", clip: "k0-15" },
    right: { display: "だ", kana: "だ", romaji: "da", zh: "浊音 da", mora: "だ（1拍）", clip: "k1-10" },
  },
  {
    id: "voice-ba-pa",
    category: "voicing",
    categoryLabel: "清浊音",
    focus: "ば（浊） vs ぱ（半浊）",
    tip: "都是双唇闭拢后爆破：ば 声带振动发浊音；ぱ 声带不振动、双唇送气弹开发半浊音。",
    left: { display: "ば", kana: "ば", romaji: "ba", zh: "浊音 ba", mora: "ば（1拍）", clip: "k1-15" },
    right: { display: "ぱ", kana: "ぱ", romaji: "pa", zh: "半浊音 pa", mora: "ぱ（1拍）", clip: "k1-20" },
  },
  {
    id: "voice-tenki-denki",
    category: "voicing",
    categoryLabel: "清浊音",
    focus: "て（天气） vs で（电灯）",
    tip: "词首一音之差：てんき（天气）清脆起音，でんき（电・电灯）首拍带浊音振动。",
    left: { display: "天気", kana: "てんき", romaji: "tenki", zh: "天气", mora: "て・ん・き（3拍）", clip: "w409" },
    right: { display: "電気", kana: "でんき", romaji: "denki", zh: "电；电灯", mora: "で・ん・き（3拍）", clip: "w410" },
  },
  {
    id: "voice-mata-mada",
    category: "voicing",
    categoryLabel: "清浊音",
    focus: "た（又・再） vs だ（还）",
    tip: "高频副词对立：また（又・再）第二拍发清音 た；まだ（还・尚未）第二拍发浊音 だ。",
    left: { display: "また", kana: "また", romaji: "mata", zh: "又；再", mora: "ま・た（2拍）", clip: "w581" },
    right: { display: "まだ", kana: "まだ", romaji: "mada", zh: "还；尚未", mora: "ま・だ（2拍）", clip: "w582" },
  },
  {
    id: "voice-akeru-ageru",
    category: "voicing",
    categoryLabel: "清浊音",
    focus: "け（打开） vs げ（举起・给）",
    tip: "词中音节清浊对立：あける 中间发清音 け；あげる 中间声带持续振动发浊音 げ。",
    left: { display: "開ける", kana: "あける", romaji: "akeru", zh: "打开（他动）", mora: "あ・け・る（3拍）", clip: "w8" },
    right: { display: "上げる", kana: "あげる", romaji: "ageru", zh: "举起；给", mora: "あ・げ・る（3拍）", clip: "w9" },
  },

  // 2. 长短音 (5 pairs)
  {
    id: "long-obasan-obaasan",
    category: "long-vowel",
    categoryLabel: "长短音",
    focus: "ば（4拍） vs ばあ（5拍）",
    tip: "最经典的长短音对立：おばさん 只有 4 拍，おばあさん 的 ば 多拖一拍 あ，称呼差一辈。",
    left: { display: "伯母さん", kana: "おばさん", romaji: "obasan", zh: "阿姨；伯母", mora: "お・ば・さ・ん（4拍）", clip: "w125" },
    right: { display: "おばあさん", kana: "おばあさん", romaji: "obaasan", zh: "奶奶；老奶奶", mora: "お・ば・あ・さ・ん（5拍）", clip: "w124" },
  },
  {
    id: "long-ie-iie",
    category: "long-vowel",
    categoryLabel: "长短音",
    focus: "い（2拍） vs いい（3拍）",
    tip: "词首 い 的拍长决定词义：短促 2 拍 いえ 是名词「家」，拉长成 3 拍 いいえ 是否定「不是」。",
    left: { display: "家", kana: "いえ", romaji: "ie", zh: "家", mora: "い・え（2拍）", clip: "w45" },
    right: { display: "いいえ", kana: "いいえ", romaji: "iie", zh: "不；不是", mora: "い・い・え（3拍）", clip: "w43" },
  },
  {
    id: "long-e-ee",
    category: "long-vowel",
    categoryLabel: "长短音",
    focus: "え（1拍） vs ええ（2拍）",
    tip: "单拍短促 え 是「画」；自然舒展拉长一拍成 ええ，则是礼貌口语的应答「嗯・是的」。",
    left: { display: "絵", kana: "え", romaji: "e", zh: "画", mora: "え（1拍）", clip: "w85" },
    right: { display: "ええ", kana: "ええ", romaji: "ee", zh: "嗯；是的", mora: "え・え（2拍）", clip: "w89" },
  },
  {
    id: "long-un-uun",
    category: "long-vowel",
    categoryLabel: "长短音",
    focus: "う（2拍肯定） vs うう（3拍否定）",
    tip: "日常简体必听对立：短促 2 拍 うん 表示「嗯（是的）」，首音拉长成 3 拍 ううん 表示「不」。",
    left: { display: "うん", kana: "うん", romaji: "un", zh: "嗯（肯定）", mora: "う・ん（2拍）", clip: "w8224" },
    right: { display: "ううん", kana: "ううん", romaji: "uun", zh: "不；不是（否定）", mora: "う・う・ん（3拍）", clip: "w8225" },
  },
  {
    id: "long-soshite-soushite",
    category: "long-vowel",
    categoryLabel: "长短音",
    focus: "そ（3拍） vs そう（4拍）",
    tip: "お段假名后接 う 时发长音 oー：そして 短念 そ（3 拍），そうして 将 そ 拖长一拍（4 拍）。",
    left: { display: "そして", kana: "そして", romaji: "soshite", zh: "而且；然后", mora: "そ・し・て（3拍）", clip: "w8102" },
    right: { display: "そうして", kana: "そうして", romaji: "soushite", zh: "那样做；然后", mora: "そ・う・し・て（4拍）", clip: "w338" },
  },

  // 3. 促音 (4 pairs)
  {
    id: "sokuon-futsuka-mikka",
    category: "sokuon",
    categoryLabel: "促音",
    focus: "大 つ（念出 tsu） vs 小 っ（停顿 1 拍）",
    tip: "最易混淆的书写与听感对比：ふつか 的大 つ 要念出完整音节 tsu；みっか 的小 っ 不发音，憋气停 1 拍后爆破 か。",
    left: { display: "二日", kana: "ふつか", romaji: "futsuka", zh: "二日；两天", mora: "ふ・つ・か（3拍）", clip: "w544" },
    right: { display: "三日", kana: "みっか", romaji: "mikka", zh: "三日；三天", mora: "み・っ・か（3拍）", clip: "w598" },
  },
  {
    id: "sokuon-kita-kitte",
    category: "sokuon",
    categoryLabel: "促音",
    focus: "直连 2 拍 vs 促音 3 拍",
    tip: "感受促音独立占 1 拍：きた（北）两拍平滑连贯；きって（邮票）在 き 之后停顿蓄力 1 拍再弹出 て。",
    left: { display: "北", kana: "きた", romaji: "kita", zh: "北方", mora: "き・た（2拍）", clip: "w181" },
    right: { display: "切手", kana: "きって", romaji: "kitte", zh: "邮票", mora: "き・っ・て（3拍）", clip: "w185" },
  },
  {
    id: "sokuon-kochira-kocchi",
    category: "sokuon",
    categoryLabel: "促音",
    focus: "こち（无促音） vs こっち（有促音）",
    tip: "同一指示词的礼貌与口语对照：こちら 平稳连读，こっち 在 こ 后收紧停顿一拍再爆发 ち。",
    left: { display: "こちら", kana: "こちら", romaji: "kochira", zh: "这边（礼貌）", mora: "こ・ち・ら（3拍）", clip: "w241" },
    right: { display: "こっち", kana: "こっち", romaji: "kocchi", zh: "这边（口语）", mora: "こ・っ・ち（3拍）", clip: "w242" },
  },
  {
    id: "sokuon-oto-motto",
    category: "sokuon",
    categoryLabel: "促音",
    focus: "と（直连） vs っと（憋气弹发）",
    tip: "对比结尾 と 的听感：おと（声音）两拍柔和顺滑；もっと（更）在 も 后明显顿拍再清脆弹发 と。",
    left: { display: "音", kana: "おと", romaji: "oto", zh: "声音；响声", mora: "お・と（2拍）", clip: "w8280" },
    right: { display: "もっと", kana: "もっと", romaji: "motto", zh: "更加", mora: "も・っ・と（3拍）", clip: "w618" },
  },

  // 4. 拗音 (5 pairs)
  {
    id: "youon-ki-kya",
    category: "youon",
    categoryLabel: "拗音",
    focus: "き（直音） vs きゃ（拗音）",
    tip: "小 ゃ 与 き 紧紧合拼成 1 拍 kya，口型从 i 迅速滑向 a，切忌拆成 ki-ya 两拍。",
    left: { display: "き", kana: "き", romaji: "ki", zh: "直音 ki", mora: "き（1拍）", clip: "k0-6" },
    right: { display: "きゃ", kana: "きゃ", romaji: "kya", zh: "拗音 kya", mora: "きゃ（1拍）", clip: "k2-0" },
  },
  {
    id: "youon-shi-shu",
    category: "youon",
    categoryLabel: "拗音",
    focus: "し（直音） vs しゅ（拗音）",
    tip: "しゅ 一口气拼合成 1 拍 shu（类似轻柔的 sh+u 滑音），时长与单拍 し 完全相等。",
    left: { display: "し", kana: "し", romaji: "shi", zh: "直音 shi", mora: "し（1拍）", clip: "k0-11" },
    right: { display: "しゅ", kana: "しゅ", romaji: "shu", zh: "拗音 shu", mora: "しゅ（1拍）", clip: "k2-4" },
  },
  {
    id: "youon-chi-cho",
    category: "youon",
    categoryLabel: "拗音",
    focus: "ち（直音） vs ちょ（拗音）",
    tip: "ちょ 是 ち 与小 ょ 融为一体的 1 拍 cho，圆唇干脆滑出，不拖成 chi-yo。",
    left: { display: "ち", kana: "ち", romaji: "chi", zh: "直音 chi", mora: "ち（1拍）", clip: "k0-16" },
    right: { display: "ちょ", kana: "ちょ", romaji: "cho", zh: "拗音 cho", mora: "ちょ（1拍）", clip: "k2-8" },
  },
  {
    id: "youon-hiku-hyaku",
    category: "youon",
    categoryLabel: "拗音",
    focus: "ひく（拉） vs ひゃく（一百）",
    tip: "同样都是 2 拍！ひく 首拍为直音 ひ，ひゃく 首拍为拗音 ひゃ，一音之差从「拉」变「一百」。",
    left: { display: "引く", kana: "ひく", romaji: "hiku", zh: "拉", mora: "ひ・く（2拍）", clip: "w519" },
    right: { display: "百", kana: "ひゃく", romaji: "hyaku", zh: "一百", mora: "ひゃ・く（2拍）", clip: "w529" },
  },
  {
    id: "youon-kinen-kyonen",
    category: "youon",
    categoryLabel: "拗音",
    focus: "きねん（纪念） vs きょねん（去年）",
    tip: "同样都是 3 拍！きねん 首拍直音 き，きょねん 首拍拗音 きょ 紧收成 1 拍，一音决定词义。",
    left: { display: "記念", kana: "きねん", romaji: "kinen", zh: "纪念", mora: "き・ね・ん（3拍）", clip: "w8273" },
    right: { display: "去年", kana: "きょねん", romaji: "kyonen", zh: "去年", mora: "きょ・ね・ん（3拍）", clip: "w194" },
  },
];

// Deduplicated inventory of every audio clip referenced in Kana Lab (for automated manifest verification).
export const ALL_KANA_LAB_CLIPS: readonly string[] = Array.from(
  new Set([
    ...SEION_KANA.map((k) => k.id),
    ...CONFUSABLE_GROUPS.flatMap((g) => g.items.map((item) => item.clip)),
    ...MINIMAL_PAIRS.flatMap((p) => [p.left.clip, p.right.clip]),
  ]),
);

// Count unique base kana IDs (k0-0 .. k2-32) recorded in db.heard (which stores "k0-0-0" / "k0-0-1").
export function countMasteredKana(heard?: readonly string[] | null): number {
  if (!Array.isArray(heard) || !heard.length) return 0;
  const unique = new Set<string>();
  for (const raw of heard) {
    if (typeof raw !== "string") continue;
    const match = /^(k[0-2]-\d+)(?:-[01])?$/.exec(raw);
    if (match) unique.add(match[1]);
  }
  return Math.min(KANA_TOTAL, unique.size);
}

function shuffleWith<T>(list: readonly T[], rng: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const CONFUSABLE_BY_KANA = new Map<string, { group: ConfusableGroup; item: ConfusableKanaItem }>();
for (const group of CONFUSABLE_GROUPS) {
  for (const item of group.items) {
    CONFUSABLE_BY_KANA.set(item.kana, { group, item });
  }
}

function buildConfusableQuiz(count: number, rng: () => number): KanaLabQuestion[] {
  // Prioritize sampling evenly across all 10 confusable groups before taking second items.
  const orderedGroups = shuffleWith(CONFUSABLE_GROUPS, rng);
  const firstPass: Array<{ group: ConfusableGroup; item: ConfusableKanaItem }> = [];
  const restPass: Array<{ group: ConfusableGroup; item: ConfusableKanaItem }> = [];
  for (const group of orderedGroups) {
    const items = shuffleWith(group.items, rng);
    firstPass.push({ group, item: items[0] });
    for (let i = 1; i < items.length; i++) restPass.push({ group, item: items[i] });
  }
  const pool = [...firstPass, ...shuffleWith(restPass, rng)].slice(0, Math.max(1, count));

  return pool.map(({ group, item }, idx) => {
    const scriptLabel = group.script === "katakana" ? "片假名" : "平假名";
    const sameScriptConfusables = CONFUSABLE_GROUPS.filter(
      (g) => g.script === group.script && g.id !== group.id,
    ).flatMap((g) => g.items.map((x) => x.kana));

    const optSet = new Set<string>(group.items.map((x) => x.kana));
    for (const candidate of shuffleWith(sameScriptConfusables, rng)) {
      if (optSet.size >= 4) break;
      optSet.add(candidate);
    }
    const options = shuffleWith([...optSet], rng);
    const answerIndex = options.indexOf(item.kana);
    return {
      id: `conf-${idx}-${group.id}-${item.clip}`,
      mode: "confusable",
      prompt: `选出读作「${item.romaji}」的${scriptLabel}（易混组 ${group.title}）`,
      cue: item.romaji,
      cueSub: `对应${group.script === "katakana" ? "平假名" : "片假名"}：${item.counterpart}`,
      audioClip: item.clip,
      options,
      answerIndex,
      answer: item.kana,
      explanation: `${item.kana}（${item.romaji}）：${item.strokeHint} ${group.summary}`,
      compareClips: group.items.map((x) => ({
        label: `${x.kana}（${x.romaji}）`,
        clip: x.clip,
      })),
    };
  });
}

function buildCrossScriptQuiz(count: number, rng: () => number): KanaLabQuestion[] {
  const confusableIds = new Set(CONFUSABLE_GROUPS.flatMap((g) => g.items.map((x) => x.clip)));
  const highPriority = shuffleWith(
    SEION_KANA.filter((k) => confusableIds.has(k.id)),
    rng,
  );
  const regular = shuffleWith(
    SEION_KANA.filter((k) => !confusableIds.has(k.id)),
    rng,
  );
  const chosen = shuffleWith([...highPriority.slice(0, Math.ceil(count * 0.7)), ...regular], rng).slice(
    0,
    Math.max(1, Math.min(count, SEION_KANA.length)),
  );

  return chosen.map((entry, idx) => {
    const hiraToKata = idx % 2 === 0;
    const cue = hiraToKata ? entry.h : entry.k;
    const target = hiraToKata ? entry.k : entry.h;
    const targetScript: KanaScript = hiraToKata ? "katakana" : "hiragana";

    const optSet = new Set<string>([target]);
    // Pull look-alike distractors from CONFUSABLE_GROUPS first so the quiz targets real traps!
    const conf = CONFUSABLE_BY_KANA.get(target);
    if (conf) {
      for (const peer of shuffleWith(conf.group.items, rng)) {
        if (optSet.size >= 4) break;
        optSet.add(peer.kana);
      }
    }
    const fallbackPool = shuffleWith(
      SEION_KANA.map((k) => (targetScript === "katakana" ? k.k : k.h)),
      rng,
    );
    for (const candidate of fallbackPool) {
      if (optSet.size >= 4) break;
      optSet.add(candidate);
    }
    const options = shuffleWith([...optSet], rng);
    const answerIndex = options.indexOf(target);
    const strokeNote = conf ? ` ${conf.item.strokeHint}` : "";

    return {
      id: `cross-${idx}-${entry.id}-${hiraToKata ? "hk" : "kh"}`,
      mode: "cross-script",
      prompt: hiraToKata ? "看平假名，选出对应的片假名" : "看片假名，选出对应的平假名",
      cue,
      cueSub: hiraToKata ? "平假名 → 片假名" : "片假名 → 平假名",
      audioClip: entry.id,
      options,
      answerIndex,
      answer: target,
      explanation: `${entry.h} ↔ ${entry.k}（${entry.r}）。${strokeNote}`.trim(),
      compareClips: [{ label: `${entry.h} / ${entry.k}（${entry.r}）`, clip: entry.id }],
    };
  });
}

function buildMinimalPairQuiz(count: number, rng: () => number): KanaLabQuestion[] {
  // Round-robin across all 4 phonetic categories so every session covers voicing, long-vowel, sokuon & youon.
  const buckets = MINIMAL_PAIR_CATEGORIES.map((c) =>
    shuffleWith(
      MINIMAL_PAIRS.filter((p) => p.category === c.key),
      rng,
    ),
  );
  const balanced: MinimalPair[] = [];
  let cursor = 0;
  while (balanced.length < Math.min(count, MINIMAL_PAIRS.length)) {
    let added = false;
    for (const bucket of buckets) {
      if (cursor < bucket.length && balanced.length < count) {
        balanced.push(bucket[cursor]);
        added = true;
      }
    }
    if (!added) break;
    cursor++;
  }
  const picked = shuffleWith(balanced, rng);

  const sideLabel = (s: MinimalPairSide) => (s.display === s.kana ? s.display : `${s.display}（${s.kana}）`);

  return picked.map((pair, idx) => {
    const pickLeft = rng() < 0.5;
    const target = pickLeft ? pair.left : pair.right;
    const sides = rng() < 0.5 ? [pair.left, pair.right] : [pair.right, pair.left];
    const options = sides.map(sideLabel);
    const optionSubs = sides.map((s) => `${s.zh} · ${s.mora}`);
    const answerIndex = sides[0].clip === target.clip ? 0 : 1;

    return {
      id: `pair-${idx}-${pair.id}-${target.clip}`,
      mode: "minimal-pair",
      prompt: `听音辨别（${pair.categoryLabel}）：选出你听到的读音`,
      cue: pair.focus,
      cueSub: "点击播放音频，专注听音拍与声带差别",
      audioClip: target.clip,
      audioOnly: true,
      options,
      optionSubs,
      answerIndex,
      answer: options[answerIndex],
      explanation: `正确答案是「${options[answerIndex]}」——${target.zh}。${pair.tip}`,
      compareClips: [
        { label: sideLabel(pair.left), clip: pair.left.clip },
        { label: sideLabel(pair.right), clip: pair.right.clip },
      ],
    };
  });
}

export function buildKanaLabQuiz(
  mode: KanaLabQuizMode,
  count = 10,
  rng: () => number = Math.random,
): KanaLabQuestion[] {
  const safeCount = Math.max(1, Math.min(20, Math.floor(count || 10)));
  if (mode === "confusable") return buildConfusableQuiz(safeCount, rng);
  if (mode === "minimal-pair") return buildMinimalPairQuiz(safeCount, rng);
  return buildCrossScriptQuiz(safeCount, rng);
}
