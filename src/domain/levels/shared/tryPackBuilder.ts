// Generic pure builder converting structured lesson manuscripts into the standard COURSE_PACKS[stage] shape
// so N4, N3, and N2 reuse 100% of N5's existing UI, study flow, reader, grammar sheet, and quiz engine.
import { extractGrammarHighlights } from "../../grammarHighlight.ts";
import { registerLevelGuide } from "../../grammarGuide/index.ts";
import { buildLevelAudioMap } from "./levelAudioMap.ts";
import type { LevelGrammarGuide } from "../../grammarGuide/types.ts";
import type {
  TryCompareTable,
  TryLessonMeta,
  TryReadingPassage,
  TryReview,
  TryUnit,
} from "./tryTypes.ts";

const RUBY_RE = /\{([^|{}]+)\|([^{}]+)\}/g;

const SPEAKER_ALIAS_MAP: Record<string, string> = {
  kohane: "心羽",
  yuzuha: "柚葉",
  nanase: "七瀬",
  miori: "美織",
  teacher_f: "星野老师",
  shopkeeper: "木下さん",
  木下先生: "木下さん",
};

function normalizeSpeakerName(raw: string): string {
  const s = String(raw || "").trim();
  return SPEAKER_ALIAS_MAP[s] || s;
}

export function stripRuby(s: string): string {
  return String(s || "").replace(RUBY_RE, "$1");
}

function parseWordId(id: string): number {
  return Number(String(id || "").replace(/^W/, ""));
}

function passageToPackFields(p: TryReadingPassage) {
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

export interface BuildTryCoursePackConfig {
  level: string;
  stage: number;
  version?: string;
  prefix: string;
  title: string;
  units: string[];
  lessons: TryUnit[];
  levelGuide: LevelGrammarGuide;
  reviews: TryReview[];
  baseWordCount: number;
  contextual?: number[];
  grammarShortTabs: Record<number, string>;
  sceneAnnotatedTitles: Record<string, string>;
  lessonMeta: Record<string, TryLessonMeta>;
}

export function buildTryCoursePack(
  config: BuildTryCoursePackConfig,
): Record<string, any> {
  const {
    level,
    stage,
    version = "v1",
    prefix,
    title,
    units,
    lessons,
    levelGuide,
    reviews,
    baseWordCount,
    contextual = [],
    grammarShortTabs,
    sceneAnnotatedTitles,
    lessonMeta,
  } = config;

  if (levelGuide) registerLevelGuide(stage, levelGuide);

  const entryById = new Map(levelGuide.entries.map((e) => [e.id, e]));
  const introduced = new Map<number, string>();
  const plan: Array<Array<[number[], number[]]>> = [];
  const stories: Array<Record<string, any> | null> = [];
  const papers: Array<Record<string, any>> = [];
  const catalog: Array<any[]> = [];
  const cues: Array<[number, string, string]> = [];
  const listen: Array<[string, string[], string]> = [];
  const lessonTitles: string[] = [];
  const lessonCompareTables: TryCompareTable[][] = [];

  for (const unit of lessons) {
    const meta = lessonMeta[unit.code];
    const planGroups: Array<[number[], number[]]> = [];
    let firstSceneStory: Record<string, any> | null = null;

    for (const scene of unit.scenes) {
      const wordIds = scene.words.map((w) => parseWordId(w.id));
      const wordTerms = new Map<number, string>(
        scene.words.map((w) => [parseWordId(w.id), w.jp]),
      );
      const candidates = new Map<number, string>();
      for (const [id, jp] of wordTerms) candidates.set(id, jp);
      for (const [id, jp] of introduced) {
        if (jp.length >= 2 && !candidates.has(id)) candidates.set(id, jp);
      }
      for (const [id, jp] of wordTerms) introduced.set(id, jp);

      planGroups.push([wordIds, [...scene.grammarIds]]);

      const lines = scene.dialogue.map((line) => {
        const plainLine = stripRuby(line.jp);
        const hits: Record<number, string> = {};
        for (const [id, term] of candidates) {
          if (term && plainLine.includes(term)) hits[id] = term;
        }
        return [line.jp, line.zh, hits] as [string, string, Record<number, string>];
      });

      const roles = scene.dialogue.map((line) => normalizeSpeakerName(line.speaker));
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
          const spans = extractGrammarHighlights(gId, plainLines[li], stage);
          if (spans.length) {
            source = li;
            phrase = plainLines[li].slice(spans[0].at, spans[0].at + spans[0].len);
            break;
          }
        }
        return {
          tab: grammarShortTabs[gId] || `语法 ${gId}`,
          g: gId,
          notes: entry ? [...entry.nuance] : [],
          examples: entry ? entry.examples.map((ex) => [ex.jp, ex.zh]) : [],
          source,
          phrase,
        };
      });

      const sceneStory = {
        title: sceneAnnotatedTitles[scene.code] || scene.title,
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
      roles: speakTurns.flatMap((t) => [
        normalizeSpeakerName(t.partner),
        normalizeSpeakerName(t.responder || "心羽"),
      ]),
      tasks: speakTurns.map((t) => ({
        role: normalizeSpeakerName(t.partner),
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
        speaker: normalizeSpeakerName(s.speaker),
        voice: s.voiceId,
        jp: s.text,
      })),
    }));
    const firstQ = mcqQuestions[0];
    const firstListen = listenQuestions[0];
    const opening = firstSceneStory!;

    plan.push(planGroups);
    lessonTitles.push(unit.titleJa);
    lessonCompareTables.push(unit.compareTables || []);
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
    prefix,
    stories,
    papers,
    reviews,
  });

  return {
    level,
    stage,
    version,
    prefix,
    title,
    lessonCount: lessons.length,
    units,
    lessonTitles,
    baseWordCount,
    extraWords: [],
    contextual,
    themes: [],
    reviews,
    audio,
    plan,
    stories,
    papers,
    catalog,
    cues,
    listen,
    lessonCompareTables,
  };
}
