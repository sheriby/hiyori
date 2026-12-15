// Compatibility Bridge — exposes read/write properties & helpers on window
// for legacy data scripts (data/lexicon.js, data/n5-study.js, data/saved.js,
// data/results.js, data/touch.js) and mobile shell modules.
import { icon, paths } from "./utils/icons.js";
import {
  $,
  aud,
  back,
  btn,
  day,
  esc,
  ext,
  head,
  link,
  mixedText,
  pad,
  passageText,
  plain,
  ruby,
  today,
  wordLabel,
} from "./utils/text.js";
import {
  ACTIVE_STAGES,
  chapters,
  CLOZE,
  courseGrammar,
  coursePacks,
  courseWords,
  coverStyle,
  CUES,
  episodes,
  extraVoices,
  GRAMMAR,
  inStage,
  isPreviewStage,
  kana,
  LESSONS,
  levelOf,
  LISTEN,
  localId,
  offsets,
  owners,
  packForLesson,
  packForStage,
  packLocalLesson,
  packMounted,
  passageClips,
  passageId,
  PLAN,
  sections,
  spellings,
  STAGES,
  stages,
  storyClipId,
  storyClips,
  storyRef,
  unitName,
  vocabMap,
  WORDS,
  wordSection,
} from "./stores/courseStore.js";
import {
  activity,
  cardClip,
  db,
  dueCards,
  dueGrammar,
  dueWords,
  filterRef,
  finished,
  groupSession,
  nextGroup,
  nextStep,
  nextUnit,
  passed,
  platform,
  progress,
  readerSettings,
  rememberSection,
  save,
  schedule,
  scheduleWord,
  selectStage,
  stageRef,
  star,
  studied,
  studyTimes,
  toast,
  trackWord,
  uiState,
} from "./stores/progressStore.js";
import {
  audio,
  audioState,
  draftVoices,
  isPreviewClip,
  preferences,
  sceneIds,
  setVoices,
  showVoices,
  stopSound,
  toggleAudio,
  updatePlayback,
  voiceDefaults,
  voiceFor,
  voices,
  voiceSource,
} from "./stores/audioStore.js";
import { clearLine, inspectLine } from "./services/breakdown.js";
import { selectPattern } from "./services/readerViews.js";
import {
  answerExplanation,
  finishSection,
  flowLabels,
  flowState,
  stepUrl,
} from "./services/studyFlow.js";
import { startFlash } from "./services/flashcards.js";
import { arrangeFrame, drillWord, newDrill, skillsDue } from "./services/drills.js";
import { mkQ, startQuiz } from "./services/quizEngine.js";
import { go, render } from "./services/renderer.js";

export function installBridge() {
  Object.assign(window, {
    paths,
    icon,
    $,
    esc,
    plain,
    ruby,
    pad,
    day,
    today,
    btn,
    link,
    head,
    back,
    ext,
    aud,
    star,
    wordLabel,
    passageText,
    mixedText,
    STAGES,
    ACTIVE_STAGES,
    stages,
    chapters,
    isPreviewStage,
    WORDS,
    GRAMMAR,
    LESSONS,
    CLOZE,
    CUES,
    LISTEN,
    PLAN,
    offsets,
    owners,
    extraVoices,
    packMounted,
    passageClips,
    passageId,
    coursePacks,
    packForStage,
    packForLesson,
    packLocalLesson,
    localId,
    levelOf,
    unitName,
    episodes,
    storyRef,
    storyClipId,
    storyClips,
    inStage,
    sections,
    spellings,
    vocabMap,
    wordSection,
    courseWords,
    courseGrammar,
    kana,
    coverStyle,
    platform,
    progress,
    db,
    save,
    activity,
    toast,
    selectStage,
    dueWords,
    dueCards,
    dueGrammar,
    passed,
    studied,
    finished,
    nextGroup,
    nextStep,
    nextUnit,
    groupSession,
    rememberSection,
    finishSection,
    schedule,
    scheduleWord,
    trackWord,
    cardClip,
    readerSettings,
    studyTimes,
    flowLabels,
    flowState,
    stepUrl,
    answerExplanation,
    audio,
    sceneIds,
    preferences,
    showVoices,
    draftVoices,
    voiceDefaults,
    voiceFor,
    voiceSource,
    toggleAudio,
    stopSound,
    updatePlayback,
    inspectLine,
    clearLine,
    selectPattern,
    mkQ,
    newDrill,
    drillWord,
    arrangeFrame,
    skillsDue,
    startQuiz,
    startFlash,
    render,
    go,
  });

  // Live getters/setters for reactive state read by legacy scripts
  const liveProps = {
    stage: {
      get: () => stageRef.value,
      set: (v) => {
        stageRef.value = v;
      },
    },
    filter: {
      get: () => filterRef.value,
      set: (v) => {
        filterRef.value = v;
      },
    },
    route: {
      get: () => uiState.route,
      set: (v) => {
        uiState.route = v;
      },
    },
    arg: {
      get: () => uiState.arg,
      set: (v) => {
        uiState.arg = v;
      },
    },
    part: {
      get: () => uiState.part,
      set: (v) => {
        uiState.part = v;
      },
    },
    showRuby: {
      get: () => uiState.showRuby,
      set: (v) => {
        uiState.showRuby = v;
      },
    },
    showTrans: {
      get: () => uiState.showTrans,
      set: (v) => {
        uiState.showTrans = v;
      },
    },
    quiz: {
      get: () => uiState.quiz,
      set: (v) => {
        uiState.quiz = v;
      },
    },
    flash: {
      get: () => uiState.flash,
      set: (v) => {
        uiState.flash = v;
      },
    },
    drill: {
      get: () => uiState.drill,
      set: (v) => {
        uiState.drill = v;
      },
    },
    listening: {
      get: () => uiState.listening,
      set: (v) => {
        uiState.listening = v;
      },
    },
    patternIndex: {
      get: () => uiState.patternIndex,
      set: (v) => {
        uiState.patternIndex = v;
      },
    },
    voices: {
      get: () => voices,
      set: (v) => {
        setVoices(v);
      },
    },
    activeClip: {
      get: () => audioState.activeClip,
      set: (v) => {
        audioState.activeClip = v;
      },
    },
    activeAudio: {
      get: () => audioState.activeAudio,
      set: (v) => {
        audioState.activeAudio = v;
      },
    },
    activePreview: {
      get: () => audioState.activePreview,
      set: (v) => {
        audioState.activePreview = v;
      },
    },
    activeRate: {
      get: () => audioState.activeRate,
      set: (v) => {
        audioState.activeRate = v;
      },
    },
    autoRead: {
      get: () => audioState.autoRead,
      set: (v) => {
        audioState.autoRead = v;
      },
    },
    app: {
      get: () => document.querySelector("#app"),
    },
  };
  for (const [key, desc] of Object.entries(liveProps)) {
    Object.defineProperty(window, key, { ...desc, configurable: true });
  }
}
