import pitchMap from "../data/pitch.json";

const PITCH_TABLE = pitchMap as Record<string, number>;
const SMALL_YOON = /^[ゃゅょぁぃぅぇぉャュョァィゥェォ]$/;
const CIRCLED = ["⓪", "①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨", "⑩", "⑪", "⑫", "⑬", "⑭"];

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
  const k1 = `${w}|${r}`;
  if (Object.prototype.hasOwnProperty.call(PITCH_TABLE, k1)) {
    return PITCH_TABLE[k1];
  }
  const k2 = `${r}|${r}`;
  if (Object.prototype.hasOwnProperty.call(PITCH_TABLE, k2)) {
    return PITCH_TABLE[k2];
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
