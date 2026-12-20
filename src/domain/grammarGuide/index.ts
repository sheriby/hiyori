// Stage-agnostic registry & pure lookup helpers for TRY!-grade structured grammar guides.
// Register new levels (e.g. N4 TRY! Plan B) in LEVEL_GUIDES without touching UI components.
// Zero DOM, storage, Vue, or upward layer imports.
import type {
  GrammarChapter,
  GrammarGuideEntry,
  LevelGrammarGuide,
} from "./types.ts";
import { N5_LEVEL_GUIDE } from "../levels/n5/grammar/index.ts";
import { N4_LEVEL_GUIDE } from "../levels/n4/grammar/index.ts";
import { N3_LEVEL_GUIDE } from "../levels/n3/grammar/index.ts";
import { N2_LEVEL_GUIDE } from "../levels/n2/grammar/index.ts";

export type {
  GrammarCheckItem,
  GrammarContrast,
  GrammarExample,
  GrammarFormRow,
  GrammarGuideEntry,
  GrammarChapter,
  LevelGrammarGuide,
  TextSpan,
} from "./types.ts";

interface IndexedGuide {
  chapters: readonly GrammarChapter[];
  byId: Record<number, GrammarGuideEntry>;
  chapterById: Record<number, GrammarChapter>;
  readingOrder: readonly number[];
}

function indexGuide(guide: LevelGrammarGuide): IndexedGuide {
  return {
    chapters: guide.chapters,
    byId: Object.fromEntries(guide.entries.map((entry) => [entry.id, entry])),
    chapterById: Object.fromEntries(
      guide.chapters.flatMap((ch) => ch.ids.map((id) => [id, ch])),
    ),
    readingOrder: guide.chapters.flatMap((ch) => ch.ids),
  };
}

const LEVEL_GUIDES: Record<number, LevelGrammarGuide> = {
  0: N5_LEVEL_GUIDE,
  1: N4_LEVEL_GUIDE,
  2: N3_LEVEL_GUIDE,
  3: N2_LEVEL_GUIDE,
};

const INDEX_CACHE: Record<number, IndexedGuide> = {};

function getIndexed(stage = 0): IndexedGuide | null {
  if (INDEX_CACHE[stage]) return INDEX_CACHE[stage];
  const guide = LEVEL_GUIDES[stage];
  if (!guide) return null;
  const indexed = indexGuide(guide);
  INDEX_CACHE[stage] = indexed;
  return indexed;
}

export function hasGrammarGuide(stage = 0): boolean {
  return Boolean(LEVEL_GUIDES[stage]);
}

export function getGrammarChapters(stage = 0): readonly GrammarChapter[] {
  return getIndexed(stage)?.chapters || [];
}

export function getGrammarGuideMap(
  stage = 0,
): Record<number, GrammarGuideEntry> {
  return getIndexed(stage)?.byId || {};
}

export function getGrammarEntry(
  id: number,
  stage = 0,
): GrammarGuideEntry | null {
  return getIndexed(stage)?.byId[id] || null;
}

export function getGrammarChapter(
  id: number,
  stage = 0,
): GrammarChapter | null {
  return getIndexed(stage)?.chapterById[id] || null;
}

export function getGrammarNeighbors(
  id: number,
  stage = 0,
): { prev: number | null; next: number | null } {
  const order = getIndexed(stage)?.readingOrder;
  if (!order) return { prev: null, next: null };
  const idx = order.indexOf(id);
  if (idx < 0) return { prev: null, next: null };
  return {
    prev: idx > 0 ? order[idx - 1] : null,
    next: idx < order.length - 1 ? order[idx + 1] : null,
  };
}
