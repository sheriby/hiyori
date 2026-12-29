import {
  createRouter,
  type RouteLocationNormalizedLoaded,
  type RouteRecordRaw,
  type Router,
} from "vue-router";
import { createSlashlessHashHistory, type SlashlessHashHistory } from "./hashHistory";
import { attachNavHistory } from "./navHistory";
import HomeView from "../views/HomeView.vue";
import CatalogView from "../views/CatalogView.vue";
import PracticeView from "../views/PracticeView.vue";
import SavedView from "../views/SavedView.vue";
import DictionaryView from "../features/dictionary/DictionaryView.vue";
import FlashcardView from "../features/flashcards/FlashcardView.vue";
import DrillView from "../features/drills/DrillView.vue";
import QuizView from "../features/quiz/QuizView.vue";
import SourcesView from "../views/SourcesView.vue";
import TopicView from "../views/TopicView.vue";
import StudyLessonView from "../views/StudyLessonView.vue";
import VocabBookView from "../views/VocabBookView.vue";
import WordGuideView from "../views/WordGuideView.vue";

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
  { path: "/lesson/:arg?/:part?", name: "lesson", component: StudyLessonView, meta: { route: "lesson", surface: "study" } },
  { path: "/listen/:arg?/:part?/:sentence?", name: "listen", component: StudyLessonView, meta: { route: "listen", surface: "study" } },
  { path: "/point/:arg?/:part?/:section?/:rule?", name: "point", component: StudyLessonView, meta: { route: "point", surface: "study" } },
  { path: "/quiz/:arg?/:part?", name: "quiz", component: QuizView, meta: { route: "quiz", surface: "study" } },
  { path: "/train/:arg?/:part?", name: "train", component: DrillView, meta: { route: "train", surface: "study" } },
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

export function createAppRouter(options?: AppRouterOptions): AppRouterBundle {
  const history = createSlashlessHashHistory();
  const router = createRouter({ history, routes });
  attachNavHistory(router, history);

  router.beforeEach((to) => {
    const route = typeof to.meta.route === "string" ? to.meta.route : "";
    const rawArg = firstString(to.params.arg);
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
