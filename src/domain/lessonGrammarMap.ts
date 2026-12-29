// Stage-agnostic mapping from lesson grammar rules (lessonIdx-sectionIdx-ruleIdx)
// to canonical grammar guide entries, verified dialogue lines, and exact highlight spans.
// Zero DOM, storage, Vue, or upward layer imports.
import type { TextSpan } from "./grammarGuide/types.ts";
import { extractGrammarHighlights } from "./grammarHighlight.ts";
import { N5_LESSON_GRAMMAR_DATA } from "./levels/n5/lessonGrammarMap.ts";

export type { TextSpan } from "./grammarGuide/types.ts";

export interface HighlightSpec {
  highlight: string;
  context?: string;
}

export interface LessonGrammarMapping {
  g: number | null;
  line?: number;
  highlight?: string;
  context?: string;
  highlights?: HighlightSpec[];
  dialoguePatterns?: string[];
}

export function resolveHighlightRange(
  plainText: string,
  highlight?: string,
  context?: string,
): TextSpan[] {
  if (!plainText || !highlight) return [];
  if (context != null && context !== "") {
    const ctxAt = plainText.indexOf(context);
    const rel = context.indexOf(highlight);
    if (ctxAt >= 0 && rel >= 0) {
      return [{ at: ctxAt + rel, len: highlight.length }];
    }
    // Strict: never fall back to global indexOf when an explicit context fails.
    return [];
  }
  const at = plainText.indexOf(highlight);
  return at >= 0 ? [{ at, len: highlight.length }] : [];
}

function dedupeSpans(raw: TextSpan[], maxLen: number): TextSpan[] {
  const sorted = [...raw].sort((a, b) => a.at - b.at || b.len - a.len);
  const out: TextSpan[] = [];
  for (const sp of sorted) {
    if (sp.len <= 0 || sp.at < 0 || sp.at + sp.len > maxLen) continue;
    const prev = out[out.length - 1];
    if (prev && sp.at < prev.at + prev.len) {
      const end = Math.max(prev.at + prev.len, sp.at + sp.len);
      prev.len = end - prev.at;
      continue;
    }
    out.push({ ...sp });
  }
  return out;
}

export function resolveMappingSpans(
  plainText: string,
  mapping: LessonGrammarMapping | null | undefined,
): TextSpan[] {
  if (!plainText || !mapping) return [];
  if (mapping.highlights?.length) {
    const spans: TextSpan[] = [];
    for (const spec of mapping.highlights) {
      spans.push(...resolveHighlightRange(plainText, spec.highlight, spec.context));
    }
    return dedupeSpans(spans, plainText.length);
  }
  if (mapping.highlight) {
    return resolveHighlightRange(plainText, mapping.highlight, mapping.context);
  }
  return [];
}

const STAGE_MAPS: Record<number, Record<string, LessonGrammarMapping>> = {
  0: N5_LESSON_GRAMMAR_DATA,
};

export function getLessonGrammarTable(
  stage = 0,
): Record<string, LessonGrammarMapping> {
  return STAGE_MAPS[stage] || {};
}

export function resolveLessonGrammarMapping(
  lessonIdx: number,
  sectionIdx: number,
  ruleIdx: number,
  stage = 0,
): LessonGrammarMapping | null {
  return STAGE_MAPS[stage]?.[`${lessonIdx}-${sectionIdx}-${ruleIdx}`] ?? null;
}

export function extractDialogueHighlights(
  lessonIdx: number,
  sectionIdx: number,
  lineIdx: number,
  plainLine: string,
  stage = 0,
): TextSpan[] {
  if (!plainLine) return [];
  const table = STAGE_MAPS[stage];
  if (!table) return [];
  const raw: TextSpan[] = [];
  for (let ruleIdx = 0; ruleIdx < 4; ruleIdx++) {
    const m = table[`${lessonIdx}-${sectionIdx}-${ruleIdx}`];
    if (!m) break;
    if (m.g != null) {
      if (m.line === lineIdx && (m.highlights?.length || m.highlight)) {
        raw.push(...resolveMappingSpans(plainLine, m));
      } else {
        raw.push(...extractGrammarHighlights(m.g, plainLine, stage));
      }
    } else if (m.dialoguePatterns?.length) {
      const sorted = [...m.dialoguePatterns].sort((a, b) => b.length - a.length);
      for (const pat of sorted) {
        if (!pat) continue;
        let from = 0;
        while (from < plainLine.length) {
          const at = plainLine.indexOf(pat, from);
          if (at < 0) break;
          raw.push({ at, len: pat.length });
          from = at + pat.length;
        }
      }
    }
  }
  return dedupeSpans(raw, plainLine.length);
}
