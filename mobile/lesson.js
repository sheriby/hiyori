// Called after the shared course data and voice preferences are ready.
export function lessonFiles(i, prefs = voices) {
  const ids = [
    ...courseWords(i).map((w) => "w" + w),
    ...courseGrammar(i).map((g) => "g" + g),
    ...sceneIds(i),
    ...PLAN[i].flatMap((_, n) => passageClips(passageId(i, n))),
    ...episodes(i).flatMap((_, j) => storyClips(i * 6 + j)),
  ];
  if (N5_SPOKEN[i]) {
    const [scene, line] = N5_SPOKEN[i];
    ids.push("s" + scene + "-" + (90 + line));
  }
  return [
    ...new Set(
      ids.map((id) => voiceSource(id, voiceFor(id, prefs)).split("?")[0]),
    ),
  ];
}
