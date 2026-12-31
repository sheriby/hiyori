// WebDAV bidirectional cloud sync client (Tauri Rust, Android OkHttp+Keystore, localhost proxy, direct fetch).
import {
  buildBasicAuthHeader,
  buildWebDavBackupPayload,
  DEFAULT_WEBDAV_CONFIG,
  isWebDavConfigured,
  JIANGUOYUN_DAV_URL,
  parseWebDavBackupPayload,
  resolveWebDavPaths,
  sanitizeWebDavConfig,
  validateWebDavServerUrl,
  WEBDAV_CONFIG_KEY,
  type WebDavConfig,
} from "../domain/webdavSync.ts";

export interface WebDavTransportOptions {
  directOnly?: boolean;
  today?: string;
  fetchImpl?: typeof fetch;
}

export interface WebDavBundle {
  progressRaw: string;
  studyTimes: Record<string, number>;
}

export interface WebDavSyncOutcome {
  progressRaw: string;
  studyTimes: Record<string, number>;
  createdRemote: boolean;
  uploadedSnapshot: boolean;
  syncedAt: number;
}

export interface AutoWebDavSyncHandlers {
  getLocalBundle: () => WebDavBundle | null;
  mergeBundles: (local: WebDavBundle, remote: WebDavBundle) => WebDavBundle;
  applyMergedSilent: (progressRaw: string, studyTimes: Record<string, number>) => Promise<void>;
  transportOptions?: WebDavTransportOptions;
}

interface DavResponse {
  status: number;
  text: string;
}

interface ResolvedAuth {
  serverUrl: string;
  authHeader: string;
  useStoredCredentials: boolean;
  username: string;
}

function isLocalhostHttpOrigin(): boolean {
  if (typeof location === "undefined") return false;
  return (
    (location.protocol === "http:" || location.protocol === "https:") &&
    (location.hostname === "127.0.0.1" || location.hostname === "localhost")
  );
}

function formatDayLocal(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function hasNativeCredentialStore(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.mobileSync?.saveWebDavCredentials === "function" &&
    typeof window.mobileSync?.loadWebDavCredentials === "function" &&
    typeof window.mobileSync?.clearWebDavCredentials === "function"
  );
}

export function loadWebDavConfig(): WebDavConfig {
  if (typeof localStorage === "undefined") return { ...DEFAULT_WEBDAV_CONFIG };
  try {
    const raw = localStorage.getItem(WEBDAV_CONFIG_KEY);
    return raw ? sanitizeWebDavConfig(JSON.parse(raw)) : { ...DEFAULT_WEBDAV_CONFIG };
  } catch {
    return { ...DEFAULT_WEBDAV_CONFIG };
  }
}

export function saveWebDavConfig(cfg: WebDavConfig): WebDavConfig {
  const clean = sanitizeWebDavConfig(cfg);
  const toStore: WebDavConfig = hasNativeCredentialStore()
    ? { ...clean, password: "" }
    : clean;
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(WEBDAV_CONFIG_KEY, JSON.stringify(toStore));
    } catch {}
  }
  return toStore;
}

export async function saveWebDavConfigWithCredentials(
  cfg: WebDavConfig,
): Promise<WebDavConfig> {
  const clean = sanitizeWebDavConfig(cfg);
  if (hasNativeCredentialStore() && window.mobileSync) {
    if (clean.password) {
      await window.mobileSync.saveWebDavCredentials!(clean.username, clean.password);
      return saveWebDavConfig({ ...clean, password: "", hasStoredPassword: true });
    }
    if (!clean.hasStoredPassword) {
      await window.mobileSync.clearWebDavCredentials!().catch(() => {});
      return saveWebDavConfig({ ...clean, password: "", hasStoredPassword: false });
    }
    return saveWebDavConfig({ ...clean, password: "" });
  }
  return saveWebDavConfig(clean);
}

export async function clearAndroidWebDavCredentials(
  cfg: WebDavConfig,
): Promise<WebDavConfig> {
  if (hasNativeCredentialStore() && window.mobileSync?.clearWebDavCredentials) {
    await window.mobileSync.clearWebDavCredentials().catch(() => {});
  }
  return saveWebDavConfig({ ...cfg, password: "", hasStoredPassword: false });
}

export async function migrateLegacyAndroidWebDavCredentials(): Promise<WebDavConfig> {
  const current = loadWebDavConfig();
  if (!hasNativeCredentialStore() || !window.mobileSync) return current;
  try {
    if (current.password) {
      await window.mobileSync.saveWebDavCredentials!(current.username, current.password);
      return saveWebDavConfig({ ...current, password: "", hasStoredPassword: true });
    }
    const stored = await window.mobileSync.loadWebDavCredentials!();
    const hasCredentials = Boolean(stored?.hasCredentials);
    const nextUsername = current.username || stored?.username || "";
    if (hasCredentials !== current.hasStoredPassword || nextUsername !== current.username) {
      return saveWebDavConfig({
        ...current,
        username: nextUsername,
        password: "",
        hasStoredPassword: hasCredentials,
      });
    }
  } catch {
    // Keep existing metadata untouched if Keystore probe fails transiently.
  }
  return current;
}

async function davRequest(
  method: "PROPFIND" | "OPTIONS" | "MKCOL" | "GET" | "PUT",
  url: string,
  auth: Pick<ResolvedAuth, "authHeader" | "useStoredCredentials" | "username">,
  opts: WebDavTransportOptions & { body?: string; contentType?: string; depth?: string } = {},
): Promise<DavResponse> {
  const fetchFn = opts.fetchImpl || fetch;
  const headers: Record<string, string> = {};
  if (auth.authHeader) headers.Authorization = auth.authHeader;
  if (opts.contentType) headers["Content-Type"] = opts.contentType;
  if (opts.depth != null) headers.Depth = opts.depth;

  // 1. Tauri Desktop native Rust HTTP transport (bypasses WebView CSP & WebDAV CORS)
  if (
    !opts.directOnly &&
    !opts.fetchImpl &&
    typeof window !== "undefined" &&
    typeof window.desktopWebDav?.request === "function"
  ) {
    try {
      const res = await window.desktopWebDav.request({
        method,
        url,
        authHeader: auth.authHeader,
        depth: opts.depth,
        contentType: opts.contentType,
        body: opts.body,
      });
      return {
        status: Number(res?.status) || 500,
        text: typeof res?.text === "string" ? res.text : "",
      };
    } catch (err) {
      throw new Error(
        typeof err === "string"
          ? err
          : err instanceof Error
            ? err.message
            : "桌面端 WebDAV 请求失败",
      );
    }
  }

  // 2. Android Capacitor native OkHttp transport (bypasses WebView CORS & reads Keystore natively)
  if (
    !opts.directOnly &&
    !opts.fetchImpl &&
    typeof window !== "undefined" &&
    typeof window.mobileSync?.webdav === "function"
  ) {
    try {
      const res = await window.mobileSync.webdav({
        method,
        url,
        authHeader: auth.useStoredCredentials ? "" : auth.authHeader,
        useStoredCredentials: auth.useStoredCredentials || undefined,
        username: auth.useStoredCredentials ? auth.username : undefined,
        depth: opts.depth,
        contentType: opts.contentType,
        body: opts.body,
      });
      return {
        status: Number(res?.status) || 500,
        text: typeof res?.text === "string" ? res.text : "",
      };
    } catch (err) {
      throw new Error(
        typeof err === "string"
          ? err
          : err instanceof Error
            ? err.message
            : "移动端 WebDAV 请求失败",
      );
    }
  }

  // 3. Local desktop server.cjs relay to avoid browser CORS blocks on WebDAV servers
  const canUseProxy =
    !opts.directOnly &&
    !opts.fetchImpl &&
    isLocalhostHttpOrigin() &&
    typeof window !== "undefined" &&
    !("__TAURI_INTERNALS__" in window);

  if (canUseProxy) {
    const proxyRes = await fetchFn("/api/sync/webdav", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        method,
        url,
        headers,
        body: opts.body,
      }),
    });
    if (proxyRes.status !== 404) {
      const data = await proxyRes.json().catch(() => ({}));
      if (!proxyRes.ok) {
        throw new Error(data.error || `本地 WebDAV 代理异常（HTTP ${proxyRes.status}）`);
      }
      return {
        status: Number(data.status) || 500,
        text: typeof data.text === "string" ? data.text : "",
      };
    }
  }

  try {
    const res = await fetchFn(url, {
      method,
      headers,
      body: opts.body,
    });
    const text = await res.text().catch(() => "");
    return { status: res.status, text };
  } catch {
    throw new Error(
      "无法连接 WebDAV 服务器：请检查网络、服务器地址（或是否被浏览器 CORS 拦截，建议使用桌面/安卓客户端或本地服务）",
    );
  }
}

function assertAuthAndConfig(config: WebDavConfig): ResolvedAuth {
  const rawUrl = config.preset === "jianguoyun" ? JIANGUOYUN_DAV_URL : config.serverUrl;
  const check = validateWebDavServerUrl(rawUrl);
  if (!check.ok) throw new Error(check.error);
  const username = config.username.trim();
  if (!username) {
    throw new Error("请填写 WebDAV 账号与应用专用密码");
  }
  if (config.password) {
    return {
      serverUrl: check.url,
      authHeader: buildBasicAuthHeader(username, config.password),
      useStoredCredentials: false,
      username,
    };
  }
  if (config.hasStoredPassword && hasNativeCredentialStore()) {
    return {
      serverUrl: check.url,
      authHeader: "",
      useStoredCredentials: true,
      username,
    };
  }
  throw new Error("请填写 WebDAV 账号与应用专用密码");
}

function mapHttpError(status: number, actionLabel: string): Error {
  if (status === 401 || status === 403) {
    return new Error("WebDAV 认证失败（401/403）：请核对账号与坚果云/服务器应用密码");
  }
  if (status === 404) {
    return new Error("WebDAV 路径不存在（404）：请确认服务器根地址是否正确");
  }
  if (status === 409) {
    return new Error("WebDAV 目录冲突（409）：父目录可能未创建或地址缺少末尾路径");
  }
  if (status === 429 || status === 503) {
    return new Error("WebDAV 服务器限流或繁忙，请稍后再试");
  }
  return new Error(`${actionLabel}失败（HTTP ${status}）`);
}

let activeSyncPromise: Promise<unknown> | null = null;
let autoSyncHandlers: AutoWebDavSyncHandlers | null = null;
let autoSyncTimer: ReturnType<typeof setTimeout> | null = null;
let autoSyncDirty = false;
let autoSyncPendingAfterFlight = false;
let autoSyncFailCount = 0;

const AUTO_SYNC_DEFAULT_DELAY_MS = 30_000;
const AUTO_SYNC_MAX_BACKOFF_MS = 300_000;

function withSyncMutex<T>(task: () => Promise<T>): Promise<T> {
  const prev = activeSyncPromise;
  const run = (prev ? prev.catch(() => {}) : Promise.resolve()).then(task);
  const tracked = run.finally(() => {
    if (activeSyncPromise === tracked) {
      activeSyncPromise = null;
      if (autoSyncPendingAfterFlight) {
        autoSyncPendingAfterFlight = false;
        scheduleAutoWebDavSync();
      }
    }
  });
  activeSyncPromise = tracked;
  return run;
}

export function registerAutoWebDavSyncHandlers(handlers: AutoWebDavSyncHandlers | null): void {
  autoSyncHandlers = handlers;
}

export function resetAutoWebDavSyncStateForTest(): void {
  if (autoSyncTimer != null) {
    clearTimeout(autoSyncTimer);
    autoSyncTimer = null;
  }
  autoSyncHandlers = null;
  autoSyncDirty = false;
  autoSyncPendingAfterFlight = false;
  autoSyncFailCount = 0;
  activeSyncPromise = null;
}

async function runSilentAutoSync(): Promise<void> {
  if (!autoSyncHandlers) return;
  const cfg = loadWebDavConfig();
  if (!cfg.autoSync || !isWebDavConfigured(cfg)) {
    autoSyncDirty = false;
    return;
  }
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return;
  }
  const local = autoSyncHandlers.getLocalBundle();
  if (!local) return;
  autoSyncDirty = false;
  try {
    const outcome = await syncWithWebDav(
      cfg,
      local,
      autoSyncHandlers.mergeBundles,
      autoSyncHandlers.transportOptions,
    );
    autoSyncFailCount = 0;
    const d = new Date(outcome.syncedAt);
    const nextCfg: WebDavConfig = {
      ...cfg,
      lastSyncAt: outcome.syncedAt,
      lastSnapshotDate: outcome.uploadedSnapshot
        ? formatDayLocal(d)
        : cfg.lastSnapshotDate,
      lastSyncError: "",
      lastSyncSummary: `自动云同步完成 · ${d.toLocaleTimeString()}`,
    };
    saveWebDavConfig(nextCfg);
    await autoSyncHandlers.applyMergedSilent(outcome.progressRaw, outcome.studyTimes);
  } catch (err) {
    autoSyncFailCount = Math.min(autoSyncFailCount + 1, 5);
    const msg = err instanceof Error ? err.message : "自动云同步失败";
    saveWebDavConfig({ ...cfg, lastSyncError: msg });
  }
}

export function scheduleAutoWebDavSync(
  opts: { immediate?: boolean; delayMs?: number } = {},
): void {
  if (!autoSyncHandlers) return;
  const cfg = loadWebDavConfig();
  if (!cfg.autoSync || !isWebDavConfigured(cfg)) return;

  if (opts.immediate) {
    if (!autoSyncDirty) return;
    if (autoSyncTimer != null) {
      clearTimeout(autoSyncTimer);
      autoSyncTimer = null;
    }
    if (activeSyncPromise) {
      autoSyncPendingAfterFlight = true;
      return;
    }
    void runSilentAutoSync();
    return;
  }

  autoSyncDirty = true;
  if (activeSyncPromise) {
    autoSyncPendingAfterFlight = true;
    return;
  }
  const baseDelay =
    typeof opts.delayMs === "number" && opts.delayMs >= 0
      ? opts.delayMs
      : AUTO_SYNC_DEFAULT_DELAY_MS;
  const backoffDelay =
    autoSyncFailCount > 0 && typeof opts.delayMs !== "number"
      ? Math.min(AUTO_SYNC_MAX_BACKOFF_MS, baseDelay * Math.pow(2, autoSyncFailCount))
      : baseDelay;

  if (autoSyncTimer != null) clearTimeout(autoSyncTimer);
  autoSyncTimer = setTimeout(() => {
    autoSyncTimer = null;
    void runSilentAutoSync();
  }, backoffDelay);
}

export async function testWebDavConnection(
  config: WebDavConfig,
  opts: WebDavTransportOptions = {},
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const auth = assertAuthAndConfig(config);
    const res = await davRequest("PROPFIND", auth.serverUrl, auth, {
      ...opts,
      depth: "0",
    });
    if (res.status === 200 || res.status === 204 || res.status === 207) {
      return { ok: true };
    }
    if (res.status === 405) {
      const optRes = await davRequest("OPTIONS", auth.serverUrl, auth, opts);
      if (optRes.status >= 200 && optRes.status < 300) return { ok: true };
      return { ok: false, error: mapHttpError(optRes.status, "连接测试").message };
    }
    return { ok: false, error: mapHttpError(res.status, "连接测试").message };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "连接测试失败" };
  }
}

export async function syncWithWebDav(
  config: WebDavConfig,
  localBundle: WebDavBundle,
  mergeBundles: (local: WebDavBundle, remote: WebDavBundle) => WebDavBundle,
  opts: WebDavTransportOptions = {},
): Promise<WebDavSyncOutcome> {
  return withSyncMutex(async () => {
    const auth = assertAuthAndConfig(config);
    const todayStr = opts.today || formatDayLocal();
    const paths = resolveWebDavPaths(config, todayStr);

    // 1. Ensure remote directories exist (201 Created / 405 Method Not Allowed / 301 / 200 are all fine)
    for (const dirUrl of paths.ensureDirUrls) {
      const mk = await davRequest("MKCOL", dirUrl, auth, opts);
      if (mk.status === 401 || mk.status === 403) {
        throw mapHttpError(mk.status, "创建同步目录");
      }
      if (![200, 201, 204, 301, 302, 405, 409].includes(mk.status)) {
        throw mapHttpError(mk.status, "创建同步目录");
      }
    }

    // 2. Download existing remote latest.json (404 means first-time cloud upload)
    const getRes = await davRequest("GET", paths.latestUrl, auth, opts);
    let merged: WebDavBundle = localBundle;
    let createdRemote = false;

    if (getRes.status === 404) {
      createdRemote = true;
    } else if (getRes.status >= 200 && getRes.status < 300) {
      const remoteParsed = parseWebDavBackupPayload(getRes.text);
      if (!remoteParsed) {
        throw new Error("云端 latest.json 格式损坏，已中止覆盖以保护数据");
      }
      merged = mergeBundles(localBundle, remoteParsed);
    } else {
      throw mapHttpError(getRes.status, "下载云端进度");
    }

    // 3. Upload merged snapshot to latest.json
    const payloadJson = JSON.stringify(
      buildWebDavBackupPayload(merged.progressRaw, merged.studyTimes),
      null,
      2,
    );
    const putRes = await davRequest("PUT", paths.latestUrl, auth, {
      ...opts,
      contentType: "application/json; charset=utf-8",
      body: payloadJson,
    });
    if (putRes.status < 200 || putRes.status >= 300) {
      throw mapHttpError(putRes.status, "上传合并进度");
    }

    // 4. Upload once-per-day safety snapshot (best-effort; never fail sync if snapshot skipped)
    let uploadedSnapshot = false;
    if (config.lastSnapshotDate !== todayStr) {
      try {
        const snapRes = await davRequest("PUT", paths.snapshotUrl, auth, {
          ...opts,
          contentType: "application/json; charset=utf-8",
          body: payloadJson,
        });
        if (snapRes.status >= 200 && snapRes.status < 300) {
          uploadedSnapshot = true;
        }
      } catch {
        // Snapshot is best-effort safety net
      }
    }

    autoSyncFailCount = 0;
    autoSyncDirty = false;
    return {
      progressRaw: merged.progressRaw,
      studyTimes: merged.studyTimes,
      createdRemote,
      uploadedSnapshot,
      syncedAt: Date.now(),
    };
  });
}
