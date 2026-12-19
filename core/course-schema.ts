// Canonical CoursePackage data contract separating authoring sources from UI views.
// Any level (N5, N4, N3, N2) compiled to this schema renders identically across desktop and mobile.

export interface ThemeBlock {
  type: "heading" | "note" | "callout" | "list" | "table";
  text?: string;
  items?: string[];
  rows?: string[][];
}

export interface ThemeClip {
  id?: string;
  jp: string;
  zh: string;
}

export interface ThemePage {
  title: string;
  blocks: ThemeBlock[];
  clips: [string, string][] | ThemeClip[];
}

export interface AudioTurn {
  role: string;
  jp: string;
}

export interface QuizQuestion {
  ask: string;
  askZh?: string;
  options: string[];
  answer: number;
  why: string;
  turns?: AudioTurn[];
  kind?: string;
  hasBlocks?: boolean;
  oral?: boolean;
}

export interface ReadingBlock {
  headings: string[];
  lines: string[];
}

export interface ReadingQuestion extends QuizQuestion {
  breakdown?: string;
  distractors?: string;
}

export interface SpeakingTurn {
  role: string;
  ask: string;
  task: string;
  options: string[];
  answer: number;
  answerText: string;
  alt: string;
  tip: string;
  drill: string;
  drillAnswer: string;
}

export interface GrammarRule {
  tab: string;
  notes: string[];
  examples: [string, string][];
  table: string[][];
}

export interface DialogueSection {
  title: string;
  goal: string;
  grammar: string[];
  sceneNote: string;
  themeRef: { unit: number | null; note: string } | null;
  topics: string[];
  lines: [string, string, string][];
  rules: GrammarRule[];
  words: string[];
  gloss: string[];
  questions: QuizQuestion[];
}

export interface CourseTheme {
  id: string;
  unit: number;
  title: string;
  summary: string;
  pages: ThemePage[];
  quiz: QuizQuestion[];
}

export interface CourseLesson {
  title: string;
  unit: number;
  themeUnit: number | null;
  dialogues: DialogueSection[];
  reading: {
    title: string;
    blocks: ReadingBlock[];
    gloss: string[];
    words?: string[];
    questions: ReadingQuestion[];
    translation: string;
  };
  speaking: {
    title: string;
    turns: SpeakingTurn[];
  };
  exam: {
    blocks: ReadingBlock[];
    gloss: string[];
    readingRange?: [number, number];
    questions: QuizQuestion[];
  };
}

export interface CourseReview {
  title: string;
  blocks: ReadingBlock[];
  gloss: string[];
  readingRange?: [number, number];
  questions: QuizQuestion[];
}

export interface ExtraWord {
  id: string;
  jp: string;
  kana: string;
  zh: string;
}

export interface CoursePackage {
  themes: CourseTheme[];
  lessons: CourseLesson[];
  reviews: CourseReview[];
  extra: ExtraWord[];
}

export interface CourseValidationOptions {
  sectionQuizCount?: number;
  examCount?: number;
  themeQuizMin?: number;
}

export function validateCourse(pkg: CoursePackage, opts: CourseValidationOptions = {}): string[] {
  const sectionQuizCount = opts.sectionQuizCount ?? 8;
  const examCount = opts.examCount ?? 20;
  const themeQuizMin = opts.themeQuizMin ?? 1;
  const errors: string[] = [];
  const check = (cond: unknown, msg: string) => {
    if (!cond) errors.push(msg);
  };
  check(Array.isArray(pkg.themes), "themes must be an array");
  check(Array.isArray(pkg.lessons) && pkg.lessons.length > 0, "lessons must be a non-empty array");
  check(Array.isArray(pkg.reviews), "reviews must be an array");
  check(Array.isArray(pkg.extra), "extra must be an array");
  if (errors.length) return errors;

  pkg.themes.forEach((t, ti) => {
    check(Boolean(t.id && t.title), `theme[${ti}] missing id/title`);
    check(t.pages.length >= 1, `${t.id} must have >= 1 page`);
    check(t.quiz.length >= themeQuizMin, `${t.id} must have >= ${themeQuizMin} quiz items`);
    t.quiz.forEach((q, qi) => {
      check(
        Boolean(q.ask && q.options.length >= 3 && q.options[q.answer] && q.why),
        `${t.id}.quiz[${qi}] invalid`,
      );
    });
  });

  pkg.lessons.forEach((l, li) => {
    const tag = `L${String(li + 1).padStart(2, "0")}`;
    check(Boolean(l.title), `${tag} missing title`);
    check(l.dialogues.length === 4, `${tag} must have 4 dialogue sections`);
    l.dialogues.forEach((d, di) => {
      const sTag = `${tag}.${di + 1}`;
      check(d.words.length >= 1, `${sTag} missing words`);
      check(d.lines.length >= 2, `${sTag} too few dialogue lines`);
      check(d.rules.length >= 1, `${sTag} missing grammar rules`);
      check(
        d.questions.length === sectionQuizCount,
        `${sTag} must have ${sectionQuizCount} section questions`,
      );
      d.questions.forEach((q, qi) => {
        check(
          Boolean(q.ask && q.options.length >= 3 && q.options[q.answer] && q.why),
          `${sTag}.q[${qi}] invalid`,
        );
      });
    });
    check(l.reading.blocks.length >= 1, `${tag}.5 missing reading blocks`);
    check(l.reading.questions.length === 3, `${tag}.5 must have 3 reading questions`);
    check(Boolean(l.reading.translation), `${tag}.5 missing unlocked translation`);
    check(l.speaking.turns.length === 3, `${tag}.6 must have 3 speaking turns`);
    l.speaking.turns.forEach((t, si) => {
      check(
        Boolean(t.role && t.ask && t.task && t.options.length === 3 && t.options[t.answer] === t.answerText && t.tip),
        `${tag}.6.turn[${si}] invalid`,
      );
    });
    check(l.exam.questions.length === examCount, `${tag}.exam must have ${examCount} questions`);
  });

  pkg.reviews.forEach((r, ri) => {
    const rTag = `R${ri + 1}`;
    check(r.blocks.length >= 1, `${rTag} missing blocks`);
    check(r.questions.length >= 12, `${rTag} must have at least 12 questions`);
  });

  return errors;
}
