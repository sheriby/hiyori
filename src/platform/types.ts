import type { Ref } from "vue";

export interface MobileUIBridge {
  mount(): void;
  setupRomajiPad(input: HTMLInputElement | HTMLTextAreaElement): void;
}

export interface MobileAudioBridge {
  source(url: string): string | null | Promise<string | null>;
  stop(): void;
  refresh?(): Promise<void>;
  openLanDialog?(): void;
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

export interface DesktopAudioBridge {
  source(url: string): string;
}

export interface DesktopLanSyncSnapshot {
  progressRaw: string;
  studyTimes?: Record<string, any>;
}

export interface DesktopLanSyncStatus {
  active: boolean;
  hosts?: string[];
  port?: number;
  pin?: string;
  revision?: number;
  syncedAt?: number;
  syncedCount?: number;
  snapshot?: DesktopLanSyncSnapshot;
}

export interface LanSyncMergeRequest {
  reqId: number;
  currentProgressRaw: string;
  currentStudyTimes?: Record<string, any>;
  incomingProgressRaw: string;
  incomingStudyTimes?: Record<string, any>;
}

export interface DesktopSyncBridge {
  status(since?: number): Promise<DesktopLanSyncStatus>;
  start(payload: {
    progressRaw: string;
    studyTimes?: Record<string, any>;
  }): Promise<DesktopLanSyncStatus>;
  stop(): Promise<DesktopLanSyncStatus>;
}

export interface PlatformAdapter {
  readonly mobile: boolean;
  readonly mobileRef: Ref<boolean>;
  readonly hasMobileAudio: boolean;
  readonly isOfflineLookup: boolean;
  source(url: string): string | null | Promise<string | null>;
  stopAudio(): void;
  refreshAudioIndex(): Promise<void>;
  openLanDownloadDialog(): void;
  mount(): void;
  setupRomajiPad(input: HTMLInputElement | HTMLTextAreaElement): void;
  getStudyStorage(): StudyStorageLike;
  lookup(query: string | URLSearchParams): Promise<any>;
  lanSyncStatus(since: number): Promise<DesktopLanSyncStatus | null>;
  lanSyncStart(payload: {
    progressRaw: string;
    studyTimes?: Record<string, any>;
  }): Promise<DesktopLanSyncStatus>;
  lanSyncStop(): Promise<DesktopLanSyncStatus>;
  refresh(): void;
}
