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

export const reading = (s: string): string =>
  s.replace(/\{[^|]+\|([^}]+)\}/g, "$1");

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
};
