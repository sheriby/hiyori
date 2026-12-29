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

export const Drills = {
  practiceFrames,
  frame,
  frames,
  verbs,
  modes,
  reading,
  accepts,
  matchDictation,
  diffDictation,
  dictationWordSlots,
};
