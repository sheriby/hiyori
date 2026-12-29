// Pure course helpers, independent of rendering and storage.

export type StudyTokenTuple = readonly [string, string, string];

export interface StudyToken {
  t: string;
  b: string;
  p: string;
  idx?: number;
  note?: string;
}

export interface IndexedStudyToken extends StudyToken {
  idx: number;
}

export interface ReadingPiece {
  src: string;
  text: string;
  offset: number;
}

export interface ReadingWord {
  index: number;
  query: string;
  pieces: ReadingPiece[];
}

export interface TokenIndex {
  tokens: readonly StudyTokenTuple[];
  lines: readonly (readonly (readonly number[])[])[];
  extra: readonly (readonly number[])[];
}

export type ChunkRole = "pred" | "topic" | "obj" | "mod" | "interj";

export interface StudyChunk {
  start: number;
  end: number;
  text: string;
  tokens: IndexedStudyToken[];
  role: ChunkRole;
  label: string;
}

const hints: Record<string, string> = {
  あの: "那个；用于开口搭话",
  え: "咦？",
  っ: "促音停顿，加强急促或惊讶语气",
  ちゃう: "てしまう 的口语缩略",
  は: "读 wa，提出话题或对比",
  も: "也，追加同类信息",
  を: "读 o，标出动作对象或经过的路径",
  へ: "读 e，指明移动方向",
  よ: "提醒对方，传达新信息",
  ね: "邀请对方认同或确认",
  こそ: "强调前面的成分",
  だけ: "只，限定范围",
  や: "列举部分例子",
  など: "等等",
  より: "以此为比较基准",
  ずつ: "各自、每次的量",
  まで: "时间或地点的终点",
  ぐらい: "大约，估计数量",
  くらい: "大约，估计数量",
  ごろ: "大约几点",
  という: "叫作……的",
  っていう: "という 的口语说法",
  けど: "转折或留出回应空间",
  のに: "明明……却……",
  ながら: "一边……一边……",
  たり: "列举有代表性的动作",
  たら: "如果……，或做完后",
  なあ: "说话人的感叹",
  わ: "句末表达感受",
  っけ: "回想、向对方确认",
  て: "连接动作或后续表达",
  でも: "不过；即使",
  なら: "如果是……的话",
  ため: "目的或受益者",
  あと: "之后；剩余",
  すぎる: "过度、太……（接动词ます形或形容词词干后）",
  心羽: "心羽（高一，图书委员）",
  柚葉: "柚叶（高一，图书委员）",
  七瀬: "七濑（高二，图书委员长）",
  美織: "美织（高一，图书委员）",
  星川: "星川高校（学校名）",
  ほしぞら: "星空喫茶店（店名）",
  よう: "样子、方式",
  う: "意向，提议一起做",
  ます: "礼貌叙述",
  です: "礼貌判断或礼貌收尾",
  ました: "礼貌过去式",
  でした: "です 的过去式",
  ません: "礼貌否定",
  ませんでした: "礼貌过去否定",
  ませんか: "要不要一起……？",
  ましょう: "一起……吧",
  ましょうか: "我来……好吗？",
  だ: "普通体判断",
  だっ: "だ 接过去式的形式",
  た: "过去或完成",
  ない: "否定；不存在",
  なかっ: "ない 接过去式的形式",
  たい: "想做……",
  じゃない: "ではない，口语否定或反问",
  ではありません: "礼貌否定",
  てください: "请做……",
  ないでください: "请别做……",
  てもいい: "可以……",
  ていい: "てもいい 的口语省略",
  てはいけません: "禁止做……",
  なければなりません: "必须做……",
  なくてもいい: "可以不做……",
  たことがある: "曾有过这种经历",
  だことがある: "曾有过这种经历",
  てから: "完成前项后再做后项",
  前に: "在……之前",
  た後で: "做完……以后",
  ている: "正在进行或状态持续",
  でいる: "正在进行或状态持续",
  ています: "ている 的礼貌形式",
  でいます: "でいる 的礼貌形式",
  ていました: "过去持续的动作或状态",
  ていません: "尚未做；没有在做",
  てくれる: "别人为我做……",
  てみよう: "试着……吧",
  てみて: "试试看",
  でしょう: "推测或确认",
  ん: "の 的口语形式，引出说明",
  お: "礼貌前缀",
  ご: "礼貌前缀",
  おはようございます: "早上好（礼貌）",
  コハネ: "心羽，人名",
  ユズハ: "柚叶，人名",
  ナナセ: "七濑，人名",
  星野: "星野老师（班主任兼图书室负责老师）",
  木下: "木下老板（喫茶店「ほしぞら」店主）",
  図書室: "图书室",
  図書委員: "图书委员",
  喫茶店: "喫茶店、咖啡甜品店",
  さん: "称呼他人的敬称",
  ちゃん: "亲近的称呼",
  君: "你；称呼后缀",
  父: "自己的父亲",
  母: "自己的母亲",
  伯母: "伯母、姨母",
  時半: "……点半",
  たち: "表示一组人",
  祭り: "节庆、集市",
  まつり: "节庆、集市",
  屋: "店铺",
  ところ: "地方、时刻",
  本当: "真的",
  ほんとう: "真的",
  ほう: "一方、方向",
  風呂: "洗澡、浴池",
  ごはん: "米饭、饭",
  お客: "客人",
  機: "机器",
  日本語: "日语",
  ランプ: "指示灯",
  マーク: "标志",
  ステーション: "车站",
  駅前: "车站前",
  一番: "最、第一",
  側: "一侧",
  録る: "录音、录制",
  展: "展览",
  枚: "张、片（量词）",
  一枚目: "第一张",
  二枚目: "第二张",
  三枚目: "第三张",
  杯: "杯、碗（量词）",
  豚: "猪",
  ホット: "热的",
  何時: "几点",
  歌声: "歌声",
  木の下: "树下",
  ひとつ: "一个",
  その間: "这段时间里",
  ホール: "大厅",
  九時: "九点",
  立派: "气派、出色",
  縦: "纵向",
  風の音: "风声",
  片手: "一只手",
  片方: "另一方、一边",
  サイズ: "尺码",
  代: "费用",
  塩水: "盐水",
  三人: "三个人",
  お願い: "请求、拜托",
  全然: "完全，常接否定",
  後で: "之后",
  本当に: "真的",
  いつの間に: "不知不觉间",
  どういう: "怎样的",
  どのくらい: "多长、多少",
  それなら: "那样的话",
  ほしい: "想要",
  すごい: "厉害",
  面白い: "有意思",
  うるさい: "吵闹",
  ううん: "不，不是",
  えっ: "咦？",
  ほら: "你看、你听",
  ねえ: "唤起注意",
  ごめん: "对不起",
  わあ: "哇",
  そうですね: "是啊；让我想想",
  もしもし: "喂（打电话）",
  どういたしまして: "不客气",
  えっと: "那个……（思考）",
  よし: "好！（下定决心）",
  ふふっ: "轻笑声",
  ごうごう: "呼呼的风声",
  にゃあ: "喵",
  おいで: "过来",
  終わる: "结束",
  曲がる: "拐弯",
  がんばる: "加油、努力",
  どける: "挪开",
  かぶる: "戴上",
  追いかける: "追赶",
  気がつく: "注意到",
  ついてる: "ついている，粘着、附着",
  いける: "能行、可以去",
  行ける: "行く → 能去",
  消せる: "消す → 能擦掉",
  読める: "読む → 能读",
  聞ける: "聞く → 能听到",
  もらえる: "もらう → 能领到",
  歌える: "歌う → 能唱",
  くる: "来；动作朝说话者发展",
  みる: "看；接在て后表示尝试",
  おく: "放置；提前做好",
  られる: "可能或被动形式",
};

export const speech: Record<string, [string, string]> = {
  てる: ["ている", "省略了い，口语中常见"],
  でる: ["でいる", "接在「ん」后，口语省略い"],
  てた: ["ていた", "当时正在做"],
  でた: ["でいた", "过去持续的状态"],
  てない: ["ていない", "还没做或没有在做"],
  でない: ["でいない", "没有在做"],
  んだ: ["のだ", "解释原因或表示恍然大悟"],
  んです: ["のです", "礼貌说明情况"],
  んだって: ["のだそうです", "转述听来的消息"],
  でたんだって: ["でいたそうです", "听说过去一直……"],
  だって: ["だそうです", "转述别人的话"],
  って: ["と／というのは", "引用或引出话题"],
  じゃん: ["じゃない", "同伴间的强调或确认，较随意"],
  ちゃう: ["てしまう", "做完或不小心做了"],
  ちゃった: ["てしまった", "做完了，常带意外语气"],
  じゃった: ["でしまった", "做完了，常带意外语气"],
  じゃ: ["では", "那就……，用于转换话题"],
  もん: ["もの", "熟人间说明理由，有时带撒娇语气"],
  でしょ: ["でしょう", "向对方确认"],
};

export function explain(
  tokens: readonly StudyTokenTuple[],
  i: number,
): string | undefined {
  const [t, base, p] = tokens[i];
  const prev = tokens[i - 1];
  const next = tokens[i + 1];
  const end = !next || next[2] === "标点";
  const after = tokens
    .slice(i + 1)
    .map((x) => x[0])
    .join("");
  if (t === "の")
    return end
      ? "句末询问或解释情况"
      : next?.[2] === "助词"
        ? "把前面的内容当作名词"
        : "连接修饰语与名词，常表示所属";
  if (t === "に") {
    if (
      ["いる", "ある"].includes(next?.[1] || "") ||
      /^(います|いません|いました|いない|いる|ある|あります|ありません|ありました)/.test(after)
    )
      return "存在地点，回答在哪里";
    if (
      ["行く", "来る", "帰る", "着く", "乗る"].includes(next?.[1] || "") ||
      /^(行[きくけっ]|来[まきくこ]|帰[りるれっ]|着[きくけい]|乗[りるれっ])/.test(after)
    )
      return prev?.[2] === "动词"
        ? "移动的目的，去做……"
        : "移动的目的地或乘坐对象";
    if (/[時分曜日]/.test(prev?.[0] || "")) return "标出具体时间";
    if (after.startsWith("する")) return "决定选择前面的选项";
    return "标记动作的对象、着落点或时间";
  }
  if (t === "で")
    return base === "だ"
      ? "だ 的连接形式"
      : /^(電車|バス|車|ラジカセ|英語|日本語|二人|一人)$/.test(prev?.[0] || "")
        ? "手段、语言或参与方式"
        : "动作发生的场所或所用手段";
  if (t === "が")
    return /^(ます|です|た)$/.test(prev?.[0] || "")
      ? "连接前后两句，带转折或铺垫"
      : "标出主语或喜好、能力的对象";
  if (t === "か")
    return end ? "放在句尾表示疑问" : "列出选择项，或标记句中疑问";
  if (t === "な") return base === "だ" ? "修饰后面的名词" : "句末感叹或自语";
  if (t === "から")
    return !!prev && ["动词", "形容", "助动"].includes(prev[2])
      ? "说明原因"
      : "时间或地点的起点";
  if (t === "と")
    return prev?.[2] === "动词"
      ? "一……就……"
      : /^(言|思|書)/.test(after)
        ? "引出引用的内容"
        : "和、与，列举或表示同行";
  if (p === "语气" && next?.[0] === "、" && tokens[i + 2]?.[0]?.startsWith(t))
    return "口语停顿（重复起头音）";
  return speech[t]?.join(" · ") || hints[t] || hints[base];
}

export const clean = (s: string): string =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (x) => String.fromCharCode(x.charCodeAt(0) - 96))
    .replace(/[\s、。！？!?,.…「」『』・—―〜~()[\]/:;→※]/gu, "");

// A ruby annotation can cover several tokens (e.g. 天気予報).
// Only break at a boundary shared by the annotation and the tokenizer.
export function readingWords(
  jp: string,
  tokens: readonly StudyToken[],
): ReadingWord[] {
  if (!jp || !tokens.length) return [];
  const words: ReadingWord[] = [];
  let end = 0;
  let first = 0;
  let k = 0;
  let boundary = tokens[0].t.length;
  let pieces: ReadingPiece[] = [];
  for (const [src, base] of jp.matchAll(/\{([^|{}]+)\|[^{}]+\}|./gu)) {
    const text = base ?? src;
    pieces.push({ src, text, offset: end });
    end += text.length;
    while (end > boundary && k + 1 < tokens.length) {
      boundary += tokens[++k].t.length;
    }
    if (end !== boundary) continue;
    const token = tokens[first];
    words.push({
      index: first,
      query:
        token.p === "标点"
          ? ""
          : first === k
            ? token.b
            : pieces.map((p) => p.text).join(""),
      pieces,
    });
    pieces = [];
    first = k + 1;
  }
  if (pieces.length) {
    const idx = Math.min(first, tokens.length - 1);
    const token = tokens[idx];
    words.push({
      index: idx,
      query: token?.p === "标点" ? "" : pieces.map((p) => p.text).join(""),
      pieces,
    });
  }
  return words;
}

// Use the lesson tokenizer even when the same line appears elsewhere without ruby.
export function createTokenizer(
  tokenIndex: TokenIndex,
  isWord: (text: string) => boolean,
): (text: string) => StudyToken[] {
  const indexedLines = new Map<string, readonly number[]>();
  for (const lines of [...tokenIndex.lines, tokenIndex.extra])
    for (const ids of lines)
      indexedLines.set(
        ids.map((id) => tokenIndex.tokens[id][0]).join(""),
        ids,
      );
  let segmenter: Intl.Segmenter | undefined;
  let byInitial: Map<string, StudyTokenTuple[]> | undefined;
  function prepareFallback() {
    segmenter = new Intl.Segmenter("ja", { granularity: "word" });
    // Browser segmentation may split okurigana (食 + べ) and set phrases.
    // Merge adjacent segments only at valid boundaries, preferring longer forms.
    byInitial = new Map();
    for (const token of tokenIndex.tokens) {
      const [t, , p] = token;
      if (t.length < 2 || p === "标点") continue;
      if (!byInitial.has(t[0])) byInitial.set(t[0], []);
      byInitial.get(t[0])!.push(token);
    }
    for (const group of byInitial.values())
      group.sort((a, b) => b[0].length - a[0].length);
  }
  return function studyTokens(text: string): StudyToken[] {
    const ids = indexedLines.get(text);
    if (ids)
      return ids.map((id) => {
        const [t, b, p] = tokenIndex.tokens[id];
        return { t, b, p };
      });
    if (isWord(text)) return [{ t: text, b: text, p: "" }];
    if (!segmenter || !byInitial) prepareFallback();
    const parts = [...segmenter!.segment(text)];
    const ends = new Set(parts.map((x) => x.index + x.segment.length));
    const tokens: StudyToken[] = [];
    for (let i = 0; i < parts.length; i++) {
      const { segment, index, isWordLike } = parts[i];
      const phrase = isWordLike
        ? byInitial!
            .get(segment[0])
            ?.find(
              ([t]) => text.startsWith(t, index) && ends.has(index + t.length),
            )
        : undefined;
      if (phrase) {
        const [t, b, p] = phrase;
        tokens.push({ t, b, p: p || "" });
        while (i + 1 < parts.length && parts[i + 1].index < index + t.length)
          i++;
      } else
        tokens.push({ t: segment, b: segment, p: isWordLike ? "" : "标点" });
    }
    return tokens;
  };
}

const FUNCTIONAL_EXPR = new Set(
  "ます ました ません ませんでした ましょう ましょうか ませんか です でした でしょう ている ています ていました でいる でいます てる でる てない でない てた でた てみる てみて てみよう ていい てもいい てください ないでください てはいけません ではありません なければなりません なくてもいい たことがある だことがある てから た後で 前に んだ んです んだって だって じゃん ちゃった じゃった じゃない ながら たり ぐらい くらい ごろ のに より ずつ という っていう てくれる てもらう ちゃん さん".split(
    " ",
  ),
);
const AUX_VERBS = new Set(
  "すぎる いる いく くる みる おく しまう ある あげる くれる もらう 始める 終わる 続ける 忘れる 直す 合う 出す 込む やすい にくい ほしい たい そう よう られる れる させる せる できる なる てる でる てた でた てない でない ちゃう じゃう ちゃった じゃった".split(
    " ",
  ),
);
const NOUN_SUFFIX_RE =
  /^(年|月|日|時|分|秒|人|枚|冊|生|歳|回|番|円|本|杯|階|週間|か月|日間|時間|分間|秒間|前|後|中|内|外|用|的|化|性|感|側|方|場|所|室|館|店|部|会|祭|展|員|長|さん|ちゃん|くん|先輩|先生|たち|達|ら|目|頃|ごろ|ごと)$/;
const NUM_RE = /^[一二三四五六七八九十百千万０-９0-9]+$/;
const OPEN_BRACKET_RE = /^[「『（(【\[]$/;
const CLAUSE_END_RE = /^[、。！？!?…]+$/;

function shortGloss(note: string | undefined): string {
  if (!note) return "";
  const first = String(note)
    .split(/[；;，,、\/／（(]/)[0]
    .trim();
  if (!first || first.length > 8) return "";
  return first;
}

function chunkRoleAndLabel(items: readonly IndexedStudyToken[]): {
  role: ChunkRole;
  label: string;
} {
  const body = items.filter((x) => x.p !== "标点");
  if (!body.length) return { role: "interj", label: "" };
  const nonStammer = body.filter(
    (x) => !(x.p === "语气" && items[items.indexOf(x) + 1]?.t === "、"),
  );
  const active = nonStammer.length ? nonStammer : body;
  const head = active[0];
  const last = active[active.length - 1];
  const lastParticle = [...active]
    .reverse()
    .find((x) => x.p === "助词" && !/^[ねよわなあぞさ]$/.test(x.t));
  const hasPred = active.some(
    (x) =>
      ["动词", "意向", "形容"].includes(x.p) ||
      /^(ます|ました|ません|ませんでした|ましょう|ましょうか|ませんか|です|でした|でしょう|だ|だっ|じゃない|ではありません|ている|ています|ていました|てる|でる|ちゃった|じゃった|んだ|んです)$/.test(
        x.t,
      ),
  );
  let role: ChunkRole = "mod";
  if (
    active.every((x) => ["感叹", "语气", "连接", "表达"].includes(x.p)) &&
    !hasPred
  ) {
    role = "interj";
  } else if (
    hasPred &&
    !(
      active.length === 1 &&
      head.p === "形容" &&
      !items.some((x) => CLAUSE_END_RE.test(x.t))
    )
  ) {
    role = "pred";
  } else if (lastParticle && /^(は|が|も|って)$/.test(lastParticle.t)) {
    role = "topic";
  } else if (
    lastParticle &&
    /^(を|に|で|へ|から|まで|と|より)$/.test(lastParticle.t)
  ) {
    role = "obj";
  } else if (head.p === "感叹" || head.p === "连接" || head.p === "语气") {
    role = "interj";
  }

  const hasContent = active.some(
    (x) => !["标点", "助词", "助动", "语气"].includes(x.p),
  );
  const core = hasContent
    ? active.find(
        (x) =>
          x.note &&
          !["标点", "助词", "助动", "语气"].includes(x.p) &&
          x.note !== x.p,
      )
    : active.find((x) => x.note && x.note !== x.p);
  const coreText = shortGloss(
    core?.note && core.note !== core.p ? core.note : "",
  );
  const suffixes: string[] = [];
  if (active.some((x) => x.b === "すぎる")) suffixes.push("过度");
  if (active.some((x) => x.p === "意向" || /^ましょう/.test(x.t)))
    suffixes.push("提议");
  else if (
    active.some((x) =>
      /^(ません|ませんでした|ない|なかっ|じゃない|ではありません|てない|でない)$/.test(
        x.t,
      ),
    )
  )
    suffixes.push("否定");
  else if (
    active.some((x) =>
      /^(ました|でした|た|だっ|ちゃった|じゃった|ていました|てた|でた)$/.test(
        x.t,
      ),
    )
  )
    suffixes.push("过去");
  else if (
    active.some((x) =>
      /^(ている|ています|でいる|でいます|てる|でる)$/.test(x.t),
    )
  )
    suffixes.push("状态");
  else if (active.some((x) => x.t === "たい")) suffixes.push("想做");

  if (role === "topic" && lastParticle) {
    const map: Record<string, string> = {
      は: "话题",
      が: "主语",
      も: "也",
      って: "引用",
    };
    if (map[lastParticle.t]) suffixes.push(map[lastParticle.t]);
  } else if (role === "obj" && lastParticle) {
    const map: Record<string, string> = {
      を: "对象",
      に: "时间/对象",
      で: "场所/方式",
      へ: "方向",
      から: "起点/原因",
      まで: "终点",
      と: "并列/引用",
      より: "比较",
    };
    if (map[lastParticle.t]) suffixes.push(map[lastParticle.t]);
  } else if (lastParticle?.t === "の" && role !== "pred") {
    suffixes.push("定语");
  } else if (
    lastParticle &&
    /^(から|ので)$/.test(lastParticle.t) &&
    role === "pred"
  ) {
    suffixes.push("原因");
  } else if (
    lastParticle &&
    /^(けど|けれど|のに|が)$/.test(lastParticle.t) &&
    role === "pred"
  ) {
    suffixes.push("转折");
  } else if (
    last.t === "か" ||
    items.some((x) => x.t === "？" || x.t === "?")
  ) {
    if (role === "pred" && !suffixes.includes("提议")) suffixes.push("疑问");
  }

  const uniq = [...new Set(suffixes)]
    .filter((s) => s !== coreText && !(coreText && coreText.includes(s)))
    .slice(0, 2);
  const label = coreText
    ? uniq.length
      ? `${coreText}·${uniq.join("·")}`
      : coreText
    : uniq.join("·") || head.p || "";
  return { role, label };
}

export function chunkTokens(tokens: readonly StudyToken[]): StudyChunk[] {
  const chunks: StudyChunk[] = [];
  let cur: {
    start: number;
    end: number;
    tokens: IndexedStudyToken[];
    closed: boolean;
  } | null = null;
  let pending: IndexedStudyToken[] = [];
  let stammerMerge = false;
  const flush = () => {
    if (!cur) return;
    const { role, label } = chunkRoleAndLabel(cur.tokens);
    chunks.push({
      start: cur.start,
      end: cur.end,
      text: cur.tokens.map((x) => x.t).join(""),
      tokens: cur.tokens,
      role,
      label,
    });
    cur = null;
  };
  for (let i = 0; i < tokens.length; i++) {
    const tok: IndexedStudyToken = { ...tokens[i], idx: tokens[i].idx ?? i };
    if (tok.p === "标点" && OPEN_BRACKET_RE.test(tok.t)) {
      flush();
      pending.push(tok);
      continue;
    }
    const isStammer =
      tok.p === "语气" &&
      tokens[i + 1]?.t === "、" &&
      tokens[i + 2]?.t?.startsWith(tok.t);
    if (isStammer) {
      flush();
      cur = {
        start: pending.length ? pending[0].idx : tok.idx,
        end: tok.idx,
        tokens: [...pending, tok],
        closed: false,
      };
      pending = [];
      stammerMerge = true;
      continue;
    }
    if (cur && stammerMerge) {
      cur.tokens.push(tok);
      cur.end = tok.idx;
      if (tok.p !== "标点") stammerMerge = false;
      continue;
    }
    const prev = cur?.tokens[cur.tokens.length - 1];
    let attach = false;
    if (cur) {
      if (tok.p === "标点") {
        attach = true;
      } else if (!cur.closed) {
        if (["助词", "助动", "语气"].includes(tok.p)) attach = true;
        else if (tok.p === "表达" && FUNCTIONAL_EXPR.has(tok.t)) attach = true;
        else if (
          prev &&
          (["动词", "意向"].includes(prev.p) ||
            (prev.p === "助词" && /^(て|で)$/.test(prev.t))) &&
          AUX_VERBS.has(tok.b)
        ) {
          attach = true;
        } else if (
          prev &&
          prev.p === "名词" &&
          ["动词", "意向"].includes(tok.p) &&
          (tok.b === "する" || tok.b === "できる")
        ) {
          attach = true;
        } else if (prev && prev.p === "前缀" && tok.p === "名词") {
          attach = true;
        } else if (
          prev &&
          prev.p === "名词" &&
          tok.p === "名词" &&
          (NUM_RE.test(prev.t) ||
            NUM_RE.test(tok.t) ||
            NOUN_SUFFIX_RE.test(tok.t))
        ) {
          attach = true;
        }
      }
    }
    if (attach && cur) {
      cur.tokens.push(tok);
      cur.end = tok.idx;
      if (tok.p === "标点" && CLAUSE_END_RE.test(tok.t)) cur.closed = true;
    } else {
      flush();
      cur = {
        start: pending.length ? pending[0].idx : tok.idx,
        end: tok.idx,
        tokens: [...pending, tok],
        closed: tok.p === "标点" && CLAUSE_END_RE.test(tok.t),
      };
      pending = [];
    }
  }
  if (pending.length) {
    if (cur) {
      cur.tokens.push(...pending);
      cur.end = pending[pending.length - 1].idx;
    } else {
      cur = {
        start: pending[0].idx,
        end: pending[pending.length - 1].idx,
        tokens: pending,
        closed: true,
      };
    }
  }
  flush();
  return chunks;
}

export const Hiyori = {
  explain,
  speech,
  clean,
  readingWords,
  createTokenizer,
  chunkTokens,
};
