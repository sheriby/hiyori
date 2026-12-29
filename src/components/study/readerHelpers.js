import { icon } from "../../utils/icons.js";
import {
  esc,
  ext,
  mixedText,
  pad,
  passageText,
  plain,
  sourceUrl,
} from "../../utils/text.js";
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
} from "../../stores/courseStore.js";
import { rubyModes } from "../../stores/useAppStore.ts";
import { sceneIds, speakerRole } from "../../stores/useAudioStore.ts";
import { sentenceHTML } from "../../services/breakdown.js";
import { listeningCue, storyNames } from "../../services/readerViews.js";
import { flowLabels, stepUrl } from "../../services/studyFlow.js";

export function resolveActiveClipsKey(mode, storyIndex, lessonId, passageK) {
  if (mode === "story") return storyClips(storyIndex).join(",");
  if (mode === "lesson") return sceneIds(lessonId).join(",");
  return passageK >= 0 ? passageClips(passageK).join(",") : "";
}

export function buildTitleHtml(mode, story, lessonId, showRuby) {
  if (mode === "story") {
    return story ? passageText(story.title, [], showRuby) : "";
  }
  if (mode === "lesson") {
    const lesson = LESSONS[lessonId];
    return lesson ? passageText(lesson[1]) : "";
  }
  return "";
}

export function buildPassageGrammarHeader(mode, lessonId, sectionIndex) {
  if (mode !== "passage") return "";
  const gs = PLAN[lessonId]?.[sectionIndex]?.[1] || [];
  return gs.map((g) => GRAMMAR[g]?.[0] || "").join("　");
}

export function buildSectionActionHtml(sectionAction) {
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
  mode,
  storyIndex,
  storyLessonId,
  local,
  storyRoute,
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

export function buildLessonNextLink(lessonId) {
  return {
    href: "#" + stepUrl(lessonId, 2),
    label: flowLabels[2],
  };
}

export function resolveSceneMeta(props) {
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
  props,
  sceneMeta,
  { route, showRuby, rubyMode, isMobile },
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

export function isChainPlaying(audioState, clipsKey, targetRate) {
  return (
    !audioState.activePreview &&
    !!clipsKey &&
    audioState.activeAudio === clipsKey &&
    audioState.activeRate === targetRate
  );
}

export function isClipPlaying(audioState, clip) {
  return (
    !audioState.activePreview &&
    !!clip &&
    (audioState.activeClip === clip || audioState.activeAudio === clip)
  );
}

export function resolveSpeakerAvatar(speakerName, isReading) {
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
}) {
  if (mode === "story") {
    if (!story?.lines) return [];
    const clips = storyClips(storyIndex);
    const isReading = Boolean(story.reading);
    let prevSpeaker = "";
    return story.lines.map(([, zh], j) => {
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
    const lines = LESSONS[lessonId]?.[3] || [];
    return lines.map(([jp, zh], j) => ({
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
  const lines = (typeof PASSAGES !== "undefined" ? PASSAGES[k] : null) || [];
  const focus =
    (typeof PASSAGE_FOCUS !== "undefined" ? PASSAGE_FOCUS[k] : []) || [];
  return lines.map(([jp, zh], j) => ({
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

export function findLineIndex(lines, jp, w) {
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
}) {
  if (mode === "story") {
    if (!story?.lines) return [];
    const n = storyIndex;
    const storyStage = storyRef(n)?.pack?.stage ?? 0;
    const hideAudio = isPreviewStage(storyStage);
    const lines = story.lines;
    const ids = new Set(
      lines.flatMap(([, , hits]) => Object.keys(hits || {}).map(Number)),
    );
    if (!story.tasks && n >= 6) {
      for (const w of courseWords(Math.floor(n / 6))) {
        const word = WORDS[w]?.[0];
        if (
          word &&
          word.length >= 2 &&
          lines.some(([jp]) => plain(jp).includes(word))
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
          lines.some(([jp]) => plain(jp).includes(word))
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
    const rawExtras =
      storyStage === 0
        ? (typeof FIRST_GLOSS !== "undefined" ? FIRST_GLOSS : undefined)?.[n] ??
          (typeof STORY_GLOSS !== "undefined" ? STORY_GLOSS : []).filter(
            ([term]) =>
              !known.has(term) && lines.some(([jp]) => plain(jp).includes(term)),
          )
        : [];
    const extraEntries = rawExtras.map(([jp, kana, zh, w = null, clip]) => ({
      jp,
      kana,
      zh,
      w,
      clip: hideAudio ? null : clip !== undefined ? clip : w == null ? null : "w" + w,
      line: findLineIndex(lines, jp, w),
      isWord: w != null,
    }));
    return [...wordEntries, ...extraEntries];
  }

  if (mode === "lesson") {
    const lines = LESSONS[lessonId]?.[3] || [];
    const terms = lessonWords[lessonId] || [];
    return terms.map((w) => ({
      w,
      line: findLineIndex(lines, WORDS[w]?.[0] || "", w),
      isWord: true,
    }));
  }

  const k = passageK;
  const lines = (typeof PASSAGES !== "undefined" ? PASSAGES[k] : null) || [];
  const ws = PLAN[lessonId]?.[sectionIndex]?.[0] || [];
  const ids = ws.filter((id) => lines.some((row) => row[2]?.[id]));
  return ids.map((w) => ({
    w,
    line: findLineIndex(lines, WORDS[w]?.[0] || "", w),
    isWord: true,
  }));
}

export function buildGlossaryCueHtml(mode, lessonId) {
  if (mode !== "lesson") return "";
  return CUES[lessonId] ? listeningCue(lessonId) : "";
}

export function buildLessonSourceLinksHtml(lessonId) {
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

export function buildGlossaryFooterHtml(mode, lessonId, sectionIndex) {
  if (mode === "lesson") return buildLessonSourceLinksHtml(lessonId);
  if (mode === "passage") {
    const gs = PLAN[lessonId]?.[sectionIndex]?.[1] || [];
    return gs
      .map(
        (g) =>
          `<div class="gloss-grammar"><b>${mixedText(GRAMMAR[g][0])}</b> ${mixedText(GRAMMAR[g][1])}</div>`,
      )
      .join("");
  }
  return "";
}

export function buildGlossaryData(params) {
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
