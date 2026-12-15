// Called after the shared course data and voice preferences are ready.
export function lessonFiles(i, prefs = voices) {
  const ids = [
    ...courseWords(i).map((w) => "w" + w),
    ...courseGrammar(i).map((g) => "g" + g),
    ...sceneIds(i),
    ...PLAN[i].flatMap((_, n) => passageClips(passageId(i, n))),
    ...episodes(i).flatMap((_, j) => storyClips(i * 6 + j)),
  ];
  if (episodes(i).length) {
    if (i % 3 === 0 && typeof N5_THEMES !== "undefined" && N5_THEMES[i / 3]) {
      for (const page of N5_THEMES[i / 3].pages) {
        for (const clip of page.clips || []) ids.push(clip.id);
        for (const id of Object.values(page.audioMap || {})) ids.push(id);
      }
    }
    for(const word of N5_CONTEXTUAL)if(N5_GLOSS_LESSON[word]===i)ids.push("w"+word);
    for (let n=0;n<6;n++) {
      if (n<4) episodes(i)[n].rules.forEach((rule,k)=>
        rule.examples.forEach((_,j)=>ids.push("e"+(i*6+n)+"-"+k+"-"+j)));
      const paper=n===5?N5_REVIEWS[Math.floor(i/3)]:n===4?N5_PAPERS[i]:null;
      const tasks=paper?.questions??episodes(i)[n].tasks;
      const group=n===5?Math.floor(i/3):i;
      tasks.forEach((q,k)=>q.turns?.forEach((_,j)=>ids.push("t"+((group*6+n)*20+k)+"-"+j)));
    }
  }
  return [
    ...new Set(
      ids.map((id) => voiceSource(id, voiceFor(id, prefs)).split("?")[0]),
    ),
  ];
}
