import { ref } from "vue";
import type { PlatformAdapter, StudyStorageLike } from "./types.ts";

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
      return target.mobileAudio
        ? target.mobileAudio.source(url.split("?")[0])
        : base.source(url);
    },
    stopAudio(): void {
      if (target.mobileAudio) target.mobileAudio.stop();
      else base.stop();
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
    refresh(): void {
      base = createCorePlatform(target);
      mobileRef.value = Boolean(target.mobileUI) || base.mobile;
    },
  };
}

export const platformAdapter: PlatformAdapter = createPlatformAdapter();
