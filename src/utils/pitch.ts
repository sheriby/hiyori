import pitchMap from "../data/pitch.json";

const PITCH_TABLE = pitchMap as Record<string, number>;
const SMALL_YOON = /^[ゃゅょぁぃぅぇぉゎャュョァィゥェォヮ]$/;
const CIRCLED = ["⓪", "①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨", "⑩", "⑪", "⑫", "⑬", "⑭"];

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
    if (Object.prototype.hasOwnProperty.call(PITCH_TABLE, key)) {
      return PITCH_TABLE[key];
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
