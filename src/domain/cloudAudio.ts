import { DEFAULT_MODELSCOPE_DATASET } from "./appUpdate.ts";

export const DEFAULT_AUDIO_CATALOG_URL =
  `https://modelscope.cn/datasets/${DEFAULT_MODELSCOPE_DATASET}/resolve/master/audio/catalog.json`;

export const CLOUD_STAGE_PACK_IDS = ["n4", "n3", "n2"] as const;
export type CloudStagePackId = (typeof CLOUD_STAGE_PACK_IDS)[number];

export const STAGE_TO_PACK_ID: Record<number, CloudStagePackId> = {
  1: "n4",
  2: "n3",
  3: "n2",
};

export const PACK_ID_TO_STAGE: Record<string, number> = {
  n4: 1,
  n3: 2,
  n2: 3,
};

export interface CloudAudioPackOption {
  id: string;
  stage: number;
  label: string;
  description: string;
  indexUrl?: string;
  indexVersion?: number;
  clipCount?: number;
  totalBytes?: number;
}

export interface CloudPackCacheStats {
  packId: string;
  cachedClips: number;
  cachedBytes: number;
  cachedKeys?: readonly string[];
  cachedKeySet?: ReadonlySet<string>;
  indexVersion?: number;
}

export interface CloudPackProgress {
  packId: string;
  receivedBytes: number;
  totalBytes: number;
  percent: number;
}

export interface CloudPackSummary {
  hasRemoteIndex: boolean;
  hasUpdate: boolean;
  isInstalled: boolean;
  isPartial: boolean;
  cachedClips: number;
  totalClips: number;
  cachedBytes: number;
  totalBytes: number;
  pendingBytes: number;
  isDownloading: boolean;
  downloadPercent: number;
}

export const DEFAULT_CLOUD_AUDIO_PACKS: readonly CloudAudioPackOption[] = [
  {
    id: "n4",
    stage: 1,
    label: "N4 完整语音包",
    description: "夏日日常与星川学园祭 · 12 课全角色配音与词库",
  },
  {
    id: "n3",
    stage: 2,
    label: "N3 完整语音包",
    description: "晚秋读书周与冬日喫茶店 · 12 课全角色配音与词库",
  },
  {
    id: "n2",
    stage: 3,
    label: "N2 完整语音包",
    description: "春日书市与学年收官 · 15 课全角色配音与词库",
  },
];

const PACK_ID_RE = /^[a-z0-9_-]{1,24}$/i;
const CLIP_PATH_RE =
  /^assets\/voices\/[0-9]{1,3}\/(?:demo|sample|[wdg][0-9]+|[lkpsg][0-9]+-[0-9]+)\.mp3$/;

export function isValidPackId(id: unknown): id is string {
  return typeof id === "string" && PACK_ID_RE.test(id);
}

export function isValidClipPath(path: unknown): path is string {
  return typeof path === "string" && CLIP_PATH_RE.test(path);
}

export function formatPackBytes(bytes?: number): string {
  if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes <= 0) {
    return "";
  }
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(1)} MB`;
}

function normalizeHttpsUrl(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("https://")) return undefined;
  return trimmed;
}

export function parseAudioCatalog(raw: unknown): CloudAudioPackOption[] {
  const defaults = DEFAULT_CLOUD_AUDIO_PACKS.map((p) => ({ ...p }));
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return defaults;
  }
  const list = (raw as { packs?: unknown }).packs;
  if (!Array.isArray(list)) {
    return defaults;
  }

  const parsed: CloudAudioPackOption[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    if (!isValidPackId(rec.id)) continue;
    const id = rec.id.toLowerCase();
    const mappedStage = PACK_ID_TO_STAGE[id];
    const stage =
      typeof rec.stage === "number" && Number.isInteger(rec.stage) && rec.stage >= 1
        ? rec.stage
        : mappedStage ?? 0;
    if (stage < 1) continue;

    const fallback = defaults.find((d) => d.id === id);
    const label =
      typeof rec.label === "string" && rec.label.trim()
        ? rec.label.trim()
        : fallback?.label || id.toUpperCase();
    const description =
      typeof rec.description === "string" && rec.description.trim()
        ? rec.description.trim()
        : fallback?.description || "";
    const indexUrl = normalizeHttpsUrl(rec.indexUrl);
    const indexVersion =
      typeof rec.indexVersion === "number" &&
      Number.isInteger(rec.indexVersion) &&
      rec.indexVersion > 0
        ? rec.indexVersion
        : undefined;
    const clipCount =
      typeof rec.clipCount === "number" &&
      Number.isFinite(rec.clipCount) &&
      rec.clipCount >= 0
        ? Math.round(rec.clipCount)
        : undefined;
    const totalBytes =
      typeof rec.totalBytes === "number" &&
      Number.isFinite(rec.totalBytes) &&
      rec.totalBytes >= 0
        ? Math.round(rec.totalBytes)
        : undefined;

    parsed.push({
      id,
      stage,
      label,
      description,
      ...(indexUrl ? { indexUrl } : {}),
      ...(indexVersion !== undefined ? { indexVersion } : {}),
      ...(clipCount !== undefined ? { clipCount } : {}),
      ...(totalBytes !== undefined ? { totalBytes } : {}),
    });
  }

  return mergeAudioCatalog(defaults, parsed);
}

export function mergeAudioCatalog(
  localPacks: readonly CloudAudioPackOption[],
  remotePacks: readonly CloudAudioPackOption[],
): CloudAudioPackOption[] {
  const byId = new Map<string, CloudAudioPackOption>();
  const order: string[] = [];

  const upsert = (seed: CloudAudioPackOption) => {
    if (!isValidPackId(seed.id)) return;
    const id = seed.id.toLowerCase();
    const prev = byId.get(id);
    if (!prev) {
      byId.set(id, { ...seed, id });
      order.push(id);
      return;
    }
    byId.set(id, {
      ...prev,
      ...(seed.stage >= 1 ? { stage: seed.stage } : {}),
      ...(seed.label ? { label: seed.label } : {}),
      ...(seed.description ? { description: seed.description } : {}),
      ...(seed.indexUrl ? { indexUrl: seed.indexUrl } : {}),
      ...(seed.indexVersion !== undefined ? { indexVersion: seed.indexVersion } : {}),
      ...(seed.clipCount !== undefined ? { clipCount: seed.clipCount } : {}),
      ...(seed.totalBytes !== undefined ? { totalBytes: seed.totalBytes } : {}),
    });
  };

  for (const p of DEFAULT_CLOUD_AUDIO_PACKS) upsert(p);
  for (const p of localPacks) upsert(p);
  for (const p of remotePacks) upsert(p);

  return order
    .map((id) => byId.get(id))
    .filter((p): p is CloudAudioPackOption => Boolean(p));
}

export function summarizeCloudPack(
  pack: CloudAudioPackOption,
  activeDownloads: Readonly<Record<string, CloudPackProgress>> = {},
  cacheStats?: CloudPackCacheStats,
): CloudPackSummary {
  const id = pack.id.toLowerCase();
  const hasRemoteIndex = Boolean(pack.indexUrl);
  const cachedClips = Math.max(0, cacheStats?.cachedClips ?? 0);
  const cachedBytes = Math.max(0, cacheStats?.cachedBytes ?? 0);
  const totalClips = Math.max(0, pack.clipCount ?? 0);
  const totalBytes = Math.max(0, pack.totalBytes ?? 0);

  const hasUpdate = Boolean(
    hasRemoteIndex &&
      cachedClips > 0 &&
      pack.indexVersion &&
      cacheStats?.indexVersion &&
      pack.indexVersion > cacheStats.indexVersion,
  );

  const isInstalled =
    totalClips > 0
      ? cachedClips >= totalClips
      : hasRemoteIndex
        ? Boolean(
            cachedClips > 0 &&
              (!pack.indexVersion ||
                !cacheStats?.indexVersion ||
                cacheStats.indexVersion >= pack.indexVersion),
          )
        : cachedClips > 0;
  const isPartial = cachedClips > 0 && !isInstalled;
  const pendingBytes =
    hasRemoteIndex && totalBytes > 0
      ? Math.max(0, totalBytes - cachedBytes)
      : 0;

  const active = activeDownloads[id];
  const isDownloading = Boolean(active);
  let downloadPercent = 0;
  if (active) {
    downloadPercent =
      active.totalBytes > 0
        ? Math.min(100, Math.round((active.receivedBytes / active.totalBytes) * 100))
        : Math.min(100, Math.round(active.percent));
  }

  return {
    hasRemoteIndex,
    hasUpdate,
    isInstalled,
    isPartial,
    cachedClips,
    totalClips,
    cachedBytes,
    totalBytes,
    pendingBytes,
    isDownloading,
    downloadPercent,
  };
}
