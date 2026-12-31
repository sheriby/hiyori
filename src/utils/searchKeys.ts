// Shared search key expansion helper for Catalog, VocabBook, Saved, and WordGuide views.
// Supports spaced Romaji ("te iru" -> "ている" / "テイル"), macrons, and Simplified Chinese -> Japanese Kanji.
import { convertRomaji } from "../domain/romaji.ts";
import { expandSimplifiedToJapanese } from "../domain/cnToJpKanji.ts";

const ROMAJI_WITH_SPACES_RE = /^[a-zāūēīō'’-]+(?:\s+[a-zāūēīō'’-]+)*$/i;

function normalizeRomajiQuery(q: string): string {
  return q
    .replaceAll("’", "'")
    .replaceAll("ō", "ou")
    .replaceAll("ū", "uu")
    .replaceAll("ā", "aa")
    .replaceAll("ī", "ii")
    .replaceAll("ē", "ee");
}

function convertSpacedRomaji(q: string, katakana: boolean): string {
  const parts = q.split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return convertRomaji(q, katakana, false);
  return parts.map((part) => convertRomaji(part, katakana, false)).join("");
}

export function buildSearchKeys(raw: unknown): string[] {
  const q = String(raw || "").trim().toLowerCase();
  if (!q) return [];
  const keys: string[] = [q];
  const push = (k: string) => {
    if (k && !keys.includes(k)) keys.push(k);
  };

  if (q.length >= 2 && ROMAJI_WITH_SPACES_RE.test(q)) {
    const norm = normalizeRomajiQuery(q);
    const collapsed = norm.replace(/\s+/g, "");
    const hiraSpaced = convertSpacedRomaji(norm, false);
    const kataSpaced = convertSpacedRomaji(norm, true);
    const hiraCollapsed = convertRomaji(collapsed, false, false);
    const kataCollapsed = convertRomaji(collapsed, true, false);
    push(hiraSpaced);
    push(kataSpaced);
    push(hiraCollapsed);
    push(kataCollapsed);
  }

  for (const jpVariant of expandSimplifiedToJapanese(q)) {
    push(jpVariant.toLowerCase());
  }

  return keys;
}

export function rubyToKana(str: unknown): string {
  return String(str || "").replace(/\{[^|}]+\|([^}]+)\}/g, "$1");
}
