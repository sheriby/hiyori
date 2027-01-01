import { reactive, ref, toRefs } from "vue";
import { defineStore } from "pinia";
import { ensurePinia } from "./pinia.ts";
import { toast } from "./useAppStore.ts";
import type {
  AppVersionInfo,
  UpdateManifest,
  UpdateProgress,
} from "../domain/appUpdate.ts";
import {
  FALLBACK_APP_VERSION,
  cancelUpdateDownload,
  checkForAppUpdate,
  downloadAndInstallUpdate,
  getCurrentAppVersion,
  installCachedUpdate,
  isNativeUpdaterAvailable,
  type InstallOutcome,
  type UpdateCheckOutcome,
} from "../services/appUpdater.ts";

export interface AppUpdateState {
  dialogOpen: boolean;
  currentAppVersion: AppVersionInfo;
  availableUpdate: UpdateManifest | null;
  checkingUpdate: boolean;
  downloading: boolean;
  needsInstallPermission: boolean;
  deferredInBackground: boolean;
  error: string | null;
  progress: UpdateProgress | null;
}

export const useAppUpdateStore = defineStore("app-update", () => {
  const state = reactive<AppUpdateState>({
    dialogOpen: false,
    currentAppVersion: { ...FALLBACK_APP_VERSION },
    availableUpdate: null,
    checkingUpdate: false,
    downloading: false,
    needsInstallPermission: false,
    deferredInBackground: false,
    error: null,
    progress: null,
  });

  const initialized = ref(false);
  let inflightCheck: Promise<UpdateCheckOutcome> | null = null;

  async function initVersion(): Promise<void> {
    if (initialized.value) return;
    initialized.value = true;
    const info = await getCurrentAppVersion();
    state.currentAppVersion = info;
  }

  function notifyOutcome(outcome: UpdateCheckOutcome): void {
    if (outcome.status === "available" && outcome.manifest) {
      toast(`发现新版本 v${outcome.manifest.versionName}`);
    } else if (outcome.status === "up-to-date") {
      toast(`当前已是最新版本 v${outcome.current.versionName}`);
    } else if (outcome.status === "error") {
      toast(outcome.error ? `检查更新失败：${outcome.error}` : "检查更新失败");
    }
  }

  async function checkAppUpdate(silent = false): Promise<UpdateCheckOutcome> {
    await initVersion();
    if (inflightCheck) {
      const shared = await inflightCheck;
      if (!silent) notifyOutcome(shared);
      return shared;
    }

    state.checkingUpdate = true;
    state.error = null;
    const task = checkForAppUpdate()
      .then((outcome) => {
        state.currentAppVersion = outcome.current;
        if (outcome.status === "available" && outcome.manifest) {
          state.availableUpdate = outcome.manifest;
        } else if (outcome.status === "up-to-date") {
          state.availableUpdate = null;
          state.needsInstallPermission = false;
          state.deferredInBackground = false;
          state.progress = null;
        } else if (outcome.status === "error") {
          state.error = outcome.error || "检查更新失败";
        }
        return outcome;
      })
      .finally(() => {
        state.checkingUpdate = false;
        if (inflightCheck === task) inflightCheck = null;
      });

    inflightCheck = task;
    const outcome = await task;
    if (!silent) notifyOutcome(outcome);
    return outcome;
  }

  async function startDownload(): Promise<InstallOutcome | null> {
    const manifest = state.availableUpdate;
    if (!manifest || state.downloading) return null;
    state.error = null;
    state.needsInstallPermission = false;
    state.deferredInBackground = false;
    state.downloading = true;
    state.progress = {
      receivedBytes: 0,
      totalBytes: manifest.sizeBytes ?? 0,
      percent: 0,
      phase: "downloading",
    };
    try {
      const res = await downloadAndInstallUpdate(manifest, (p) => {
        state.progress = p;
      });
      state.deferredInBackground = res.deferredInBackground;
      state.needsInstallPermission = res.needsInstallPermission;
      if (res.cancelled) {
        state.progress = null;
        toast("已取消下载");
      } else if (res.deferredInBackground && !res.needsInstallPermission) {
        toast("更新包已下载完成，请回到前台点击「立即安装」");
      } else if (res.needsInstallPermission) {
        toast("请授予安装未知应用权限后点击「立即安装」");
      } else if (res.started) {
        toast("已拉起系统安装器");
      }
      return res;
    } catch (err) {
      state.error = err instanceof Error ? err.message : "下载更新失败";
      state.progress = null;
      return null;
    } finally {
      state.downloading = false;
    }
  }

  async function installCached(): Promise<InstallOutcome | null> {
    const manifest = state.availableUpdate;
    if (!manifest || state.downloading) return null;
    state.error = null;
    try {
      const res = await installCachedUpdate(manifest);
      state.deferredInBackground = res.deferredInBackground;
      state.needsInstallPermission = res.needsInstallPermission;
      if (res.deferredInBackground && !res.needsInstallPermission) {
        toast("请保持应用在前台后再点击「立即安装」");
      } else if (res.needsInstallPermission) {
        toast("尚未开启安装未知应用权限");
      } else if (res.started) {
        toast("已拉起系统安装器");
      }
      return res;
    } catch (err) {
      state.error = err instanceof Error ? err.message : "安装失败，请重新下载";
      return null;
    }
  }

  async function cancelDownload(): Promise<void> {
    await cancelUpdateDownload();
  }

  function openDialog(): void {
    state.dialogOpen = true;
    void initVersion();
    if (isNativeUpdaterAvailable() && !state.checkingUpdate && !state.downloading) {
      void checkAppUpdate(true);
    }
  }

  function closeDialog(): void {
    if (state.downloading) return;
    state.dialogOpen = false;
  }

  return {
    state,
    ...toRefs(state),
    checkAppUpdate,
    startDownload,
    installCached,
    cancelDownload,
    openDialog,
    closeDialog,
  };
});

export function getAppUpdateStore() {
  return useAppUpdateStore(ensurePinia());
}

export function openUpdateDialog(): void {
  getAppUpdateStore().openDialog();
}

export function closeUpdateDialog(): void {
  getAppUpdateStore().closeDialog();
}
