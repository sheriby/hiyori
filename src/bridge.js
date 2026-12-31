// Minimal Compatibility Bridge — exposes only the window globals still
// referenced by mobile shell modules (mobile/*.js) and Playwright E2E tests.
import { icon } from "./utils/icons.js";
import { pad } from "./utils/text.js";
import {
  courseGrammar,
  courseWords,
  episodes,
  inStage,
  isPreviewStage,
  kana,
  LESSONS,
  packForLesson,
  packLocalLesson,
  passageClips,
  passageId,
  PLAN,
  sections,
  STAGES,
  storyClips,
  WORDS,
} from "./stores/courseStore.js";
import {
  db,
  groupSession,
  nextGroup,
  passed,
  progress,
  save,
  selectStage,
  stageRef,
  toast,
  uiState,
} from "./stores/useAppStore.ts";
import {
  audioState,
  draftVoices,
  isPreviewClip,
  preferences,
  sceneIds,
  setVoices,
  showVoices,
  stopSound,
  updatePlayback,
  voiceFor,
  voices,
  voiceSource,
} from "./stores/useAudioStore.ts";
import { flowLabels, stepUrl } from "./services/studyFlow.js";
import { drillWord, newDrill } from "./services/drills.js";
import { groupTest, mkQ } from "./features/quiz/quizLogic.js";
import { syncRouteState as render } from "./router/routeCoordinator.ts";
import { Review } from "./domain/review.ts";
import { pointUrl } from "./utils/studyPackFormat.ts";

export function installBridge() {
  Object.assign(window, {
    // Mobile shell helpers & course data
    icon,
    pad,
    STAGES,
    isPreviewStage,
    WORDS,
    LESSONS,
    PLAN,
    passageClips,
    passageId,
    packForLesson,
    packLocalLesson,
    episodes,
    storyClips,
    inStage,
    sections,
    courseWords,
    courseGrammar,
    kana,
    // App state & study flow
    progress,
    db,
    save,
    toast,
    selectStage,
    passed,
    nextGroup,
    groupSession,
    flowLabels,
    stepUrl,
    // Audio
    sceneIds,
    isPreviewClip,
    preferences,
    showVoices,
    draftVoices,
    voiceFor,
    voiceSource,
    stopSound,
    updatePlayback,
    // Quiz, drills, render & test compatibility
    groupTest,
    mkQ,
    newDrill,
    drillWord,
    render,
    Review,
    N5Study: { pointUrl },
  });

  // Live getters/setters for reactive state read/written by mobile & E2E tests
  const liveProps = {
    stage: { get: () => stageRef.value, set: (v) => { stageRef.value = v; } },
    route: { get: () => uiState.route, set: (v) => { uiState.route = v; } },
    arg: { get: () => uiState.arg, set: (v) => { uiState.arg = v; } },
    quiz: { get: () => uiState.quiz, set: (v) => { uiState.quiz = v; } },
    flash: { get: () => uiState.flash, set: (v) => { uiState.flash = v; } },
    drill: { get: () => uiState.drill, set: (v) => { uiState.drill = v; } },
    listening: { get: () => uiState.listening, set: (v) => { uiState.listening = v; } },
    voices: { get: () => voices, set: (v) => { setVoices(v); } },
    activeClip: { get: () => audioState.activeClip, set: (v) => { audioState.activeClip = v; } },
    activeAudio: { get: () => audioState.activeAudio, set: (v) => { audioState.activeAudio = v; } },
    app: { get: () => document.querySelector("#app") },
  };
  for (const [key, desc] of Object.entries(liveProps)) {
    Object.defineProperty(window, key, { ...desc, configurable: true });
  }
}
