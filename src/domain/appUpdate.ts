export const DEFAULT_MODELSCOPE_DATASET = "sheriby/Hiyori_Voice_DataSet";

export const DEFAULT_UPDATE_MANIFEST_URL =
  `https://modelscope.cn/datasets/${DEFAULT_MODELSCOPE_DATASET}/resolve/master/app/latest.json`;

export interface AppVersionInfo {
  versionCode: number;
  versionName: string;
}

export interface UpdateManifest {
  schemaVersion: number;
  versionCode: number;
  versionName: string;
  apkUrl: string;
  sha256: string;
  sizeBytes?: number;
  notes: string[];
  publishedAt?: string;
  prerelease?: boolean;
  channel?: string;
}

export interface UpdateProgress {
  receivedBytes: number;
  totalBytes: number;
  percent: number;
  phase: "downloading" | "verifying" | "installing";
}

const SHA256_RE = /^[a-f0-9]{64}$/i;
const PRERELEASE_VERSION_RE =
  /(?:^|[-._+\d])(alpha|beta|rc|canary|dev|pre)(?:[-._+]?\d*)?$/i;

export function isPrereleaseVersion(
  versionName: string,
  prereleaseFlag?: boolean,
  channel?: string,
): boolean {
  if (prereleaseFlag === true) return true;
  if (typeof channel === "string") {
    const c = channel.trim().toLowerCase();
    if (c && c !== "stable" && c !== "release") return true;
  }
  const trimmed = versionName.trim();
  if (!trimmed) return false;
  return PRERELEASE_VERSION_RE.test(trimmed);
}

export function parseUpdateManifest(raw: unknown): UpdateManifest | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;

  const versionCode = rec.versionCode;
  if (
    typeof versionCode !== "number" ||
    !Number.isInteger(versionCode) ||
    versionCode <= 0
  ) {
    return null;
  }

  const versionName =
    typeof rec.versionName === "string" ? rec.versionName.trim() : "";
  if (!versionName) return null;

  const apkUrl = typeof rec.apkUrl === "string" ? rec.apkUrl.trim() : "";
  if (!apkUrl.startsWith("https://")) return null;

  const sha256 =
    typeof rec.sha256 === "string" ? rec.sha256.trim().toLowerCase() : "";
  if (!SHA256_RE.test(sha256)) return null;

  const schemaVersion =
    typeof rec.schemaVersion === "number" &&
    Number.isInteger(rec.schemaVersion)
      ? rec.schemaVersion
      : 1;

  const sizeBytes =
    typeof rec.sizeBytes === "number" &&
    Number.isFinite(rec.sizeBytes) &&
    rec.sizeBytes > 0
      ? Math.round(rec.sizeBytes)
      : undefined;

  const notes = Array.isArray(rec.notes)
    ? rec.notes
        .filter((n): n is string => typeof n === "string")
        .map((n) => n.trim())
        .filter(Boolean)
    : [];

  const publishedAt =
    typeof rec.publishedAt === "string" && rec.publishedAt.trim()
      ? rec.publishedAt.trim()
      : undefined;

  const prerelease =
    typeof rec.prerelease === "boolean" ? rec.prerelease : undefined;
  const channel =
    typeof rec.channel === "string" && rec.channel.trim()
      ? rec.channel.trim().toLowerCase()
      : undefined;

  return {
    schemaVersion,
    versionCode,
    versionName,
    apkUrl,
    sha256,
    ...(sizeBytes !== undefined ? { sizeBytes } : {}),
    notes,
    ...(publishedAt ? { publishedAt } : {}),
    ...(prerelease !== undefined ? { prerelease } : {}),
    ...(channel ? { channel } : {}),
  };
}

export function isUpdateAvailable(
  currentVersionCode: number,
  manifest: UpdateManifest | null | undefined,
): boolean {
  if (!manifest) return false;
  if (!Number.isFinite(currentVersionCode) || currentVersionCode < 0) {
    return false;
  }
  if (
    isPrereleaseVersion(
      manifest.versionName,
      manifest.prerelease,
      manifest.channel,
    )
  ) {
    return false;
  }
  return manifest.versionCode > currentVersionCode;
}

export function formatUpdateSize(bytes?: number): string {
  if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes <= 0) {
    return "";
  }
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(1)} MB`;
}

export function buildApkFilename(versionName: string): string {
  const safe = versionName.replace(/[^a-zA-Z0-9._-]/g, "_");
  return `hiyori-v${safe || "update"}.apk`;
}
