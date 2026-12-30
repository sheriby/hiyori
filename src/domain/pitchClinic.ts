// Pure Pitch Accent Clinic domain module — zero DOM, Vue, Pinia, or storage dependencies.
// Built exclusively on verified N5 SBV2 MP3 clips in assets/n5-audio.json & src/data/pitch.json.

export type PitchClassKey = "heiban" | "atamadaka" | "nakadaka" | "odaka";
export type AudiblePitchClassKey = "heiban" | "atamadaka" | "nakadaka";
export type PitchQuizKind = "homophone" | "pitch-class" | "odaka-particle";

export interface PitchSampleWord {
  readonly word: string;
  readonly kana: string;
  readonly zh: string;
  readonly accent: number;
  readonly moraCount: number;
  readonly contourText: string;
  readonly clip: string;
}

export interface PitchClassGuide {
  readonly key: PitchClassKey;
  readonly label: string;
  readonly badge: string;
  readonly contour: string;
  readonly desc: string;
  readonly samples: readonly PitchSampleWord[];
}

export interface PitchHomophoneSide {
  readonly word: string;
  readonly kana: string;
  readonly zh: string;
  readonly accent: number;
  readonly pitchClass: PitchClassKey;
  readonly pattern: string;
  readonly clip: string;
}

export interface PitchHomophonePair {
  readonly id: string;
  readonly reading: string;
  readonly title: string;
  readonly tip: string;
  readonly listenCue: string;
  readonly audibleInIsolation: boolean;
  readonly left: PitchHomophoneSide;
  readonly right: PitchHomophoneSide;
}

export interface PitchClinicCompareClip {
  readonly label: string;
  readonly clip: string;
}

export interface PitchClinicQuestion {
  readonly id: string;
  readonly kind: PitchQuizKind;
  readonly prompt: string;
  readonly cue: string;
  readonly cueSub: string;
  readonly audioClip: string;
  readonly audioOnly: boolean;
  readonly options: readonly string[];
  readonly optionSubs?: readonly string[];
  readonly answerIndex: number;
  readonly answer: string;
  readonly explanation: string;
  readonly compareClips: readonly PitchClinicCompareClip[];
  readonly pitchInfo: {
    readonly word: string;
    readonly kana: string;
    readonly accent: number;
    readonly zh: string;
  };
}

// Four Tokyo Standard Japanese pitch accent classes, each illustrated with 4 audited N5 SBV2 clips.
export const PITCH_CLASS_GUIDES: readonly PitchClassGuide[] = [
  {
    key: "heiban",
    label: "平板型",
    badge: "⓪",
    contour: "低 → 高 → 高（接助词也不降）",
    desc: "第 1 拍低，第 2 拍升高后一路平展，后面接「が・は・を」也不会降调，是日语占比最高的调型。",
    samples: [
      { word: "学校", kana: "がっこう", zh: "学校", accent: 0, moraCount: 4, contourText: "が(低)っ(高)こ(高)う(高)", clip: "w158" },
      { word: "友達", kana: "ともだち", zh: "朋友", accent: 0, moraCount: 4, contourText: "と(低)も(高)だ(高)ち(高)", clip: "w438" },
      { word: "電車", kana: "でんしゃ", zh: "电车", accent: 0, moraCount: 3, contourText: "で(低)ん(高)しゃ(高)", clip: "w411" },
      { word: "風", kana: "かぜ", zh: "风", accent: 0, moraCount: 2, contourText: "か(低)ぜ(高)", clip: "w154" },
    ],
  },
  {
    key: "atamadaka",
    label: "頭高型",
    badge: "①",
    contour: "高↓ → 低 → 低（首拍最高立刻降）",
    desc: "第 1 拍高扬，第 2 拍起立刻跌落并保持低平，抓住首拍「先高后落」的落差感最容易分辨。",
    samples: [
      { word: "天気", kana: "てんき", zh: "天气", accent: 1, moraCount: 3, contourText: "て(高↓)ん(低)き(低)", clip: "w409" },
      { word: "家族", kana: "かぞく", zh: "家人", accent: 1, moraCount: 3, contourText: "か(高↓)ぞ(低)く(低)", clip: "w156" },
      { word: "音楽", kana: "おんがく", zh: "音乐", accent: 1, moraCount: 4, contourText: "お(高↓)ん(低)が(低)く(低)", clip: "w136" },
      { word: "猫", kana: "ねこ", zh: "猫", accent: 1, moraCount: 2, contourText: "ね(高↓)こ(低)", clip: "w473" },
    ],
  },
  {
    key: "nakadaka",
    label: "中高型",
    badge: "②〜",
    contour: "低 → 高↓ → 低（中间隆起再落下）",
    desc: "第 1 拍低、第 2 拍升高，在词中核拍之后跌落，形成清晰的「山峰」高低起伏（3 拍及以上词）。",
    samples: [
      { word: "食べる", kana: "たべる", zh: "吃", accent: 2, moraCount: 3, contourText: "た(低)べ(高↓)る(低)", clip: "w368" },
      { word: "先生", kana: "せんせい", zh: "老师", accent: 3, moraCount: 4, contourText: "せ(低)ん(高)せ(高↓)い(低)", clip: "w334" },
      { word: "卵", kana: "たまご", zh: "鸡蛋", accent: 2, moraCount: 3, contourText: "た(低)ま(高↓)ご(低)", clip: "w369" },
      { word: "図書館", kana: "としょかん", zh: "图书馆", accent: 2, moraCount: 4, contourText: "と(低)しょ(高↓)か(低)ん(低)", clip: "w429" },
    ],
  },
  {
    key: "odaka",
    label: "尾高型",
    badge: "ⓝ",
    contour: "低 → 高 → 高↓（接助词立刻降）",
    desc: "音调核落在最后一拍：单念时与平板型接近，但后接助词「が・は・を」时助词立即降调。",
    samples: [
      { word: "山", kana: "やま", zh: "山", accent: 2, moraCount: 2, contourText: "や(低)ま(高↓)", clip: "w629" },
      { word: "男", kana: "おとこ", zh: "男性", accent: 3, moraCount: 3, contourText: "お(低)と(高)こ(高↓)", clip: "w114" },
      { word: "頭", kana: "あたま", zh: "头", accent: 3, moraCount: 3, contourText: "あ(低)た(高)ま(高↓)", clip: "w18" },
      { word: "妹", kana: "いもうと", zh: "妹妹", accent: 4, moraCount: 4, contourText: "い(低)も(高)う(高)と(高↓)", clip: "w67" },
    ],
  },
];

// Seven textbook minimal homophone pairs backed 1:1 by verified N5 SBV2 clips & src/data/pitch.json.
export const PITCH_HOMOPHONE_PAIRS: readonly PitchHomophonePair[] = [
  {
    id: "ame",
    reading: "あめ",
    title: "飴 ⓪ vs 雨 ①",
    tip: "「雨」如雨滴从高处落下（① 高→低）；「飴（糖果）」含在口中绵长平扬（⓪ 低→高）。",
    listenCue: "专注听第一拍是高起落下，还是低起抬升",
    audibleInIsolation: true,
    left: { word: "飴", kana: "あめ", zh: "糖果", accent: 0, pitchClass: "heiban", pattern: "低→高（⓪ 平板）", clip: "w35" },
    right: { word: "雨", kana: "あめ", zh: "雨水", accent: 1, pitchClass: "atamadaka", pattern: "高↓→低（① 頭高）", clip: "w36" },
  },
  {
    id: "hashi",
    reading: "はし",
    title: "箸 ① vs 橋 ②",
    tip: "拿「箸（筷子）」手势自上而下（① 高→低）；走上「橋（桥）」由低向高拱起（② 低→高，接助词降）。",
    listenCue: "专注听第一拍是高起落下，还是低起抬升",
    audibleInIsolation: true,
    left: { word: "箸", kana: "はし", zh: "筷子", accent: 1, pitchClass: "atamadaka", pattern: "高↓→低（① 頭高）", clip: "w488" },
    right: { word: "橋", kana: "はし", zh: "桥", accent: 2, pitchClass: "odaka", pattern: "低→高↓（② 尾高）", clip: "w489" },
  },
  {
    id: "hana",
    reading: "はな",
    title: "鼻 ⓪ vs 花 ②",
    tip: "单念同为低→高，真正分界在接助词时：「鼻が」平直不降（⓪），「花が」在助词「が」处立刻降调（②）。",
    listenCue: "两词单念均低→高，真正区别在后接助词「が」时是否降调",
    audibleInIsolation: false,
    left: { word: "鼻", kana: "はな", zh: "鼻子", accent: 0, pitchClass: "heiban", pattern: "低→高（⓪ 平板）", clip: "w502" },
    right: { word: "花", kana: "はな", zh: "花朵", accent: 2, pitchClass: "odaka", pattern: "低→高↓（② 尾高）", clip: "w501" },
  },
  {
    id: "kiru",
    reading: "きる",
    title: "着る ⓪ vs 切る ①",
    tip: "「切る（切）」手起刀落果断下切（① 高→低）；「着る（穿衣）」动作柔和顺抬（⓪ 低→高）。",
    listenCue: "专注听第一拍是高起落下，还是低起抬升",
    audibleInIsolation: true,
    left: { word: "着る", kana: "きる", zh: "穿（上衣）", accent: 0, pitchClass: "heiban", pattern: "低→高（⓪ 平板）", clip: "w197" },
    right: { word: "切る", kana: "きる", zh: "切", accent: 1, pitchClass: "atamadaka", pattern: "高↓→低（① 頭高）", clip: "w196" },
  },
  {
    id: "haru",
    reading: "はる",
    title: "貼る ⓪ vs 春 ①",
    tip: "季节名词「春」首拍高亮再回落（① 高→低）；动词「貼る（粘贴）」低起平稳上扬（⓪ 低→高）。",
    listenCue: "专注听第一拍是高起落下，还是低起抬升",
    audibleInIsolation: true,
    left: { word: "貼る", kana: "はる", zh: "粘贴", accent: 0, pitchClass: "heiban", pattern: "低→高（⓪ 平板）", clip: "w508" },
    right: { word: "春", kana: "はる", zh: "春天", accent: 1, pitchClass: "atamadaka", pattern: "高↓→低（① 頭高）", clip: "w507" },
  },
  {
    id: "atsui",
    reading: "あつい",
    title: "厚い ⓪ vs 暑い ②",
    tip: "「厚い（厚）」后两拍沉稳平高（⓪ 低→高→高）；「暑い（炎热）」中间「つ」顶峰后跌落（② 低→高↓→低）。",
    listenCue: "两词均低起抬升，专注听尾拍「い」是保持高平还是明显跌落",
    audibleInIsolation: true,
    left: { word: "厚い", kana: "あつい", zh: "厚的", accent: 0, pitchClass: "heiban", pattern: "低→高→高（⓪ 平板）", clip: "w21" },
    right: { word: "暑い", kana: "あつい", zh: "炎热的", accent: 2, pitchClass: "nakadaka", pattern: "低→高↓→低（② 中高）", clip: "w22" },
  },
  {
    id: "fuku",
    reading: "ふく",
    title: "吹く ① vs 服 ②",
    tip: "首拍「ふ」常发生母音无声化，建议交替点听对比第二拍「く」的高低：「吹く」① 偏低落，「服」② 明显高起（接助词降）。",
    listenCue: "首拍「ふ」常发生母音无声化，专注听第二拍「く」是低落还是高起",
    audibleInIsolation: false,
    left: { word: "吹く", kana: "ふく", zh: "吹", accent: 1, pitchClass: "atamadaka", pattern: "高↓→低（① 頭高）", clip: "w539" },
    right: { word: "服", kana: "ふく", zh: "衣服", accent: 2, pitchClass: "odaka", pattern: "低→高↓（② 尾高）", clip: "w540" },
  },
];

// Deduplicated clip inventory for automated manifest & pitch.json verification gates.
export const ALL_PITCH_CLINIC_CLIPS: readonly string[] = Array.from(
  new Set([
    ...PITCH_CLASS_GUIDES.flatMap((g) => g.samples.map((s) => s.clip)),
    ...PITCH_HOMOPHONE_PAIRS.flatMap((p) => [p.left.clip, p.right.clip]),
  ]),
);

// Only the 3 single-word audibly distinct classes participate in blind citation-form listening.
// Odaka (尾高型) is neutralized with Heiban in isolation and tested via explicit particle-drop questions.
const AUDIBLE_CLASS_OPTIONS: Record<AudiblePitchClassKey, { label: string; sub: string }> = {
  heiban: { label: "平板型 ⓪", sub: "低 → 高 → 高（词内无降调）" },
  atamadaka: { label: "頭高型 ①", sub: "高↓ → 低 → 低（首拍立刻降）" },
  nakadaka: { label: "中高型 ②〜", sub: "低 → 高↓ → 低（词中先升后降）" },
};

const CIRCLED_NUM = ["⓪", "①", "②", "③", "④", "⑤"];

function shuffleWith<T>(list: readonly T[], rng: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function formatWordZh(word: string, zh: string): string {
  return word === zh ? word : `${word}（${zh}）`;
}

function makeHomophoneQuestion(pair: PitchHomophonePair, idx: number, rng: () => number): PitchClinicQuestion {
  const target = rng() < 0.5 ? pair.left : pair.right;
  const sides = rng() < 0.5 ? [pair.left, pair.right] : [pair.right, pair.left];
  const options = sides.map((s) => formatWordZh(s.word, s.zh));
  const optionSubs = sides.map((s) => s.kana);
  const answerIndex = sides[0].clip === target.clip ? 0 : 1;

  return {
    id: `pitch-homo-${idx}-${pair.id}-${target.clip}`,
    kind: "homophone",
    prompt: `听真声辨同音异调（${pair.reading}）：选出你听到的词`,
    cue: `${pair.reading} · ${pair.left.word} / ${pair.right.word}`,
    cueSub: pair.listenCue,
    audioClip: target.clip,
    audioOnly: true,
    options,
    optionSubs,
    answerIndex,
    answer: options[answerIndex],
    explanation: `答案是「${formatWordZh(target.word, target.zh)}」—— ${target.pattern}。${pair.tip}`,
    compareClips: [
      { label: formatWordZh(pair.left.word, pair.left.zh), clip: pair.left.clip },
      { label: formatWordZh(pair.right.word, pair.right.zh), clip: pair.right.clip },
    ],
    pitchInfo: {
      word: target.word,
      kana: target.kana,
      accent: target.accent,
      zh: target.zh,
    },
  };
}

function makePitchClassQuestion(
  guide: PitchClassGuide & { readonly key: AudiblePitchClassKey },
  sample: PitchSampleWord,
  idx: number,
  rng: () => number,
): PitchClinicQuestion {
  const keys = shuffleWith<AudiblePitchClassKey>(["heiban", "atamadaka", "nakadaka"], rng);
  const options = keys.map((k) => AUDIBLE_CLASS_OPTIONS[k].label);
  const optionSubs = keys.map((k) => AUDIBLE_CLASS_OPTIONS[k].sub);
  const answerIndex = keys.indexOf(guide.key);

  return {
    id: `pitch-cls-${idx}-${guide.key}-${sample.clip}`,
    kind: "pitch-class",
    prompt: "听真声辨词内高低轮廓：这个词属于哪种调型？",
    cue: `${sample.word}（${sample.kana}）`,
    cueSub: `${sample.zh} · 听词内是否降调（无降调=平板、首拍降=頭高、词中降=中高）`,
    audioClip: sample.clip,
    audioOnly: true,
    options,
    optionSubs,
    answerIndex,
    answer: options[answerIndex],
    explanation: `「${sample.word}（${sample.kana}）」为${guide.label} ${guide.badge}：${sample.contourText}。${guide.desc}`,
    compareClips: [{ label: `${sample.word}（${sample.kana}）`, clip: sample.clip }],
    pitchInfo: {
      word: sample.word,
      kana: sample.kana,
      accent: sample.accent,
      zh: sample.zh,
    },
  };
}

interface OdakaSeed {
  readonly word: string;
  readonly kana: string;
  readonly zh: string;
  readonly accent: number;
  readonly clip: string;
}

function makeOdakaParticleQuestion(item: OdakaSeed, idx: number, rng: () => number): PitchClinicQuestion {
  const badge = CIRCLED_NUM[item.accent] || `${item.accent}型`;
  const choices = shuffleWith(
    [
      {
        correct: true,
        label: "词尾保持高音，接助词「が」时立即跌落",
        sub: `${item.kana}（低→高↓）＋ が（低）`,
      },
      {
        correct: false,
        label: "词尾与助词「が」一直保持高平不降",
        sub: "平板型 ⓪ 接助词时的走向",
      },
      {
        correct: false,
        label: "第一拍最高，从第二拍起就一路低落",
        sub: "頭高型 ① 的高低走向",
      },
    ],
    rng,
  );
  const answerIndex = choices.findIndex((c) => c.correct);

  return {
    id: `pitch-odaka-${idx}-${item.clip}`,
    kind: "odaka-particle",
    prompt: "尾高型接助词辨析：后接助词「が」时，高低走向是哪一种？",
    cue: `${item.word} ＋ が`,
    cueSub: `尾高型「${item.word}（${item.kana}）${badge}」· 可点听原词参考音`,
    audioClip: item.clip,
    audioOnly: false,
    options: choices.map((c) => c.label),
    optionSubs: choices.map((c) => c.sub),
    answerIndex,
    answer: choices[answerIndex].label,
    explanation: `「${item.word}（${item.kana}）」为尾高型 ${badge}，核拍落在词尾第 ${item.accent} 拍：单念时呈低→高，接助词「が」组成「${item.word}が」时，助词「が」立即跌落。`,
    compareClips: [{ label: formatWordZh(item.word, item.zh), clip: item.clip }],
    pitchInfo: {
      word: item.word,
      kana: item.kana,
      accent: item.accent,
      zh: item.zh,
    },
  };
}

/**
 * Generate a phonetically rigorous pitch clinic quiz:
 *  - Homophone blind listening (5 starkly audible pairs: 飴/雨, 箸/橋, 着る/切る, 貼る/春, 厚い/暑い)
 *  - Citation-form 3-way pitch contour listening (平板 ⓪ / 頭高 ① / 中高 ②〜, never pitting 平板 vs 尾高 in isolation)
 *  - Explicit Odaka + particle 「が」 drop discrimination (audioOnly: false)
 */
export function buildPitchClinicQuiz(
  count = 10,
  rng: () => number = Math.random,
): PitchClinicQuestion[] {
  const safeCount = Math.max(1, Math.min(20, Math.floor(count || 10)));
  const audiblePairs = shuffleWith(
    PITCH_HOMOPHONE_PAIRS.filter((p) => p.audibleInIsolation),
    rng,
  );
  const homoCount = Math.min(audiblePairs.length, Math.max(1, Math.round(safeCount * 0.5)));
  const odakaCount = safeCount >= 5 ? Math.min(2, Math.max(1, Math.round(safeCount * 0.2))) : 0;
  const classCount = Math.max(0, safeCount - homoCount - odakaCount);

  const homoQuestions = audiblePairs
    .slice(0, homoCount)
    .map((pair, idx) => makeHomophoneQuestion(pair, idx, rng));

  const audibleGuides = PITCH_CLASS_GUIDES.filter(
    (g): g is PitchClassGuide & { readonly key: AudiblePitchClassKey } => g.key !== "odaka",
  );
  const classBuckets = shuffleWith(audibleGuides, rng).map((guide) => ({
    guide,
    samples: shuffleWith(guide.samples, rng),
  }));
  const classQuestions: PitchClinicQuestion[] = [];
  let round = 0;
  while (classQuestions.length < classCount) {
    let added = false;
    for (const bucket of classBuckets) {
      if (round < bucket.samples.length && classQuestions.length < classCount) {
        classQuestions.push(
          makePitchClassQuestion(bucket.guide, bucket.samples[round], classQuestions.length, rng),
        );
        added = true;
      }
    }
    if (!added) break;
    round++;
  }

  const odakaGuide = PITCH_CLASS_GUIDES.find((g) => g.key === "odaka");
  const hanaPair = PITCH_HOMOPHONE_PAIRS.find((p) => p.id === "hana");
  const odakaSeeds: OdakaSeed[] = [
    ...(odakaGuide?.samples || []).map((s) => ({
      word: s.word,
      kana: s.kana,
      zh: s.zh,
      accent: s.accent,
      clip: s.clip,
    })),
    ...(hanaPair
      ? [{
          word: hanaPair.right.word,
          kana: hanaPair.right.kana,
          zh: hanaPair.right.zh,
          accent: hanaPair.right.accent,
          clip: hanaPair.right.clip,
        }]
      : []),
  ];
  const odakaQuestions = shuffleWith(odakaSeeds, rng)
    .slice(0, odakaCount)
    .map((seed, idx) => makeOdakaParticleQuestion(seed, idx, rng));

  return shuffleWith([...homoQuestions, ...classQuestions, ...odakaQuestions], rng);
}
