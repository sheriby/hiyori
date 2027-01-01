// Pure builder converting N4 lesson manuscripts into the standard COURSE_PACKS[1] shape
// so N4 reuses 100% of N5's existing UI, study flow, reader, grammar sheet, and quiz engine.
import { N4_U01 } from "./units/u01.ts";
import { N4_U02 } from "./units/u02.ts";
import { N4_U03 } from "./units/u03.ts";
import { N4_U04 } from "./units/u04.ts";
import { N4_U05 } from "./units/u05.ts";
import { N4_U06 } from "./units/u06.ts";
import { N4_U07 } from "./units/u07.ts";
import { N4_U08 } from "./units/u08.ts";
import { N4_U09 } from "./units/u09.ts";
import { N4_U10 } from "./units/u10.ts";
import { N4_U11 } from "./units/u11.ts";
import { N4_U12 } from "./units/u12.ts";
import { N4_LEVEL_GUIDE } from "./grammar/index.ts";
import { N4_REVIEWS } from "./reviews/index.ts";
import { registerLevelGuide } from "../../grammarGuide/index.ts";
import { extractGrammarHighlights } from "../../grammarHighlight.ts";
import { buildLevelAudioMap } from "../shared/levelAudioMap.ts";
import type { N4ReadingPassage, N4Unit } from "./types.ts";

const N4_LESSONS: N4Unit[] = [
  N4_U01,
  N4_U02,
  N4_U03,
  N4_U04,
  N4_U05,
  N4_U06,
  N4_U07,
  N4_U08,
  N4_U09,
  N4_U10,
  N4_U11,
  N4_U12,
];

const RUBY_RE = /\{([^|{}]+)\|([^{}]+)\}/g;

function stripRuby(s: string): string {
  return String(s || "").replace(RUBY_RE, "$1");
}

function parseWordId(id: string): number {
  return Number(String(id || "").replace(/^W/, ""));
}

const GRAMMAR_SHORT_TABS: Record<number, string> = {
  // U01
  25: "〜ことができる",
  26: "可能形",
  49: "〜ようになる",
  23: "〜ことにする",
  24: "〜ことになる",
  48: "〜ようにする",
  46: "〜ために",
  47: "〜ように（目的）",
  // U02
  30: "〜おう・よう",
  31: "〜(よ)うと思う",
  21: "〜つもり",
  22: "〜予定",
  8: "〜ておく",
  10: "〜てある",
  9: "〜てみる",
  89: "〜でも（提议）",
  // U03
  67: "〜始める・終わる・続ける",
  65: "〜ところだ",
  11: "〜とき",
  68: "〜出す",
  7: "〜てしまう",
  64: "〜たばかり",
  5: "〜ていく",
  6: "〜てくる",
  12: "〜間・間に",
  // U04
  57: "〜んです",
  42: "〜ので",
  43: "〜て（原因）",
  44: "〜し",
  45: "〜けど",
  40: "〜のに（转折）",
  41: "〜のに（用途）",
  87: "〜とか〜とか",
  88: "〜など",
  // U05
  38: "〜と（条件）",
  35: "〜ば",
  36: "〜たら",
  37: "〜なら",
  39: "〜ても・でも",
  84: "〜ばよかった",
  85: "〜たらどう",
  86: "〜ほうがいい",
  // U06
  13: "〜そうだ（样态）",
  14: "〜そうだ（传闻）",
  15: "〜らしい",
  16: "〜ようだ",
  17: "〜みたい",
  53: "〜かもしれない",
  54: "〜だろう",
  55: "〜はずだ",
  56: "〜はずがない",
  // U07
  0: "あげる・くれる・もらう",
  1: "〜てあげる",
  2: "〜てくれる",
  3: "〜てもらう",
  50: "〜てほしい",
  96: "〜てくれませんか",
  82: "〜ても構わない",
  // U08
  27: "被动形",
  28: "使役形",
  29: "使役被动形",
  76: "〜させてください",
  32: "命令形",
  33: "〜な（禁止）",
  34: "〜なさい",
  75: "〜ないといけない",
  // U09
  58: "〜かどうか",
  59: "疑问词+か",
  60: "〜と思う",
  61: "〜と言う",
  83: "の・こと（名词化）",
  51: "〜たがる",
  52: "〜がる",
  95: "〜かな・かしら",
  // U10
  18: "〜すぎる",
  66: "〜やすい・にくい",
  62: "〜しか〜ない",
  63: "〜ばかり",
  69: "〜ほど〜ない",
  70: "なかなか〜ない",
  72: "〜も（强调）",
  90: "〜さ",
  // U11
  19: "〜方",
  71: "〜ずつ",
  73: "〜までに",
  74: "〜ことがある",
  91: "〜目",
  92: "〜おきに",
  93: "〜くする・にする",
  94: "〜がする",
  97: "〜ないで",
  // U12
  77: "尊敬語",
  78: "謙譲語",
  79: "お〜になる",
  80: "お〜する",
  81: "〜でございます",
  4: "〜てくださる・ていただく",
  20: "〜中",
};

const SCENE_ANNOTATED_TITLES: Record<string, string> = {
  "u01.1": "{夏休|なつやす}みの{目標|もくひょう}",
  "u01.2": "お{店|みせ}のお{手伝|てつだ}い",
  "u01.3": "{海|うみ}へ{行|い}くために",
  "u02.1": "{図書室|としょしつ}の{作戦会議|さくせんかいぎ}",
  "u02.2": "{海|うみ}の{予定|よてい}と{準備|じゅんび}",
  "u02.3": "{冷|つめ}たいお{茶|ちゃ}でも",
  "u03.1": "{開店|かいてん}の{準備|じゅんび}",
  "u03.2": "{急|きゅう}な{雨|あめ}と{大忙|おおいそが}し",
  "u03.3": "みんなで{乗|の}り{切|き}る",
  "u04.1": "{駅前|えきまえ}の{集合|しゅうごう}",
  "u04.2": "{坂道|さかみち}と{景色|けしき}",
  "u04.3": "{日傘|ひがさ}と{光|ひかり}",
  "u05.1": "{赤|あか}い{橋|はし}とお{祭|まつ}り",
  "u05.2": "{神社|じんじゃ}とりんご{飴|あめ}",
  "u05.3": "{花火|はなび}と{赤|あか}い{橋|はし}",
  "u06.1": "{夕立|ゆうだち}と{駆|か}け{込|こ}み",
  "u06.2": "{雷|かみなり}と{先輩|せんぱい}の{秘密|ひみつ}",
  "u06.3": "{温|あたた}かい{紅茶|こうちゃ}と{晴|は}れ{間|ま}",
  "u07.1": "{宿題|しゅくだい}と{助|たす}け{合|あ}い",
  "u07.2": "{柚葉|ゆずは}の{教|おし}え{方|かた}",
  "u07.3": "{夏|なつ}の{贈|おく}り{物|もの}",
  "u08.1": "{二学期|にがっき}の{朝|あさ}と{整理|せいり}",
  "u08.2": "{学園祭|がくえんさい}の{相談|そうだん}",
  "u08.3": "{片付|かたづ}けと{新|あたら}しい{目標|もくひょう}",
  "u09.1": "{企画|きかく}の{確認|かくにん}",
  "u09.2": "{喫茶店|きっさてん}での{相談|そうだん}",
  "u09.3": "{好|す}きな{本|ほん}と{本音|ほんね}",
  "u10.1": "{最初|さいしょ}の{試作|しさく}",
  "u10.2": "{二回目|にかいめ}とリボン",
  "u10.3": "{展示棚|てんじだな}の{仕上|しあ}げ",
  "u11.1": "{準備|じゅんび}の{仕方|しかた}",
  "u11.2": "{棚|たな}と{明|あ}かり",
  "u11.3": "{明|あ}かりと{香|かお}り",
  "u12.1": "{学園祭|がくえんさい}の{開幕|かいまく}",
  "u12.2": "お{茶|ちゃ}と{笑顔|えがお}",
  "u12.3": "{夕日|ゆうひ}と{六人|ろくにん}の{約束|やくそく}",
};

const LESSON_META: Record<
  string,
  {
    readingTitle: string;
    readingLabel: string;
    speakingTitle: string;
    speakingLabel: string;
    catalogJa: string;
    cueToken: string;
    cueNote: string;
  }
> = {
  u01: {
    readingTitle: "{夏休|なつやす}みの{案内|あんない}と{日記|にっき}",
    readingLabel: "夏休みの案内と日記",
    speakingTitle: "{夏休|なつやす}みの{約束|やくそく}",
    speakingLabel: "夏休みの約束",
    catalogJa: "{夏休|なつやす}みの{計画|けいかく}",
    cueToken: "〜ことができる",
    cueNote: "表示能力与条件允许，接动词辞书形。",
  },
  u02: {
    readingTitle: "{電車|でんしゃ}の{案内|あんない}とメモ",
    readingLabel: "電車の案内とメモ",
    speakingTitle: "{出|で}かける{前|まえ}の{約束|やくそく}",
    speakingLabel: "出かける前の約束",
    catalogJa: "{海|うみ}への{準備|じゅんび}",
    cueToken: "〜(よ)うと思う",
    cueNote: "动词意向形加「と思う」，表达已经思考过的打算。",
  },
  u03: {
    readingTitle: "お{店|みせ}のメモと{限定|げんてい}メニュー",
    readingLabel: "お店のメモと限定メニュー",
    speakingTitle: "お{店|みせ}での{声|こえ}かけ",
    speakingLabel: "お店での声かけ",
    catalogJa: "「ほしぞら」のお{手伝|てつだ}い",
    cueToken: "〜始める・終わる・続ける",
    cueNote: "接在动词ます形词干后，分别表示开始、完成或持续动作。",
  },
  u04: {
    readingTitle: "{海辺|うみべ}の{日記|にっき}とバス{案内|あんない}",
    readingLabel: "海辺の日記と案内",
    speakingTitle: "{海|うみ}での{感想|かんそう}",
    speakingLabel: "海での感想",
    catalogJa: "{晴|は}れた{日|ひ}の{海辺|うみべ}",
    cueToken: "〜ので",
    cueNote: "礼貌客观地说明原因或理由。",
  },
  u05: {
    readingTitle: "{夏祭|なつまつ}り{案内|あんない}とメール",
    readingLabel: "夏祭り案内とメール",
    speakingTitle: "{浴衣|ゆかた}と{待|ま}ち{合|あ}わせ",
    speakingLabel: "浴衣と待ち合わせ",
    catalogJa: "{夏祭|なつまつ}りの{夜|よる}",
    cueToken: "〜たら",
    cueNote: "表示假定条件或前一动作完成后的顺序。",
  },
  u06: {
    readingTitle: "{天気|てんき}メモとかき{氷|ごおり}{店|みせ}",
    readingLabel: "天気メモとかき氷店",
    speakingTitle: "{雨宿|あまやど}りの{会話|かいわ}",
    speakingLabel: "雨宿りの会話",
    catalogJa: "{夕立|ゆうだち}と{喫茶店|きっさてん}",
    cueToken: "〜そうだ（样态）",
    cueNote: "根据眼前所见判断即将发生的变化或状态。",
  },
  u07: {
    readingTitle: "お{礼|れい}メールと{活動|かつどう}メモ",
    readingLabel: "お礼メールと活動メモ",
    speakingTitle: "お{礼|れい}とお{願|ねが}い",
    speakingLabel: "お礼とお願い",
    catalogJa: "{夏休|なつやす}みの{宿題|しゅくだい}と{贈|おく}り{物|もの}",
    cueToken: "〜てくれる",
    cueNote: "对方为自己（或自己一方）做某事。",
  },
  u08: {
    readingTitle: "{学園祭|がくえんさい}の{注意|ちゅうい}とルール{表|ひょう}",
    readingLabel: "学園祭の注意とルール表",
    speakingTitle: "{図書室|としょしつ}でのお{願|ねが}い",
    speakingLabel: "図書室でのお願い",
    catalogJa: "{二学期|にがっき}と{図書室|としょしつ}の{整理|せいり}",
    cueToken: "〜させてください",
    cueNote: "礼貌请求对方允许自己做某事。",
  },
  u09: {
    readingTitle: "アンケートと{借用|しゃくよう}{申請|しんせい}",
    readingLabel: "アンケートと借用申請",
    speakingTitle: "{企画|きかく}の{相談|そうだん}",
    speakingLabel: "企画の相談",
    catalogJa: "{学園祭|がくえんさい}の{企画会議|きかくかいぎ}",
    cueToken: "〜かどうか",
    cueNote: "把一般疑问句嵌作句子成分表示“是否……”。",
  },
  u10: {
    readingTitle: "クッキー{試食|ししょく}とレシピカード",
    readingLabel: "試食とレシピカード",
    speakingTitle: "{試作|しさく}の{感想|かんそう}",
    speakingLabel: "試作の感想",
    catalogJa: "{秋|あき}のお{菓子|かし}と{展示|てんじ}{準備|じゅんび}",
    cueToken: "〜すぎる",
    cueNote: "表示程度或数量超过适当限度。",
  },
  u11: {
    readingTitle: "{手順|てじゅん}カードと{確認|かくにん}リスト",
    readingLabel: "手順カードと確認リスト",
    speakingTitle: "{前日|ぜんじつ}の{連絡|れんらく}",
    speakingLabel: "前日の連絡",
    catalogJa: "{学園祭|がくえんさい}の{前日|ぜんじつ}",
    cueToken: "〜までに",
    cueNote: "明确表示必须完成动作的截止期限。",
  },
  u12: {
    readingTitle: "お{礼|れい}の{案内|あんない}とコメントカード",
    readingLabel: "お礼の案内とコメントカード",
    speakingTitle: "お{客様|きゃくさま}への{挨拶|あいさつ}",
    speakingLabel: "お客様への挨拶",
    catalogJa: "{星川|ほしかわ}{学園祭|がくえんさい}とおもてなし",
    cueToken: "お〜になる",
    cueNote: "抬高长辈或客人动作的标准尊敬语表达。",
  },
};

function passageToPackFields(p: N4ReadingPassage) {
  const lines: Array<[string, string, Record<string, string>]> = [];
  const sources: Array<{ start: number; headings: string[] }> = [];
  for (const mat of p.materials) {
    sources.push({ start: lines.length, headings: [mat.heading] });
    for (const raw of mat.lines) {
      lines.push([raw, "", {}]);
    }
  }
  const tasks = p.questions.map((q) => ({
    ask: q.stem,
    options: q.opts.map(stripRuby),
    optionsAnnotated: q.opts,
    answer: q.ans,
    breakdown: q.evidence ? `原文依据：${q.evidence}。${q.why}` : q.why,
    why: q.why,
  }));
  return {
    id: p.id,
    kind: p.kind,
    tabLabel: p.tabLabel,
    title: p.title,
    charHint: p.charHint,
    lines,
    sources,
    tasks,
    translation: p.zh,
    materials: p.materials,
  };
}

let cachedPack: Record<string, any> | null = null;

export function buildN4CoursePack(): Record<string, any> {
  registerLevelGuide(1, N4_LEVEL_GUIDE);
  if (cachedPack) return cachedPack;

  const entryById = new Map(N4_LEVEL_GUIDE.entries.map((e) => [e.id, e]));
  const introduced = new Map<number, string>();
  const plan: Array<Array<[number[], number[]]>> = [];
  const stories: Array<Record<string, any> | null> = [];
  const papers: Array<Record<string, any>> = [];
  const catalog: Array<any[]> = [];
  const cues: Array<[number, string, string]> = [];
  const listen: Array<[string, string[], string]> = [];
  const lessonTitles: string[] = [];

  const contextualIds: number[] = [];

  for (const unit of N4_LESSONS) {
    const meta = LESSON_META[unit.code];
    const planGroups: Array<[number[], number[]]> = [];
    let firstSceneStory: Record<string, any> | null = null;

    for (const scene of unit.scenes) {
      const dialogueWordIds: number[] = [];
      for (const w of scene.words) {
        const wid = parseWordId(w.id);
        if (w.inDialogue) dialogueWordIds.push(wid);
        else contextualIds.push(wid);
      }
      const wordTerms = new Map<number, string>(
        scene.words.map((w) => [parseWordId(w.id), w.jp]),
      );
      const candidates = new Map<number, string>();
      for (const [id, jp] of wordTerms) candidates.set(id, jp);
      for (const [id, jp] of introduced) {
        if (jp.length >= 2 && !candidates.has(id)) candidates.set(id, jp);
      }
      for (const [id, jp] of wordTerms) introduced.set(id, jp);

      planGroups.push([dialogueWordIds, [...scene.grammarIds]]);

      const lines = scene.dialogue.map((line) => {
        const plainLine = stripRuby(line.jp);
        const hits: Record<number, string> = {};
        for (const [id, term] of candidates) {
          if (term && plainLine.includes(term)) hits[id] = term;
        }
        return [line.jp, line.zh, hits] as [string, string, Record<number, string>];
      });

      const roles = scene.dialogue.map((line) => line.speaker);
      const turns = roles.map((name) => (name.includes("心羽") ? 1 : 0));

      const rules = scene.grammarIds.map((gId) => {
        const entry = entryById.get(gId);
        const plainLines = scene.dialogue.map((d) => stripRuby(d.jp));
        let source = -1;
        let phrase = "";
        const taggedIndices = scene.dialogue
          .map((d, idx) => (d.tags.some((t) => t.grammarId === gId) ? idx : -1))
          .filter((idx) => idx >= 0);
        const searchOrder = [
          ...taggedIndices,
          ...plainLines.map((_, idx) => idx).filter((idx) => !taggedIndices.includes(idx)),
        ];
        for (const li of searchOrder) {
          const spans = extractGrammarHighlights(gId, plainLines[li], 1);
          if (spans.length) {
            source = li;
            phrase = plainLines[li].slice(spans[0].at, spans[0].at + spans[0].len);
            break;
          }
        }
        return {
          tab: GRAMMAR_SHORT_TABS[gId] || `语法 ${gId}`,
          g: gId,
          notes: entry ? [...entry.nuance] : [],
          examples: entry ? entry.examples.map((ex) => [ex.jp, ex.zh]) : [],
          source,
          phrase,
        };
      });

      const sceneStory = {
        title: SCENE_ANNOTATED_TITLES[scene.code] || scene.title,
        label: scene.shortLabel,
        lines,
        chunks: scene.breakdowns,
        roles,
        turns,
        focus: [...new Set(rules.map((r) => r.phrase).filter(Boolean))],
        tip: scene.sceneNote,
        note: scene.sceneNote,
        sceneNote: scene.sceneNote,
        grammar: [...scene.grammarIds],
        rules,
        compareTables: unit.compareTables || [],
      };
      if (!firstSceneStory) firstSceneStory = sceneStory;
      stories.push(sceneStory);
    }

    // Slot 3: Reading (cloze 5 blanks + mid reading + dual reading)
    const packedPassages = unit.reading.passages.map(passageToPackFields);
    const firstPassage = packedPassages[0];
    stories.push({
      title: meta.readingTitle,
      label: meta.readingLabel,
      reading: true,
      taskTitle: "深度阅读",
      lines: firstPassage.lines,
      sources: firstPassage.sources,
      words: [],
      gloss: [],
      translation: firstPassage.translation,
      focus: [],
      tasks: firstPassage.tasks,
      cloze: unit.reading.cloze,
      passages: packedPassages,
    });

    // Slot 4: Speaking (3-round scenario responses)
    const speakTurns = unit.summaryQuiz.speak;
    stories.push({
      title: meta.speakingTitle,
      label: meta.speakingLabel,
      speaking: true,
      taskTitle: "口语接话",
      focus: [],
      lines: speakTurns.flatMap((t) => [
        [t.partnerLine, "", {}],
        [t.opts[t.ans], t.why, {}],
      ]),
      roles: speakTurns.flatMap((t) => [t.partner, t.responder || "心羽"]),
      tasks: speakTurns.map((t) => ({
        role: t.partner,
        task: t.task,
        cue: t.registerTag,
        options: t.opts.map(stripRuby),
        optionsAnnotated: t.opts,
        answer: t.ans,
        tip: `${t.registerTag}。${t.why}`,
        drill: t.swapPrompt,
        drillAnswer: t.swapAnswer,
      })),
    });

    // Slot 5: empty slot preserving 6-slot stride per lesson (i * 6 + sec)
    stories.push(null);

    // Lesson exam paper (6 MCQ + 2 JLPT ★ ordering + 4 listening)
    const mcqQuestions = unit.summaryQuiz.mcq.map((q) => ({
      ask: q.stem,
      options: q.opts.map(stripRuby),
      optionsAnnotated: q.opts,
      answer: q.ans,
      why: q.why,
      kind: "词汇与语法",
    }));
    const orderQuestions = unit.summaryQuiz.order.map((q) => {
      const slots = ["＿＿", "＿＿", "＿＿", "＿＿"];
      slots[q.starIndex] = "★";
      const chipList = q.chips.map((c, idx) => `${idx + 1}. ${c}`).join("　");
      const starChipIdx = q.order[q.starIndex];
      return {
        ask: `将下列词语排序，选出填入 ★ 位置的选项：\n${q.prefix} ${slots.join(" ")} ${q.suffix}\n${chipList}`,
        options: q.chips.map(stripRuby),
        optionsAnnotated: q.chips,
        answer: starChipIdx,
        why: q.why,
        kind: "句序排序",
      };
    });
    const listenQuestions = unit.summaryQuiz.listen.map((q) => ({
      ask: q.stem,
      options: q.opts.map(stripRuby),
      optionsAnnotated: q.opts,
      answer: q.ans,
      why: q.why,
      kind: "听力",
      turns: q.script.map((s) => ({
        speaker: s.speaker,
        voice: s.voiceId,
        jp: s.text,
      })),
    }));
    const firstQ = mcqQuestions[0];
    const firstListen = listenQuestions[0];
    const opening = firstSceneStory!;

    plan.push(planGroups);
    lessonTitles.push(unit.titleJa);
    papers.push({
      title: `第 ${String(unit.unitNum).padStart(2, "0")} 课综合测验`,
      questions: [...mcqQuestions, ...orderQuestions, ...listenQuestions],
    });
    catalog.push([
      unit.titleZh,
      meta.catalogJa,
      unit.scenes[0].grammarIds[0],
      opening.lines.map(([jp, zh]: [string, string]) => [jp, zh]),
      firstQ.ask,
      [
        firstQ.options[firstQ.answer],
        ...firstQ.options.filter((_, idx) => idx !== firstQ.answer),
      ],
      firstQ.why,
    ]);
    cues.push([0, meta.cueToken, meta.cueNote]);
    listen.push([
      firstListen.ask,
      [
        firstListen.options[firstListen.answer],
        ...firstListen.options.filter((_, idx) => idx !== firstListen.answer),
      ],
      firstListen.why,
    ]);
  }

  const { audio } = buildLevelAudioMap({
    prefix: "n4-",
    stories,
    papers,
    reviews: N4_REVIEWS,
  });

  cachedPack = {
    level: "N4",
    stage: 1,
    version: "v1",
    prefix: "n4-",
    title: "夏日日常与星川学园祭",
    lessonCount: N4_LESSONS.length,
    // 4 three-lesson unit groups (each gets pack.reviews[n] once its 3 lessons are complete):
    // 0: 暑假计划与喫茶店帮忙 / 1: 海风、夏日祭与午后阵雨 / 2: 暑假尾声与新学期企划 / 3: 秋日点心与星川学园祭
    units: [
      "暑假计划与喫茶店帮忙",
      "海风、夏日祭与午后阵雨",
      "暑假尾声与新学期企划",
      "秋日点心与星川学园祭",
    ],
    lessonTitles,
    lessonCompareTables: N4_LESSONS.map((u) => u.compareTables || []),
    baseWordCount: 630,
    extraWords: [],
    contextual: contextualIds.sort((a, b) => a - b),
    themes: [],
    reviews: N4_REVIEWS,
    audio,
    plan,
    stories,
    papers,
    catalog,
    cues,
    listen,
  };

  return cachedPack;
}
