// Pure deterministic audio mapper for authored N4/N3/N2 course packs.
// Zero node:*, DOM, window, or Vue dependencies so both Vite and Node tests execute it cleanly.

export type LevelVoiceRef = "reader" | "a" | "b" | number;
export type LevelClipKind = "dialogue" | "reading" | "example" | "quiz";

export interface LevelAudioClipEntry {
  key: string;
  jp: string;
  voice: LevelVoiceRef;
  actor: number;
  kind: LevelClipKind;
  logicalKeys: string[];
}

export interface LevelAudioMapResult {
  audio: Record<string, [string, LevelVoiceRef]>;
  clips: LevelAudioClipEntry[];
}

const DEFAULT_ACTOR_IDS = {
  reader: 2,
  a: 8,
  b: 10,
} as const;

const CAST_VOICE_MAP: Record<string, LevelVoiceRef> = {
  kohane: "a",
  yuzuha: "b",
  nanase: 2,
  miori: 46,
  teacher_f: 20,
  shopkeeper: 13,
  心羽: "a",
  "心羽・柚葉": "a",
  "心羽・柚葉・美織": "a",
  柚叶: "b",
  柚葉: "b",
  七濑学姐: 2,
  七瀬学姐: 2,
  七濑: 2,
  七瀬: 2,
  学姐: 2,
  "七濑学姐・柚叶": 2,
  美织: 46,
  美織: 46,
  美织学妹: 46,
  美織学妹: 46,
  星野老师: 20,
  星野先生: 20,
  来访的星野老师: 20,
  老师: 20,
  先生: 20,
  事务室老师: 20,
  木下先生: 13,
  木下老板: 13,
  木下: 13,
  木下さん: 13,
  木下店长: 13,
  店长: 13,
};

const GUEST_VOICE_MAP: Record<string, LevelVoiceRef> = {
  甲: "a",
  乙: "b",
  A: "a",
  B: "b",
  女: "a",
  男: 11,
  女店员: 14,
  店员: 14,
  书店店员: 14,
  书店客人: 11,
  医生: 11,
  男老师: 11,
  打工店长: 13,
  印刷所の課長: 13,
  印刷所の担当: 11,
  印刷厂职员: 11,
  来校指导的印刷厂负责人: 13,
  图书室管理员: 20,
  ケン: 11,
  健: 11,
  客人: 11,
  外国朋友: 11,
  同校同学: 14,
  同桌: 14,
  新朋友: 14,
  コウキ: 11,
  タカ: 11,
  ハルト: 11,
  ユウト: 11,
  リク: 11,
  ツバサ: 11,
  亮: 11,
  优: 11,
  俊: 11,
  圭: 11,
  康太: 11,
  拓: 11,
  森: 11,
  陆: 11,
  男同学: 11,
  男の子: 11,
  中学生の男の子: 11,
  母: 20,
  男性の客: 11,
  来場の男性: 11,
  带着妻子和儿子来参观的来宾: 11,
  访客: 11,
  来宾: 11,
  台下来宾: 11,
  社区来宾: 11,
  游客: 11,
  路人: 11,
  お客さん: 11,
  観客Ａ: 14,
  観客Ｂ: 11,
  サキ: "a",
  リナ: "a",
  结衣: "a",
  奈奈: "a",
  优奈: "a",
  枫: "a",
  花: "a",
  葵: "a",
  阳菜: "a",
  メイ: "b",
  マヤ: "b",
  ノア: "b",
  明里: "b",
  桃: "b",
  直绪: "b",
  真耶: "b",
  空: "b",
  美纪: "b",
  莲: 11,
  友: "b",
  同伴: "b",
  マヤ先輩: 2,
  新同学: 2,
  新来的兼职同学: 14,
  同班同学: 2,
  同班好友: "b",
  同班朋友: "b",
  外国留学生朋友: 14,
  朋友: "b",
  同学: 2,
  学生: 2,
  女性の客: 14,
  来場の女性: 14,
  来店女客人: 14,
  感冒的同学: "b",
  好朋友: "b",
  委员: 14,
  係: 14,
  司会: "a",
  大輝: 11,
  美咲: 14,
  健太: 11,
  陽向: 11,
  結衣: 14,
  彩花: 14,
  蓮: 11,
  芽衣: 14,
  陸: 11,
  翔太: 11,
  琴音: 14,
  顾问老师: 20,
  参观来宾: 11,
  活动主办方工作人员: 11,
  影院工作人员: 14,
  リン: 14,
  琳: 14,
  駅員: 11,
  店主: 11,
  staff_m: 11,
  馆员: 11,
  館員: 11,
  "星川印刷所・田村さん": 11,
  田村さん: 11,
  来访客人: 11,
  客: 11,
  同龄好友: "b",
  同龄搭档: "b",
  焦急的同级好友: "b",
  来关心进度的同班好友: "b",
  后辈: 46,
};

function normalizeSpeaker(raw: string): string {
  return raw
    .replace(/（[^）]*）/g, "")
    .replace(/・(?:普通形|敬体|简体|礼貌体|敬语|校门口|会场|舞台|礼貌请求鼓励)$/g, "")
    .replace(/・[^・]+$/g, (m, _offset, str: string) =>
      CAST_VOICE_MAP[str.trim()] != null ? m : "",
    )
    .trim();
}

function resolveKnownCast(text: string): LevelVoiceRef | null {
  if (/心羽/.test(text)) return "a";
  if (/柚[叶葉]/.test(text)) return "b";
  if (/七[濑瀬]/.test(text)) return 2;
  if (/美[织織]/.test(text)) return 46;
  if (/星野/.test(text)) return 20;
  if (/木下/.test(text)) return 13;
  return null;
}

export function resolveLevelSpeakerVoice(raw?: string | number | null): LevelVoiceRef {
  if (typeof raw === "number" && Number.isInteger(raw) && raw >= 0) {
    return raw;
  }
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return "reader";
  if (CAST_VOICE_MAP[trimmed] != null) return CAST_VOICE_MAP[trimmed];
  if (GUEST_VOICE_MAP[trimmed] != null) return GUEST_VOICE_MAP[trimmed];
  const paren = trimmed.match(/（([^）]+)）/);
  if (paren) {
    const pName = paren[1].trim();
    if (CAST_VOICE_MAP[pName] != null) return CAST_VOICE_MAP[pName];
    if (GUEST_VOICE_MAP[pName] != null) return GUEST_VOICE_MAP[pName];
  }
  const parts = trimmed.split("・").map((p) => p.trim()).filter(Boolean);
  for (let i = parts.length - 1; i >= 0; i--) {
    if (CAST_VOICE_MAP[parts[i]] != null) return CAST_VOICE_MAP[parts[i]];
    if (GUEST_VOICE_MAP[parts[i]] != null) return GUEST_VOICE_MAP[parts[i]];
  }
  const norm = normalizeSpeaker(trimmed);
  if (CAST_VOICE_MAP[norm] != null) return CAST_VOICE_MAP[norm];
  if (GUEST_VOICE_MAP[norm] != null) return GUEST_VOICE_MAP[norm];
  const byCast = resolveKnownCast(trimmed);
  if (byCast != null) return byCast;
  if (/男|父|兄|課長|部長|店長|先生|駅員|館員|客/.test(trimmed)) return 11;
  if (/女|母|姉|店員|スタッフ|係|司会/.test(trimmed)) return 14;
  return "reader";
}

export function voiceRefToActor(ref: LevelVoiceRef): number {
  if (ref === "reader") return DEFAULT_ACTOR_IDS.reader;
  if (ref === "a") return DEFAULT_ACTOR_IDS.a;
  if (ref === "b") return DEFAULT_ACTOR_IDS.b;
  return Number(ref);
}

// Deterministic dual 32-bit FNV-1a hash producing digits-only clip IDs
// strictly matching CourseAudio.java allowlist: [lkpsg][0-9]+-[0-9]+.mp3
export function hashClipKey(text: string): string {
  const input = String(text ?? "");
  let h1 = 0x811c9dc5;
  let h2 = 0x050c5d1f;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
    h2 = ((h2 << 13) | (h2 >>> 19)) >>> 0;
  }
  // Final avalanche mix
  h1 ^= h1 >>> 16;
  h1 = Math.imul(h1, 0x7feb352d);
  h1 ^= h1 >>> 15;
  h1 = Math.imul(h1, 0x846ca68b);
  h1 ^= h1 >>> 16;
  h2 ^= h2 >>> 16;
  h2 = Math.imul(h2, 0xc2b2ae35);
  h2 ^= h2 >>> 13;
  const hi = (h1 >>> 0).toString(10);
  const lo = (h2 >>> 0).toString(10);
  return `s${hi}-${lo}`;
}

export function buildLevelAudioMap(params: {
  prefix: string;
  stories: ReadonlyArray<any>;
  papers?: ReadonlyArray<any>;
  reviews?: ReadonlyArray<any>;
}): LevelAudioMapResult {
  const { prefix, stories, papers = [], reviews = [] } = params;
  const audio: Record<string, [string, LevelVoiceRef]> = {};
  const byClip = new Map<string, LevelAudioClipEntry>();

  const register = (
    logicalId: string,
    rawJp: unknown,
    voice: LevelVoiceRef,
    kind: LevelClipKind,
  ) => {
    const jp = String(rawJp ?? "").trim();
    if (!jp) return;
    const actor = voiceRefToActor(voice);
    const key = hashClipKey(`${actor}|${kind}|${jp}`);
    const fullLogical = `${prefix}${logicalId}`;
    audio[fullLogical] = [key, voice];
    const existing = byClip.get(key);
    if (existing) {
      if (!existing.logicalKeys.includes(fullLogical)) {
        existing.logicalKeys.push(fullLogical);
      }
      return;
    }
    byClip.set(key, {
      key,
      jp,
      voice,
      actor,
      kind,
      logicalKeys: [fullLogical],
    });
  };

  for (let s = 0; s < stories.length; s++) {
    const story = stories[s];
    if (!story) continue;
    const slot = s % 6;
    if (slot < 3) {
      const lines: ReadonlyArray<any> = story.lines || [];
      const roles: ReadonlyArray<string> = story.roles || [];
      for (let j = 0; j < lines.length; j++) {
        const line = lines[j];
        const jp = Array.isArray(line) ? line[0] : line?.jp;
        const voice = resolveLevelSpeakerVoice(roles[j]);
        register(`s${s}-${j}`, jp, voice, "dialogue");
      }
      const rules: ReadonlyArray<any> = story.rules || [];
      for (let k = 0; k < rules.length; k++) {
        const examples: ReadonlyArray<any> = rules[k]?.examples || [];
        for (let j = 0; j < examples.length; j++) {
          const ex = examples[j];
          const jp = Array.isArray(ex) ? ex[0] : ex?.jp;
          register(`e${s}-${k}-${j}`, jp, "reader", "example");
        }
      }
    } else if (slot === 3) {
      const lines: ReadonlyArray<any> = story.lines || [];
      for (let j = 0; j < lines.length; j++) {
        const line = lines[j];
        const jp = Array.isArray(line) ? line[0] : line?.jp;
        register(`s${s}-${j}`, jp, "reader", "reading");
      }
    } else if (slot === 4) {
      const lines: ReadonlyArray<any> = story.lines || [];
      const roles: ReadonlyArray<string> = story.roles || [];
      for (let j = 0; j < lines.length; j++) {
        const line = lines[j];
        const jp = Array.isArray(line) ? line[0] : line?.jp;
        const voice = resolveLevelSpeakerVoice(roles[j]);
        register(`s${s}-${j}`, jp, voice, "dialogue");
      }
    }
  }

  for (let lessonIdx = 0; lessonIdx < papers.length; lessonIdx++) {
    const questions: ReadonlyArray<any> = papers[lessonIdx]?.questions || [];
    for (let k = 0; k < questions.length; k++) {
      const turns: ReadonlyArray<any> = questions[k]?.turns || [];
      const code = (lessonIdx * 6 + 4) * 20 + k;
      for (let j = 0; j < turns.length; j++) {
        const turn = turns[j];
        const voice = resolveLevelSpeakerVoice(turn?.voice ?? turn?.speaker ?? turn?.role);
        register(`t${code}-${j}`, turn?.jp, voice, "quiz");
      }
    }
  }

  for (let unitIdx = 0; unitIdx < reviews.length; unitIdx++) {
    const questions: ReadonlyArray<any> = reviews[unitIdx]?.questions || [];
    for (let k = 0; k < questions.length; k++) {
      const turns: ReadonlyArray<any> = questions[k]?.turns || [];
      const code = (unitIdx * 6 + 5) * 20 + k;
      for (let j = 0; j < turns.length; j++) {
        const turn = turns[j];
        const voice = resolveLevelSpeakerVoice(turn?.voice ?? turn?.speaker ?? turn?.role);
        register(`t${code}-${j}`, turn?.jp, voice, "quiz");
      }
    }
  }

  return {
    audio,
    clips: [...byClip.values()],
  };
}
