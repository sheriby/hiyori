// Stage-agnostic surface-form grammar highlight extractor & reusable span helpers.
// No unconditional single-kana fallbacks: when a particle/form cannot be verified, returns [].
// Zero DOM, storage, Vue, or upward layer imports.
import type { TextSpan } from "./grammarGuide/types.ts";
import { N5_HIGHLIGHT_RULES } from "./levels/n5/highlightRules.ts";
import { N4_HIGHLIGHT_RULES } from "./levels/n4/highlightRules.ts";
import { N3_HIGHLIGHT_RULES } from "./levels/n3/highlightRules.ts";
import { N2_HIGHLIGHT_RULES } from "./levels/n2/highlightRules.ts";

export type HighlightExtractor = (plainJp: string) => TextSpan[];

export function findAll(text: string, re: RegExp, group = 0): TextSpan[] {
  const flags = re.flags.includes("g") ? re.flags : re.flags + "g";
  const gRe = new RegExp(re.source, flags);
  const spans: TextSpan[] = [];
  let m: RegExpExecArray | null;
  while ((m = gRe.exec(text)) !== null) {
    const val = m[group];
    if (val) {
      const offset = group === 0 ? m.index : m.index + m[0].indexOf(val);
      spans.push({ at: offset, len: val.length });
    }
    if (!m[0].length) gRe.lastIndex++;
  }
  return spans;
}

export function findGroupAll(text: string, re: RegExp, group = 1): TextSpan[] {
  const flags = re.flags.includes("g") ? re.flags : re.flags + "g";
  const gRe = new RegExp(re.source, flags);
  const spans: TextSpan[] = [];
  let m: RegExpExecArray | null;
  while ((m = gRe.exec(text)) !== null) {
    const val = m[group];
    if (val) {
      const subIdx = m[0].lastIndexOf(val);
      spans.push({ at: m.index + (subIdx >= 0 ? subIdx : 0), len: val.length });
    }
    if (!m[0].length) gRe.lastIndex++;
  }
  return spans;
}

export function mergeSpans(spans: TextSpan[], mergeAdjacent = false): TextSpan[] {
  const valid = spans
    .filter((s) => s.at >= 0 && s.len > 0)
    .sort((a, b) => a.at - b.at || b.len - a.len);
  const out: TextSpan[] = [];
  for (const s of valid) {
    const prev = out[out.length - 1];
    const touches = mergeAdjacent ? s.at <= prev?.at + prev?.len : s.at < prev?.at + prev?.len;
    if (prev && touches) {
      const end = Math.max(prev.at + prev.len, s.at + s.len);
      prev.len = end - prev.at;
    } else if (!prev || s.at >= prev.at + prev.len) {
      out.push({ ...s });
    }
  }
  return out;
}

export function isInExcluded(text: string, idx: number, excludes: string[]): boolean {
  for (const w of excludes) {
    let from = Math.max(0, idx - w.length + 1);
    while (from <= idx) {
      const pos = text.indexOf(w, from);
      if (pos < 0 || pos > idx) break;
      if (idx >= pos && idx < pos + w.length) return true;
      from = pos + 1;
    }
  }
  return false;
}

export function particleMatches(
  text: string,
  ch: string,
  excludes: string[],
  allowBefore?: RegExp,
  allowAfter?: RegExp,
): TextSpan[] {
  const out: TextSpan[] = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== ch) continue;
    if (i === 0) continue; // particles never begin a sentence
    if (isInExcluded(text, i, excludes)) continue;
    const prev = text[i - 1];
    const next = text[i + 1] || "";
    if (/[、。？！「」『』（()\s]/.test(prev)) continue;
    if (allowBefore && !allowBefore.test(prev)) continue;
    if (allowAfter && !allowAfter.test(next)) continue;
    out.push({ at: i, len: 1 });
  }
  return out;
}

const STAGE_RULES: Record<number, Record<number, HighlightExtractor>> = {
  0: N5_HIGHLIGHT_RULES,
  1: N4_HIGHLIGHT_RULES,
  2: N3_HIGHLIGHT_RULES,
  3: N2_HIGHLIGHT_RULES,
};

export function extractGrammarHighlights(
  grammarId: number,
  plainJp: string,
  stage = 0,
): TextSpan[] {
  if (!plainJp) return [];
  const fn = STAGE_RULES[stage]?.[grammarId];
  if (!fn) return [];
  return mergeSpans(fn(plainJp));
}
