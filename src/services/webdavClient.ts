// WebDAV bidirectional cloud sync client (direct fetch + localhost server.cjs proxy fallback).
import {
  buildBasicAuthHeader,
  buildWebDavBackupPayload,
  DEFAULT_WEBDAV_CONFIG,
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

interface DavResponse {
  status: number;
  text: string;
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
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(WEBDAV_CONFIG_KEY, JSON.stringify(clean));
    } catch {}
  }
  return clean;
}

async function davRequest(
  method: "PROPFIND" | "OPTIONS" | "MKCOL" | "GET" | "PUT",
  url: string,
  authHeader: string,
  opts: WebDavTransportOptions & { body?: string; contentType?: string; depth?: string } = {},
): Promise<DavResponse> {
  const fetchFn = opts.fetchImpl || fetch;
  const headers: Record<string, string> = {
    Authorization: authHeader,
  };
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
        authHeader,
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

  // 2. Android Capacitor native OkHttp transport (bypasses WebView CORS)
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
        authHeader,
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

function assertAuthAndConfig(config: WebDavConfig): { serverUrl: string; authHeader: string } {
  const rawUrl = config.preset === "jianguoyun" ? JIANGUOYUN_DAV_URL : config.serverUrl;
  const check = validateWebDavServerUrl(rawUrl);
  if (!check.ok) throw new Error(check.error);
  if (!config.username.trim() || !config.password) {
    throw new Error("请填写 WebDAV 账号与应用专用密码");
  }
  return {
    serverUrl: check.url,
    authHeader: buildBasicAuthHeader(config.username.trim(), config.password),
  };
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

export async function testWebDavConnection(
  config: WebDavConfig,
  opts: WebDavTransportOptions = {},
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { serverUrl, authHeader } = assertAuthAndConfig(config);
    const res = await davRequest("PROPFIND", serverUrl, authHeader, {
      ...opts,
      depth: "0",
    });
    if (res.status === 200 || res.status === 204 || res.status === 207) {
      return { ok: true };
    }
    if (res.status === 405) {
      const optRes = await davRequest("OPTIONS", serverUrl, authHeader, opts);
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
  const { authHeader } = assertAuthAndConfig(config);
  const todayStr = opts.today || formatDayLocal();
  const paths = resolveWebDavPaths(config, todayStr);

  // 1. Ensure remote directories exist (201 Created / 405 Method Not Allowed / 301 / 200 are all fine)
  for (const dirUrl of paths.ensureDirUrls) {
    const mk = await davRequest("MKCOL", dirUrl, authHeader, opts);
    if (mk.status === 401 || mk.status === 403) {
      throw mapHttpError(mk.status, "创建同步目录");
    }
    if (![200, 201, 204, 301, 302, 405, 409].includes(mk.status)) {
      throw mapHttpError(mk.status, "创建同步目录");
    }
  }

  // 2. Download existing remote latest.json (404 means first-time cloud upload)
  const getRes = await davRequest("GET", paths.latestUrl, authHeader, opts);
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
  const putRes = await davRequest("PUT", paths.latestUrl, authHeader, {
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
      const snapRes = await davRequest("PUT", paths.snapshotUrl, authHeader, {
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

  return {
    progressRaw: merged.progressRaw,
    studyTimes: merged.studyTimes,
    createdRemote,
    uploadedSnapshot,
    syncedAt: Date.now(),
  };
}
