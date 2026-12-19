// Pure TypeScript types for the TRY! N5-grade structured grammar guide.
// Zero DOM, storage, Vue, or upward layer imports.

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
  opts: [string, string, string]; // 3 distinct plausible options
  ans: 0 | 1 | 2;
  why: string; // Explanation of the correct answer and common traps
}

export interface N5GrammarGuideEntry {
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

export interface N5GrammarChapter {
  id: string;
  num: string;
  title: string;
  desc: string;
  ids: readonly number[];
}
