// Pure Course Data Store — zero DOM/rendering dependencies.
// Mounts N5 eagerly and lazily hydrates N4/N3/N2 packs on demand via ensureStageLoaded()
// while preserving exact synchronous global ID offsets and progress bounds via stageMeta.ts.
import { bindVocabLookup, pad, range } from "../utils/text.ts";
import { STAGE_PACK_META } from "../domain/levels/stageMeta.ts";
import { registerStageGuideLoader } from "../domain/grammarGuide/index.ts";

export type CourseTableKey = "w" | "g" | "l" | "c" | "cues" | "listen";
export type OwnerKey = "w" | "g" | "l" | "c";

export interface StageOffset {
  w: number;
  g: number;
  l: number;
  c: number;
  voice: number;
  [key: string]: number;
}

export type StageLoadListener = (stage: number, version?: number) => void;

let mountedPacksCache: Record<number, any> | null = null;

export const STAGES = ["N5", "N4", "N3", "N2"];
export const loadedLevels = new Set<number>([0]);
export const packMounted = new Set<number>();
export let stagePackVersion = 0;

const pendingStageLoads = new Map<number, Promise<void>>();
const stageLoadListeners = new Set<StageLoadListener>();

export function onStageLoaded(listener: StageLoadListener): () => void {
  if (typeof listener !== "function") return () => {};
  stageLoadListeners.add(listener);
  return () => {
    stageLoadListeners.delete(listener);
  };
}

export function isStageLoaded(stage: number): boolean {
  if (stage === 0 || !STAGE_PACK_META[stage]) return true;
  return packMounted.has(stage);
}

export function coursePacks(): Record<number, any> {
  if (mountedPacksCache) return mountedPacksCache;
  mountedPacksCache = typeof COURSE_PACKS !== "undefined" ? COURSE_PACKS : {};
  return mountedPacksCache;
}

export function packForStage(s: number): any {
  return coursePacks()[s] || null;
}

export const spellings: string[] = N5_WORDS.map((row: any) => row[0]);
export const lessonLengths: number[] = N5_LESSONS.map((row: any) => row[3].length);
export const offsets: StageOffset[] = [{ w: 0, g: 0, l: 0, c: 0, voice: 0 }];

const tables: Record<CourseTableKey, any[]> = {
  w: [...N5_WORDS],
  g: [...N5_GRAMMAR],
  l: [...N5_LESSONS],
  c: [...N5_CLOZE],
  cues: [...N5_CUES],
  listen: [...N5_LISTEN],
};

export const owners: Record<OwnerKey, number[]> = {
  w: Array(tables.w.length).fill(0),
  g: Array(tables.g.length).fill(0),
  l: Array(tables.l.length).fill(0),
  c: Array(tables.c.length).fill(0),
};

const deferredPlanStages = new Set<number>();

for (const [index, level] of (typeof levelData !== "undefined" ? levelData : []).entries()) {
  const s = index + 1;
  const off: StageOffset = { w: 0, g: 0, l: 0, c: 0, voice: [1000, 2000, 5000][index] };
  offsets.push(off);
  const pack = packForStage(s);
  const meta = STAGE_PACK_META[s] || null;
  const authored = !!(pack && pack.catalog);
  if (authored) packMounted.add(s);
  spellings.push(...level.spellings);
  lessonLengths.push(
    ...(authored
      ? pack.catalog.map((row: any) => row[3].length)
      : meta
        ? meta.catalogLineLengths
        : level.lines),
  );
  const sizes: Record<OwnerKey, number> = {
    w: level.spellings.length,
    g: level.grammar,
    l: authored ? pack.catalog.length : meta ? meta.lessonCount : level.lines.length,
    c: level.gaps,
  };
  for (const key of ["w", "g", "l", "c"] as const) {
    const size = sizes[key];
    off[key] = tables[key].length;
    owners[key].push(...Array(size).fill(s));
    if (authored && key === "l") {
      tables.l.push(
        ...pack.catalog.map(([zh, jp, gi, ...rest]: any[]) => [
          zh,
          jp,
          off.g + gi,
          ...rest,
        ]),
      );
    } else {
      tables[key].push(...Array(size).fill(null));
    }
  }
  if (authored) {
    tables.cues.push(...pack.cues);
    tables.listen.push(...pack.listen);
  } else {
    for (const key of ["cues", "listen"] as const)
      tables[key].push(...Array(sizes.l).fill(null));
    if (meta) deferredPlanStages.add(s);
  }
}

export function loadLevel(s: number): void {
  const level = levelData[s - 1];
  if (!level) return;
  const [words, grammar, lessons, gaps, cues, listen] = level.read();
  const off = offsets[s];
  const fill = (key: CourseTableKey, start: number, rows: any[]) => {
    for (let i = 0; i < rows.length; i++) tables[key][start + i] = rows[i];
  };
  fill(
    "w",
    off.w,
    words.map((row: any[], i: number) => [level.spellings[i], ...row]),
  );
  fill("g", off.g, grammar);
  fill(
    "c",
    off.c,
    gaps.map(([stem, opts, gi]: any[]) => [stem, opts, gi + off.g]),
  );
  if (!packMounted.has(s) && !STAGE_PACK_META[s]) {
    fill(
      "l",
      off.l,
      lessons.map(([zh, jp, gi, ...rest]: any[]) => [zh, jp, off.g + gi, ...rest]),
    );
    fill("cues", off.l, cues);
    fill("listen", off.l, listen);
  }
  loadedLevels.add(s);
}

export function releaseLevels(current: number): void {
  for (const s of loadedLevels) {
    if (s === 0 || s === current) continue;
    const level = levelData[s - 1];
    const off = offsets[s];
    tables.w.fill(null, off.w, off.w + level.spellings.length);
    tables.g.fill(null, off.g, off.g + level.grammar);
    tables.c.fill(null, off.c, off.c + level.gaps);
    if (!packMounted.has(s) && !STAGE_PACK_META[s]) {
      for (const key of ["l", "cues", "listen"] as const)
        tables[key].fill(null, off.l, off.l + level.lines.length);
    }
    loadedLevels.delete(s);
  }
}

function courseTable(key: CourseTableKey, owner: OwnerKey = key as OwnerKey): any[] {
  return new Proxy(tables[key], {
    get(rows, prop) {
      const id = typeof prop === "string" ? Number(prop) : NaN;
      if (
        Number.isInteger(id) &&
        rows[id] === null &&
        owners[owner][id] != null &&
        !loadedLevels.has(owners[owner][id])
      ) {
        loadLevel(owners[owner][id]);
      }
      return (rows as any)[prop];
    },
  });
}

export const WORDS = courseTable("w");
export const GRAMMAR = courseTable("g");
export const LESSONS = courseTable("l");
export const CLOZE = courseTable("c");
export const CUES = courseTable("cues", "l");
export const LISTEN = courseTable("listen", "l");

export const extraVoices = new Map<number, number>();
export const extraIds: Array<number | null> = (
  typeof ADDITIONS !== "undefined" ? ADDITIONS : []
).map(([s, w, r, zh]: [number, string, string, string], i: number) => {
  if (s < 0) return null;
  const id = WORDS.length;
  spellings.push(w);
  WORDS.push([w, r, zh]);
  owners.w.push(s);
  extraVoices.set(id, 8000 + i);
  return id;
});

// Reserve disjoint per-stage extra word ID ranges (N4: 11000+, N3: 12000+, N2: 13000+)
// so adding extra words to a lower stage never shifts persisted word IDs of higher stages.
export const PACK_EXTRA_STRIDE = 1000;
export function packExtraBase(stage: number): number {
  return 10000 + stage * PACK_EXTRA_STRIDE;
}

function mapPackToGlobal(s: number, pack: any, replaceLen: number): void {
  const off = offsets[s];
  const level = (typeof levelData !== "undefined" ? levelData : [])[s - 1];
  const baseW: number = pack.baseWordCount ?? level?.spellings?.length ?? 0;
  const baseSlot = packExtraBase(s);
  const packExtraIds: number[] = (pack.extraWords || []).map(
    ({ slot, row }: { slot?: number; row: any[] }, idx: number) => {
      const id = Number.isInteger(slot) && slot! >= baseSlot ? slot! : baseSlot + idx;
      spellings[id] = row[0];
      tables.w[id] = row;
      owners.w[id] = s;
      extraVoices.set(id, Number.isInteger(slot) ? slot! : id);
      if (typeof vocabMap !== "undefined" && row[0] && !vocabMap.has(row[0])) {
        vocabMap.set(row[0], id);
      }
      return id;
    },
  );
  const toGlobalW = (w: number): number => (w < baseW ? off.w + w : packExtraIds[w - baseW]);
  const toGlobalG = (g: number | null): number | null => (g == null ? null : off.g + g);

  if (!pack.__hiyoriGlobalMapped) {
    pack.contextual = (pack.contextual || []).map(toGlobalW);
    if (pack.glossLesson) {
      pack.glossLesson = Object.fromEntries(
        Object.entries(pack.glossLesson).map(([k, v]) => [
          toGlobalW(+k),
          off.l + Number(v),
        ]),
      );
    }
    for (const story of pack.stories || []) {
      if (!story) continue;
      for (const line of story.lines || []) {
        if (line[2] && Object.keys(line[2]).length) {
          line[2] = Object.fromEntries(
            Object.entries(line[2]).map(([k, v]) => [toGlobalW(+k), v]),
          );
        }
      }
      if (story.grammar) story.grammar = story.grammar.map(toGlobalG);
      for (const rule of story.rules || []) {
        if (rule.g != null) rule.g = toGlobalG(rule.g);
      }
    }
    pack.__hiyoriGlobalMapped = true;
  }

  if (pack.plan) {
    const mappedPlan = pack.plan.map((groups: any[]) =>
      groups.map(([ws, gs]: [number[], number[]]) => [ws.map(toGlobalW), gs.map(toGlobalG)]),
    );
    PLAN.splice(off.l, replaceLen, ...mappedPlan);
    const delta = mappedPlan.length - replaceLen;
    if (delta !== 0) {
      for (const rows of [
        typeof FOCUS !== "undefined" ? FOCUS : null,
        typeof PAIRS !== "undefined" ? PAIRS : null,
        typeof RECALL !== "undefined" ? RECALL : null,
      ]) {
        if (rows)
          rows.splice(off.l, replaceLen, ...Array(mappedPlan.length).fill(null));
      }
      if (typeof RECALL !== "undefined") {
        for (const row of RECALL) {
          if (row && row[0] >= off.l + replaceLen) row[0] += delta;
        }
      }
    }
  }
}

// When any upper stage (>= 1) is authored or lazily declared via STAGE_PACK_META / COURSE_PACKS,
// data/levels.js has empty legacy `lines` ([]) while data/plan.js still retains 54 stale legacy
// tail lessons beyond N5. Reconcile PLAN/FOCUS/PAIRS/RECALL in ascending stage order so every
// lesson-indexed table has exact length === owners.l.length at cold start and after every lazy
// mountStagePack(), eliminating stale tail lessons >= owners.l.length (fixes R6-QA-P0-01).
const hasAuthoredUpperStage =
  deferredPlanStages.size > 0 || [...packMounted].some((s) => s > 0);

if (hasAuthoredUpperStage) {
  const n5Count = N5_LESSONS.length;
  const legacyLevels = typeof levelData !== "undefined" ? levelData : [];
  const auxTables: Array<any[] | null> = [
    typeof FOCUS !== "undefined" ? FOCUS : null,
    typeof PAIRS !== "undefined" ? PAIRS : null,
    typeof RECALL !== "undefined" ? RECALL : null,
  ];
  const legacySlices = new Map<number, { plan: any[]; aux: Array<any[] | null> }>();
  let legacyCursor = n5Count;
  for (let s = 1; s < offsets.length; s++) {
    const oldLen = legacyLevels[s - 1]?.lines?.length || 0;
    if (!packMounted.has(s) && !deferredPlanStages.has(s) && oldLen > 0) {
      legacySlices.set(s, {
        plan: PLAN.slice(legacyCursor, legacyCursor + oldLen),
        aux: auxTables.map((t) =>
          t ? t.slice(legacyCursor, legacyCursor + oldLen) : null,
        ),
      });
    }
    legacyCursor += oldLen;
  }

  if (PLAN.length > n5Count) PLAN.length = n5Count;
  for (const rows of auxTables) {
    if (rows && rows.length > n5Count) rows.length = n5Count;
  }

  for (let s = 1; s < offsets.length; s++) {
    const off = offsets[s];
    if (packMounted.has(s)) {
      mapPackToGlobal(s, packForStage(s), 0);
    } else if (deferredPlanStages.has(s)) {
      const meta = STAGE_PACK_META[s];
      const maxSlot = meta.maxWordSlot;
      if (
        typeof maxSlot === "number" &&
        Number.isInteger(maxSlot) &&
        maxSlot >= packExtraBase(s) &&
        maxSlot < packExtraBase(s) + PACK_EXTRA_STRIDE &&
        tables.w.length <= maxSlot
      ) {
        tables.w.length = maxSlot + 1;
      }
      const placeholderPlan = Array.from({ length: meta.lessonCount }, () =>
        Array.from({ length: meta.sectionCountPerLesson }, () => [[], []]),
      );
      PLAN.splice(off.l, 0, ...placeholderPlan);
      for (const rows of auxTables) {
        if (rows) rows.splice(off.l, 0, ...Array(placeholderPlan.length).fill(null));
      }
    } else if (legacySlices.has(s)) {
      const slice = legacySlices.get(s)!;
      PLAN.splice(off.l, 0, ...slice.plan);
      auxTables.forEach((rows, idx) => {
        if (rows && slice.aux[idx]) rows.splice(off.l, 0, ...slice.aux[idx]!);
      });
    }
  }
}

const coursePlan = PLAN;
export { coursePlan as PLAN };

export const ACTIVE_STAGES: string[] =
  typeof HIYORI_META !== "undefined" ? HIYORI_META.activeStages : ["N5"];

export const stages: string[] =
  typeof HIYORI_META !== "undefined"
    ? HIYORI_META.stageTitles
    : [
        "星川图书室与喫茶店",
        "夏日日常与星川学园祭",
        "晚秋读书周与冬日喫茶店",
        "春日书市与学年收官",
      ];

const cloudReadyStages = new Set<number>();

export function setCloudAudioStageReady(stage: number, ready: boolean): void {
  if (!Number.isInteger(stage) || stage <= 0) return;
  if (ready) cloudReadyStages.add(stage);
  else cloudReadyStages.delete(stage);
}

export function hasCloudAudioStage(stage: number): boolean {
  return cloudReadyStages.has(stage);
}

export function isPreviewStage(s: number | string): boolean {
  const name = typeof s === "number" ? STAGES[s] : s;
  const stageIdx = typeof s === "number" ? s : STAGES.indexOf(name);
  if (cloudReadyStages.has(stageIdx)) return false;
  const released =
    typeof HIYORI_META !== "undefined" && Array.isArray(HIYORI_META.releasedStages)
      ? HIYORI_META.releasedStages
      : ["N5"];
  return !released.includes(name);
}

export function packForLesson(i: number): any {
  const s = owners.l[i];
  return s == null ? null : packForStage(s);
}

export function packLocalLesson(i: number): number {
  const s = owners.l[i];
  return s == null ? i : i - (offsets[s]?.l || 0);
}

export const chapters: string[][] = [
  packForStage(0)?.units || N5_UNITS,
  packForStage(1)?.units || [
    "暑假计划与喫茶店帮忙",
    "海风、夏日祭与午后阵雨",
    "暑假尾声与新学期企划",
    "秋日点心与星川学园祭",
  ],
  packForStage(2)?.units || [
    "晚秋落叶与期中冲刺",
    "初冬企划与圣诞喫茶店",
    "跨年祈愿与寒假见闻",
    "二月雪夜与暖心点心",
  ],
  packForStage(3)?.units || [
    "期末总评与图书室年报",
    "社区合作与书香市集",
    "星川春季专栏与观点思辨",
    "春假海滨研学与突发应对",
    "樱花季周年与崭新起点",
  ],
];

export const localId = (k: OwnerKey, i: number): number => {
  const s = owners[k]?.[i];
  if (s == null || !offsets[s]) return -1;
  return i - offsets[s][k];
};
export const levelOf = (k: OwnerKey, i: number): string => {
  const s = owners[k]?.[i];
  return s == null ? "" : STAGES[s] || "";
};
export const unitName = (i: number): string => {
  if (!Number.isInteger(i) || i < 0 || i >= owners.l.length || owners.l[i] == null) {
    return "";
  }
  const lvl = levelOf("l", i);
  const loc = localId("l", i);
  if (!lvl || loc < 0) return "";
  return lvl + " · 第 " + pad(loc + 1) + " 课";
};

export const kindOf: Record<string, OwnerKey> = {
  word: "w",
  point: "g",
  grammar: "c",
  read: "l",
  listen: "l",
  line: "l",
  focus: "l",
  story: "l",
  dictation: "l",
  meaning: "l",
};

export function episodes(i: number): any[] {
  const p = packForLesson(i);
  if (!p?.stories?.length) return [];
  const loc = packLocalLesson(i);
  return p.stories.slice(6 * loc, 6 * loc + 6).filter(Boolean);
}

export function dialogueCount(i: number): number {
  return PLAN[i]?.length || 0;
}

export function storyRef(n: number) {
  const i = Math.floor(n / 6),
    sec = n % 6;
  const pack = packForLesson(i);
  if (!pack?.stories?.length) return null;
  const local = packLocalLesson(i);
  const localStory = 6 * local + sec;
  const story = pack.stories[localStory];
  if (!story) return null;
  return { pack, i, sec, local, localStory, prefix: (pack.prefix || "") as string, story };
}

export function storyClipId(n: number, j: number): string {
  const ref = storyRef(n);
  return ref ? ref.prefix + "s" + ref.localStory + "-" + j : "s" + n + "-" + j;
}

export function storyClips(n: number): string[] {
  const ref = storyRef(n);
  return ref
    ? ref.story.lines.map((_: any, j: number) => ref.prefix + "s" + ref.localStory + "-" + j)
    : [];
}

const stageIds = new Map<string, number[]>();
export function inStage(k: OwnerKey, s: number): number[] {
  const key = k + s;
  if (!stageIds.has(key)) {
    const ctx: number[] = packForStage(s)?.contextual || (s === 0 ? N5_CONTEXTUAL : []);
    stageIds.set(
      key,
      range(owners[k].length).filter(
        (i) => owners[k][i] === s && (k !== "w" || !ctx.includes(i)),
      ),
    );
  }
  return stageIds.get(key)!;
}

const allStageWordIds = new Map<number, number[]>();
export function allStageWords(s: number): number[] {
  if (!allStageWordIds.has(s)) {
    allStageWordIds.set(
      s,
      range(owners.w.length).filter((i) => owners.w[i] === s),
    );
  }
  return allStageWordIds.get(s)!;
}

export interface LessonSection {
  label: string | number;
  words: number[];
  grammar: number[];
  scene?: any;
}

function buildLessonSections(groups: any[], i: number): LessonSection[] {
  const scenes = episodes(i);
  const rows: LessonSection[] = groups.map(([words, grammar]: [number[], number[]], j: number) => ({
    label: scenes[j]?.label ?? j + 1,
    words,
    grammar,
  }));
  for (const scene of scenes.slice(groups.length))
    rows.push({ label: scene.label, words: [], grammar: [], scene });
  return rows;
}

export const sections: LessonSection[][] = PLAN.map((groups: any[], i: number) =>
  buildLessonSections(groups, i),
);

export const courseWords = (i: number): number[] =>
  (PLAN[i] || []).flatMap((row: any[]) => row[0]);
export const courseGrammar = (i: number): number[] => [
  ...new Set<number>((PLAN[i] || []).flatMap((row: any[]) => row[1])),
];

export const stagePassageBase = [0];
for (let s = 1; s < STAGES.length; s++) {
  const prevLessons =
    s === 1
      ? N5_LESSONS.length
      : (typeof levelData !== "undefined" ? levelData : undefined)?.[s - 2]?.lines?.length || 0;
  const prevGroups = [4, 4, 6, 7][s - 1];
  stagePassageBase[s] = stagePassageBase[s - 1] + prevLessons * prevGroups;
}
export const passageId = (i: number, n: number): number => {
  const s = owners.l[i];
  if (s == null) return -1;
  const groups = [4, 4, 6, 7][s];
  return stagePassageBase[s] + localId("l", i) * groups + n;
};
export const passageClips = (k: number): string[] =>
  typeof PASSAGES !== "undefined" && PASSAGES[k]
    ? PASSAGES[k].map((_: any, j: number) => "p" + k + "-" + j)
    : [];
export const isDialogue = (k: number): boolean =>
  typeof PASSAGES !== "undefined" && PASSAGES[k]
    ? PASSAGES[k].every(([jp]: [string]) => jp.startsWith("「"))
    : false;

export const extensionWords = new Map<number, any>();
function rebuildExtensionWords(): void {
  extensionWords.clear();
  for (const s of typeof STORIES !== "undefined" ? STORIES : []) {
    for (const w of s.extensions || []) extensionWords.set(w.id, w);
  }
}
rebuildExtensionWords();

export function extensionFor(id: number, lesson?: number | null): any {
  if (!extensionWords.size && typeof STORIES !== "undefined") {
    rebuildExtensionWords();
  }
  const entry = extensionWords.get(id);
  if (entry && (lesson == null || episodes(lesson).some((s) => s.extensions?.includes(entry)))) {
    return entry;
  }
  return undefined;
}

export const vocabMap = new Map<string, number>();
spellings.forEach((word, w) => {
  if (word && !vocabMap.has(word)) vocabMap.set(word, w);
});
bindVocabLookup((text) => vocabMap.has(text));

let sectionIndex: Array<[number, number] | undefined> | null = null;
export function wordSection(id: number): [number, number] | undefined {
  if (!sectionIndex) {
    sectionIndex = [];
    const limit = Math.min(PLAN.length, owners.l.length);
    for (let i = 0; i < limit; i++) {
      if (owners.l[i] == null) continue;
      const groups = PLAN[i];
      if (!Array.isArray(groups)) continue;
      groups.forEach(([ws]: [number[]], n: number) =>
        ws.forEach((w: number) => {
          if (sectionIndex![w] === undefined) sectionIndex![w] = [i, n];
        }),
      );
    }
  }
  const hit = sectionIndex[id];
  if (!hit) return undefined;
  const lessonIndex = hit[0];
  if (
    !Number.isInteger(lessonIndex) ||
    lessonIndex < 0 ||
    lessonIndex >= owners.l.length ||
    owners.l[lessonIndex] == null
  ) {
    return undefined;
  }
  return hit;
}

let storyIndex: Map<number, [number, number]> | null = null;
export function storyWords(): Map<number, [number, number]> {
  if (storyIndex) return storyIndex;
  storyIndex = new Map();
  for (const pack of Object.values(coursePacks())) {
    if (!pack?.stories?.length) continue;
    const baseS = (offsets[pack.stage]?.l || 0) * 6;
    pack.stories.forEach((story: any, localS: number) => {
      if (!story?.lines) return;
      story.lines.forEach(([, , hits]: any, j: number) => {
        for (const id of Object.keys(hits || {}))
          if (!storyIndex!.has(+id)) storyIndex!.set(+id, [baseS + localS, j]);
      });
    });
  }
  return storyIndex;
}

export function resetCourseCaches(): void {
  storyIndex = null;
  sectionIndex = null;
  rebuildExtensionWords();
}

export function notifyContentHydrated(): void {
  stagePackVersion++;
  for (const fn of stageLoadListeners) {
    try {
      fn(0);
    } catch {}
  }
}

export const extrasMap = new Map<string, string>(
  [
    ...(typeof FIRST_GLOSS !== "undefined" ? FIRST_GLOSS : []).flat(),
    ...(typeof STORY_GLOSS !== "undefined" ? STORY_GLOSS : []),
  ].map(([jp, , zh]: [string, unknown, string]) => [jp, zh] as [string, string]),
);

export const kana = (typeof KANA_GROUPS !== "undefined" ? KANA_GROUPS : []).map(
  ([, chs, rom]: [string, string, string], i: number) =>
    (i === 2 ? chs.split(" ") : [...chs.replaceAll(" ", "")]).map((h, j) => ({
      h,
      k: [...h]
        .map((c) => String.fromCharCode(c.charCodeAt(0) + 96))
        .join(""),
      r: rom.split(" ")[j],
      id: "k" + i + "-" + j,
    })),
);

export const lessonWords: number[][] = [
  ...N5_LESSONS.map((_: any, i: number) => courseWords(i)),
  ...(packMounted.has(1) ? inStage("l", 1).map((i) => courseWords(i)) : []),
  ...(packMounted.has(2) ? inStage("l", 2).map((i) => courseWords(i)) : []),
  ...(packMounted.has(3) ? inStage("l", 3).map((i) => courseWords(i)) : []),
];
export const firstWords: number[] = [...new Set(lessonWords.flat())];

function rebuildWordIndicesInPlace(): void {
  const nextLessonWords = [
    ...N5_LESSONS.map((_: any, i: number) => courseWords(i)),
    ...(packMounted.has(1) ? inStage("l", 1).map((i) => courseWords(i)) : []),
    ...(packMounted.has(2) ? inStage("l", 2).map((i) => courseWords(i)) : []),
    ...(packMounted.has(3) ? inStage("l", 3).map((i) => courseWords(i)) : []),
  ];
  lessonWords.splice(0, lessonWords.length, ...nextLessonWords);
  firstWords.splice(0, firstWords.length, ...new Set(nextLessonWords.flat()));
}

function mountStagePack(s: number, pack: any): void {
  if (!pack || packMounted.has(s)) return;
  const off = offsets[s];
  if (!off) return;
  const packs = coursePacks();
  packs[s] = pack;
  packMounted.add(s);

  if (Array.isArray(pack.catalog)) {
    for (let k = 0; k < pack.catalog.length; k++) {
      const [zh, jp, gi, ...rest] = pack.catalog[k];
      tables.l[off.l + k] = [zh, jp, off.g + gi, ...rest];
      lessonLengths[off.l + k] = rest[0]?.length ?? lessonLengths[off.l + k];
    }
  }
  if (Array.isArray(pack.cues)) {
    for (let k = 0; k < pack.cues.length; k++) tables.cues[off.l + k] = pack.cues[k];
  }
  if (Array.isArray(pack.listen)) {
    for (let k = 0; k < pack.listen.length; k++) tables.listen[off.l + k] = pack.listen[k];
  }

  const meta = STAGE_PACK_META[s];
  const replaceLen = deferredPlanStages.has(s)
    ? meta?.lessonCount || pack.plan?.length || 0
    : (typeof levelData !== "undefined" ? levelData : [])[s - 1]?.lines?.length || 0;
  deferredPlanStages.delete(s);
  mapPackToGlobal(s, pack, replaceLen);

  if (Array.isArray(pack.units) && pack.units.length) {
    chapters[s] = pack.units;
  }

  const count = pack.catalog?.length || meta?.lessonCount || 0;
  for (let k = 0; k < count; k++) {
    const lessonId = off.l + k;
    sections[lessonId] = buildLessonSections(PLAN[lessonId] || [], lessonId);
  }

  stageIds.clear();
  allStageWordIds.clear();
  resetCourseCaches();
  rebuildWordIndicesInPlace();
  stagePackVersion++;
  for (const listener of [...stageLoadListeners]) {
    try {
      listener(s, stagePackVersion);
    } catch {}
  }
}

export async function ensureStageLoaded(stage: number): Promise<void> {
  const s = Number(stage);
  if (!Number.isInteger(s) || s <= 0 || !STAGE_PACK_META[s]) return;
  if (packMounted.has(s)) return;
  if (pendingStageLoads.has(s)) return pendingStageLoads.get(s);

  const task = (async () => {
    if (s === 1) {
      const packMod = await import("../domain/levels/n4/pack.ts");
      mountStagePack(1, packMod.buildN4CoursePack());
    } else if (s === 2) {
      const packMod = await import("../domain/levels/n3/pack.ts");
      mountStagePack(2, packMod.buildN3CoursePack());
    } else if (s === 3) {
      const packMod = await import("../domain/levels/n2/pack.ts");
      mountStagePack(3, packMod.buildN2CoursePack());
    }
  })().catch((err) => {
    pendingStageLoads.delete(s);
    throw err;
  });

  pendingStageLoads.set(s, task);
  return task;
}

if (typeof registerStageGuideLoader === "function") {
  registerStageGuideLoader(ensureStageLoaded);
}

export const n5Art: number[] =
  (typeof HIYORI_META !== "undefined" ? HIYORI_META : undefined)?.n5Covers?.lessons || [];
export function coverStyle(
  id: number,
  covers: any = (typeof HIYORI_META !== "undefined" ? HIYORI_META : undefined)?.n5Covers,
): string {
  const sheets: string[] =
    covers?.sheets ||
    (typeof HIYORI_META !== "undefined" ? HIYORI_META : undefined)?.n5Covers?.sheets ||
    [];
  const sheet = sheets[Math.floor(id / 9)] || sheets[0] || "";
  if (typeof ANDROID_ART !== "undefined" && ANDROID_ART && id >= 0 && id < 27) {
    if (sheet.startsWith("n5-v3-")) {
      return `background-image:url(assets/cover-${id}.jpg);background-size:cover;background-position:center`;
    }
  }
  const cell = id % 9;
  return `background-image:url(assets/${sheet});background-size:300% 300%;background-position:${(cell % 3) * 50}% ${Math.floor(cell / 3) * 50}%`;
}

export function lessonCover(i: number, isMobile = false): string {
  if (isMobile) return "";
  const covers = packForLesson(i)?.covers;
  if (!covers) return "";
  const id = covers.lessons[packLocalLesson(i)];
  return id == null
    ? ""
    : `<i aria-hidden="true" class="lesson-cover" style="${coverStyle(id, covers)}"></i>`;
}
