// One guided production pattern per lesson. The marked particle is the blank.
import { clean } from "./study.ts";
import { convertRomaji } from "./romaji.ts";

export type DrillFrameRow = readonly [string, number, string, string];

export type DrillMode =
  | "hear"
  | "recall"
  | "particle"
  | "order"
  | "verb"
  | "due";

export interface DrillFrame {
  i: number;
  mode: string;
  hint: string;
  why: string;
  parts: string[];
  stem: string;
  answer: string;
  also?: readonly string[];
}

export interface DrillQuestion {
  answer: string;
  also?: readonly string[];
}

// Aligned 1-to-1 with N5 v4 (Hoshikawa High School Library Committee + Cafe "ほしぞら"),
// respecting strict lesson prerequisite gating and unambiguous word order.
export const frames: DrillFrameRow[] = [
  ["わたし|は|学生|です", 1, "我是学生。请用话题助词。", "は提示话题，读作わ。"],
  ["これ|は|わたし|の|ノートです", 3, "这是我的笔记本。请填表示所属的助词。", "の连接所有者和物品。"],
  ["喫茶店|は|あそこ|です", 1, "咖啡店在那边。请用话题助词。", "は标明要说明位置的对象。"],
  ["朝|七時|に|起きます", 2, "早上七点起床。", "具体时刻后用に。"],
  ["わたしは|駅|へ|行きます", 2, "我去车站。请填方向助词。", "へ标明移动方向，读作え。"],
  ["喫茶店で|お菓子|を|食べます", 2, "在咖啡店吃点心。请用宾格助词。", "を标明动作的直接对象。"],
  ["花は|友達|に|あげました", 2, "花送给了朋友。请填对象助词。", "に标明给予的对象。"],
  ["この|ケーキ|は|おいしいです", 2, "这个蛋糕很好吃。请用话题助词。", "は提示要评价的对象。"],
  ["わたしは|猫|が|好きです", 2, "我喜欢猫。", "が标明喜欢的对象。"],
  ["木の下に|猫|が|います", 2, "树下有猫。请用主格助词。", "说明存在的事物用が。"],
  ["本が|三冊|だけ|あります", 2, "只有三本书。", "だけ表示限定范围“只、仅仅”。"],
  ["今日は|昨日|より|暖かいです", 2, "今天比昨天暖和。", "より标明比较的基准。"],
  ["新しい|カメラ|が|ほしいです", 2, "我想要新相机。请用主格助词。", "が标明想要的事物。"],
  ["お皿|を|取って|ください", 1, "请把盘子拿给我。请用宾格助词。", "を标明拿取的对象。"],
  ["ここ|で|写真を|撮ってもいいですか", 1, "可以在这里拍照吗？", "で标明动作发生的地点。"],
  ["お茶を|飲み|ながら|話します", 2, "一边喝茶一边聊天。", "动词ます形词干加ながら表示同时进行。"],
  ["図書館の|本|を|忘れないでください", 2, "请别忘了图书馆的书。请用宾格助词。", "を标明动词的对象，ないでください表示请勿做某事。"],
  ["テスト|の|前に|勉強します", 1, "考试前学习。", "名词接前に时中间加の。"],
  ["ケーキを|作った|こと|が|あります", 3, "我曾经做过蛋糕。请用主格助词。", "たことがある表示曾有过的经历。"],
  ["今|は|静か|だ", 1, "现在很安静。请用话题助词。", "は提示时间，だ是普通体判断。"],
  ["明日は|きっと|晴れる|と|思います", 3, "我觉得明天一定会放晴。", "と引出思考或引用的内容。"],
  ["今日は|紅茶|に|します", 2, "今天我选红茶。", "名词＋にします表示点单或选定。"],
  ["ボタンを|押す|と|つきます", 2, "一按按钮就会亮。", "动词辞书形加と表示必然结果。"],
  ["写真は|友達|に|撮ってもらいました", 2, "照片是请朋友帮我拍的。请填施惠对象助词。", "に标明帮自己做某事的人。"],
];

export const starters: DrillFrameRow[] = [
  ["高校|の|先生|です", 1, "是高中的老师。", "の表示所属。"],
  ["これ|は|何です|か", 3, "这是什么？请补疑问助词。", "句末用か表示疑问。"],
];

export const verbs: string[][] = [
  "晴れる 晴れます 晴れない 晴れて 晴れた",
  "会う 会います 会わない 会って 会った",
  "聞く 聞きます 聞かない 聞いて 聞いた",
  "話す 話します 話さない 話して 話した",
  "書く 書きます 書かない 書いて 書いた",
  "言う 言います 言わない 言って 言った",
  "弾く 弾きます 弾かない 弾いて 弾いた",
  "住む 住みます 住まない 住んで 住んだ",
  "待つ 待ちます 待たない 待って 待った",
  "作る 作ります 作らない 作って 作った",
  "食べる 食べます 食べない 食べて 食べた",
  "飲む 飲みます 飲まない 飲んで 飲んだ",
  "撮る 撮ります 撮らない 撮って 撮った",
  "行く 行きます 行かない 行って 行った",
  "休む 休みます 休まない 休んで 休んだ",
  "貸す 貸します 貸さない 貸して 貸した",
  "借りる 借ります 借りない 借りて 借りた",
  "読む 読みます 読まない 読んで 読んだ",
  "歌う 歌います 歌わない 歌って 歌った",
  "消す 消します 消さない 消して 消した",
  "死ぬ 死にます 死なない 死んで 死んだ",
  "来る 来ます 来ない 来て 来た",
  "乗る 乗ります 乗らない 乗って 乗った",
  "降りる 降ります 降りない 降りて 降りた",
  "買う 買います 買わない 買って 買った",
  "帰る 帰ります 帰らない 帰って 帰った",
  "見る 見ます 見ない 見て 見た",
  "泳ぐ 泳ぎます 泳がない 泳いで 泳いだ",
  "する します しない して した",
  "飛ぶ 飛びます 飛ばない 飛んで 飛んだ",
  "遊ぶ 遊びます 遊ばない 遊んで 遊んだ",
].map((line) => line.split(" "));

export const modes: Record<DrillMode, string> = {
  hear: "听音写词",
  recall: "中文回忆",
  particle: "助词填空",
  order: "句子排序",
  verb: "动词变形",
  due: "到期训练",
};

export function frame(
  i: number,
  mode: string,
  source: DrillFrameRow = frames[i],
): DrillFrame {
  const [s, k, hint, why] = source;
  const parts = s.split("|");
  return {
    i,
    mode,
    hint,
    why,
    parts,
    stem:
      mode === "order"
        ? "按原句排列"
        : parts.map((t, j) => (k === j ? "（　）" : t)).join(""),
    answer: mode === "order" ? parts.join("") : parts[k],
  };
}

export interface DictationDiffChunk {
  text: string;
  kind: "ok" | "wrong" | "miss" | "punct" | "sep";
}

export interface DictationWordSlot {
  kana: string;
  kanaLen: number;
  punctBefore: string;
  punctAfter: string;
}

export interface DictationDiffResult {
  ok: boolean;
  percent: number;
  chunks: DictationDiffChunk[];
}

export const reading = (s: string): string =>
  s.replace(/\{[^|]+\|([^}]+)\}/g, "$1");

const plainOf = (s: string): string =>
  s.replace(/\{([^|]+)\|[^}]+\}/g, "$1");

const ATTACH_PARTICLE_RE = /^(?:は|が|を|に|で|の|と|も|へ|か|よ|ね|な|や|ぞ|わ|さ|さん|くん|ちゃん|たち|から|まで|より|ごろ|ぐらい|くらい|ほど|だけ|しか|など|です|ます|でした|ました|ですか|ますか|ましたか|でしたか|ですよ|ますよ|ですね|ますね|じゃない|じゃありません|ではありません|ません|ませんでした|ない|なかった|て|って|ている|ています|ていた|ていました|てる|てた|たい|たかった|した|して|します|しました|しません|したか|しよう|ましょう|ください|くだ|さい)$/;
const PUNCT_ONLY_RE = /^[\s、。！？…・「」『』（）(),.!?~〜～：:]+$/;
const PUNCT_SPLIT_RE = /([、。！？…・「」『』（）(),.!?~〜～：:\s]+)/u;
const OPEN_PUNCT_RE = /[「『（(]/;
const KANJI_RE = /[\u4e00-\u9fff々]/;
const HIRA_ONLY_RE = /^[\u3040-\u309fー]+$/;
const NUM_TIME_RE = /^[０-９0-9一二三四五六七八九十百千万〇]+$/;
const TIME_UNIT_RE = /^(?:時|分|半|秒|日|月|年|歳|才|階|番|円|枚|冊|杯|本|人|匹|個|回|週間|か月|ヶ月|ヶ|時ごろ|時半|分ごろ)/;
const OPTIONAL_DICTATION_SYM_RE = /([｜|＆&①-⑳])/u;
const LATIN_TOKEN_RE = /([A-Za-zＡ-Ｚａ-ｚ]+(?:[-－][A-Za-zＡ-Ｚａ-ｚ]+)*)/gu;
const LATIN_READINGS: Record<string, readonly string[]> = {
  a: ["えー", "えい"],
  b: ["びー"],
  c: ["しー"],
  d: ["でぃー"],
  "wi-fi": ["わいふぁい", "わいふあい"],
  wifi: ["わいふぁい", "わいふあい"],
  atm: ["えーてぃーえむ"],
  led: ["えるいーでぃー"],
  mb: ["えむびー", "めがばいと"],
};

function normalizeDictationInput(s: string): string {
  return s
    .normalize("NFC")
    .replace(/[\uff66-\uff9f][\uff9e\uff9f]?/g, (m) => m.normalize("NFKC"));
}

function latinOptions(token: string): string[] {
  const opts = new Set<string>();
  const base = clean(token);
  if (base) opts.add(base);
  const noHyphen = clean(token.replace(/[-－]/g, ""));
  if (noHyphen) opts.add(noHyphen);
  const longHyphen = clean(token.replace(/[-－]/g, "ー"));
  if (longHyphen) opts.add(longHyphen);
  const romaji = clean(convertRomaji(token, false));
  if (romaji) opts.add(romaji);
  for (const extra of LATIN_READINGS[base] || []) {
    const k = clean(extra);
    if (k) opts.add(k);
  }
  return [...opts];
}

function pushPlainDictationSegments(text: string, segs: string[][]): void {
  for (const symPart of text.split(OPTIONAL_DICTATION_SYM_RE)) {
    if (!symPart) continue;
    if (OPTIONAL_DICTATION_SYM_RE.test(symPart)) {
      const symClean = clean(symPart);
      const opts = [""];
      if (symClean) opts.push(symClean);
      if (symPart === "＆" || symPart === "&") opts.push("あんど");
      segs.push(opts);
      continue;
    }
    for (const part of symPart.split(LATIN_TOKEN_RE)) {
      if (!part) continue;
      if (/^[A-Za-zＡ-Ｚａ-ｚ]+(?:[-－][A-Za-zＡ-Ｚａ-ｚ]+)*$/.test(part)) {
        const opts = latinOptions(part);
        if (opts.length) segs.push(opts);
      } else {
        const c = clean(part);
        if (c) segs.push([c]);
      }
    }
  }
}

let jaWordSegmenter: Intl.Segmenter | null | undefined;
function getJaSegmenter(): Intl.Segmenter | null {
  if (jaWordSegmenter !== undefined) return jaWordSegmenter;
  try {
    jaWordSegmenter =
      typeof Intl !== "undefined" && typeof Intl.Segmenter === "function"
        ? new Intl.Segmenter("ja", { granularity: "word" })
        : null;
  } catch {
    jaWordSegmenter = null;
  }
  return jaWordSegmenter;
}

interface RubyUnit {
  text: string;
  kana: string;
}

function rubyUnits(src: string): RubyUnit[] {
  return [...src.matchAll(/\{([^|{}]+)\|([^{}]+)\}|./gu)].map((m) => ({
    text: m[1] ?? m[0],
    kana: m[2] ?? m[0],
  }));
}

function alignChunksToReadings(
  units: readonly RubyUnit[],
  chunkTexts: readonly string[],
): string[] | null {
  const norm = (s: string) => s.replace(/\s+/g, "");
  const plainAll = norm(units.map((u) => u.text).join(""));
  const chunkAll = norm(chunkTexts.join(""));
  if (!plainAll || plainAll !== chunkAll) return null;

  let ui = 0;
  let used = 0;
  return chunkTexts.map((chunk) => {
    let need = norm(chunk).length;
    let out = "";
    while (need > 0 && ui < units.length) {
      const u = units[ui];
      const uText = norm(u.text);
      if (!uText.length) {
        ui++;
        used = 0;
        continue;
      }
      const rem = uText.length - used;
      if (used === 0 && rem <= need) {
        out += u.kana;
        need -= rem;
        ui++;
      } else if (rem <= need) {
        out += uText.slice(used);
        need -= rem;
        ui++;
        used = 0;
      } else {
        out += uText.slice(used, used + need);
        used += need;
        need = 0;
      }
    }
    return out;
  });
}

function mergeAcrossRubySpans(
  units: readonly RubyUnit[],
  rawChunks: readonly string[],
): string[] {
  const norm = (s: string) => s.replace(/\s+/g, "");
  const rubyEnds = new Set<number>();
  let uPos = 0;
  for (const u of units) {
    const n = norm(u.text).length;
    if (!n) continue;
    uPos += n;
    rubyEnds.add(uPos);
  }
  const merged: string[] = [];
  let cPos = 0;
  let pending = "";
  for (const chunk of rawChunks) {
    const n = norm(chunk).length;
    cPos += n;
    pending += chunk;
    if (n > 0 && rubyEnds.has(cPos)) {
      merged.push(pending);
      pending = "";
    }
  }
  if (pending) merged.push(pending);
  return merged;
}

export function dictationWordSlots(
  src: string,
  chunkTexts?: readonly string[] | null,
): DictationWordSlot[] {
  const units = rubyUnits(src);
  const slots: DictationWordSlot[] = [];
  let pendingPunctBefore = "";
  const consumePunct = (raw: string) => {
    for (const ch of raw) {
      if (!ch.trim()) continue;
      if (OPEN_PUNCT_RE.test(ch) || !slots.length || pendingPunctBefore) {
        pendingPunctBefore += ch;
      } else {
        slots[slots.length - 1].punctAfter += ch;
      }
    }
  };

  // Preferred path: reuse authored / breakdown chunk boundaries verbatim
  // (only merging chunks that split the interior of a {base|kana} span).
  if (chunkTexts && chunkTexts.length) {
    const safeChunks = mergeAcrossRubySpans(units, chunkTexts);
    const aligned = alignChunksToReadings(units, safeChunks);
    if (aligned) {
      for (const readingChunk of aligned) {
        for (const part of readingChunk.split(PUNCT_SPLIT_RE)) {
          if (!part) continue;
          if (PUNCT_ONLY_RE.test(part)) {
            consumePunct(part);
            continue;
          }
          const k = clean(part);
          if (!k) {
            consumePunct(part);
            continue;
          }
          slots.push({
            kana: k,
            kanaLen: [...k].length,
            punctBefore: pendingPunctBefore,
            punctAfter: "",
          });
          pendingPunctBefore = "";
        }
      }
      if (pendingPunctBefore && slots.length) {
        slots[slots.length - 1].punctAfter += pendingPunctBefore;
      }
      return slots;
    }
  }

  // Fallback path: segment plain text as a whole so kanji stems and time units stay intact.
  const plainText = units.map((u) => u.text).join("");
  const seg = getJaSegmenter();
  const rawSegs: string[] = [];
  if (seg) {
    for (const part of seg.segment(plainText)) {
      if (part.segment) rawSegs.push(part.segment);
    }
  } else {
    for (const part of plainText.split(PUNCT_SPLIT_RE)) {
      if (part) rawSegs.push(part);
    }
  }
  const mergedSegs = mergeAcrossRubySpans(units, rawSegs);

  const alignedSegs = alignChunksToReadings(units, mergedSegs);
  const tokens: Array<{ surface: string; kana: string; isPunct: boolean }> = [];
  if (alignedSegs) {
    for (let i = 0; i < mergedSegs.length; i++) {
      const surface = mergedSegs[i];
      const readingPart = alignedSegs[i];
      if (PUNCT_ONLY_RE.test(surface)) {
        tokens.push({ surface, kana: "", isPunct: true });
      } else {
        const k = clean(readingPart);
        if (k) tokens.push({ surface, kana: k, isPunct: false });
        else tokens.push({ surface, kana: "", isPunct: true });
      }
    }
  }

  let prevLastSurface = "";
  for (const tok of tokens) {
    if (tok.isPunct) {
      consumePunct(tok.surface);
      continue;
    }
    const len = [...tok.kana].length;
    const prev = slots[slots.length - 1];
    const isAuxJoin =
      prev &&
      !prev.punctAfter &&
      !pendingPunctBefore &&
      ((prev.kana.endsWith("くだ") && tok.surface === "さい") ||
        (/(?:て|で)$/.test(prev.kana) &&
          (tok.surface === "くだ" || tok.surface === "はい")) ||
        (/(?:て|で)はい$/.test(prev.kana) &&
          /^け(?:ま|ません|ませんでした|ない|なかった)?$/.test(tok.surface)) ||
        (/(?:て|で)はいけ$/.test(prev.kana) &&
          /^(?:ま|ません|ませんでした|ない|なかった)$/.test(tok.surface)) ||
        (/(?:て|で)はいけま$/.test(prev.kana) &&
          /^せん(?:でした)?$/.test(tok.surface)));
    const shouldMerge =
      prev &&
      !prev.punctAfter &&
      !pendingPunctBefore &&
      (isAuxJoin
        ? prev.kanaLen + len <= 12
        : prev.kanaLen + len <= 9 &&
          (ATTACH_PARTICLE_RE.test(tok.surface) ||
            (KANJI_RE.test(prevLastSurface) && HIRA_ONLY_RE.test(tok.surface)) ||
            (HIRA_ONLY_RE.test(prevLastSurface) &&
              prevLastSurface.length === 1 &&
              HIRA_ONLY_RE.test(tok.surface)) ||
            (NUM_TIME_RE.test(prevLastSurface) && TIME_UNIT_RE.test(tok.surface)) ||
            prevLastSurface === "お" ||
            prevLastSurface === "ご"));
    if (shouldMerge) {
      prev.kana += tok.kana;
      prev.kanaLen += len;
    } else {
      slots.push({
        kana: tok.kana,
        kanaLen: len,
        punctBefore: pendingPunctBefore,
        punctAfter: "",
      });
      pendingPunctBefore = "";
    }
    prevLastSurface = tok.surface;
  }
  if (pendingPunctBefore && slots.length) {
    slots[slots.length - 1].punctAfter += pendingPunctBefore;
  }
  return slots;
}

function dictationSegments(src: string): string[][] {
  const segs: string[][] = [];
  for (const m of src.matchAll(/\{([^|{}]+)\|([^{}]+)\}|([^{}]+)/gu)) {
    if (m[3] !== undefined) {
      pushPlainDictationSegments(m[3], segs);
    } else {
      const a = clean(m[1]);
      const b = clean(m[2]);
      const opts = new Set<string>();
      if (a) opts.add(a);
      if (b) opts.add(b);
      if (/^[A-Za-zＡ-Ｚａ-ｚ]+(?:[-－][A-Za-zＡ-Ｚａ-ｚ]+)*$/.test(m[1])) {
        for (const extra of latinOptions(m[1])) opts.add(extra);
      }
      if (opts.size) segs.push([...opts]);
    }
  }
  return segs;
}

export function matchDictation(src: string, input: string): boolean {
  const got = clean(normalizeDictationInput(input));
  if (!got) return false;
  const segs = dictationSegments(src);
  if (!segs.length) return false;
  const stride = got.length + 1;
  const memo = new Uint8Array(segs.length * stride);
  function dfs(i: number, pos: number): boolean {
    if (i === segs.length) return pos === got.length;
    const key = i * stride + pos;
    const cached = memo[key];
    if (cached) return cached === 2;
    for (const opt of segs[i]) {
      if (got.startsWith(opt, pos) && dfs(i + 1, pos + opt.length)) {
        memo[key] = 2;
        return true;
      }
    }
    memo[key] = 1;
    return false;
  }
  return dfs(0, 0);
}

function lcsAlign(u: readonly string[], t: readonly string[]) {
  const n = u.length;
  const m = t.length;
  const dp = new Uint16Array((n + 1) * (m + 1));
  const w = m + 1;
  for (let i = n - 1; i >= 0; i--) {
    const row = i * w;
    const nextRow = (i + 1) * w;
    for (let j = m - 1; j >= 0; j--) {
      dp[row + j] =
        u[i] === t[j]
          ? dp[nextRow + j + 1] + 1
          : Math.max(dp[nextRow + j], dp[row + j + 1]);
    }
  }
  const matched = new Uint8Array(n);
  const matchedTarget = new Int32Array(n).fill(-1);
  const missAfter = new Set<number>();
  const matches: Array<[number, number]> = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (u[i] === t[j]) {
      matched[i] = 1;
      matchedTarget[i] = j;
      matches.push([i, j]);
      i++;
      j++;
    } else if (dp[(i + 1) * w + j] >= dp[i * w + j + 1]) {
      i++;
    } else {
      j++;
    }
  }
  const anchors: Array<[number, number]> = [[-1, -1], ...matches, [n, m]];
  for (let k = 0; k < anchors.length - 1; k++) {
    const [uPrev, tPrev] = anchors[k];
    const [uNext, tNext] = anchors[k + 1];
    const uGap = uNext - uPrev - 1;
    const tGap = tNext - tPrev - 1;
    if (tGap > uGap) {
      missAfter.add(uNext - 1);
    }
  }
  return { lcs: dp[0], matched, matchedTarget, missAfter };
}

export function diffDictation(
  src: string,
  input: string,
  chunkTexts?: readonly string[] | null,
): DictationDiffResult {
  const normInput = normalizeDictationInput(input);
  if (matchDictation(src, normInput)) {
    return { ok: true, percent: 100, chunks: [] };
  }
  const got = clean(normInput);
  if (!got) return { ok: false, percent: 0, chunks: [] };
  const u = [...got];
  const readingRaw = reading(src);
  const candidates = new Set<string>([clean(readingRaw)]);
  const readingNoOptSyms = clean(readingRaw.replace(/[｜|＆&①-⑳]/gu, ""));
  if (readingNoOptSyms) candidates.add(readingNoOptSyms);
  const segs = dictationSegments(src);
  candidates.add(
    segs
      .map((opts) => {
        if (opts.length === 1) return opts[0];
        const hit = opts.find((o) => o && got.includes(o));
        return hit ?? (opts[0] === "" ? "" : opts[opts.length - 1]);
      })
      .join(""),
  );
  if (/[\u4e00-\u9fff]/.test(got)) {
    candidates.add(clean(plainOf(src)));
  }
  let bestTarget: string[] = [...clean(readingRaw)];
  let best = lcsAlign(u, bestTarget);
  for (const cand of candidates) {
    if (!cand) continue;
    const t = [...cand];
    const res = lcsAlign(u, t);
    if (res.lcs > best.lcs) {
      best = res;
      bestTarget = t;
    }
  }
  // Map word/bunsetsu end indices in the kana target so diff output has clear word spacing
  const wordEndTargets = new Set<number>();
  if (bestTarget.length === [...clean(readingRaw)].length) {
    let acc = 0;
    const slots = dictationWordSlots(src, chunkTexts);
    for (let si = 0; si < slots.length - 1; si++) {
      acc += slots[si].kanaLen;
      if (acc > 0) wordEndTargets.add(acc - 1);
    }
  }
  const chunks: DictationDiffChunk[] = [];
  const push = (text: string, kind: DictationDiffChunk["kind"]) => {
    if (!text) return;
    const last = chunks[chunks.length - 1];
    if (kind === "sep" && (!last || last.kind === "sep" || last.kind === "punct")) return;
    if (last && last.kind === kind) {
      if (kind !== "miss" && kind !== "sep") last.text += text;
    } else {
      chunks.push({ text, kind });
    }
  };
  let ui = 0;
  let leadingMissDone = false;
  const inputChars = [...normInput];
  for (let idx = 0; idx < inputChars.length; idx++) {
    const ch = inputChars[idx];
    const cChars = [...clean(ch)];
    if (!cChars.length) {
      push(ch, "punct");
      continue;
    }
    if (!leadingMissDone && ui === 0 && best.missAfter.has(-1)) {
      push("＿", "miss");
      leadingMissDone = true;
    }
    let allOk = true;
    for (let k = 0; k < cChars.length; k++) {
      if (!best.matched[ui + k]) allOk = false;
    }
    push(ch, allOk ? "ok" : "wrong");
    const lastU = ui + cChars.length - 1;
    ui += cChars.length;
    if (best.missAfter.has(ui - 1)) {
      push("＿", "miss");
    }
    const tPos = best.matchedTarget[lastU];
    const nextCh = inputChars[idx + 1];
    const nextIsPunct = nextCh !== undefined && !clean(nextCh);
    if (tPos >= 0 && wordEndTargets.has(tPos) && !nextIsPunct && idx < inputChars.length - 1) {
      push(" ", "sep");
    }
  }
  const denom = Math.max(bestTarget.length, u.length, 1);
  const percent = Math.min(99, Math.round((best.lcs / denom) * 100));
  return { ok: false, percent, chunks };
}

export function accepts(q: DrillQuestion, input: string): boolean {
  const text = clean(input);
  return (
    !!text && [q.answer, ...(q.also || [])].some((t) => clean(t) === text)
  );
}

export type DrillStage = 0 | 1 | 2 | 3;

export const n4Frames: DrillFrameRow[] = [
  ["図書室で|本を|調べ|ながら|ノートを取ります", 3, "在图书室一边查书一边记笔记。", "动词ます形词干加ながら表示同时进行两个动作。"],
  ["雨が|降りそう|なので|傘を持って行きます", 2, "看起来快要下雨了，所以带上伞。", "ので客观温和地说明原因或理由。"],
  ["この本は|とても|読み|やすい|です", 3, "这本书非常容易读。", "动词ます形词干加やすい表示“容易……”。"],
  ["会議は|三時|までに|終わるはずです", 2, "会议应该会在三点之前结束。", "までに表示动作完成的最终期限。"],
  ["星野先生|に|資料を|見ていただきました", 1, "请星野老师帮我看了资料。", "に标明动作的施惠方（敬语ていただく）。"],
  ["窓が|開いた|まま|になっていました", 2, "窗户一直开着没关。", "动词た形加まま表示保持某种状态不变。"],
  ["明日の|発表|のために|準備しています", 2, "为了明天的发表正在做准备。", "名词加のために表示目的“为了……”。"],
  ["文化祭は|来年|も|開かれるそうです", 2, "听说文化节明年也会举办。", "も表示“也”，そうです表示传闻。"],
  ["木下さん|に|コーヒーを|淹れてもらいました", 1, "请木下先生帮我冲了咖啡。", "に标明施惠者，てもらう表示受惠。"],
  ["忘れ物を|しない|ように|メモを書きました", 2, "为了不忘记东西写了备忘录。", "动词ない形加ように表示“为了不……”。"],
  ["もうすぐ|図書館の|イベントが|始まる|ところです", 4, "图书馆的活动马上就要开始了。", "辞书形加ところです表示动作即将开始。"],
  ["七瀬先輩|が|丁寧に|案内してくださいました", 1, "七濑学姐细致地为我们带了路。", "が提示尊敬行为的主语，くださる表敬意。"],
];

export const n3Frames: DrillFrameRow[] = [
  ["企画書の|締切|まで|あと三日です", 2, "离企划书截稿还有三天。", "まで标明时间终点，あと表示剩余。"],
  ["雨の|せい|で|屋外展示は中止になりました", 2, "因为下雨的缘故，户外展览取消了。", "せいで用于引出消极结果的原因。"],
  ["図書室の|規則|によって|貸出期間が違います", 2, "根据图书室的规定，借阅期限不同。", "によって表示依据或因情况而异。"],
  ["柚葉の|おかげ|で|ポスターが間に合いました", 2, "多亏了柚叶，海报及时赶上了。", "おかげで用于引出积极结果的感谢原因。"],
  ["時間を|かける|ほど|いい作品になります", 2, "越花时间，作品就会越好。", "ほど表示程度递进“越……越……”。"],
  ["会議の|途中|で|新しい案が出ました", 2, "开会途中提出了新方案。", "途中で表示动作或事件进行到一半时。"],
  ["心羽は|疲れている|のに|笑顔で手伝いました", 2, "心羽明明很累，却笑着帮忙了。", "のに表示前后事实出乎意料的逆接。"],
  ["調べた|結果|に|基づいて報告します", 2, "根据调查结果进行汇报。", "に基づいて表示“基于、以……为依据”。"],
  ["喫茶店は|週末|に限って|とても混みます", 2, "咖啡店偏偏一到周末就非常拥挤。", "に限って表示“唯独在……时候（偏偏）”。"],
  ["展示会に|向けて|準備を|進めています", 2, "正朝着展览会推进准备工作。", "に向けて表示面向某目标持续推进。"],
  ["美織は|原稿を|読み直す|たびに|表現を磨きます", 3, "美织每次重读稿件都会打磨措辞。", "たびに表示“每当……就总是……”。"],
  ["来月の|特集|について|みんなで話し合いました", 2, "大家一起讨论了下个月的特刊。", "について表示谈论或思考的主题“关于……”。"],
];

export const n2Frames: DrillFrameRow[] = [
  ["予算の|範囲|内で|企画をまとめました", 2, "在预算范围内整理好了企划。", "内で限定在某个范围之内。"],
  ["この本は|初心者|にとって|分かりやすいです", 2, "这本书对初学者来说很容易懂。", "にとって表示从某立场/角度来看。"],
  ["天候|次第|で|会場を変更します", 2, "视天气情况变更会场。", "次第で表示结果完全取决于前项条件。"],
  ["締切を|前|にして|作業が山積みです", 2, "临近截稿，工作堆积如山。", "を前にして表示面临即将到来的节点。"],
  ["展示は|年齢|を問わず|誰でも参加できます", 2, "展览不限年龄，任何人都能参加。", "を問わず表示“不论、不问……”。"],
  ["案を|比べる|上で|費用も確認します", 2, "在比较方案的基础上也确认费用。", "上で表示完成前项前提后再做后项。"],
  ["会議は|予定|どおり|十時に始まりました", 2, "会议按原计划在十点开始了。", "どおり表示完全按照计划或指示进行。"],
  ["記録を|残す|ことこそ|次の改善につながります", 2, "正是留下记录才有助于下次改进。", "こそ强调前项为最关键的要素。"],
  ["星野先生は|経験|をもとに|助言してくださいました", 2, "星野老师基于经验给了我们建议。", "をもとに表示以某素材或经验为基础。"],
  ["当日|になって|初めて|準備の大切さが分かりました", 2, "到了当天才真正体会到准备的重要性。", "て初めて表示经历某事后才首次领悟。"],
  ["資料は|学年|ごとに|分けて保管します", 2, "资料按年级分类保管。", "ごとに表示“每隔……、按每个单位”。"],
  ["アンケートを|通じて|読者の声を|集めました", 2, "通过问卷收集了读者的声音。", "を通じて表示经由某种媒介或途径。"],
  ["企画は|予想|以上に|好評でした", 2, "企划比预想的还要受欢迎。", "以上に表示超出某基准程度。"],
  ["安全面|に関して|再点検を|行いました", 2, "关于安全方面进行了复查。", "に関して表示围绕某主题（较正式）。"],
  ["一年間の|活動|を通して|大きく成長しました", 2, "通过这一年的活动获得了很大成长。", "を通して表示贯穿某过程或借助某经历。"],
];

export const stageFrames: Record<DrillStage, readonly DrillFrameRow[]> = {
  0: frames,
  1: n4Frames,
  2: n3Frames,
  3: n2Frames,
};

export function stageDrillModes(
  stage: DrillStage | number = 0,
  hasAudio = stage === 0,
): DrillMode[] {
  const s: DrillStage = stage === 1 || stage === 2 || stage === 3 ? stage : 0;
  if (s === 0) return ["hear", "recall", "particle", "order", "verb"];
  return hasAudio
    ? ["hear", "recall", "verb", "particle", "order"]
    : ["recall", "verb", "particle", "order"];
}

export function frameForStage(
  stage: DrillStage | number,
  localIndex: number,
  mode: string,
): DrillFrame {
  const s: DrillStage = stage === 1 || stage === 2 || stage === 3 ? stage : 0;
  const bank = stageFrames[s];
  const clamped = Math.max(0, Math.min(bank.length - 1, localIndex));
  return frame(clamped, mode, bank[clamped]);
}

export function practiceFrames(
  i: number,
  mode: string,
  previous: readonly number[],
): DrillFrame[] {
  const qs = [i, ...previous].slice(0, 10).map((j) => frame(j, mode));
  for (const row of starters) {
    if (qs.length >= 3) break;
    qs.push(frame(0, mode, row));
  }
  return qs;
}

export function practiceFramesForStage(
  stage: DrillStage | number,
  localIndex: number,
  mode: string,
  previous: readonly number[],
): DrillFrame[] {
  const s: DrillStage = stage === 1 || stage === 2 || stage === 3 ? stage : 0;
  if (s === 0) return practiceFrames(localIndex, mode, previous);
  const bank = stageFrames[s];
  const clamped = Math.max(0, Math.min(bank.length - 1, localIndex));
  const indices: number[] = [];
  const seen = new Set<number>();
  for (const j of [clamped, ...previous]) {
    if (j >= 0 && j < bank.length && !seen.has(j)) {
      seen.add(j);
      indices.push(j);
    }
    if (indices.length >= 10) break;
  }
  for (let j = 0; j < bank.length && indices.length < Math.min(5, bank.length); j++) {
    if (!seen.has(j)) {
      seen.add(j);
      indices.push(j);
    }
  }
  return indices.map((j) => frame(j, mode, bank[j]));
}

export const Drills = {
  practiceFrames,
  practiceFramesForStage,
  frame,
  frameForStage,
  frames,
  n4Frames,
  n3Frames,
  n2Frames,
  stageFrames,
  stageDrillModes,
  verbs,
  modes,
  reading,
  accepts,
  matchDictation,
  diffDictation,
  dictationWordSlots,
};
