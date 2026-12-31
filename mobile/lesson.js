import { N5_GRAMMAR_ENTRIES } from "../src/domain/levels/n5/grammar/index.ts";

const N5_GRAMMAR_CLIP_MAP = new Map();
for (const entry of N5_GRAMMAR_ENTRIES) {
  const clips = [];
  (entry.examples || []).forEach((_, j) => clips.push(`g${entry.id}-${j}`));
  (entry.contrast?.pair || []).forEach((_, j) =>
    clips.push(`g${entry.id}-${4 + j}`),
  );
  N5_GRAMMAR_CLIP_MAP.set(entry.id, clips);
}

// Called after the shared course data and voice preferences are ready.
export function lessonFiles(i, prefs = voices) {
  const pack = typeof packForLesson === "function" ? packForLesson(i) : null;
  const local = typeof packLocalLesson === "function" ? packLocalLesson(i) : i;
  const prefix = pack?.prefix || "";
  const eps = episodes(i);
  const grammarIds = courseGrammar(i);
  const ids = [
    ...courseWords(i).map((w) => "w" + w),
    ...grammarIds.map((g) => "g" + g),
    ...(i < 24
      ? grammarIds.flatMap((g) => N5_GRAMMAR_CLIP_MAP.get(g) || [])
      : []),
    ...sceneIds(i),
    ...(eps.length ? [] : PLAN[i].flatMap((_, n) => passageClips(passageId(i, n)))),
    ...eps.flatMap((ep, j) => {
      const count = ep.lines?.length || ep.linesCount || 0;
      return Array.from({ length: count }, (_, lineIdx) => `${prefix}s${local * 6 + j}-${lineIdx}`);
    }),
  ];
  if (pack && eps.length) {
    const unitIdx = Math.floor(local / 3);
    const unitThemes = (pack.themes || []).filter((t) => t.unit === unitIdx);
    if (local % 3 === 0 && unitThemes.length) {
      for (const theme of unitThemes) {
        if (theme.pages?.length) {
          for (const page of theme.pages) {
            for (const clip of page.clips || []) ids.push(clip.id);
            for (const id of Object.values(page.audioMap || {})) ids.push(id);
          }
        } else if (theme.clipIds?.length) {
          ids.push(...theme.clipIds);
        }
      }
    }
    for (const word of pack.contextual || []) {
      if (pack.glossLesson?.[word] === i) ids.push("w" + word);
    }
    if (pack.__contentLoaded === false && pack.audio) {
      const eRe = new RegExp(`^${prefix}e(\\d+)-`);
      const tRe = new RegExp(`^${prefix}t(\\d+)-`);
      for (const key of Object.keys(pack.audio)) {
        const em = eRe.exec(key);
        if (em) {
          if (Math.floor(Number(em[1]) / 6) === local) ids.push(key);
          continue;
        }
        const tm = tRe.exec(key);
        if (tm) {
          const slot = Math.floor(Number(tm[1]) / 20);
          const n = slot % 6;
          const group = Math.floor(slot / 6);
          if ((n === 5 && group === unitIdx) || (n < 5 && group === local)) {
            ids.push(key);
          }
        }
      }
    } else {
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
  }
  return [
    ...new Set(
      ids.map((id) => voiceSource(id, voiceFor(id, prefs)).split("?")[0]),
    ),
  ];
}

export function grammarGuideFiles(prefs = voices) {
  const ids = [];
  for (const clips of N5_GRAMMAR_CLIP_MAP.values()) ids.push(...clips);
  return [
    ...new Set(
      ids.map((id) => voiceSource(id, voiceFor(id, prefs)).split("?")[0]),
    ),
  ];
}

export function dailyFiles(prefs = voices) {
  const list = typeof N5_DAILY !== "undefined" ? N5_DAILY : [];
  return [
    ...new Set(
      list.map((_, i) => voiceSource("d" + i, prefs.reader).split("?")[0]),
    ),
  ];
}

export function clampPlaybackSpeed(rate, fallback = 1) {
  const n = Number(rate);
  if (!Number.isFinite(n) || n < 0.25 || n > 4) return fallback;
  return Math.round(n * 100) / 100;
}
