// Stage-agnostic registry & pure lookup helpers for TRY!-grade structured grammar guides.
// N5 (stage 0) loads eagerly; N4/N3/N2 guides register dynamically via registerLevelGuide()
// or on-demand via ensureLevelGuide() so browser cold start stays slim.
// Zero DOM, storage, Vue, or upward layer imports.
import type {
  GrammarChapter,
  GrammarGuideEntry,
  LevelGrammarGuide,
} from "./types.ts";
import { N5_LEVEL_GUIDE } from "../levels/n5/grammar/index.ts";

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
};

const INDEX_CACHE: Record<number, IndexedGuide> = {};
const PENDING_LOADS = new Map<number, Promise<LevelGrammarGuide | null>>();

export type StageGuideLoader = (stage: number) => Promise<void> | void;
let stageGuideLoader: StageGuideLoader | null = null;

export function registerStageGuideLoader(
  loader: StageGuideLoader | null,
): void {
  stageGuideLoader = typeof loader === "function" ? loader : null;
}

export function registerLevelGuide(
  stage: number,
  guide: LevelGrammarGuide,
): void {
  if (!guide || !Array.isArray(guide.entries)) return;
  LEVEL_GUIDES[stage] = guide;
  delete INDEX_CACHE[stage];
}

export function isLevelGuideLoaded(stage = 0): boolean {
  return Boolean(LEVEL_GUIDES[stage]);
}

// Node.js test compatibility: synchronously hydrate lazy N4/N3/N2 guides when
// legacy Node test suites call synchronous getters without awaiting ensureLevelGuide().
// Never executes in browsers and carries zero static module references for Vite/Rollup.
function tryLoadGuideSyncInNode(stage: number): LevelGrammarGuide | null {
  if (LEVEL_GUIDES[stage]) return LEVEL_GUIDES[stage];
  const proc = (
    globalThis as {
      process?: {
        versions?: { node?: string };
        getBuiltinModule?: (id: string) => any;
      };
    }
  ).process;
  if (!proc?.versions?.node || typeof proc.getBuiltinModule !== "function") {
    return null;
  }
  const slug = stage === 1 ? "n4" : stage === 2 ? "n3" : stage === 3 ? "n2" : "";
  if (!slug) return null;
  try {
    const mod = proc.getBuiltinModule("node:module");
    if (!mod?.createRequire) return null;
    const req = mod.createRequire(import.meta.url);
    const relPath = ["..", "levels", slug, "grammar", "index.ts"].join("/");
    const loaded = req(relPath) as Record<string, unknown>;
    const exportKey = `${slug.toUpperCase()}_LEVEL_GUIDE`;
    const guide = loaded?.[exportKey] as LevelGrammarGuide | undefined;
    if (guide && Array.isArray(guide.entries)) {
      registerLevelGuide(stage, guide);
      return guide;
    }
  } catch {
    // Ignore outside Node or when a guide module is unavailable.
  }
  return null;
}

export async function ensureLevelGuide(
  stage = 0,
): Promise<LevelGrammarGuide | null> {
  if (LEVEL_GUIDES[stage]) return LEVEL_GUIDES[stage];
  const existing = PENDING_LOADS.get(stage);
  if (existing) return existing;

  if (stage !== 1 && stage !== 2 && stage !== 3) return null;

  const loader = stageGuideLoader;
  if (loader) {
    const task = Promise.resolve()
      .then(() => loader(stage))
      .then(() => LEVEL_GUIDES[stage] || tryLoadGuideSyncInNode(stage) || null)
      .finally(() => {
        PENDING_LOADS.delete(stage);
      });
    PENDING_LOADS.set(stage, task);
    return task;
  }

  return tryLoadGuideSyncInNode(stage);
}

function getIndexed(stage = 0): IndexedGuide | null {
  if (INDEX_CACHE[stage]) return INDEX_CACHE[stage];
  const guide = LEVEL_GUIDES[stage] ?? tryLoadGuideSyncInNode(stage);
  if (!guide) return null;
  const indexed = indexGuide(guide);
  INDEX_CACHE[stage] = indexed;
  return indexed;
}

export function hasGrammarGuide(stage = 0): boolean {
  return Boolean(LEVEL_GUIDES[stage] ?? tryLoadGuideSyncInNode(stage));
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
