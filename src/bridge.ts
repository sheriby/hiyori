// Minimal Compatibility Bridge — exposes only the window globals still
// referenced by mobile shell modules (mobile/*.js) and Playwright E2E tests.
import { icon } from "./utils/icons.ts";
import { pad } from "./utils/text.ts";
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
} from "./stores/courseStore.ts";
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
import { flowLabels, stepUrl } from "./services/studyFlow.ts";
import { drillWord, newDrill } from "./services/drills.ts";
import { groupTest, mkQ } from "./features/quiz/quizLogic.ts";
import { syncRouteState as render } from "./router/routeCoordinator.ts";
import { Review } from "./domain/review.ts";
import { pointUrl } from "./utils/studyPackFormat.ts";

export function installBridge(): void {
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
  const liveProps: Record<string, PropertyDescriptor> = {
    stage: { get: () => stageRef.value, set: (v: number) => { stageRef.value = v; } },
    route: { get: () => uiState.route, set: (v: string) => { uiState.route = v; } },
    arg: { get: () => uiState.arg, set: (v: string) => { uiState.arg = v; } },
    quiz: { get: () => uiState.quiz, set: (v: any) => { uiState.quiz = v; } },
    flash: { get: () => uiState.flash, set: (v: any) => { uiState.flash = v; } },
    drill: { get: () => uiState.drill, set: (v: any) => { uiState.drill = v; } },
    listening: { get: () => uiState.listening, set: (v: any) => { uiState.listening = v; } },
    voices: { get: () => voices, set: (v: VoicePreferences) => { setVoices(v); } },
    activeClip: { get: () => audioState.activeClip, set: (v: string) => { audioState.activeClip = v; } },
    activeAudio: { get: () => audioState.activeAudio, set: (v: string) => { audioState.activeAudio = v; } },
    app: { get: () => document.querySelector("#app") },
  };
  for (const [key, desc] of Object.entries(liveProps)) {
    Object.defineProperty(window, key, { ...desc, configurable: true });
  }
}
