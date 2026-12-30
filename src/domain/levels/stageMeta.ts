// Lightweight structural metadata for lazily loaded N4/N3/N2 course packs.
// Zero runtime dependencies — lets courseStore reserve exact global ID offsets
// and progress bounds synchronously at startup before importing heavy level chunks.

export interface StagePackMeta {
  readonly stage: number;
  readonly level: string;
  readonly prefix: string;
  readonly title: string;
  readonly units: readonly string[];
  readonly lessonCount: number;
  readonly baseWordCount: number;
  /**
   * Highest persisted extra-word slot ID used by this lazy pack (`null` when `extraWords` is empty).
   * Architectural invariant (Security Round 4 P2-4):
   *   Stage extra word slots occupy disjoint bands: N4 = 11000..11999, N3 = 12000..12999, N2 = 13000..13999.
   *   Whenever any `extraWords` entry is added to a lazy stage pack, update `maxWordSlot` to the maximum
   *   assigned slot ID so `courseStore.js` reserves `WORDS.length >= maxWordSlot + 1` synchronously before
   *   `initProgress()` computes `progressLimits.w` on N5 cold start.
   */
  readonly maxWordSlot: number | null;
  readonly sectionCountPerLesson: number;
  readonly dialogueGroupsPerLesson: number;
  readonly catalogLineLengths: readonly number[];
  readonly storyLineLengths: readonly number[];
}

export const LAZY_STAGES = [1, 2, 3] as const;

export const STAGE_PACK_META: Readonly<Record<number, StagePackMeta>> = {
  1: {
    stage: 1,
    level: "N4",
    prefix: "n4-",
    title: "夏日日常与星川学园祭",
    units: [
      "暑假计划与喫茶店帮忙",
      "海风、夏日祭与午后阵雨",
      "暑假尾声与新学期企划",
      "秋日点心与星川学园祭",
    ],
    lessonCount: 12,
    baseWordCount: 630,
    maxWordSlot: null,
    sectionCountPerLesson: 5,
    dialogueGroupsPerLesson: 3,
    catalogLineLengths: [12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12],
    storyLineLengths: [
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 4, 6, 0,
    ],
  },
  2: {
    stage: 2,
    level: "N3",
    prefix: "n3-",
    title: "晚秋读书周与冬日喫茶店",
    units: [
      "晚秋落叶与期中冲刺",
      "初冬企划与圣诞喫茶店",
      "跨年祈愿与寒假见闻",
      "二月雪夜与暖心点心",
    ],
    lessonCount: 12,
    baseWordCount: 1659,
    maxWordSlot: null,
    sectionCountPerLesson: 5,
    dialogueGroupsPerLesson: 3,
    catalogLineLengths: [12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12],
    storyLineLengths: [
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 4, 6, 0,
      12, 12, 12, 3, 6, 0,
    ],
  },
  3: {
    stage: 3,
    level: "N2",
    prefix: "n2-",
    title: "春日书市与学年收官",
    units: [
      "期末总评与图书室年报",
      "社区合作与书香市集",
      "星川春季专栏与观点思辨",
      "春假海滨研学与突发应对",
      "樱花季周年与崭新起点",
    ],
    lessonCount: 15,
    baseWordCount: 1778,
    maxWordSlot: null,
    sectionCountPerLesson: 5,
    dialogueGroupsPerLesson: 3,
    catalogLineLengths: [12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12],
    storyLineLengths: [
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 4, 6, 0,
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 3, 6, 0,
      12, 12, 12, 3, 6, 0,
    ],
  },
};

export function stageFromLevelName(name: string | null | undefined): number {
  const upper = String(name || "").trim().toUpperCase();
  if (upper === "N5") return 0;
  if (upper === "N4") return 1;
  if (upper === "N3") return 2;
  if (upper === "N2") return 3;
  return -1;
}
