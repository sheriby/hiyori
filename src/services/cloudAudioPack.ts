import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import {
  DEFAULT_AUDIO_CATALOG_URL,
  parseAudioCatalog,
  type CloudAudioPackOption,
  type CloudPackCacheStats,
  type CloudPackProgress,
} from "../domain/cloudAudio.ts";

const CATALOG_FETCH_TIMEOUT_MS = 15_000;

interface CloudAudioPackPlugin {
  fetchCatalog(options: { url: string }): Promise<{ body: string }>;
  listInstalled(): Promise<{
    basePath: string;
    packs?: CloudPackCacheStats[];
  }>;
  downloadPack(options: {
    packId: string;
    indexUrl: string;
    clipKeys?: string[];
  }): Promise<{
    installed?: boolean;
    cancelled?: boolean;
    downloadedClips?: number;
    downloadedBytes?: number;
  }>;
  cancelDownload(options: { packId?: string }): Promise<{ cancelled: boolean }>;
  clearPack(options: { packId: string }): Promise<{ deleted: boolean }>;
  addListener(
    eventName: "cloudAudioProgress",
    listenerFunc: (progress: CloudPackProgress) => void,
  ): Promise<PluginListenerHandle>;
}

const NativeCloudAudioPack = registerPlugin<CloudAudioPackPlugin>("CloudAudioPack");

export interface InstalledAudioPacksResult {
  ok: boolean;
  installedBaseUrl?: string;
  packs: CloudPackCacheStats[];
  error?: string;
}

function createTimeoutSignal(ms: number): AbortSignal | undefined {
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    return AbortSignal.timeout(ms);
  }
  return undefined;
}

export function isNativeCloudAudioAvailable(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
  } catch {
    return false;
  }
}

export async function fetchRemoteAudioCatalog(
  catalogUrl = DEFAULT_AUDIO_CATALOG_URL,
): Promise<{ ok: boolean; packs: CloudAudioPackOption[]; error?: string }> {
  try {
    let rawJson: unknown;
    if (isNativeCloudAudioAvailable()) {
      const res = await NativeCloudAudioPack.fetchCatalog({ url: catalogUrl });
      rawJson = JSON.parse(res.body);
    } else {
      const envUrl = (
        import.meta as { env?: { VITE_AUDIO_CATALOG_URL?: string } }
      ).env?.VITE_AUDIO_CATALOG_URL?.trim();
      const targetUrl = envUrl || catalogUrl;
      const isCrossOriginModelScope =
        typeof window !== "undefined" &&
        targetUrl.startsWith("https://modelscope.cn/") &&
        !targetUrl.startsWith(window.location.origin);
      if (isCrossOriginModelScope) {
        return { ok: false, packs: [] };
      }
      const signal = createTimeoutSignal(CATALOG_FETCH_TIMEOUT_MS);
      const res = await fetch(targetUrl, {
        cache: "no-cache",
        ...(signal ? { signal } : {}),
      });
      if (!res.ok) {
        return { ok: false, packs: [], error: `HTTP ${res.status}` };
      }
      rawJson = await res.json();
    }
    return {
      ok: true,
      packs: parseAudioCatalog(rawJson),
    };
  } catch (err) {
    return {
      ok: false,
      packs: [],
      error: err instanceof Error ? err.message : "获取云端语音目录失败",
    };
  }
}

export async function listInstalledAudioPacks(): Promise<InstalledAudioPacksResult> {
  if (!isNativeCloudAudioAvailable()) {
    return { ok: true, packs: [] };
  }
  try {
    const res = await NativeCloudAudioPack.listInstalled();
    const convertedBase = res.basePath ? Capacitor.convertFileSrc(res.basePath) : undefined;
    const packs = Array.isArray(res.packs) ? res.packs : [];
    return {
      ok: true,
      installedBaseUrl: convertedBase,
      packs,
    };
  } catch (err) {
    return {
      ok: false,
      packs: [],
      error: err instanceof Error ? err.message : "读取本地语音包状态失败",
    };
  }
}

export async function downloadCloudAudioPack(
  params: {
    packId: string;
    indexUrl: string;
    clipKeys?: readonly string[];
  },
  onProgress?: (progress: CloudPackProgress) => void,
): Promise<{
  installed: boolean;
  cancelled: boolean;
  downloadedClips: number;
  downloadedBytes: number;
}> {
  if (!isNativeCloudAudioAvailable()) {
    throw new Error("云端语音包下载仅支持 Android 客户端");
  }
  let handle: PluginListenerHandle | null = null;
  const targetId = params.packId.toLowerCase();
  if (onProgress) {
    handle = await NativeCloudAudioPack.addListener("cloudAudioProgress", (evt) => {
      if (evt.packId?.toLowerCase() === targetId) {
        onProgress(evt);
      }
    });
  }
  try {
    const res = await NativeCloudAudioPack.downloadPack({
      packId: targetId,
      indexUrl: params.indexUrl,
      ...(params.clipKeys && params.clipKeys.length > 0
        ? { clipKeys: [...params.clipKeys] }
        : {}),
    });
    return {
      installed: Boolean(res.installed),
      cancelled: Boolean(res.cancelled),
      downloadedClips: res.downloadedClips ?? 0,
      downloadedBytes: res.downloadedBytes ?? 0,
    };
  } finally {
    if (handle) {
      await handle.remove();
    }
  }
}

export async function cancelCloudAudioDownload(packId: string): Promise<void> {
  if (!isNativeCloudAudioAvailable()) return;
  try {
    await NativeCloudAudioPack.cancelDownload({ packId: packId.toLowerCase() });
  } catch {
    // Ignore cancel errors
  }
}

export async function clearCloudAudioPack(packId: string): Promise<void> {
  if (!isNativeCloudAudioAvailable()) return;
  const normalized = packId.toLowerCase();
  await cancelCloudAudioDownload(normalized);
  await NativeCloudAudioPack.clearPack({ packId: normalized });
}
