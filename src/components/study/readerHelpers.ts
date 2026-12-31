import { icon } from "../../utils/icons.ts";
import {
  esc,
  ext,
  mixedText,
  pad,
  passageText,
  plain,
  sourceUrl,
} from "../../utils/text.ts";
import {
  courseWords,
  CUES,
  episodes,
  GRAMMAR,
  isDialogue,
  isPreviewStage,
  LESSONS,
  lessonWords,
  localId,
  owners,
  passageClips,
  passageId,
  PLAN,
  storyClips,
  storyRef,
  storyWords,
  WORDS,
} from "../../stores/courseStore.ts";
import { rubyModes } from "../../stores/useAppStore.ts";
import { sceneIds, speakerRole } from "../../stores/useAudioStore.ts";
import { sentenceHTML } from "../../services/breakdown.ts";
import { listeningCue, storyNames } from "../../services/readerViews.ts";
import { flowLabels, stepUrl } from "../../services/studyFlow.ts";

export type ReaderMode = "story" | "lesson" | "passage";

export interface SectionAction {
  action: string;
  label: string;
  arrow?: boolean;
}

export interface ReaderSceneProps {
  mode: ReaderMode;
  lessonId: number;
  storyIndex: number;
  sectionIndex: number;
  sectionAction?: SectionAction | null;
  hideChapterBar?: boolean;
}

export function resolveActiveClipsKey(
  mode: ReaderMode,
  storyIndex: number,
  lessonId: number,
  passageK: number,
): string {
  if (mode === "story") return storyClips(storyIndex).join(",");
  if (mode === "lesson") return sceneIds(lessonId).join(",");
  return passageK >= 0 ? passageClips(passageK).join(",") : "";
}

export function buildTitleHtml(
  mode: ReaderMode,
  story: any,
  lessonId: number,
  showRuby: boolean,
): string {
  if (mode === "story") {
    return story ? passageText(story.title, [], showRuby) : "";
  }
  if (mode === "lesson") {
    const lesson = LESSONS[lessonId];
    return lesson ? passageText(lesson[1]) : "";
  }
  return "";
}

export function buildPassageGrammarHeader(
  mode: ReaderMode,
  lessonId: number,
  sectionIndex: number,
): string {
  if (mode !== "passage") return "";
  const gs: number[] = PLAN[lessonId]?.[sectionIndex]?.[1] || [];
  return gs.map((g) => GRAMMAR[g]?.[0] || "").join("　");
}

export function buildSectionActionHtml(sectionAction?: SectionAction | null): string {
  if (!sectionAction) return "";
  const withArrow =
    sectionAction.arrow ??
    (sectionAction.action === "section-grammar" &&
      !String(sectionAction.label).includes("<svg"));
  return withArrow
    ? esc(sectionAction.label) + icon("arrow")
    : sectionAction.label;
}

export function buildNextChapterLink(
  mode: ReaderMode,
  storyIndex: number,
  storyLessonId: number,
  local: number,
  storyRoute: string,
  epCount = 6,
) {
  if (mode !== "story") return null;
  if (local < epCount - 1) {
    const nextStory = storyRef(storyIndex + 1)?.story;
    if (!nextStory) return null;
    return {
      href: `#${storyRoute}/${storyLessonId}/${local + 1}`,
      label: nextStory.label,
      isEpisode: true,
    };
  }
  return {
    href: "#" + stepUrl(storyLessonId, 2),
    label: flowLabels[2],
    isEpisode: false,
  };
}

export function buildLessonNextLink(lessonId: number) {
  return {
    href: "#" + stepUrl(lessonId, 2),
    label: flowLabels[2],
  };
}

export function resolveSceneMeta(props: ReaderSceneProps) {
  const {
    mode,
    lessonId,
    storyIndex,
    sectionIndex,
    sectionAction,
    hideChapterBar,
  } = props;
  const storyLessonId = mode === "story" ? Math.floor(storyIndex / 6) : lessonId;
  const local = mode === "story" ? storyIndex % 6 : sectionIndex;
  const story = mode === "story" ? storyRef(storyIndex)?.story || null : null;
  const episodeList = mode === "story" ? episodes(storyLessonId) : [];
  const passageK = mode === "passage" ? passageId(lessonId, sectionIndex) : -1;

  const bookKey =
    mode === "story"
      ? "story-" + storyIndex
      : mode === "lesson"
        ? "lesson-" + lessonId
        : "section-" + passageK;
  const glossaryBookKey =
    mode === "story"
      ? "gloss-" + storyIndex
      : mode === "lesson"
        ? "gloss-lesson-" + lessonId
        : "gloss-section-" + passageK;

  return {
    storyLessonId,
    local,
    story,
    episodeList,
    passageK,
    bookKey,
    glossaryBookKey,
    showChapterBar: mode === "story" && !hideChapterBar && !sectionAction,
    lessonNum: mode === "lesson" ? pad(localId("l", lessonId) + 1) : "",
    passageIsDialog:
      mode === "passage" && passageK >= 0 ? isDialogue(passageK) : false,
    passageGrammarHeader: buildPassageGrammarHeader(
      mode,
      lessonId,
      sectionIndex,
    ),
    storyNote: mode === "story" ? story?.note || "" : "",
    sectionActionHtml: buildSectionActionHtml(sectionAction),
    lessonNextLink: buildLessonNextLink(lessonId),
    clipsKey: resolveActiveClipsKey(mode, storyIndex, lessonId, passageK),
  };
}

export function resolveViewMeta(
  props: ReaderSceneProps,
  sceneMeta: ReturnType<typeof resolveSceneMeta>,
  {
    route,
    showRuby,
    rubyMode,
    isMobile,
  }: { route: string; showRuby: boolean; rubyMode: number; isMobile: boolean },
) {
  const storyRoute = route === "listen" ? "listen" : "lesson";
  const nextChapterLink = buildNextChapterLink(
    props.mode,
    props.storyIndex,
    sceneMeta.storyLessonId,
    sceneMeta.local,
    storyRoute,
    sceneMeta.episodeList.length || 6,
  );
  return {
    storyRoute,
    nextChapterLink,
    showPhoneNext:
      props.mode === "story" &&
      isMobile &&
      !props.hideChapterBar &&
      !props.sectionAction &&
      sceneMeta.local < (sceneMeta.episodeList.length || 6) - 1 &&
      !!nextChapterLink,
    rubyLabel: rubyModes[rubyMode] || rubyModes[0],
    isHoverKana: props.mode === "story" && rubyMode === 2,
    titleHtml: buildTitleHtml(
      props.mode,
      sceneMeta.story,
      props.lessonId,
      showRuby,
    ),
  };
}

export function isChainPlaying(
  audioState: { activePreview?: unknown; activeAudio?: string; activeRate?: number },
  clipsKey: string,
  targetRate: number,
): boolean {
  return (
    !audioState.activePreview &&
    !!clipsKey &&
    audioState.activeAudio === clipsKey &&
    audioState.activeRate === targetRate
  );
}

export function isClipPlaying(
  audioState: { activePreview?: unknown; activeClip?: string; activeAudio?: string },
  clip: string,
): boolean {
  return (
    !audioState.activePreview &&
    !!clip &&
    (audioState.activeClip === clip || audioState.activeAudio === clip)
  );
}

export function resolveSpeakerAvatar(speakerName: string, isReading: boolean): string {
  return !isReading && typeof HIYORI_META !== "undefined"
    ? HIYORI_META.avatarFor(speakerName) || ""
    : "";
}

export function buildRenderedLines({
  mode,
  story,
  storyIndex,
  lessonId,
  passageK,
  passageIsDialog,
  showRuby,
}: {
  mode: ReaderMode;
  story: any;
  storyIndex: number;
  lessonId: number;
  passageK: number;
  passageIsDialog: boolean;
  showRuby: boolean;
}) {
  if (mode === "story") {
    if (!story?.lines) return [];
    const clips = storyClips(storyIndex);
    const isReading = Boolean(story.reading);
    let prevSpeaker = "";
    return story.lines.map(([, zh]: [string, string], j: number) => {
      const turn = isReading ? "read" : (story.turns?.[j] ?? j % 2);
      const isChatDialogue = !isReading && (turn === 0 || turn === 1);
      const speakerName = isReading
        ? pad(j + 1)
        : story.roles?.[j] || storyNames[j % 2];
      const sameSpeaker = isChatDialogue && speakerName === prevSpeaker;
      if (isChatDialogue) prevSpeaker = speakerName;
      const avatar = resolveSpeakerAvatar(speakerName, isReading);
      return {
        key: `${storyIndex}-${j}`,
        turnClass: "turn-" + turn,
        isChatDialogue,
        speakerName,
        guestInitial: speakerName.slice(0, 2),
        sameSpeaker,
        avatar,
        clip: clips[j],
        audioLabel: "播放第" + (j + 1) + "句",
        jpHtml: sentenceHTML(storyIndex, j),
        zhHtml: esc(zh),
      };
    });
  }

  if (mode === "lesson") {
    const lines: any[] = LESSONS[lessonId]?.[3] || [];
    return lines.map(([jp, zh]: [string, string], j: number) => ({
      key: `l-${lessonId}-${j}`,
      turnClass: "",
      isChatDialogue: false,
      speakerName: speakerRole(lessonId, j).toUpperCase(),
      guestInitial: "",
      sameSpeaker: false,
      avatar: "",
      clip: "l" + lessonId + "-" + j,
      audioLabel: "播放第" + (j + 1) + "句",
      jpHtml: passageText(jp, [], showRuby),
      zhHtml: esc(zh),
    }));
  }

  const k = passageK;
  const lines: any[] = (typeof PASSAGES !== "undefined" ? PASSAGES[k] : null) || [];
  const focus =
    (typeof PASSAGE_FOCUS !== "undefined" ? PASSAGE_FOCUS[k] : []) || [];
  return lines.map(([jp, zh]: [string, string], j: number) => ({
    key: `p-${k}-${j}`,
    turnClass: "",
    isChatDialogue: false,
    speakerName: passageIsDialog ? "AB"[j % 2] : pad(j + 1),
    guestInitial: "",
    sameSpeaker: false,
    avatar: "",
    clip: "p" + k + "-" + j,
    audioLabel: "播放本句",
    jpHtml: passageText(jp, focus, showRuby),
    zhHtml: esc(zh),
  }));
}

export function findLineIndex(lines: any[], jp: string, w?: number | null): number {
  const match = w != null ? lines.findIndex(([, , hits]) => hits?.[w]) : -1;
  if (match >= 0) return match;
  return jp ? lines.findIndex(([text]) => plain(text).includes(jp)) : -1;
}

export function buildGlossaryItems({
  mode,
  story,
  storyIndex,
  lessonId,
  sectionIndex,
  passageK,
}: {
  mode: ReaderMode;
  story: any;
  storyIndex: number;
  lessonId: number;
  sectionIndex: number;
  passageK: number;
}) {
  if (mode === "story") {
    if (!story?.lines) return [];
    const n = storyIndex;
    const storyStage = storyRef(n)?.pack?.stage ?? 0;
    const hideAudio = isPreviewStage(storyStage);
    const lines: any[] = story.lines;
    const ids = new Set<number>(
      lines.flatMap(([, , hits]: any) => Object.keys(hits || {}).map(Number)),
    );
    if (!story.tasks && n >= 6) {
      for (const w of courseWords(Math.floor(n / 6))) {
        const word = WORDS[w]?.[0];
        if (
          word &&
          word.length >= 2 &&
          lines.some(([jp]: [string]) => plain(jp).includes(word))
        ) {
          ids.add(w);
        }
      }
    }
    if (!story.tasks && n >= 6 && ids.size < 6) {
      for (const [w] of storyWords()) {
        if (owners.w[w] !== storyStage) continue;
        const word = WORDS[w]?.[0];
        if (
          word &&
          word.length >= 2 &&
          lines.some(([jp]: [string]) => plain(jp).includes(word))
        ) {
          ids.add(w);
        }
        if (ids.size >= 10) break;
      }
    }
    const wordEntries = [...ids].map((w) => ({
      w,
      clip: hideAudio ? null : "w" + w,
      line: findLineIndex(lines, WORDS[w]?.[0] || "", w),
      isWord: true,
    }));
    const known = new Set([...ids].map((w) => WORDS[w]?.[0]));
    const rawExtras: any[] =
      storyStage === 0
        ? (typeof FIRST_GLOSS !== "undefined" ? FIRST_GLOSS : undefined)?.[n] ??
          (typeof STORY_GLOSS !== "undefined" ? STORY_GLOSS : []).filter(
            ([term]: [string]) =>
              !known.has(term) && lines.some(([jp]: [string]) => plain(jp).includes(term)),
          )
        : [];
    const extraEntries = rawExtras.map(
      ([jp, kana, zh, w = null, clip]: [string, string, string, number | null, string | null | undefined]) => ({
        jp,
        kana,
        zh,
        w,
        clip: hideAudio ? null : clip !== undefined ? clip : w == null ? null : "w" + w,
        line: findLineIndex(lines, jp, w),
        isWord: w != null,
      }),
    );
    return [...wordEntries, ...extraEntries];
  }

  if (mode === "lesson") {
    const lines: any[] = LESSONS[lessonId]?.[3] || [];
    const terms: number[] = lessonWords[lessonId] || [];
    return terms.map((w) => ({
      w,
      line: findLineIndex(lines, WORDS[w]?.[0] || "", w),
      isWord: true,
    }));
  }

  const k = passageK;
  const lines: any[] = (typeof PASSAGES !== "undefined" ? PASSAGES[k] : null) || [];
  const ws: number[] = PLAN[lessonId]?.[sectionIndex]?.[0] || [];
  const ids = ws.filter((id) => lines.some((row) => row[2]?.[id]));
  return ids.map((w) => ({
    w,
    line: findLineIndex(lines, WORDS[w]?.[0] || "", w),
    isWord: true,
  }));
}

export function buildGlossaryCueHtml(mode: ReaderMode, lessonId: number): string {
  if (mode !== "lesson") return "";
  return CUES[lessonId] ? listeningCue(lessonId) : "";
}

export function buildLessonSourceLinksHtml(lessonId: number): string {
  if (!(owners.l[lessonId] < 2)) return "";
  const ref = lessonId + 1;
  const unit = pad(ref % 100);
  const volume = Math.floor(ref / 100);
  const series = ["starter", "elementary01", "elementary02"][volume];
  const prefix = ["X", "Y", "Z"][volume];
  return (
    '<div class="source-links">' +
    ext(
      "《彩》配套教材",
      `${sourceUrl}/assets/data/${series}/pdf/${prefix}_L${unit}.pdf`,
    ) +
    ext(
      "基金会原声音频",
      `${sourceUrl}/${series}/audio/lesson${unit}.html`,
    ) +
    "</div>"
  );
}

export function buildGlossaryFooterHtml(
  mode: ReaderMode,
  lessonId: number,
  sectionIndex: number,
): string {
  if (mode === "lesson") return buildLessonSourceLinksHtml(lessonId);
  if (mode === "passage") {
    const gs: number[] = PLAN[lessonId]?.[sectionIndex]?.[1] || [];
    return gs
      .map(
        (g) =>
          `<div class="gloss-grammar"><b>${mixedText(GRAMMAR[g][0])}</b> ${mixedText(GRAMMAR[g][1])}</div>`,
      )
      .join("");
  }
  return "";
}

export function buildGlossaryData(params: {
  mode: ReaderMode;
  story: any;
  storyIndex: number;
  lessonId: number;
  sectionIndex: number;
  passageK: number;
}) {
  return {
    items: buildGlossaryItems(params),
    cueHtml: buildGlossaryCueHtml(params.mode, params.lessonId),
    footerHtml: buildGlossaryFooterHtml(
      params.mode,
      params.lessonId,
      params.sectionIndex,
    ),
  };
}
