import { markRaw, reactive, ref, shallowRef } from "vue";
import { defineStore } from "pinia";
import { ensurePinia } from "./pinia.ts";
import { platformAdapter } from "../platform/adapter.ts";
import { setCloudAudioStageReady } from "./courseStore.ts";
import { progressVersion, toast } from "./useAppStore.ts";
import {
  DEFAULT_CLOUD_AUDIO_PACKS,
  PACK_ID_TO_STAGE,
  mergeAudioCatalog,
  parseAudioCatalog,
  summarizeCloudPack,
  type CloudAudioPackOption,
  type CloudPackCacheStats,
  type CloudPackProgress,
} from "../domain/cloudAudio.ts";
import {
  cancelCloudAudioDownload,
  clearCloudAudioPack,
  downloadCloudAudioPack,
  fetchRemoteAudioCatalog,
  isNativeCloudAudioAvailable,
  listInstalledAudioPacks,
} from "../services/cloudAudioPack.ts";

export const CLOUD_AUDIO_CATALOG_STORAGE_KEY = "hiyori-cloud-audio-catalog";

function hydrateCatalog(): CloudAudioPackOption[] {
  const defaults = DEFAULT_CLOUD_AUDIO_PACKS.map((p) => ({ ...p }));
  if (typeof localStorage === "undefined") return defaults;
  try {
    const raw = localStorage.getItem(CLOUD_AUDIO_CATALOG_STORAGE_KEY);
    if (!raw) return defaults;
    return mergeAudioCatalog(defaults, parseAudioCatalog(JSON.parse(raw)));
  } catch {
    return defaults;
  }
}

function persistCatalog(packs: readonly CloudAudioPackOption[]): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(
      CLOUD_AUDIO_CATALOG_STORAGE_KEY,
      JSON.stringify({ schemaVersion: 2, packs }),
    );
  } catch {}
}

function buildRawStatsMap(
  list: readonly CloudPackCacheStats[],
): Record<string, CloudPackCacheStats> {
  const map: Record<string, CloudPackCacheStats> = {};
  for (const item of list) {
    if (!item?.packId) continue;
    const id = item.packId.toLowerCase();
    const rawKeys = Array.isArray(item.cachedKeys)
      ? markRaw([...item.cachedKeys])
      : undefined;
    const keySet =
      item.cachedKeySet instanceof Set
        ? markRaw(item.cachedKeySet)
        : rawKeys && rawKeys.length > 0
          ? markRaw(new Set<string>(rawKeys))
          : undefined;
    map[id] = markRaw({
      ...item,
      packId: id,
      ...(rawKeys ? { cachedKeys: rawKeys } : {}),
      ...(keySet ? { cachedKeySet: keySet } : {}),
    });
  }
  return map;
}

export const useCloudAudioStore = defineStore("cloud-audio", () => {
  const dialogOpen = ref(false);
  const packs = ref<CloudAudioPackOption[]>(hydrateCatalog());
  // shallowRef + markRaw(Set) avoids deep Vue Proxy wrapping over thousands of clip keys
  const cacheStats = shallowRef<Record<string, CloudPackCacheStats>>({});
  const downloads = reactive<Record<string, CloudPackProgress>>({});
  const loading = ref(false);
  const error = ref<string | null>(null);

  function syncUnlockedStages(): void {
    let changed = false;
    for (const pack of packs.value) {
      const stage = PACK_ID_TO_STAGE[pack.id.toLowerCase()];
      if (!stage) continue;
      const summary = summarizeCloudPack(
        pack,
        downloads,
        cacheStats.value[pack.id.toLowerCase()],
      );
      if (summary.isInstalled) {
        setCloudAudioStageReady(stage, true);
        changed = true;
      } else {
        setCloudAudioStageReady(stage, false);
      }
    }
    if (changed || progressVersion.value >= 0) {
      progressVersion.value++;
    }
  }

  async function refreshInstalledOnly(): Promise<void> {
    const installed = await listInstalledAudioPacks();
    if (installed.ok) {
      cacheStats.value = buildRawStatsMap(installed.packs);
      syncUnlockedStages();
      await platformAdapter.refreshAudioIndex().catch(() => {});
    }
  }

  async function refreshCatalog(manual = false): Promise<void> {
    loading.value = true;
    error.value = null;
    try {
      const installedPromise = listInstalledAudioPacks();
      const remotePromise = fetchRemoteAudioCatalog();

      const installed = await installedPromise;
      if (installed.ok) {
        cacheStats.value = buildRawStatsMap(installed.packs);
        syncUnlockedStages();
      }

      const remote = await remotePromise;
      if (remote.ok && remote.packs.length > 0) {
        packs.value = mergeAudioCatalog(DEFAULT_CLOUD_AUDIO_PACKS, remote.packs);
        persistCatalog(packs.value);
        syncUnlockedStages();
        if (manual) toast("云端语音目录已刷新");
      } else if (remote.error && manual) {
        error.value = remote.error;
        toast(`刷新失败：${remote.error}`);
      } else if (manual && !isNativeCloudAudioAvailable()) {
        toast("浏览器受 CORS 限制，请在 Android 客户端内查看云端语音包");
      }

      await platformAdapter.refreshAudioIndex().catch(() => {});
    } finally {
      loading.value = false;
    }
  }

  async function downloadPack(packId: string): Promise<void> {
    const id = packId.toLowerCase();
    const pack = packs.value.find((p) => p.id === id);
    if (!pack?.indexUrl || downloads[id]) return;

    error.value = null;
    downloads[id] = {
      packId: id,
      receivedBytes: 0,
      totalBytes: pack.totalBytes ?? 0,
      percent: 0,
    };
    try {
      const res = await downloadCloudAudioPack(
        { packId: id, indexUrl: pack.indexUrl },
        (evt) => {
          downloads[id] = evt;
        },
      );
      if (res.cancelled) {
        toast(`已取消下载 ${pack.label}，已完成片段已保留`);
      } else if (res.installed) {
        toast(`${pack.label} 已下载完成`);
      }
      await refreshInstalledOnly();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "下载失败，请稍后重试";
      error.value = msg;
      toast(msg);
    } finally {
      delete downloads[id];
    }
  }

  async function cancelDownload(packId: string): Promise<void> {
    await cancelCloudAudioDownload(packId);
  }

  async function clearPack(packId: string): Promise<void> {
    const id = packId.toLowerCase();
    const pack = packs.value.find((p) => p.id === id);
    try {
      await clearCloudAudioPack(id);
      await refreshInstalledOnly();
      toast(`已清理 ${pack?.label || id.toUpperCase()} 缓存`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "清理失败";
      error.value = msg;
      toast(msg);
    }
  }

  function openDialog(): void {
    dialogOpen.value = true;
    void refreshCatalog(false);
  }

  function closeDialog(): void {
    dialogOpen.value = false;
  }

  return {
    dialogOpen,
    packs,
    cacheStats,
    downloads,
    loading,
    error,
    refreshCatalog,
    downloadPack,
    cancelDownload,
    clearPack,
    openDialog,
    closeDialog,
  };
});

export function getCloudAudioStore() {
  return useCloudAudioStore(ensurePinia());
}

export function openCloudAudioDialog(): void {
  getCloudAudioStore().openDialog();
}

export function closeCloudAudioDialog(): void {
  getCloudAudioStore().closeDialog();
}

export const cloudAudioDialogRef = {
  get open() {
    return getCloudAudioStore().dialogOpen;
  },
};
