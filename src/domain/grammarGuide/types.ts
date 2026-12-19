// Pure TypeScript types for TRY!-grade structured grammar guides across all levels.
// Zero DOM, storage, Vue, or upward layer imports.

export interface TextSpan {
  at: number;
  len: number;
}

export interface GrammarExample {
  jp: string; // Japanese sentence with balanced {漢字|かんじ} ruby notation
  zh: string; // Chinese translation
  note?: string; // Short tag: "肯定" | "否定" | "疑问" | "过去" | "对比" | "口语" | etc.
}

export interface GrammarFormRow {
  label: string;
  form: string;
  note?: string;
}

export interface GrammarContrast {
  title: string;
  pair: [string, string]; // Two contrasting Japanese sentences with {漢字|かんじ}
  pairHighlights?: [string | string[] | null, string | string[] | null];
  explain: string;
}

export interface GrammarCheckItem {
  stem: string; // Japanese sentence with （　） blank or concrete transformation prompt
  zh: string; // Chinese meaning / intent cue
  opts: string[]; // Distinct plausible options (3 or 4 choices)
  ans: number; // 0-based index into opts
  why: string; // Explanation of the correct answer and common traps
}

export interface GrammarGuideEntry {
  id: number;
  chapter: string;
  meaning: string;
  connection: string[];
  nuance: string[];
  forms?: GrammarFormRow[];
  examples: GrammarExample[];
  contrast?: GrammarContrast;
  checks: GrammarCheckItem[];
}

export interface GrammarChapter {
  id: string;
  num: string;
  title: string;
  desc: string;
  ids: readonly number[];
}

export interface LevelGrammarGuide {
  chapters: readonly GrammarChapter[];
  entries: readonly GrammarGuideEntry[];
}
