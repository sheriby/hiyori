import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import {
  DEFAULT_UPDATE_MANIFEST_URL,
  buildApkFilename,
  isUpdateAvailable,
  parseUpdateManifest,
  type AppVersionInfo,
  type UpdateManifest,
  type UpdateProgress,
} from "../domain/appUpdate.ts";

const MANIFEST_FETCH_TIMEOUT_MS = 12_000;

interface AppUpdaterPlugin {
  getAppVersion(): Promise<AppVersionInfo>;
  fetchManifest(options: { url: string }): Promise<{ body: string }>;
  downloadAndInstall(options: {
    url: string;
    sha256: string;
    filename: string;
  }): Promise<{
    started?: boolean;
    needsInstallPermission?: boolean;
    cancelled?: boolean;
    cached?: boolean;
    deferredInBackground?: boolean;
  }>;
  installCachedApk(options: {
    sha256: string;
    filename: string;
  }): Promise<{
    started?: boolean;
    needsInstallPermission?: boolean;
    cached?: boolean;
    deferredInBackground?: boolean;
  }>;
  cancelDownload(): Promise<{ cancelled: boolean }>;
  addListener(
    eventName: "updateProgress",
    listenerFunc: (progress: UpdateProgress) => void,
  ): Promise<PluginListenerHandle>;
}

const NativeAppUpdater = registerPlugin<AppUpdaterPlugin>("AppUpdater");

export const FALLBACK_APP_VERSION: AppVersionInfo = {
  versionCode: 15,
  versionName: typeof __HIYORI_VERSION__ === "string" ? __HIYORI_VERSION__ : "0.6.2",
};

export interface UpdateCheckOutcome {
  status: "up-to-date" | "available" | "error";
  current: AppVersionInfo;
  manifest: UpdateManifest | null;
  error?: string;
}

export interface InstallOutcome {
  started: boolean;
  needsInstallPermission: boolean;
  cancelled: boolean;
  cached: boolean;
  deferredInBackground: boolean;
}

function createTimeoutSignal(ms: number): AbortSignal | undefined {
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    return AbortSignal.timeout(ms);
  }
  return undefined;
}

export function isNativeUpdaterAvailable(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
  } catch {
    return false;
  }
}

export async function getCurrentAppVersion(): Promise<AppVersionInfo> {
  if (!isNativeUpdaterAvailable()) {
    return { ...FALLBACK_APP_VERSION };
  }
  try {
    const info = await NativeAppUpdater.getAppVersion();
    if (
      typeof info.versionCode === "number" &&
      typeof info.versionName === "string"
    ) {
      return info;
    }
  } catch {
    // Fall back to bundled metadata
  }
  return { ...FALLBACK_APP_VERSION };
}

export async function checkForAppUpdate(
  manifestUrl = DEFAULT_UPDATE_MANIFEST_URL,
): Promise<UpdateCheckOutcome> {
  const current = await getCurrentAppVersion();
  try {
    let rawJson: unknown;
    if (isNativeUpdaterAvailable()) {
      const res = await NativeAppUpdater.fetchManifest({ url: manifestUrl });
      rawJson = JSON.parse(res.body);
    } else {
      const isCrossOriginModelScope =
        typeof window !== "undefined" &&
        manifestUrl.startsWith("https://modelscope.cn/") &&
        !manifestUrl.startsWith(window.location.origin);
      if (isCrossOriginModelScope) {
        return {
          status: "error",
          current,
          manifest: null,
          error: "浏览器受 CORS 限制，请在 Android 客户端内检查更新",
        };
      }
      const signal = createTimeoutSignal(MANIFEST_FETCH_TIMEOUT_MS);
      const res = await fetch(manifestUrl, {
        cache: "no-cache",
        ...(signal ? { signal } : {}),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      rawJson = await res.json();
    }
    const manifest = parseUpdateManifest(rawJson);
    if (!manifest) {
      return {
        status: "error",
        current,
        manifest: null,
        error: "远端更新清单格式无效",
      };
    }
    if (isUpdateAvailable(current.versionCode, manifest)) {
      return { status: "available", current, manifest };
    }
    return { status: "up-to-date", current, manifest };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "检查更新失败";
    if (
      !isNativeUpdaterAvailable() &&
      /failed to fetch|cors|networkerror/i.test(msg)
    ) {
      return {
        status: "error",
        current,
        manifest: null,
        error: "浏览器受 CORS 限制无法检查更新，请在 Android 客户端使用",
      };
    }
    return {
      status: "error",
      current,
      manifest: null,
      error: msg,
    };
  }
}

export async function downloadAndInstallUpdate(
  manifest: UpdateManifest,
  onProgress?: (progress: UpdateProgress) => void,
): Promise<InstallOutcome> {
  if (!isNativeUpdaterAvailable()) {
    throw new Error("仅 Android 客户端支持应用内下载安装");
  }
  let handle: PluginListenerHandle | null = null;
  if (onProgress) {
    handle = await NativeAppUpdater.addListener("updateProgress", onProgress);
  }
  try {
    const res = await NativeAppUpdater.downloadAndInstall({
      url: manifest.apkUrl,
      sha256: manifest.sha256,
      filename: buildApkFilename(manifest.versionName),
    });
    return {
      started: Boolean(res.started),
      needsInstallPermission: Boolean(res.needsInstallPermission),
      cancelled: Boolean(res.cancelled),
      cached: Boolean(res.cached),
      deferredInBackground: Boolean(res.deferredInBackground),
    };
  } finally {
    if (handle) {
      await handle.remove();
    }
  }
}

export async function installCachedUpdate(
  manifest: UpdateManifest,
): Promise<InstallOutcome> {
  if (!isNativeUpdaterAvailable()) {
    throw new Error("仅 Android 客户端支持应用内安装");
  }
  const res = await NativeAppUpdater.installCachedApk({
    sha256: manifest.sha256,
    filename: buildApkFilename(manifest.versionName),
  });
  return {
    started: Boolean(res.started),
    needsInstallPermission: Boolean(res.needsInstallPermission),
    cancelled: false,
    cached: Boolean(res.cached),
    deferredInBackground: Boolean(res.deferredInBackground),
  };
}

export async function cancelUpdateDownload(): Promise<void> {
  if (!isNativeUpdaterAvailable()) return;
  try {
    await NativeAppUpdater.cancelDownload();
  } catch {
    // Ignore cancel errors
  }
}
