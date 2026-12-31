import { ref } from "vue";

export type PitchTable = Record<string, number>;

const SMALL_YOON = /^[ゃゅょぁぃぅぇぉゎャュョァィゥェォヮ]$/;
const CIRCLED = ["⓪", "①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨", "⑩", "⑪", "⑫", "⑬", "⑭"];

let pitchTable: PitchTable | null = null;
let loadingPromise: Promise<void> | null = null;
const listeners = new Set<() => void>();

export const pitchVersion = ref(0);

function notifyLoaded(): void {
  pitchVersion.value += 1;
  for (const cb of listeners) {
    try {
      cb();
    } catch {
      // Ignore individual subscriber errors
    }
  }
  listeners.clear();
}

function loadPitchSyncInNode(): PitchTable | null {
  const proc = (globalThis as any)?.process;
  if (!proc?.versions?.node) return null;
  try {
    const getBuiltin = proc.getBuiltinModule;
    if (typeof getBuiltin === "function") {
      const fs = getBuiltin("node:fs");
      const path = getBuiltin("node:path");
      const urlMod = getBuiltin("node:url");
      const metaUrl = typeof import.meta?.url === "string" ? import.meta.url : "";
      if (fs && path) {
        const candidates: string[] = [];
        // 1. Primary: resolve ../data/pitch.json relative to this module's import.meta.url.
        if (metaUrl.startsWith("file:") && typeof urlMod?.fileURLToPath === "function") {
          candidates.push(path.resolve(path.dirname(urlMod.fileURLToPath(metaUrl)), "../data/pitch.json"));
        }
        // 2. CJS-bundled vm fallback (e.g. tests/pitch.cjs invoked from /tmp where esbuild empties import.meta):
        //    walk upward from the executing script path to locate the repository root.
        const entryArg = typeof proc.argv?.[1] === "string" ? proc.argv[1] : "";
        if (entryArg) {
          let dir = path.dirname(path.resolve(entryArg));
          for (let depth = 0; depth < 6; depth++) {
            candidates.push(path.resolve(dir, "src/data/pitch.json"));
            const parent = path.dirname(dir);
            if (parent === dir) break;
            dir = parent;
          }
        }
        // 3. Final fallback: current working directory.
        if (typeof proc.cwd === "function") {
          candidates.push(path.resolve(proc.cwd(), "src/data/pitch.json"));
        }
        for (const file of candidates) {
          if (fs.existsSync(file)) {
            return JSON.parse(fs.readFileSync(file, "utf8")) as PitchTable;
          }
        }
      }
      const mod = getBuiltin("node:module");
      if (mod?.createRequire) {
        const base = metaUrl.startsWith("file:")
          ? metaUrl
          : typeof path?.resolve === "function" && typeof proc.cwd === "function"
            ? path.resolve(proc.cwd(), "src/utils/pitch.ts")
            : "";
        if (base) {
          const req = mod.createRequire(base);
          return req("../data/pitch.json") as PitchTable;
        }
      }
    }
  } catch {
    // Fall through to async loader
  }
  return null;
}

export function isPitchLoaded(): boolean {
  return pitchTable !== null;
}

export function getPitchTable(): PitchTable | null {
  void pitchVersion.value;
  if (pitchTable === null) {
    const syncTable = loadPitchSyncInNode();
    if (syncTable) pitchTable = syncTable;
  }
  return pitchTable;
}

export function onPitchLoaded(cb: () => void): () => void {
  if (pitchTable !== null) {
    cb();
    return () => {};
  }
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function ensurePitchLoaded(): Promise<void> {
  if (pitchTable !== null) return Promise.resolve();
  const syncTable = loadPitchSyncInNode();
  if (syncTable) {
    pitchTable = syncTable;
    notifyLoaded();
    return Promise.resolve();
  }
  if (!loadingPromise) {
    loadingPromise = import("../data/pitch.json")
      .then((mod) => {
        const data = (mod?.default ?? mod) as PitchTable;
        if (data && typeof data === "object") {
          pitchTable = data;
          notifyLoaded();
        }
      })
      .catch(() => {
        loadingPromise = null;
      });
  }
  return loadingPromise;
}

function toHiragana(s: string): string {
  return s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 96));
}

function toKatakana(s: string): string {
  return s.replace(/[ぁ-ん]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 96));
}

export function splitMora(kana: string): string[] {
  const clean = String(kana || "").replace(/[^ぁ-んァ-ヶー]/g, "");
  const morae: string[] = [];
  for (const ch of clean) {
    if (SMALL_YOON.test(ch) && morae.length > 0) {
      morae[morae.length - 1] += ch;
    } else {
      morae.push(ch);
    }
  }
  return morae;
}

export function lookupPitch(word: string, reading?: string): number | null {
  // Register reactive dependency so Vue templates/computeds re-evaluate once pitch-data chunk arrives.
  void pitchVersion.value;
  if (pitchTable === null) {
    const syncTable = loadPitchSyncInNode();
    if (syncTable) {
      pitchTable = syncTable;
    } else {
      void ensurePitchLoaded();
      return null;
    }
  }
  const w = String(word || "").trim();
  const r = String(reading || w).trim();
  if (!w && !r) return null;
  const candidates = [
    `${w}|${r}`,
    `${r}|${r}`,
  ];
  const hira = toHiragana(r);
  const kata = toKatakana(r);
  if (hira !== r) {
    candidates.push(`${w}|${hira}`, `${hira}|${hira}`);
  }
  if (kata !== r) {
    candidates.push(`${w}|${kata}`, `${kata}|${kata}`);
  }
  for (const key of candidates) {
    if (Object.prototype.hasOwnProperty.call(pitchTable, key)) {
      return pitchTable[key];
    }
  }
  return null;
}

export function pitchBadge(accent: number | null): string {
  if (accent == null || accent < 0) return "";
  return CIRCLED[accent] ?? `[${accent}]`;
}

export interface PitchMora {
  text: string;
  high: boolean;
  drop: boolean;
}

export function buildPitchMorae(reading: string, accent: number): PitchMora[] {
  const morae = splitMora(reading);
  const n = morae.length;
  if (!n || accent < 0 || accent > n) return [];
  return morae.map((text, idx) => {
    let high = false;
    let drop = false;
    if (accent === 0) {
      high = n === 1 ? false : idx >= 1;
    } else if (accent === 1) {
      high = idx === 0;
      drop = idx === 0;
    } else {
      high = idx >= 1 && idx < accent;
      drop = idx === accent - 1;
    }
    return { text, high, drop };
  });
}
