// Tauri v2 desktop bridge: offline SQLite dictionary, localhost voice server,
// native file export, macOS menu actions, and LAN phone progress sync.
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { plan } from "../../scripts/search.cjs";
import { runAsync } from "../../scripts/lookup.cjs";
import {
  readerSettings,
  rememberReading,
  rubyCycle,
  rubyModes,
  toast,
  uiState,
} from "../stores/useAppStore.ts";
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
let externalClickHandler: ((event: MouseEvent) => void) | null = null;
let desktopShortcutHandler: ((event: KeyboardEvent) => void) | null = null;

function isAppleDesktop(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Mac|iPhone|iPad|iPod/i.test(
    navigator.platform || navigator.userAgent || "",
  );
}

function isVisibleControl(el: HTMLElement | null): el is HTMLElement {
  if (!el || el.hidden) return false;
  if (el.style.display === "none") return false;
  return el.offsetParent !== null || getComputedStyle(el).display !== "none";
}

function closeOpenDialogs(exceptId?: string): void {
  if (typeof document === "undefined") return;
  for (const dialog of document.querySelectorAll<HTMLDialogElement>(
    "dialog[open]",
  )) {
    if (exceptId && dialog.id === exceptId) continue;
    try {
      dialog.close();
    } catch {
      // Ignore already-closed dialog errors
    }
  }
}

function navigateToHashRoute(hashRoute: string): void {
  const normalized = hashRoute.startsWith("#") ? hashRoute : `#${hashRoute}`;
  closeOpenDialogs();
  uiState.studyDialog = null;
  uiState.stageDialogOpen = false;
  uiState.themeDialogOpen = false;
  uiState.backupDialogOpen = false;
  uiState.indexDialog = null;
  if (window.location.hash !== normalized) {
    window.location.hash = normalized;
  }
}

function handleDesktopMenuAction(action: string): void {
  if (action === "lookup") {
    closeOpenDialogs("lex-dialog");
    const link = document.querySelector<HTMLElement>(".dict-link");
    if (isVisibleControl(link)) {
      link.click();
    } else {
      navigateToHashRoute("#dictionary");
    }
    return;
  }
  if (action === "dojo") {
    navigateToHashRoute("#dojo");
    return;
  }
  if (action === "kana-lab") {
    navigateToHashRoute("#kana-lab");
    return;
  }
  if (action === "backup") {
    closeOpenDialogs("backup-dialog");
    const btn = document.getElementById("backup-button");
    if (isVisibleControl(btn)) {
      btn.click();
    } else {
      uiState.backupDialogOpen = true;
    }
    return;
  }
  if (action === "keys") {
    closeOpenDialogs("study-dialog");
    uiState.studyDialog = { tool: "keys" };
    return;
  }
  if (action === "toggle-ruby") {
    const candidates = document.querySelectorAll<HTMLElement>('[data-do="ruby"]');
    for (const btn of candidates) {
      if (isVisibleControl(btn)) {
        btn.click();
        return;
      }
    }
    const nextIdx = rubyCycle.indexOf(readerSettings.mode) + 1;
    const nextMode = rubyCycle[nextIdx % rubyCycle.length] ?? 0;
    readerSettings.mode = nextMode;
    rememberReading();
    uiState.showRuby = nextMode !== 3;
    uiState.renderTick++;
    const label =
      rubyModes[nextMode] || (uiState.showRuby ? "显示假名" : "隐藏假名");
    toast(`假名注音：${label}`);
  }
}

function detachDesktopShortcutHandler(): void {
  if (desktopShortcutHandler && typeof document !== "undefined") {
    document.removeEventListener("keydown", desktopShortcutHandler);
    desktopShortcutHandler = null;
  }
}

function attachDesktopShortcutHandler(): void {
  detachDesktopShortcutHandler();
  if (typeof document === "undefined" || isAppleDesktop()) return;
  desktopShortcutHandler = (event: KeyboardEvent) => {
    if (
      !event.ctrlKey ||
      !event.shiftKey ||
      event.altKey ||
      event.metaKey ||
      event.isComposing ||
      event.repeat
    ) {
      return;
    }
    const target = event.target as Element | null;
    if (target?.closest?.("input,textarea,select,[contenteditable]")) return;
    if (event.code === "KeyB") {
      event.preventDefault();
      handleDesktopMenuAction("backup");
    } else if (event.code === "KeyR") {
      event.preventDefault();
      handleDesktopMenuAction("toggle-ruby");
    }
  };
  document.addEventListener("keydown", desktopShortcutHandler);
}

function isSafeExternalHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return (
      (parsed.protocol === "https:" || parsed.protocol === "http:") &&
      Boolean(parsed.hostname) &&
      parsed.hostname !== "0.0.0.0" &&
      !parsed.username &&
      !parsed.password
    );
  } catch {
    return false;
  }
}

function detachExternalClickHandler(): void {
  if (externalClickHandler && typeof document !== "undefined") {
    document.removeEventListener("click", externalClickHandler, true);
    externalClickHandler = null;
  }
}

function attachExternalClickHandler(): void {
  detachExternalClickHandler();
  if (typeof document === "undefined") return;
  externalClickHandler = (event: MouseEvent) => {
    if (event.defaultPrevented) return;
    const target = event.target as Element | null;
    const link = target?.closest?.("a[href]") as HTMLAnchorElement | null;
    if (!link) return;
    const rawHref = (link.getAttribute("href") || "").trim();
    if (!rawHref || rawHref.startsWith("#")) return;
    if (/^(?:javascript|data|file|vbscript):/i.test(rawHref)) {
      event.preventDefault();
      return;
    }
    const isHttpLink = /^https?:\/\//i.test(rawHref);
    if (!isHttpLink && link.target !== "_blank") return;
    if (isSafeExternalHttpUrl(link.href)) {
      event.preventDefault();
      event.stopPropagation();
      void invoke<void>("open_external_url", { url: link.href }).catch((err) => {
        console.error("[hiyori-tauri] open external url failed:", err);
      });
    } else if (link.target === "_blank") {
      event.preventDefault();
    }
  };
  document.addEventListener("click", externalClickHandler, true);
}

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

  window.desktopExternal = {
    openUrl(url: string): Promise<void> {
      if (!isSafeExternalHttpUrl(url)) {
        return Promise.reject(new Error("仅允许打开 http:// 或 https:// 外部链接"));
      }
      return invoke<void>("open_external_url", { url });
    },
  };

  attachExternalClickHandler();
  attachDesktopShortcutHandler();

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

  window.desktopWebDav = {
    request(req: {
      method: string;
      url: string;
      authHeader: string;
      depth?: string;
      contentType?: string;
      body?: string;
    }): Promise<{ status: number; text: string }> {
      return invoke<{ status: number; text: string }>("webdav_request", { req });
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
    handleDesktopMenuAction(event.payload);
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
    detachExternalClickHandler();
    detachDesktopShortcutHandler();
    initPromise = null;
    console.error("[hiyori-tauri] desktop bridge initialization failed:", err);
  });

  return initPromise;
}
