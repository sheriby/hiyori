import { ref } from "vue";
import type {
  DesktopLanSyncStatus,
  PlatformAdapter,
  StudyStorageLike,
} from "./types.ts";

interface CorePlatform {
  mobile: boolean;
  source(url: string): string | null | Promise<string | null>;
  stop(): void;
  mount(): void;
  setupRomajiPad(input: HTMLInputElement | HTMLTextAreaElement): void;
}

const noopStorage: StudyStorageLike = {
  getItem() {
    return null;
  },
};

function createCorePlatform(target: Partial<Window>): CorePlatform {
  if (
    typeof HiyoriCore !== "undefined" &&
    typeof HiyoriCore.createPlatform === "function"
  ) {
    return HiyoriCore.createPlatform(target);
  }
  const { mobileAudio, mobileUI } = target;
  return {
    mobile: Boolean(mobileUI),
    source: (url: string) =>
      mobileAudio ? mobileAudio.source(url.split("?")[0]) : url,
    stop: () => {
      mobileAudio?.stop();
    },
    mount: () => {
      mobileUI?.mount();
    },
    setupRomajiPad: (input: HTMLInputElement | HTMLTextAreaElement) => {
      mobileUI?.setupRomajiPad(input);
    },
  };
}

export function createPlatformAdapter(host?: Window): PlatformAdapter {
  const target: Partial<Window> =
    host ?? (typeof window !== "undefined" ? window : ({} as Partial<Window>));

  let base: CorePlatform = createCorePlatform(target);
  const mobileRef = ref<boolean>(Boolean(target.mobileUI) || base.mobile);

  return {
    get mobile(): boolean {
      return mobileRef.value || Boolean(target.mobileUI) || base.mobile;
    },
    mobileRef,
    get hasMobileAudio(): boolean {
      return Boolean(target.mobileAudio);
    },
    get isOfflineLookup(): boolean {
      return typeof target.offlineLookup === "function";
    },
    source(url: string): string | null | Promise<string | null> {
      if (target.mobileAudio) {
        return target.mobileAudio.source(url.split("?")[0]);
      }
      if (target.desktopAudio) {
        return target.desktopAudio.source(url);
      }
      return base.source(url);
    },
    stopAudio(): void {
      if (target.mobileAudio) target.mobileAudio.stop();
      else base.stop();
    },
    async refreshAudioIndex(): Promise<void> {
      if (typeof target.mobileAudio?.refresh === "function") {
        await target.mobileAudio.refresh();
      }
    },
    openLanDownloadDialog(): void {
      if (typeof target.mobileAudio?.openLanDialog === "function") {
        target.mobileAudio.openLanDialog();
      }
    },
    mount(): void {
      if (target.mobileUI) target.mobileUI.mount();
      else base.mount();
    },
    setupRomajiPad(input: HTMLInputElement | HTMLTextAreaElement): void {
      if (target.mobileUI) target.mobileUI.setupRomajiPad(input);
      else base.setupRomajiPad(input);
    },
    getStudyStorage(): StudyStorageLike {
      return target.studyStorage ?? target.localStorage ?? noopStorage;
    },
    lookup(query: string | URLSearchParams): Promise<any> {
      if (typeof target.offlineLookup === "function") {
        return target.offlineLookup(query);
      }
      return fetch("/api/lexicon?" + query).then((r) => {
        if (!r.ok) throw Error("词库读取失败");
        return r.json();
      });
    },
    async lanSyncStatus(since: number): Promise<DesktopLanSyncStatus | null> {
      if (target.desktopSync) {
        return target.desktopSync.status(since);
      }
      const res = await fetch(`/api/sync/lan?since=${since}`);
      if (!res.ok) return null;
      return res.json();
    },
    async lanSyncStart(payload: {
      progressRaw: string;
      studyTimes?: Record<string, any>;
    }): Promise<DesktopLanSyncStatus> {
      if (target.desktopSync) {
        try {
          return await target.desktopSync.start(payload);
        } catch (err) {
          throw Error(
            typeof err === "string"
              ? err
              : err instanceof Error
                ? err.message
                : "无法开启局域网同步",
          );
        }
      }
      const res = await fetch("/api/sync/lan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "start",
          progressRaw: payload.progressRaw,
          studyTimes: payload.studyTimes,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw Error(data.error || "无法开启局域网同步");
      }
      return data;
    },
    async lanSyncStop(): Promise<DesktopLanSyncStatus> {
      if (target.desktopSync) {
        return target.desktopSync.stop();
      }
      const res = await fetch("/api/sync/lan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "stop" }),
      });
      return res.json().catch(() => ({ active: false }));
    },
    refresh(): void {
      base = createCorePlatform(target);
      mobileRef.value = Boolean(target.mobileUI) || base.mobile;
    },
  };
}

export const platformAdapter: PlatformAdapter = createPlatformAdapter();
