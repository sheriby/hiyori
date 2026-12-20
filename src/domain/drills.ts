// One guided production pattern per lesson. The marked particle is the blank.
import { clean } from "./study.ts";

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

export const frames: DrillFrameRow[] = [
  ["ここ|は|教室|です", 1, "这里是教室。请用话题助词。", "は提示话题，读作わ。"],
  ["放送室|は|あそこ|です", 1, "广播室在那边。请用话题助词。", "は标明要说明位置的对象。"],
  ["先生は|絵|が|上手です", 2, "老师擅长画画。", "が标明擅长的对象。"],
  ["午前|八時|に|来ます", 2, "上午八点来。", "具体时刻后用に。"],
  ["朝ご飯|は|何時ごろ|ですか", 1, "早饭大约几点？请用话题助词。", "は提示话题，ごろ表示大致时刻。"],
  ["二日|か|三日|に|練習します", 1, "二号或三号练习。", "か连接可选的日期。"],
  ["この人は|わたし|の|姉です", 2, "这位是我姐姐。", "の连接称呼与亲属。"],
  ["先生|が|います", 1, "有老师在。请用主格助词。", "首次说明谁在场用が。"],
  ["わたしは|写真|が|好きです", 2, "我喜欢摄影。", "が标明喜欢的对象。"],
  ["今日は|魚|に|します", 2, "今天我选鱼。", "名词＋にします表示选定。"],
  ["母|から|手紙が|届きました", 1, "收到了母亲寄来的信。", "から标明来信的来源。"],
  ["明日は|風|が|強いでしょう", 2, "明天大概风很大。", "が标明具有该特征的事物。"],
  ["録音機|を|貸して|ください", 1, "请把录音机借给我。", "を标明借出的物品。"],
  ["ここ|で|写真を|撮ってもいいですか", 1, "可以在这里拍照吗？", "で标明动作发生的地点。"],
  ["録音|の|前に|番号を|確認します", 1, "录音前确认编号。", "名词接前に时加の。"],
  ["今日は|パン|を|買わない", 2, "今天不买面包。请用宾格助词。", "を标明购买对象。"],
  ["音楽を|聞く|の|が|好きです", 2, "喜欢听音乐。请用一个假名将动作名词化。", "动词辞书形加の作名词。"],
  ["バス|で|銀行まで|行きます", 1, "乘公交车去银行。", "で标明交通工具。"],
  ["昨日|の|昼は|暑くなかったです", 1, "昨天中午不热。", "の连接两个时间名词。"],
  ["今|は|静か|だ", 1, "现在很安静。请用话题助词。", "は提示时间，だ是普通体判断。"],
  ["図書室は|教室|より|広いです", 2, "图书室比教室宽敞。", "より标明比较基准。"],
  ["紙|が|欲しいです", 1, "我想要纸。请用主格助词。", "が标明想要的物品。"],
  ["青い|コート|を|着ています", 2, "穿着蓝色大衣。", "を标明穿戴的物品。"],
  ["正門に|山崎さんを|迎え|に|行きます", 3, "去正门接山崎。", "动词ます形去掉ます后加に，表示移动目的。"],
];

export const starters: DrillFrameRow[] = [
  ["学校|の|マイク|です", 1, "是学校的麦克风。", "の表示所属。"],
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

const ATTACH_PARTICLE_RE = /^(?:は|が|を|に|で|の|と|も|へ|か|よ|ね|な|や|ぞ|わ|さ|さん|くん|ちゃん|たち|から|まで|より|ごろ|ぐらい|くらい|ほど|だけ|しか|など|です|ます|でした|ました|ですか|ますか|ましたか|でしたか|ですよ|ますよ|ですね|ますね|じゃない|じゃありません|ではありません|ません|ませんでした|ない|なかった|て|って|ている|ています|ていた|ていました|てる|てた|たい|たかった|した|して|します|しました|しません|したか|しよう|ましょう|ください)$/;
const PUNCT_ONLY_RE = /^[\s、。！？…・「」『』（）(),.!?~〜]+$/;
const PUNCT_SPLIT_RE = /([、。！？…・「」『』（）(),.!?~〜\s]+)/u;
const OPEN_PUNCT_RE = /[「『（(]/;
const KANJI_RE = /[\u4e00-\u9fff々]/;
const HIRA_ONLY_RE = /^[\u3040-\u309fー]+$/;
const NUM_TIME_RE = /^[０-９0-9一二三四五六七八九十百千万〇]+$/;
const TIME_UNIT_RE = /^(?:時|分|半|秒|日|月|年|歳|才|階|番|円|枚|冊|杯|本|人|匹|個|回|週間|か月|ヶ月|ヶ|時ごろ|時半|分ごろ)/;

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
    const shouldMerge =
      prev &&
      !prev.punctAfter &&
      !pendingPunctBefore &&
      prev.kanaLen + len <= 9 &&
      (ATTACH_PARTICLE_RE.test(tok.surface) ||
        (KANJI_RE.test(prevLastSurface) && HIRA_ONLY_RE.test(tok.surface)) ||
        (HIRA_ONLY_RE.test(prevLastSurface) && prevLastSurface.length === 1 && HIRA_ONLY_RE.test(tok.surface)) ||
        (NUM_TIME_RE.test(prevLastSurface) && TIME_UNIT_RE.test(tok.surface)) ||
        (prevLastSurface === "お" || prevLastSurface === "ご"));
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
      const c = clean(m[3]);
      if (c) segs.push([c]);
    } else {
      const a = clean(m[1]);
      const b = clean(m[2]);
      const opts = a && b && a !== b ? [a, b] : a ? [a] : b ? [b] : [];
      if (opts.length) segs.push(opts);
    }
  }
  return segs;
}

export function matchDictation(src: string, input: string): boolean {
  const got = clean(input);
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
  if (matchDictation(src, input)) {
    return { ok: true, percent: 100, chunks: [] };
  }
  const got = clean(input);
  if (!got) return { ok: false, percent: 0, chunks: [] };
  const u = [...got];
  const candidates = new Set<string>([clean(reading(src))]);
  if (/[\u4e00-\u9fff]/.test(got)) {
    candidates.add(clean(plainOf(src)));
    const segs = dictationSegments(src);
    candidates.add(
      segs
        .map((opts) =>
          opts.length > 1 && got.includes(opts[0]) ? opts[0] : opts[opts.length - 1],
        )
        .join(""),
    );
  }
  let bestTarget: string[] = [...clean(reading(src))];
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
  if (bestTarget.length === [...clean(reading(src))].length) {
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
  const inputChars = [...input];
  for (let idx = 0; idx < inputChars.length; idx++) {
    const ch = inputChars[idx];
    const c = clean(ch);
    if (!c) {
      push(ch, "punct");
      continue;
    }
    if (!leadingMissDone && ui === 0 && best.missAfter.has(-1)) {
      push("＿", "miss");
      leadingMissDone = true;
    }
    let allOk = true;
    for (let k = 0; k < c.length; k++) {
      if (!best.matched[ui + k]) allOk = false;
    }
    push(ch, allOk ? "ok" : "wrong");
    const lastU = ui + c.length - 1;
    ui += c.length;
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
