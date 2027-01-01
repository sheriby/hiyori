/// <reference types="vite/client" />

declare module "*.vue" {
  import type { DefineComponent } from "vue";
  const component: DefineComponent<Record<string, unknown>, Record<string, unknown>, unknown>;
  export default component;
}

declare module "*.cjs" {
  export function plan(url: URL): Generator<any, any, any>;
  export function runAsync(
    steps: Generator<any, any, any>,
    read: (requests: unknown[]) => Promise<any[]>,
  ): Promise<any>;
  const mod: any;
  export default mod;
}

interface VoiceStyleItem {
  id: number;
  name: string;
  tone: string;
}

interface VoicePreferences {
  reader: number;
  a: number;
  b: number;
  speed: number;
  volume: number;
}

interface ProgressDb {
  done: number[];
  stars: string[];
  points: number[];
  topics: string[];
  review: Record<string, any>;
  grammarReview: Record<string, any>;
  skills: Record<string, Record<string, any>>;
  groups: Record<string, any>;
  history: Record<string, any>;
  sessions: Record<string, any>;
  mistakes: Record<string, any>;
  daily: Record<string, any>;
  days: Record<string, boolean>;
  weak: Record<string, any>;
  lexicon?: Record<string, any>;
  [key: string]: any;
}

interface ProgressHandle {
  state: ProgressDb;
  readOnly: boolean;
  conflict: boolean;
  save(): boolean;
  flush(): Promise<void>;
  backup(): boolean;
  restore(slot: string): boolean;
  backupTime(slot: string): number | null;
  exportRaw(): string | null;
  importMerged(raw: string): string | null;
  mergeLive?(raw: string): string | null;
}

interface Window {
  mobileUI?: {
    setupRomajiPad(input: HTMLInputElement | HTMLTextAreaElement): void;
    mount(): void;
  };
  mobileAudio?: {
    source(url: string): string | null | Promise<string | null>;
    stop(): void;
    refresh?(): Promise<void>;
    openLanDialog?(): void;
  };
  mobileSync?: {
    sync(host: string, pin: string, body: string): Promise<string>;
    exportFile?(filename: string, content: string): Promise<{ saved: boolean; filename?: string }>;
    webdav?(req: {
      method: string;
      url: string;
      authHeader: string;
      useStoredCredentials?: boolean;
      username?: string;
      depth?: string;
      contentType?: string;
      body?: string;
    }): Promise<{ status: number; text: string }>;
    saveWebDavCredentials?(username: string, password: string): Promise<{ saved: boolean }>;
    loadWebDavCredentials?(): Promise<{ hasCredentials: boolean; username: string }>;
    clearWebDavCredentials?(): Promise<{ cleared: boolean }>;
  };
  desktopAudio?: {
    source(url: string): string;
  };
  desktopWebDav?: {
    request(req: {
      method: string;
      url: string;
      authHeader: string;
      depth?: string;
      contentType?: string;
      body?: string;
    }): Promise<{ status: number; text: string }>;
  };
  desktopSync?: {
    status(since?: number): Promise<any>;
    start(payload: { progressRaw: string; studyTimes?: Record<string, any> }): Promise<any>;
    stop(): Promise<any>;
  };
  studyStorage?: Storage | { getItem(key: string): string | null; setItem?(k: string, v: string): void; removeItem?(k: string): void };
  offlineLookup?: (params: string | URLSearchParams) => Promise<any>;
  [key: string]: any;
}

declare const HiyoriCore: any;
declare const HIYORI_META: any;
declare const VOICE_STYLES: VoiceStyleItem[];
declare const MAIN_SCENES: any;
declare const COURSE_PACKS: Record<number, any>;
declare const N5_AUDIO: any;
declare const N5_WORDS: any[];
declare const N5_GRAMMAR: any[];
declare const N5_LESSONS: any[];
declare const N5_CLOZE: any[];
declare const N5_CUES: any[];
declare const N5_LISTEN: any[];
declare const N5_UNITS: string[];
declare const N5_CONTEXTUAL: number[];
declare const N5_REVIEWS: any[];
declare const N5_SPOKEN: any;
declare const N5_GLOSS: any;
declare const N5_THEMES: any[];
declare const TOKEN_INDEX: any;
declare const STORIES: any[];
declare const FIRST_GLOSS: any[];
declare const STORY_GLOSS: any[];
declare const PASSAGES: any[];
declare const PASSAGE_FOCUS: any[];
declare const PASSAGE_LENGTHS: number[];
declare const PLAN: any[];
declare const FOCUS: any[];
declare const PAIRS: any[];
declare const RECALL: any[];
declare const ADDITIONS: any[];
declare const levelData: any[];
declare const ANDROID_ART: any;
declare const __HIYORI_VERSION__: string | undefined;
declare const KANA_GROUPS: any[];
declare const KANA_EXAMPLES: any;
declare const KANA_HINTS: any;
declare const DAILY: any;
declare const PITCH_INDEX: any;
declare const FIRST_CHECK: any[];
declare const FIRST_PATTERNS: any[];
declare const draftAudio: any;
