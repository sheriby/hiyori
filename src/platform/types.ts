import type { Ref } from "vue";

export interface MobileUIBridge {
  mount(): void;
  setupRomajiPad(input: HTMLInputElement | HTMLTextAreaElement): void;
}

export interface MobileAudioBridge {
  source(url: string): string | null | Promise<string | null>;
  stop(): void;
}

export interface StudyStorageLike {
  getItem(key: string): string | null;
  setItem?(key: string, value: string): void;
  removeItem?(key: string): void;
  flush?(): Promise<void>;
}

export interface OfflineLookupFn {
  (query: string | URLSearchParams): Promise<any>;
}

export interface PlatformAdapter {
  readonly mobile: boolean;
  readonly mobileRef: Ref<boolean>;
  readonly hasMobileAudio: boolean;
  readonly isOfflineLookup: boolean;
  source(url: string): string | null | Promise<string | null>;
  stopAudio(): void;
  mount(): void;
  setupRomajiPad(input: HTMLInputElement | HTMLTextAreaElement): void;
  getStudyStorage(): StudyStorageLike;
  lookup(query: string | URLSearchParams): Promise<any>;
  refresh(): void;
}
