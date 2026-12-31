// Custom tag & group store for bookmarked items in SavedView (persisted in hiyori-saved-tags
// and automatically synced across devices via companionSync.ts / core/progress.ts).
import { ref } from "vue";
import { SAVED_TAGS_KEY, stampPrefsUpdated } from "./companionSync.ts";

export const PRESET_SAVED_TAGS = ["考前冲刺", "易错", "口语高频", "阅读"] as const;
const MAX_TAGS_PER_ITEM = 8;
const MAX_TAG_LENGTH = 24;

export const savedTagsVersion = ref(0);

function readAllTags(): Record<string, string[]> {
  if (typeof localStorage === "undefined") return {};
  try {
    const raw = localStorage.getItem(SAVED_TAGS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
      if (!Array.isArray(v)) continue;
      const clean = v
        .filter((item): item is string => typeof item === "string")
        .map((s) => s.trim().slice(0, MAX_TAG_LENGTH))
        .filter(Boolean);
      if (clean.length) out[k] = [...new Set(clean)].slice(0, MAX_TAGS_PER_ITEM);
    }
    return out;
  } catch {
    return {};
  }
}

function writeAllTags(map: Record<string, string[]>): void {
  if (typeof localStorage === "undefined") return;
  try {
    if (!Object.keys(map).length) localStorage.removeItem(SAVED_TAGS_KEY);
    else localStorage.setItem(SAVED_TAGS_KEY, JSON.stringify(map));
  } catch {}
  stampPrefsUpdated();
  savedTagsVersion.value++;
}

export function normalizeTag(raw: unknown): string {
  return String(raw || "")
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .trim()
    .slice(0, MAX_TAG_LENGTH);
}

export function getItemTags(key: string): string[] {
  void savedTagsVersion.value;
  if (!key) return [];
  const all = readAllTags();
  return all[key] ? [...all[key]] : [];
}

export function addItemTag(key: string, rawTag: string): boolean {
  const tag = normalizeTag(rawTag);
  if (!key || !tag) return false;
  const all = readAllTags();
  const cur = all[key] ? [...all[key]] : [];
  if (cur.includes(tag) || cur.length >= MAX_TAGS_PER_ITEM) return false;
  cur.push(tag);
  all[key] = cur;
  writeAllTags(all);
  return true;
}

export function removeItemTag(key: string, tag: string): boolean {
  if (!key || !tag) return false;
  const all = readAllTags();
  const cur = all[key];
  if (!cur || !cur.includes(tag)) return false;
  const next = cur.filter((t) => t !== tag);
  if (next.length) all[key] = next;
  else delete all[key];
  writeAllTags(all);
  return true;
}

export function allUsedTags(liveKeys?: ReadonlySet<string>): Array<{ tag: string; count: number }> {
  void savedTagsVersion.value;
  const all = readAllTags();
  const counts = new Map<string, number>();
  for (const [k, tags] of Object.entries(all)) {
    if (liveKeys && !liveKeys.has(k)) continue;
    for (const t of tags) {
      counts.set(t, (counts.get(t) || 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([tag, count]) => ({ tag, count }));
}
