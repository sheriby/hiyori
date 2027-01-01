import {
  createRouter,
  type RouteLocationNormalizedLoaded,
  type RouteRecordRaw,
  type Router,
} from "vue-router";
import { createSlashlessHashHistory, type SlashlessHashHistory } from "./hashHistory";
import { attachNavHistory } from "./navHistory";
import { ensureStageLoaded, owners, sections } from "../stores/courseStore.ts";
import { stageFromLevelName } from "../domain/levels/stageMeta.ts";
import { groupSession, nextGroup, stageRef } from "../stores/useAppStore.ts";
import { ensureTokensLoaded, isTokensLoaded } from "../utils/tokenLoader.ts";
import { ensureN5ContentLoaded, isN5ContentLoaded } from "../utils/n5ContentLoader.ts";
import { ensurePassagesLoaded, isPassagesLoaded } from "../utils/passageLoader.ts";
import HomeView from "../views/HomeView.vue";
import CatalogView from "../views/CatalogView.vue";
import StudyLessonView from "../views/StudyLessonView.vue";

const PracticeView = () => import("../views/PracticeView.vue");
const FlashcardView = () => import("../features/flashcards/FlashcardView.vue");
const DrillView = () => import("../features/drills/DrillView.vue");
const QuizView = () => import("../features/quiz/QuizView.vue");
const SavedView = () => import("../views/SavedView.vue");
const DictionaryView = () => import("../features/dictionary/DictionaryView.vue");
const SourcesView = () => import("../views/SourcesView.vue");
const TopicView = () => import("../views/TopicView.vue");
const WordGuideView = () => import("../views/WordGuideView.vue");
const VocabBookView = () => import("../views/VocabBookView.vue");
const DojoView = () => import("../views/DojoView.vue");
const KanaLabView = () => import("../views/KanaLabView.vue");

declare module "vue-router" {
  interface RouteMeta {
    route?: string;
    surface?: "browse" | "study";
    openVoices?: boolean;
  }
}

export interface AppRouterOptions {
  hasLesson?: (id: number) => boolean;
  hasGrammar?: (id: number) => boolean;
  ensureStage?: (stage: number) => Promise<void>;
}

export interface AppRouterBundle {
  router: Router;
  history: SlashlessHashHistory;
}

export interface ExtractedRouteFields {
  route: string;
  arg: string;
  part: string;
  openVoices: boolean;
}

const routes: RouteRecordRaw[] = [
  { path: "/", alias: "/home", name: "home", component: HomeView, meta: { route: "home", surface: "browse" } },
  { path: "/voices", name: "voices", component: HomeView, meta: { route: "home", surface: "browse", openVoices: true } },
  { path: "/lessons", alias: "/roadmap", name: "lessons", component: CatalogView, meta: { route: "lessons", surface: "browse" } },
  { path: "/topics", name: "topics", component: CatalogView, meta: { route: "topics", surface: "browse" } },
  { path: "/kana", name: "kana", component: CatalogView, meta: { route: "kana", surface: "browse" } },
  { path: "/words", name: "words", component: CatalogView, meta: { route: "words", surface: "browse" } },
  { path: "/grammar", name: "grammar", component: CatalogView, meta: { route: "grammar", surface: "browse" } },
  { path: "/practice", name: "practice", component: PracticeView, meta: { route: "practice", surface: "browse" } },
  { path: "/saved", name: "saved", component: SavedView, meta: { route: "saved", surface: "browse" } },
  { path: "/dictionary/:arg?/:part?", name: "dictionary", component: DictionaryView, meta: { route: "dictionary", surface: "browse" } },
  { path: "/sources", name: "sources", component: SourcesView, meta: { route: "sources", surface: "browse" } },
  { path: "/flash/lesson/:part?/:section?", name: "flash-lesson", component: StudyLessonView, meta: { route: "flash", surface: "study" } },
  { path: "/flash/:arg?/:part?", name: "flash", component: FlashcardView, meta: { route: "flash", surface: "study" } },
  { path: "/lesson/:arg?/:part?/:step?/:sub?", name: "lesson", component: StudyLessonView, meta: { route: "lesson", surface: "study" } },
  { path: "/listen/:arg?/:part?/:sentence?", name: "listen", component: StudyLessonView, meta: { route: "listen", surface: "study" } },
  { path: "/point/:arg?/:part?/:section?/:rule?", name: "point", component: StudyLessonView, meta: { route: "point", surface: "study" } },
  { path: "/quiz/:arg?/:part?", name: "quiz", component: QuizView, meta: { route: "quiz", surface: "study" } },
  { path: "/train/:arg?/:part?", name: "train", component: DrillView, meta: { route: "train", surface: "study" } },
  { path: "/dojo/:arg?", name: "dojo", component: DojoView, meta: { route: "dojo", surface: "study" } },
  { path: "/kana-lab/:arg?/:part?", name: "kana-lab", component: KanaLabView, meta: { route: "kana-lab", surface: "study" } },
  { path: "/topic/:arg?/:part?", name: "topic", component: TopicView, meta: { route: "topic", surface: "study" } },
  { path: "/guide/:arg?", name: "guide", component: WordGuideView, meta: { route: "guide", surface: "browse" } },
  { path: "/vocab", name: "vocab", component: VocabBookView, meta: { route: "vocab", surface: "browse" } },
  { path: "/:pathMatch(.*)*", name: "not-found", component: HomeView, meta: { route: "home", surface: "browse" } },
];

function firstString(value: unknown): string {
  if (Array.isArray(value)) return typeof value[0] === "string" ? value[0] : "";
  return typeof value === "string" ? value : "";
}

export function extractRouteFields(
  to: RouteLocationNormalizedLoaded,
): ExtractedRouteFields {
  const route = typeof to.meta.route === "string" ? to.meta.route : "home";
  let arg = firstString(to.params.arg);
  const part = firstString(to.params.part);
  if (route === "dictionary" && !arg) {
    arg = firstString(to.query.q);
  }
  return { route, arg, part, openVoices: Boolean(to.meta.openVoices) };
}

export function resolveStagesForSegments(
  route: string,
  arg = "",
  part = "",
  routeName = "",
): number[] {
  const courseOwners = owners as Record<string, number[]>;
  const stages = new Set<number>();
  const add = (s: number | undefined) => {
    if (typeof s === "number" && Number.isInteger(s) && s >= 1) stages.add(s);
  };
  if ((route === "lesson" || route === "listen") && /^\d+$/.test(arg)) {
    add(courseOwners.l[Number(arg)]);
  } else if (route === "point") {
    if (/^\d+$/.test(arg)) add(courseOwners.g[Number(arg)]);
    if (/^\d+$/.test(part)) add(courseOwners.l[Number(part)]);
  } else if (route === "flash") {
    if ((routeName === "flash-lesson" || arg === "lesson" || arg === "course") && /^\d+$/.test(part)) {
      add(courseOwners.l[Number(part)]);
    } else {
      const m = /^(?:all|due)-(n[234])$/i.exec(arg);
      if (m) add(stageFromLevelName(m[1]));
    }
  } else if (route === "quiz") {
    if (["read", "unit", "lesson", "focus", "listen"].includes(arg) && /^\d+$/.test(part)) {
      add(courseOwners.l[Number(part)]);
    } else if (arg === "point" && /^\d+$/.test(part)) {
      add(courseOwners.g[Number(part)]);
    }
  } else if (route === "topic") {
    add(stageFromLevelName(arg));
  } else if (route === "dojo") {
    add(stageFromLevelName(arg));
  }
  return [...stages];
}

function resolveActiveStagesForDojo(): number[] {
  const stages = new Set<number>();
  const add = (s: number) => {
    if (Number.isInteger(s) && s >= 1) stages.add(s);
  };
  add(stageRef.value);
  if (typeof location !== "undefined" && location.href) {
    try {
      add(stageFromLevelName(new URL(location.href).searchParams.get("stage")));
    } catch {}
  }
  if (typeof localStorage !== "undefined") {
    try {
      const saved =
        localStorage.getItem("hiyori-level") ||
        localStorage.getItem("hiyori-stage");
      add(stageFromLevelName(saved));
    } catch {}
  }
  return [...stages];
}

const TOKEN_INDEX_ROUTES = new Set([
  "lesson",
  "listen",
  "point",
  "flash",
  "quiz",
  "topic",
  "saved",
  "grammar",
  "dictionary",
  "train",
]);

const N5_CONTENT_AWAIT_ROUTES = new Set([
  "lesson",
  "listen",
  "point",
  "topic",
  "quiz",
  "train",
]);

const N5_CONTENT_PREFETCH_ROUTES = new Set(["flash", "saved", "dictionary"]);
const PASSAGES_PREFETCH_ROUTES = new Set([
  "lesson",
  "listen",
  "point",
  "flash",
  "quiz",
  "saved",
  "dictionary",
]);

export function createAppRouter(options?: AppRouterOptions): AppRouterBundle {
  const history = createSlashlessHashHistory();
  const router = createRouter({ history, routes });
  attachNavHistory(router, history);
  const loadStage = options?.ensureStage ?? ensureStageLoaded;

  router.beforeEach(async (to) => {
    const route = typeof to.meta.route === "string" ? to.meta.route : "";
    const rawArg = firstString(to.params.arg);
    const rawPart = firstString(to.params.part);
    const routeName = typeof to.name === "string" ? to.name : "";

    const neededStages = new Set(
      resolveStagesForSegments(route, rawArg, rawPart, routeName),
    );
    if (route === "dojo") {
      for (const s of resolveActiveStagesForDojo()) neededStages.add(s);
    }
    const blockingLoads: Promise<unknown>[] = [];
    if (neededStages.size) {
      blockingLoads.push(
        ...[...neededStages].map((s) => loadStage(s).catch(() => {})),
      );
    }
    const flashNeedsContentNow = (() => {
      if (route !== "flash") return false;
      if (rawArg !== "lesson" && routeName !== "flash-lesson") return false;
      const lessonIdx = Number(rawPart);
      if (!Number.isInteger(lessonIdx) || lessonIdx < 0) return false;
      const secIdx = nextGroup(lessonIdx);
      const sec = secIdx >= 0 ? sections[lessonIdx]?.[secIdx] : null;
      const sess = secIdx >= 0 ? groupSession(lessonIdx) : null;
      if (!sec || !sess) return true;
      return Boolean(
        sec.scene ||
          sess.quiz ||
          sess.phase ||
          (sess.pos ?? 0) >= (sec.words?.length ?? 0),
      );
    })();
    if ((N5_CONTENT_AWAIT_ROUTES.has(route) || flashNeedsContentNow) && !isN5ContentLoaded()) {
      blockingLoads.push(ensureN5ContentLoaded().catch(() => {}));
    } else if (N5_CONTENT_PREFETCH_ROUTES.has(route) && !isN5ContentLoaded()) {
      void ensureN5ContentLoaded().catch(() => {});
    }
    if (PASSAGES_PREFETCH_ROUTES.has(route) && !isPassagesLoaded()) {
      void ensurePassagesLoaded().catch(() => {});
    }
    if (blockingLoads.length) {
      await Promise.all(blockingLoads);
    }
    if (TOKEN_INDEX_ROUTES.has(route) && !isTokensLoaded()) {
      void ensureTokensLoaded().catch(() => {});
    }

    if (
      (route === "lesson" || route === "listen") &&
      options?.hasLesson &&
      (!/^\d+$/.test(rawArg) || !options.hasLesson(Number(rawArg)))
    ) {
      return { name: "home", replace: true };
    }
    if (
      route === "point" &&
      options?.hasGrammar &&
      (!/^\d+$/.test(rawArg) || !options.hasGrammar(Number(rawArg)))
    ) {
      return { name: "home", replace: true };
    }
    return true;
  });

  return { router, history };
}
