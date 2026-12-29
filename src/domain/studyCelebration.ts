// Pure Hoshikawa completion micro-encouragement domain module (zero DOM/Vue deps).
// Strictly aligned with docs/characters.md: 6 canonical cast members, exact speech registers
// (plain form for 1st-year peers Kohane/Yuzuha/Miori; polite form for Nanase/Hoshino/Kinoshita),
// zero legacy/OOC references.

export type CelebrationSpeakerId =
  | "kohane"
  | "yuzuha"
  | "miori"
  | "nanase"
  | "hoshino"
  | "kinoshita";

export type CelebrationTier = "perfect" | "steady" | "encourage";

export type CelebrationKind =
  | "quiz"
  | "drill"
  | "dojo"
  | "flash"
  | "daily"
  | "weak-target"
  | string;

export interface CelebrationCharacterMeta {
  readonly id: CelebrationSpeakerId;
  readonly speaker: string;
  readonly avatar: string;
  readonly register: "plain" | "polite";
}

export interface StudyCelebrationNote {
  readonly id: string;
  readonly speakerId: CelebrationSpeakerId;
  readonly speaker: string;
  readonly avatar: string;
  readonly tier: CelebrationTier;
  readonly jp: string;
  readonly zh: string;
}

export interface CompletionNoteInput {
  readonly kind?: CelebrationKind;
  readonly stage?: number;
  readonly score?: number;
  readonly total?: number;
  readonly streak?: number;
  readonly daySeed?: number;
}

export const CELEBRATION_CHARACTERS: readonly CelebrationCharacterMeta[] = [
  { id: "kohane", speaker: "心羽", avatar: "assets/avatar-kohane.jpg", register: "plain" },
  { id: "yuzuha", speaker: "柚葉", avatar: "assets/avatar-yuzuha.jpg", register: "plain" },
  { id: "miori", speaker: "美織", avatar: "assets/avatar-miori.jpg", register: "plain" },
  { id: "nanase", speaker: "七瀬先輩", avatar: "assets/avatar-nanase.jpg", register: "polite" },
  { id: "hoshino", speaker: "星野先生", avatar: "assets/avatar-hoshino.jpg", register: "polite" },
  { id: "kinoshita", speaker: "木下さん", avatar: "assets/avatar-kinoshita.jpg", register: "polite" },
] as const;

const CHARACTER_BY_ID: Readonly<Record<CelebrationSpeakerId, CelebrationCharacterMeta>> = {
  kohane: CELEBRATION_CHARACTERS[0],
  yuzuha: CELEBRATION_CHARACTERS[1],
  miori: CELEBRATION_CHARACTERS[2],
  nanase: CELEBRATION_CHARACTERS[3],
  hoshino: CELEBRATION_CHARACTERS[4],
  kinoshita: CELEBRATION_CHARACTERS[5],
};

function defineNote(
  speakerId: CelebrationSpeakerId,
  tier: CelebrationTier,
  jp: string,
  zh: string,
): StudyCelebrationNote {
  const meta = CHARACTER_BY_ID[speakerId];
  return {
    id: `${speakerId}-${tier}`,
    speakerId,
    speaker: meta.speaker,
    avatar: meta.avatar,
    tier,
    jp,
    zh,
  };
}

// 6 characters x 3 performance tiers = 18 canonical notes.
export const STUDY_CELEBRATION_NOTES: readonly StudyCelebrationNote[] = [
  // 心羽（高一・1-2班，元气直率、简体、用「わたし」）
  defineNote(
    "kohane",
    "perfect",
    "やったー！全部正解なんて、すごすぎ！この調子でどんどんいこう！",
    "太棒啦！居然全都答对了，厉害过头啦！保持这个势头继续冲！",
  ),
  defineNote(
    "kohane",
    "steady",
    "おつかれ！いい感じだったよ。ちょっとつまずいたとこも、次は絶対いけるって！",
    "辛苦啦！状态不错嘛。稍微卡壳的地方，下次肯定也能拿下！",
  ),
  defineNote(
    "kohane",
    "encourage",
    "全然だいじょうぶ！わたしも最初はよく間違えたし、もう一回だけやってみよう！",
    "完全没关系的！我一开始也经常出错呢，咱们再试一次吧！",
  ),

  // 柚葉（高一・1-2班，温柔细腻、护短、简体）
  defineNote(
    "yuzuha",
    "perfect",
    "わあ、全問正解だね！すごく丁寧に取り組んでいて、本当にえらいよ。",
    "哇，全都答对啦！你一直都这么认真，真的很了不起呢。",
  ),
  defineNote(
    "yuzuha",
    "steady",
    "おつかれさま。コツコツ続けられていて素敵だよ。少し休んで、温かい紅茶でも飲もうか。",
    "辛苦啦。能这样一点点坚持下来真好呀。歇一会儿，喝杯热红茶吧？",
  ),
  defineNote(
    "yuzuha",
    "encourage",
    "気にしなくていいよ。間違えたところが見つかると、次はぐっと覚えやすくなるから。",
    "不用在意哦。找到容易混淆的地方之后，下次反而更容易记住呢。",
  ),

  // 美織（高一・1-1班，轻声认真、已破壳对同伴用简体）
  defineNote(
    "miori",
    "perfect",
    "すごい……全部合ってたね。わたしも図書室で、もっと頑張ってみようかな。",
    "好厉害……全都答对了呢。我在图书室里，也要更努力试试看呀。",
  ),
  defineNote(
    "miori",
    "steady",
    "おつかれさま。静かに一歩ずつ進めるの、すごくいいと思うよ。",
    "辛苦啦。安安静静地一步一步往前走，我觉得这样特别好哦。",
  ),
  defineNote(
    "miori",
    "encourage",
    "焦らなくて大丈夫だよ。ゆっくり見直せば、きっと少しずつ慣れていくから。",
    "不用着急也没关系的。慢慢回头看一遍，一定会一点一点熟悉起来的。",
  ),

  // 七瀬先輩（高二・图书委员长，飒爽优雅略带调侃、敬体）
  defineNote(
    "nanase",
    "perfect",
    "お見事ですね。これなら図書室の少し難しい本も、そろそろ読みこなせそうですよ。",
    "真漂亮呢。照这个水平，图书室里稍微难一点的书说不定也能读下来了哦。",
  ),
  defineNote(
    "nanase",
    "steady",
    "お疲れさまです。なかなか手際がいいですね。少し肩の力を抜いていきましょう。",
    "辛苦啦。节奏把握得挺熟练的嘛。稍微放松一下肩膀，从容继续吧。",
  ),
  defineNote(
    "nanase",
    "encourage",
    "ふふ、つまずく日もありますよ。休んだあとに見返すと、意外とすっと入るものです。",
    "呵呵，谁都有卡壳的时候嘛。歇一歇再回来看，往往会意外地顺畅不少哦。",
  ),

  // 星野先生（1-2班班主任兼图书室负责老师，温和爱笑不说教、敬体）
  defineNote(
    "hoshino",
    "perfect",
    "よく頑張りましたね。毎日の積み重ねが、しっかり力になっていますよ。",
    "做得很棒呢。每天一点一滴的积累，正在扎扎实实地变成实力哦。",
  ),
  defineNote(
    "hoshino",
    "steady",
    "お疲れさまでした。無理のないペースで続けられるのが一番ですからね。",
    "辛苦啦。按自己舒服的节奏坚持下去才是最重要的呢。",
  ),
  defineNote(
    "hoshino",
    "encourage",
    "大丈夫ですよ。分からないところに気づけただけでも、今日は大きな前進です。",
    "没关系的哦。光是发现了还不熟的地方，今天就已经是很大一步前进了。",
  ),

  // 木下さん（喫茶店「ほしぞら」老板，温暖爽朗、敬体）
  defineNote(
    "kinoshita",
    "perfect",
    "おっ、全問正解ですか！いやあ素晴らしい、今日は特別なケーキでお祝いしたい気分ですね。",
    "噢，全对了吗！真了不起呀，今天都想端块特制蛋糕来庆祝一下了呢。",
  ),
  defineNote(
    "kinoshita",
    "steady",
    "お疲れさまです！いい集中力でしたね。ほっと一息ついて、コーヒーの香りでリフレッシュしましょう。",
    "辛苦啦！专注力真不错呢。松口气歇一会儿，闻着咖啡香缓一缓神吧。",
  ),
  defineNote(
    "kinoshita",
    "encourage",
    "気にしないでくださいね！コーヒーも練習も、じっくり時間をかけるほど味が深くなりますから。",
    "别放在心上呀！不管是冲咖啡还是练日语，越是耐着性子慢慢来，味道就越醇厚呢。",
  ),
] as const;

const NOTES_BY_TIER: Readonly<Record<CelebrationTier, readonly StudyCelebrationNote[]>> = {
  perfect: STUDY_CELEBRATION_NOTES.filter((n) => n.tier === "perfect"),
  steady: STUDY_CELEBRATION_NOTES.filter((n) => n.tier === "steady"),
  encourage: STUDY_CELEBRATION_NOTES.filter((n) => n.tier === "encourage"),
};

function resolveTier(score: number, total: number): CelebrationTier {
  if (!Number.isFinite(total) || total <= 0) return "steady";
  const safeScore = Number.isFinite(score) ? Math.max(0, Math.min(total, score)) : 0;
  if (safeScore >= total) return "perfect";
  if (safeScore / total >= 0.6) return "steady";
  return "encourage";
}

function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function currentLocalDaySeed(): number {
  const now = new Date();
  return now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
}

/**
 * Deterministically pick a gentle Hoshikawa completion note for a finished study session.
 */
export function pickCompletionNote(
  input: CompletionNoteInput = {},
): StudyCelebrationNote {
  const kind = String(input.kind || "quiz");
  const stage = Number.isInteger(input.stage) ? Number(input.stage) : 0;
  const score = Number.isFinite(input.score) ? Number(input.score) : 0;
  const total = Number.isFinite(input.total) ? Number(input.total) : 0;
  const streak = Number.isFinite(input.streak) ? Math.max(0, Math.floor(Number(input.streak))) : 0;
  const daySeed = Number.isFinite(input.daySeed)
    ? Math.floor(Number(input.daySeed))
    : currentLocalDaySeed();

  const tier = resolveTier(score, total);
  const bucket = NOTES_BY_TIER[tier];
  const idx =
    hashSeed(`${kind}|${stage}|${score}|${total}|${streak}|${daySeed}`) %
    bucket.length;
  return bucket[idx];
}

export const StudyCelebration = {
  CHARACTERS: CELEBRATION_CHARACTERS,
  NOTES: STUDY_CELEBRATION_NOTES,
  pickCompletionNote,
};
