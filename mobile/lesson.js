// Called after the shared course data and voice preferences are ready.
export function lessonFiles(i, prefs = voices) {
  const pack = typeof packForLesson === "function" ? packForLesson(i) : null;
  const local = typeof packLocalLesson === "function" ? packLocalLesson(i) : i;
  const prefix = pack?.prefix || "";
  const eps = episodes(i);
  const ids = [
    ...courseWords(i).map((w) => "w" + w),
    ...courseGrammar(i).map((g) => "g" + g),
    ...sceneIds(i),
    ...(eps.length ? [] : PLAN[i].flatMap((_, n) => passageClips(passageId(i, n)))),
    ...eps.flatMap((ep, j) => ep.lines.map((_, lineIdx) => `${prefix}s${local * 6 + j}-${lineIdx}`)),
  ];
  if (pack && eps.length) {
    const unitIdx = Math.floor(local / 3);
    const theme = pack.themes?.find((t) => t.unit === unitIdx);
    if (local % 3 === 0 && theme) {
      for (const page of theme.pages) {
        for (const clip of page.clips || []) ids.push(clip.id);
        for (const id of Object.values(page.audioMap || {})) ids.push(id);
      }
    }
    for (const word of pack.contextual || []) {
      if (pack.glossLesson?.[word] === i) ids.push("w" + word);
    }
    for (let n = 0; n < 6; n++) {
      if (n < 4) {
        (eps[n]?.rules || []).forEach((rule, k) =>
          rule.examples.forEach((_, j) => ids.push(`${prefix}e${local * 6 + n}-${k}-${j}`)),
        );
      }
      const paper = n === 5 ? pack.reviews?.[unitIdx] : n === 4 ? pack.papers?.[local] : null;
      const tasks = paper?.questions ?? eps[n]?.tasks ?? [];
      const group = n === 5 ? unitIdx : local;
      tasks.forEach((q, k) =>
        q.turns?.forEach((_, j) => ids.push(`${prefix}t${(group * 6 + n) * 20 + k}-${j}`)),
      );
    }
  }
  return [
    ...new Set(
      ids.map((id) => voiceSource(id, voiceFor(id, prefs)).split("?")[0]),
    ),
  ];
}
