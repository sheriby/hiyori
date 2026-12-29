// Offline keyboard for word drills. Only Latin runs are converted; native IME
// composition and already committed Japanese text are left alone.
const map: Record<string, string> = Object.create(null);

for (const [lead, row] of Object.entries({
  "": "あいうえお",
  k: "かきくけこ",
  s: "さしすせそ",
  t: "たちつてと",
  n: "なにぬねの",
  h: "はひふへほ",
  m: "まみむめも",
  r: "らりるれろ",
  g: "がぎぐげご",
  z: "ざじずぜぞ",
  d: "だぢづでど",
  b: "ばびぶべぼ",
  p: "ぱぴぷぺぽ",
  x: "ぁぃぅぇぉ",
  l: "ぁぃぅぇぉ",
})) {
  [...row].forEach((v, i) => (map[lead + "aiueo"[i]] = v));
}

for (const [lead, base] of Object.entries({
  ky: "き",
  gy: "ぎ",
  sh: "し",
  sy: "し",
  j: "じ",
  jy: "じ",
  zy: "じ",
  ch: "ち",
  ty: "ち",
  cy: "ち",
  dy: "ぢ",
  ny: "に",
  hy: "ひ",
  by: "び",
  py: "ぴ",
  my: "み",
  ry: "り",
  fy: "ふ",
  vy: "ゔ",
  xy: "",
  ly: "",
})) {
  [..."ゃぃゅぇょ"].forEach(
    (small, i) => (map[lead + "aiueo"[i]] = base + small),
  );
}

Object.assign(map, {
  shi: "し",
  chi: "ち",
  tsu: "つ",
  fu: "ふ",
  ji: "じ",
  ya: "や",
  yu: "ゆ",
  yo: "よ",
  ye: "いぇ",
  wa: "わ",
  wi: "うぃ",
  we: "うぇ",
  wo: "を",
  fa: "ふぁ",
  fi: "ふぃ",
  fe: "ふぇ",
  fo: "ふぉ",
  va: "ゔぁ",
  vi: "ゔぃ",
  vu: "ゔ",
  ve: "ゔぇ",
  vo: "ゔぉ",
  tsa: "つぁ",
  tsi: "つぃ",
  tse: "つぇ",
  tso: "つぉ",
  tha: "てゃ",
  thi: "てぃ",
  thu: "てゅ",
  the: "てぇ",
  tho: "てょ",
  dha: "でゃ",
  dhi: "でぃ",
  dhu: "でゅ",
  dhe: "でぇ",
  dho: "でょ",
  "t'i": "てぃ",
  "d'i": "でぃ",
  "t'yu": "てゅ",
  "d'yu": "でゅ",
  "t'u": "とぅ",
  "d'u": "どぅ",
  twi: "とぃ",
  twu: "とぅ",
  dwi: "どぃ",
  dwu: "どぅ",
  swi: "すぃ",
  zwi: "ずぃ",
  wha: "うぁ",
  whi: "うぃ",
  whu: "う",
  whe: "うぇ",
  who: "うぉ",
  kwa: "くぁ",
  kwi: "くぃ",
  kwu: "くぅ",
  kwe: "くぇ",
  kwo: "くぉ",
  gwa: "ぐぁ",
  gwi: "ぐぃ",
  gwu: "ぐぅ",
  gwe: "ぐぇ",
  gwo: "ぐぉ",
  qa: "くぁ",
  qi: "くぃ",
  qu: "くぅ",
  qe: "くぇ",
  qo: "くぉ",
  qwa: "くぁ",
  qwi: "くぃ",
  qwu: "くぅ",
  qwe: "くぇ",
  qwo: "くぉ",
  ca: "か",
  ci: "し",
  cu: "く",
  ce: "せ",
  co: "こ",
  xwa: "ゎ",
  lwa: "ゎ",
  xka: "ヵ",
  lka: "ヵ",
  xke: "ヶ",
  lke: "ヶ",
  xtsu: "っ",
  ltsu: "っ",
  xtu: "っ",
  ltu: "っ",
  xn: "ん",
  "n'": "ん",
  "-": "ー",
  ",": "、",
  ".": "。",
  "?": "？",
  "!": "！",
});

function syllables(run: string, live = false): string {
  let result = "";
  for (let i = 0; i < run.length; ) {
    const c = run[i];
    const next = run[i + 1] || "";
    const afterNext = run[i + 2] || "";
    if (
      c === "n" &&
      (!/[aiueoy']/.test(next) ||
        (next === "y" && Boolean(afterNext) && !/[aiueo]/.test(afterNext)))
    ) {
      if (live && !next) {
        result += c;
        i++;
      } else {
        result += "ん";
        i += next === "n" ? 2 : 1;
      }
    } else if (
      (c === next && /[bcdfghjkmprstvz]/.test(c)) ||
      run.startsWith("tch", i)
    ) {
      result += "っ";
      i++;
    } else {
      let key = run.slice(i, i + 4);
      while (key && !map[key]) key = key.slice(0, -1);
      result += map[key] || c;
      i += key.length || 1;
    }
  }
  return result;
}

export function convertRomaji(
  text: string,
  katakana = false,
  live = false,
): string {
  return text.replace(
    /[a-zＡ-Ｚａ-ｚ'’‘＇－,．.，?!？！-]+/gi,
    (run, offset: number) => {
      const holdTrailingN = live && offset + run.length === text.length;
      const kana = syllables(
        run
          .normalize("NFKC")
          .toLowerCase()
          .replaceAll("’", "'")
          .replaceAll("‘", "'"),
        holdTrailingN,
      );
      return katakana
        ? kana.replace(/[ぁ-ゖ]/g, (c) =>
            String.fromCharCode(c.charCodeAt(0) + 96),
          )
        : kana;
    },
  );
}

export const Romaji = { convert: convertRomaji };
