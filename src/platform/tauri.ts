// Tauri v2 desktop bridge: offline SQLite dictionary, localhost voice server,
// native file export, macOS menu actions, and LAN phone progress sync.
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { plan } from "../../scripts/search.cjs";
import { runAsync } from "../../scripts/lookup.cjs";
import type { DesktopLanSyncStatus, LanSyncMergeRequest } from "./types.ts";

interface DesktopConfig {
  audioBaseUrl: string;
}

interface ExportFileResult {
  saved: boolean;
  path?: string;
  filename?: string;
}

interface TauriGlobalWindow extends Window {
  __TAURI_INTERNALS__?: unknown;
}

export function isTauriRuntime(): boolean {
  return (
    typeof window !== "undefined" &&
    "__TAURI_INTERNALS__" in (window as TauriGlobalWindow)
  );
}

let initialized = false;
let initPromise: Promise<void> | null = null;
let unlistenMerge: UnlistenFn | null = null;
let unlistenMenu: UnlistenFn | null = null;

function validateReadbackStatus(
  status: DesktopLanSyncStatus,
): DesktopLanSyncStatus {
  if (
    status?.snapshot?.progressRaw &&
    typeof HiyoriCore !== "undefined" &&
    typeof HiyoriCore.decodeProgress === "function"
  ) {
    const decoded = HiyoriCore.decodeProgress(status.snapshot.progressRaw);
    if (!decoded) {
      return { ...status, snapshot: undefined };
    }
  }
  return status;
}

async function setupTauriDesktop(): Promise<void> {
  const config = await invoke<DesktopConfig>("get_desktop_config");
  const audioBase = config.audioBaseUrl.replace(/\/+$/, "");

  window.desktopAudio = {
    source(url: string): string {
      if (url.startsWith("assets/voices/")) {
        return `${audioBase}/${url}`;
      }
      return url;
    },
  };

  window.desktopExport = {
    exportFile(filename: string, content: string): Promise<ExportFileResult> {
      return invoke<ExportFileResult>("export_progress_file", {
        filename,
        content,
      });
    },
  };

  window.offlineLookup = (params: string | URLSearchParams): Promise<any> => {
    const steps = plan(new URL("https://localhost/?" + String(params)));
    return runAsync(steps, (requests: unknown[]) =>
      invoke<any[]>("lexicon_read", { requests }),
    );
  };

  window.desktopSync = {
    async status(since?: number): Promise<DesktopLanSyncStatus> {
      const res = await invoke<DesktopLanSyncStatus>("lan_sync_status", {
        since: Number.isFinite(since) ? since : null,
      });
      return validateReadbackStatus(res);
    },
    async start(payload: {
      progressRaw: string;
      studyTimes?: Record<string, any>;
    }): Promise<DesktopLanSyncStatus> {
      if (
        typeof HiyoriCore !== "undefined" &&
        typeof HiyoriCore.decodeProgress === "function" &&
        !HiyoriCore.decodeProgress(payload.progressRaw)
      ) {
        throw new Error("当前学习进度格式无效，无法开启同步");
      }
      const res = await invoke<DesktopLanSyncStatus>("lan_sync_start", {
        progressRaw: payload.progressRaw,
        studyTimes: payload.studyTimes ?? {},
      });
      return validateReadbackStatus(res);
    },
    stop(): Promise<DesktopLanSyncStatus> {
      return invoke<DesktopLanSyncStatus>("lan_sync_stop");
    },
  };

  if (unlistenMerge) {
    unlistenMerge();
    unlistenMerge = null;
  }
  unlistenMerge = await listen<LanSyncMergeRequest>(
    "hiyori:lan-sync-merge",
    (event) => {
      const req = event.payload;
      try {
        const current = HiyoriCore.decodeProgress(req.currentProgressRaw);
        const incoming = HiyoriCore.decodeProgress(req.incomingProgressRaw);
        if (!current || !incoming) {
          void invoke("lan_sync_merge_response", {
            response: {
              reqId: req.reqId,
              ok: false,
              error: "进度数据校验失败",
            },
          });
          return;
        }
        const merged = HiyoriCore.mergeProgress(current, incoming);
        const mergedTimes = HiyoriCore.mergeStudyTimes(
          req.currentStudyTimes ?? {},
          req.incomingStudyTimes ?? {},
        );
        const mergedRaw = HiyoriCore.encodeProgress(merged);
        void invoke("lan_sync_merge_response", {
          response: {
            reqId: req.reqId,
            ok: true,
            progressRaw: mergedRaw,
            studyTimes: mergedTimes,
          },
        });
      } catch (error) {
        void invoke("lan_sync_merge_response", {
          response: {
            reqId: req.reqId,
            ok: false,
            error: error instanceof Error ? error.message : "同步合并失败",
          },
        });
      }
    },
  );

  if (unlistenMenu) {
    unlistenMenu();
    unlistenMenu = null;
  }
  unlistenMenu = await listen<string>("hiyori:menu-action", (event) => {
    const action = event.payload;
    if (action === "lookup") {
      document.querySelector<HTMLElement>(".dict-link")?.click();
    } else if (action === "backup") {
      document.getElementById("backup-button")?.click();
    } else if (action === "keys") {
      void import("../stores/useAppStore.ts").then(({ uiState }) => {
        uiState.studyDialog = { tool: "keys" };
      });
    }
  });

  initialized = true;
}

export async function initTauriDesktop(): Promise<void> {
  if (initialized || !isTauriRuntime()) return;
  if (initPromise) return initPromise;

  initPromise = setupTauriDesktop().catch((err) => {
    if (unlistenMerge) {
      unlistenMerge();
      unlistenMerge = null;
    }
    if (unlistenMenu) {
      unlistenMenu();
      unlistenMenu = null;
    }
    initPromise = null;
    console.error("[hiyori-tauri] desktop bridge initialization failed:", err);
  });

  return initPromise;
}
