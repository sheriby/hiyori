// Pure WebDAV cloud sync domain helpers (Jianguoyun & custom WebDAV).
// Pure TypeScript module with zero runtime or framework side effects.

export type WebDavProviderPreset = "jianguoyun" | "custom";

export interface WebDavConfig {
  preset: WebDavProviderPreset;
  serverUrl: string;
  username: string;
  password: string;
  hasStoredPassword: boolean;
  autoSync: boolean;
  remoteDir: string;
  lastSyncAt: number | null;
  lastSnapshotDate: string | null;
  lastSyncSummary: string;
  lastSyncError: string;
}

export interface WebDavPaths {
  baseDirUrl: string;
  latestUrl: string;
  snapshotDirUrl: string;
  snapshotUrl: string;
  ensureDirUrls: string[];
}

export interface WebDavBackupBundle {
  format: "hiyori-sync-v1";
  exportedAt: string;
  progressRaw: string;
  studyTimes: Record<string, number>;
}

export const JIANGUOYUN_DAV_URL = "https://dav.jianguoyun.com/dav/";
export const WEBDAV_CONFIG_KEY = "hiyori-webdav-config";
export const WEBDAV_MAX_PAYLOAD_BYTES = 4 * 1024 * 1024;

export const DEFAULT_WEBDAV_CONFIG: WebDavConfig = {
  preset: "jianguoyun",
  serverUrl: JIANGUOYUN_DAV_URL,
  username: "",
  password: "",
  hasStoredPassword: false,
  autoSync: true,
  remoteDir: "Hiyori",
  lastSyncAt: null,
  lastSnapshotDate: null,
  lastSyncSummary: "",
  lastSyncError: "",
};

const PRIVATE_HOST_RE =
  /^(localhost|127\.0\.0\.1|::1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|[a-z0-9-]+\.local)$/i;

export function validateWebDavServerUrl(
  raw: string,
): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = String(raw || "").trim();
  if (!trimmed) {
    return { ok: false, error: "请输入 WebDAV 服务器地址" };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "WebDAV 服务器地址格式无效" };
  }
  const proto = parsed.protocol.toLowerCase();
  if (proto !== "https:" && proto !== "http:") {
    return { ok: false, error: "仅支持 https://（或局域网 http://）WebDAV 地址" };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: "请不要在服务器地址中嵌入账号或密码" };
  }
  const host = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!host || host === "0.0.0.0") {
    return { ok: false, error: "WebDAV 主机名无效" };
  }
  if (proto === "http:" && !PRIVATE_HOST_RE.test(host)) {
    return {
      ok: false,
      error: "公网 WebDAV 必须使用 HTTPS 加密连接（仅局域网或本机允许 HTTP）",
    };
  }
  const pathname = parsed.pathname.endsWith("/")
    ? parsed.pathname
    : parsed.pathname + "/";
  return { ok: true, url: `${parsed.origin}${pathname}` };
}

export function sanitizeRemoteDir(raw: unknown): string {
  const segments = String(raw || "")
    .replace(/\\/g, "/")
    .split("/")
    .map((s) => s.trim())
    .filter((s) => s && s !== "." && s !== ".." && !/[\u0000-\u001f\u007f]/.test(s))
    .slice(0, 6);
  return segments.length ? segments.join("/") : "Hiyori";
}

export function sanitizeWebDavConfig(raw: unknown): WebDavConfig {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_WEBDAV_CONFIG };
  }
  const src = raw as Record<string, unknown>;
  const preset: WebDavProviderPreset =
    src.preset === "custom" ? "custom" : "jianguoyun";
  const rawUrl =
    preset === "jianguoyun"
      ? JIANGUOYUN_DAV_URL
      : typeof src.serverUrl === "string"
        ? src.serverUrl.trim()
        : "";
  const lastSyncAt =
    typeof src.lastSyncAt === "number" && Number.isFinite(src.lastSyncAt) && src.lastSyncAt > 0
      ? Math.floor(src.lastSyncAt)
      : null;
  const lastSnapshotDate =
    typeof src.lastSnapshotDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(src.lastSnapshotDate)
      ? src.lastSnapshotDate
      : null;
  return {
    preset,
    serverUrl: rawUrl,
    username: typeof src.username === "string" ? src.username.trim().slice(0, 160) : "",
    password: typeof src.password === "string" ? src.password.slice(0, 200) : "",
    hasStoredPassword: Boolean(src.hasStoredPassword),
    autoSync: src.autoSync !== false,
    remoteDir: sanitizeRemoteDir(src.remoteDir),
    lastSyncAt,
    lastSnapshotDate,
    lastSyncSummary:
      typeof src.lastSyncSummary === "string" ? src.lastSyncSummary.slice(0, 160) : "",
    lastSyncError:
      typeof src.lastSyncError === "string" ? src.lastSyncError.slice(0, 200) : "",
  };
}

export function isWebDavConfigured(config: WebDavConfig | null | undefined): boolean {
  if (!config) return false;
  const rawUrl = config.preset === "jianguoyun" ? JIANGUOYUN_DAV_URL : config.serverUrl;
  if (!validateWebDavServerUrl(rawUrl).ok) return false;
  return Boolean(config.username.trim()) && Boolean(config.password || config.hasStoredPassword);
}

export function resolveWebDavPaths(
  config: Pick<WebDavConfig, "preset" | "serverUrl" | "remoteDir">,
  todayStr: string,
): WebDavPaths {
  const checked = validateWebDavServerUrl(
    config.preset === "jianguoyun" ? JIANGUOYUN_DAV_URL : config.serverUrl,
  );
  if (!checked.ok) {
    throw new Error(checked.error);
  }
  const base = checked.url.replace(/\/+$/, "");
  const dirSegments = sanitizeRemoteDir(config.remoteDir).split("/");
  const ensureDirUrls: string[] = [];
  let cursor = base;
  for (const seg of dirSegments) {
    cursor += "/" + encodeURIComponent(seg);
    ensureDirUrls.push(cursor + "/");
  }
  const baseDirUrl = cursor + "/";
  const snapshotDirUrl = `${cursor}/snapshots/`;
  ensureDirUrls.push(snapshotDirUrl);
  const safeDay = /^\d{4}-\d{2}-\d{2}$/.test(todayStr) ? todayStr : "snapshot";
  return {
    baseDirUrl,
    latestUrl: `${baseDirUrl}latest.json`,
    snapshotDirUrl,
    snapshotUrl: `${snapshotDirUrl}${safeDay}.json`,
    ensureDirUrls,
  };
}

const B64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function encodeUtf8Base64(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triple = (a << 16) | (b << 8) | c;
    out += B64_CHARS[(triple >> 18) & 63];
    out += B64_CHARS[(triple >> 12) & 63];
    out += i + 1 < bytes.length ? B64_CHARS[(triple >> 6) & 63] : "=";
    out += i + 2 < bytes.length ? B64_CHARS[triple & 63] : "=";
  }
  return out;
}

export function buildBasicAuthHeader(username: string, password: string): string {
  return "Basic " + encodeUtf8Base64(`${username}:${password}`);
}

export function buildWebDavBackupPayload(
  progressRaw: string,
  studyTimes: Record<string, number> | null | undefined,
  now = new Date(),
): WebDavBackupBundle {
  const cleanTimes: Record<string, number> = {};
  if (studyTimes && typeof studyTimes === "object") {
    for (const [k, v] of Object.entries(studyTimes)) {
      if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0) cleanTimes[k] = Math.floor(n);
    }
  }
  return {
    format: "hiyori-sync-v1",
    exportedAt: now.toISOString(),
    progressRaw,
    studyTimes: cleanTimes,
  };
}

export function parseWebDavBackupPayload(
  rawText: string,
): { progressRaw: string; studyTimes: Record<string, number> } | null {
  if (!rawText || rawText.length > WEBDAV_MAX_PAYLOAD_BYTES) return null;
  try {
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    if (parsed.format === "hiyori-sync-v1" && typeof parsed.progressRaw === "string") {
      const times: Record<string, number> = {};
      if (parsed.studyTimes && typeof parsed.studyTimes === "object") {
        for (const [k, v] of Object.entries(parsed.studyTimes)) {
          if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
          const n = Number(v);
          if (Number.isFinite(n) && n >= 0) times[k] = Math.floor(n);
        }
      }
      return { progressRaw: parsed.progressRaw, studyTimes: times };
    }
    return { progressRaw: rawText, studyTimes: {} };
  } catch {
    return null;
  }
}
