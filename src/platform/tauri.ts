// Tauri v2 desktop bridge: offline SQLite dictionary, localhost voice server,
// and LAN phone progress sync over native Rust commands/events.
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { plan } from "../../scripts/search.cjs";
import { runAsync } from "../../scripts/lookup.cjs";
import type { DesktopLanSyncStatus, LanSyncMergeRequest } from "./types.ts";

interface DesktopConfig {
  audioBaseUrl: string;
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

export async function initTauriDesktop(): Promise<void> {
  if (initialized || !isTauriRuntime()) return;
  initialized = true;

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

  window.offlineLookup = (params: string | URLSearchParams): Promise<any> => {
    const steps = plan(new URL("https://localhost/?" + String(params)));
    return runAsync(steps, (requests: unknown[]) =>
      invoke<any[]>("lexicon_read", { requests }),
    );
  };

  window.desktopSync = {
    status(since?: number): Promise<DesktopLanSyncStatus> {
      return invoke<DesktopLanSyncStatus>("lan_sync_status", {
        since: Number.isFinite(since) ? since : null,
      });
    },
    start(payload: {
      progressRaw: string;
      studyTimes?: Record<string, any>;
    }): Promise<DesktopLanSyncStatus> {
      return invoke<DesktopLanSyncStatus>("lan_sync_start", {
        progressRaw: payload.progressRaw,
        studyTimes: payload.studyTimes ?? {},
      });
    },
    stop(): Promise<DesktopLanSyncStatus> {
      return invoke<DesktopLanSyncStatus>("lan_sync_stop");
    },
  };

  await listen<LanSyncMergeRequest>("hiyori:lan-sync-merge", (event) => {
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
  });
}
