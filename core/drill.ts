type WordMode = "hear" | "recall";
type BaseQuestion = {
  stem: string;
  hint?: string;
  why: string;
  answer: string;
  also?: string[];
  input?: string;
  ok?: boolean | null;
};
type Question = BaseQuestion & (
  | { mode: WordMode; w: number; also: [string] }
  | { mode: "order"; tiles: string[] }
  | { mode: "verb" | "particle" }
);
export type Drill = {
  qs: Question[];
  idx: number;
  score: number;
  used: number[];
};

export function wordQuestion(mode: WordMode, w: number, [answer, kana, zh]: string[]) {
  return {
    mode, w, answer,
    stem: mode === "hear" ? "听音写出单词" : zh,
    hint: mode === "hear" ? "" : kana[0] + "…",
    also: [kana] as [string],
    why: kana + " · " + zh,
  };
}

export function isWordInput(q: Question): q is Extract<Question, {mode: WordMode}> {
  return q.mode === "hear" || q.mode === "recall";
}

export function usesKatakana(q: Question) {
  return isWordInput(q) && /^[ァ-ヶー]+$/.test(q.also[0]);
}

export function moveTile(session: Drill, index: number, place: boolean) {
  const question = session.qs[session.idx];
  if (question?.mode !== "order" || question.ok != null ||
      !Number.isInteger(index) || index < 0 || index >= question.tiles.length) return false;
  const pos = session.used.indexOf(index);
  if (place === (pos >= 0)) return false;
  if (place) session.used.push(index);
  else session.used.splice(pos, 1);
  return true;
}

export function gradeDrill(
  session: Drill, value: string, skip: boolean,
  convert: (value: string, katakana: boolean) => string,
  accepts: (question: Question, input: string) => boolean,
) {
  const q = session.qs[session.idx];
  if (!q || q.ok != null) return "ignored";
  const input = q.mode === "order" ? session.used.map(k => q.tiles[k]).join("")
    : isWordInput(q) ? convert(value, usesKatakana(q)) : value;
  if (!skip && !input.trim()) return "empty";
  q.input = input;
  q.ok = !skip && accepts(q, input);
  if (q.ok) session.score++;
  return "graded";
}

export function retryDrill(session: Drill) {
  return {
    ...session, score: 0, used: [], idx: 0,
    qs: session.qs.filter(q => q.ok === false).map(q => ({ ...q, ok: null, input: "" })),
  };
}
