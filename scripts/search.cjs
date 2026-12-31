const { detailPlan, priority, adapt, courseEntries } = require("./lexicon.cjs");
const { run } = require("./lookup.cjs");
const { expandCnToJp } = require("./cn-kanji.cjs");

// Unified Romaji table aligned with src/domain/romaji.ts (Hepburn, Kunrei, loanword kana).
const syllables = Object.create(null);
for (const [c, row] of Object.entries({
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
  [...row].forEach((ch, i) => (syllables[c + "aiueo"[i]] = ch));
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
  [..."ゃぃゅぇょ"].forEach((small, i) => (syllables[lead + "aiueo"[i]] = base + small));
}
Object.assign(syllables, {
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
  thi: "てぃ",
  dhi: "でぃ",
  thu: "てゅ",
  dhu: "でゅ",
  twu: "とぅ",
  dwu: "どぅ",
  xtsu: "っ",
  ltsu: "っ",
  xtu: "っ",
  ltu: "っ",
  xn: "ん",
  "-": "ー",
});

function isRomajiInput(s) {
  return /^[a-zāūēīō'’-]+(?:\s+[a-zāūēīō'’-]+)*$/i.test(s);
}

function normalize(s) {
  s = String(s || "")
    .normalize("NFKC")
    .trim()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 96));
  if (!isRomajiInput(s)) return s;
  let r = s
      .toLowerCase()
      .replaceAll("’", "'")
      .replaceAll("ō", "ou")
      .replaceAll("ū", "uu")
      .replaceAll("ā", "aa")
      .replaceAll("ī", "ii")
      .replaceAll("ē", "ee")
      .replace(/\s+/g, ""),
    out = "";
  while (r) {
    if (/^n'|^nn$/.test(r)) {
      out += "ん";
      r = r.slice(2);
      continue;
    }
    if (/^n(?![aiueoy])/.test(r)) {
      out += "ん";
      r = r.slice(1);
      continue;
    }
    if (/^([bcdfghjkmprstz])\1|^tch/.test(r)) {
      out += "っ";
      r = r.slice(1);
      continue;
    }
    const k = [4, 3, 2, 1].map((n) => r.slice(0, n)).find((t) => syllables[t]);
    if (!k) return s;
    out += syllables[k];
    r = r.slice(k.length);
  }
  return out;
}

// Convert Romaji-generated vowel doublings (こおひい / こうひい / ぱあてぃい) into katakana-style ー (こーひー / ぱーてぃー).
function longVowelFallback(hira) {
  const rows = [
    ["[あかさたなはまやらわがざだばぱゃぁ]", "あ"],
    ["[いきしちにひみりぎじぢびぴぃ]", "い"],
    ["[うくすつぬふむゆるぐずづぶぷゅぅゔ]", "う"],
    ["[えけせてねへめれげぜでべぺぇ]", "[えい]"],
    ["[おこそとのほもよろをごぞどぼぽょぉ]", "[おう]"],
  ];
  let out = hira;
  for (const [lead, tail] of rows) {
    out = out.replace(new RegExp(`(${lead})${tail}`, "g"), "$1ー");
  }
  return out !== hira ? out : "";
}

const slang = {
  わかんない: ["わかる", "わからない · 不知道、不明白。熟人间的随意说法。"],
  分かんない: ["わかる", "分からない · 不明白。口语中把「ら」说成「ん」。"],
  何してんの: [
    "する",
    "何をしているの · 在干嘛？省略「を」，语气急时也可能是在质问。",
  ],
  なにしてんの: ["する", "何をしているの · 在干嘛？熟人之间使用。"],
  すげえ: ["すごい", "すごい · 好厉害。粗犷的感叹，正式场合慎用。"],
  すげー: ["すごい", "すごい · 好厉害。非常随意的感叹。"],
  まじで: ["まじ", "本当に · 真的吗？也可以表示「说真的」。"],
  ちゃった: ["しまう", "てしまった · 表示做完了，也可能带有遗憾。"],
  じゃった: ["しまう", "でしまった · 随意的完成说法。"],
  やべえ: ["やばい", "やばい · 糟了或太厉害了，依场景判断。"],
  ごめん: ["ごめん", "ごめんなさい · 对不起。亲近的人之间常用。"],
};

// POS bitmasks for bounded recursive Japanese deinflection.
const V1 = 1; // Ichidan verb
const V5 = 2; // Godan verb
const VK = 4; // Kuru
const VS = 8; // Suru
const ADJI = 16; // i-adjective
const ADJNA = 32; // na-adjective / noun + copula
const ANY_V = V1 | V5 | VK | VS;
const ANY = V1 | V5 | VK | VS | ADJI | ADJNA;

// Auxiliary expressions attached to て / で form (normalized back to stem + て/で).
const TE_AUX = [
  ["ていませんでした", "ていませんでした · 礼貌过去否定进行/状态"],
  ["ていません", "ていません · 礼貌否定进行/状态"],
  ["ていました", "ていました · 礼貌过去进行/状态"],
  ["ています", "ています · 礼貌进行或状态持续"],
  ["ていなかった", "ていない · 过去否定进行/状态"],
  ["ていない", "ていない · 否定进行/状态"],
  ["ていた", "ていた · 过去的进行或状态"],
  ["ている", "ている · 正在进行或状态持续"],
  ["てませんでした", "てません · 口语礼貌过去否定进行"],
  ["てません", "てません · 口语礼貌否定进行"],
  ["てました", "てました · 口语礼貌过去进行"],
  ["てます", "てます · ている 的口语礼貌形"],
  ["てなかった", "てない · ていなかった 的口语缩约"],
  ["てない", "てない · ていない 的口语缩约"],
  ["てた", "てた · ていた 的口语缩约"],
  ["てる", "てる · ている 的口语缩约"],
  ["てきました", "てくる · 礼貌过去（朝说话人方向/回来）"],
  ["てきます", "てくる · 礼貌形（去了就回/逐渐变化）"],
  ["てきた", "てくる · 过去（做完回来/一直以来）"],
  ["てくる", "てくる · 补助动词（去做再回/逐渐变化）"],
  ["てこない", "てくる · 否定"],
  ["ていきました", "ていく · 礼貌过去（逐渐远去/持续下去）"],
  ["ていきます", "ていく · 礼貌形（去/持续变化）"],
  ["ていった", "ていく · 过去"],
  ["ていく", "ていく · 补助动词（做着去/持续发展）"],
  ["てみました", "てみる · 礼貌过去（试着做了）"],
  ["てみます", "てみる · 礼貌形（试着做）"],
  ["てみた", "てみる · 过去（试着做了）"],
  ["てみる", "てみる · 补助动词（尝试做）"],
  ["てみて", "てみる · て形（试试看）"],
  ["てみよう", "てみる · 意向形（试着做吧）"],
  ["ておきました", "ておく · 礼貌过去（提前做好了）"],
  ["ておきます", "ておく · 礼貌形（提前做好）"],
  ["ておいた", "ておく · 过去（提前做好了）"],
  ["ておく", "ておく · 补助动词（事先做好/放置）"],
  ["てしまいました", "てしまう · 礼貌过去（完成或遗憾）"],
  ["てしまいます", "てしまう · 礼貌形（完成或遗憾）"],
  ["てしまった", "てしまう · 过去（做完了/不小心做了）"],
  ["てしまう", "てしまう · 补助动词（完成或遗憾）"],
  ["てください", "てください · 请做……"],
  ["てほしい", "てほしい · 希望对方做……"],
  ["てもいい", "てもいい · 可以做……"],
  ["てはいけませんでした", "てはいけません · 礼貌过去禁止"],
  ["てはいけなかった", "てはいけない · 过去禁止"],
  ["てはいけません", "てはいけません · 礼貌禁止"],
  ["てはいけない", "てはいけない · 禁止做……"],
  ["てはなりません", "てはならない · 书面礼貌禁止"],
  ["てはならない", "てはならない · 书面禁止"],
  ["てはだめです", "てはだめ · 礼貌禁止"],
  ["てはだめ", "てはだめ · 口语禁止"],
  ["てわいけませんでした", "てはいけません · 礼貌过去禁止"],
  ["てわいけなかった", "てはいけない · 过去禁止"],
  ["てわいけません", "てはいけません · 礼貌禁止"],
  ["てわいけない", "てはいけない · 禁止做……"],
  ["てわなりません", "てはならない · 书面礼貌禁止"],
  ["てわならない", "てはならない · 书面禁止"],
  ["てわだめです", "てはだめ · 礼貌禁止"],
  ["てわだめ", "てはだめ · 口语禁止"],
  ["ちゃいけませんでした", "てはいけませんでした · 口语礼貌过去禁止"],
  ["ちゃいけなかった", "てはいけなかった · 口语过去禁止"],
  ["ちゃいけません", "てはいけません · 口语礼貌禁止"],
  ["ちゃいけない", "てはいけない · 口语禁止"],
  ["ちゃなりません", "てはなりません · 口语礼貌禁止"],
  ["ちゃならない", "てはならない · 口语禁止"],
  ["ちゃだめです", "てはだめ · 口语礼貌禁止"],
  ["ちゃだめ", "てはだめ · 口语禁止"],
  ["てもらいたい", "てもらう · 愿望（想请人帮忙做）"],
  ["てもらいました", "てもらう · 礼貌过去（请人为自己做）"],
  ["てもらいます", "てもらう · 礼貌形（请人为自己做）"],
  ["てもらった", "てもらう · 过去（请人为自己做）"],
  ["てもらう", "てもらう · 补助动词（请人为自己做）"],
  ["てくれました", "てくれる · 礼貌过去（别人为我做）"],
  ["てくれます", "てくれる · 礼貌形（别人为我做）"],
  ["てくれた", "てくれる · 过去（别人为我做）"],
  ["てくれる", "てくれる · 补助动词（别人为我做）"],
  ["てあげました", "てあげる · 礼貌过去（为别人做）"],
  ["てあげます", "てあげる · 礼貌形（为别人做）"],
  ["てあげた", "てあげる · 过去（为别人做）"],
  ["てあげる", "てあげる · 补助动词（为别人做）"],
  ["ていただきました", "ていただく · 自谦过去（承蒙对方做）"],
  ["ていただきます", "ていただく · 自谦形（请对方做）"],
  ["ていただく", "ていただく · 自谦补助动词"],
  ["てある", "てある · 动作结果的存续"],
  ["てあります", "てある · 礼貌存续状态"],
  ["てあった", "てある · 过去存续状态"],
  ["ちゃった", "てしまった · 口语中的完成或遗憾"],
  ["ちゃう", "てしまう · 口语中的完成或遗憾"],
  ["とく", "ておく · 口语缩约（事先做好）"],
  ["といた", "ておいた · 口语缩约（事先做好了）"],
];

const GODAN_I = "いきぎしちにびみり";
const GODAN_U = "うくぐすつぬぶむる";
const GODAN_A = "わかがさたなばまら";
const GODAN_E = "えけげせてねべめれ";
const GODAN_O = "おこごそとのぼもろ";

function addTeOrTaBase(root, voiced, label, push) {
  if (!root) return;
  if (voiced) {
    if (root.endsWith("ん")) {
      const stem = root.slice(0, -1);
      if (stem) for (const c of "むぶぬ") push(stem + c, V5, label);
    }
    if (root.endsWith("い")) {
      const stem = root.slice(0, -1);
      if (stem) push(stem + "ぐ", V5, label);
    }
    return;
  }
  if (root.endsWith("っ")) {
    const stem = root.slice(0, -1);
    if (stem) {
      if (/[行い]$/.test(stem)) push(stem + "く", V5, label);
      for (const c of "うつる") push(stem + c, V5, label);
    }
  }
  if (root.endsWith("い")) {
    const stem = root.slice(0, -1);
    if (stem) push(stem + "く", V5, label);
  }
  if (root.endsWith("し")) {
    const stem = root.slice(0, -1);
    push(stem + "する", VS, label);
    if (stem) push(stem + "す", V5, label);
  }
  if (root === "き") push("くる", VK, label);
  if (root === "来") push("来る", VK, label);
  push(root + "る", V1, label);
}

function addMasuStemBase(root, label, push) {
  if (!root) return;
  const last = root.at(-1);
  const k = GODAN_I.indexOf(last);
  if (k >= 0) push(root.slice(0, -1) + GODAN_U[k], V5, label);
  if (root.endsWith("し")) push(root.slice(0, -1) + "する", VS, label);
  if (root === "き") push("くる", VK, label);
  if (root === "来") push("来る", VK, label);
  push(root + "る", V1, label);
}

function addNaiStemBase(root, label, push) {
  if (!root) return;
  const last = root.at(-1);
  const k = GODAN_A.indexOf(last);
  if (k >= 0) push(root.slice(0, -1) + GODAN_U[k], V5, label);
  if (root.endsWith("し")) push(root.slice(0, -1) + "する", VS, label);
  if (root === "こ") push("くる", VK, label);
  if (root === "来") push("来る", VK, label);
  push(root + "る", V1, label);
}

function addLiteraryNegBase(root, label, push) {
  if (!root) return;
  addNaiStemBase(root, label, push);
  if (root === "せ") push("する", VS, label);
  else if (root.endsWith("せ") && root.length > 1) {
    push(root.slice(0, -1) + "する", VS, label);
  }
}

function stepDeinflect(state) {
  const { term: q, mask, depth = 0 } = state;
  const next = [];
  const push = (term, nextMask, note) => {
    if (!term || term === q) return;
    next.push({ term, mask: nextMask, note });
  };

  // 1. Obligation / negative-te / negative-conditional wrappers -> ない form
  //    Evaluated BEFORE TE_AUX so obligation forms (〜なくてはいけなかった / 〜なくちゃいけません)
  //    always resolve to 必须 at depth=1 and are never hijacked by prohibition (〜てはいけない).
  if (mask & (ANY_V | ADJI)) {
    for (const [end, note] of [
      ["なければなりませんでした", "なければならない · 礼貌过去必须"],
      ["なければならなかった", "なければならない · 过去必须"],
      ["なければなりません", "なければならない · 必须"],
      ["なければならない", "なければならない · 必须"],
      ["なければいけませんでした", "なければいけない · 礼貌过去必须"],
      ["なければいけなかった", "なければいけない · 过去必须"],
      ["なければいけません", "なければいけない · 必须"],
      ["なければいけない", "なければいけない · 必须"],
      ["なくてはなりませんでした", "なくてはならない · 礼貌过去必须"],
      ["なくてはならなかった", "なくてはならない · 过去必须"],
      ["なくてはなりません", "なくてはならない · 必须"],
      ["なくてはならない", "なくてはならない · 必须"],
      ["なくてはいけませんでした", "なくてはいけない · 礼貌过去必须"],
      ["なくてはいけなかった", "なくてはいけない · 过去必须"],
      ["なくてはいけません", "なくてはいけない · 必须"],
      ["なくてはいけない", "なくてはいけない · 必须"],
      ["なくてわなりませんでした", "なくてはならない · 礼貌过去必须"],
      ["なくてわならなかった", "なくてはならない · 过去必须"],
      ["なくてわなりません", "なくてはならない · 必须"],
      ["なくてわならない", "なくてはならない · 必须"],
      ["なくてわいけませんでした", "なくてはいけない · 礼貌过去必须"],
      ["なくてわいけなかった", "なくてはいけない · 过去必须"],
      ["なくてわいけません", "なくてはいけない · 必须"],
      ["なくてわいけない", "なくてはいけない · 必须"],
      ["なければ", "なければ · 否定条件（如果不）"],
      ["なくてもかまいませんでした", "なくてもかまわない · 礼貌过去（不做也无妨）"],
      ["なくてもかまいません", "なくてもかまわない · 礼貌（不做也无妨）"],
      ["なくてもかまわなかった", "なくてもかまわない · 过去（不做也无妨）"],
      ["なくてもかまわない", "なくてもかまわない · 不做也无妨"],
      ["なくてもいいです", "なくてもいい · 礼貌（可以不做）"],
      ["なくてもいい", "なくてもいい · 可以不做"],
      ["なくてもよい", "なくてもよい · 可以不做"],
      ["ないでください", "ないでください · 请不要"],
      ["ないで", "ないで · 不做……而"],
    ]) {
      if (q.endsWith(end) && q.length > end.length) {
        push(q.slice(0, -end.length) + "ない", ANY_V | ADJI, note);
      }
    }
    for (const [end, note] of [
      ["なくちゃいけませんでした", "なくてはいけない · 口语礼貌过去必须"],
      ["なくちゃいけなかった", "なくてはいけない · 口语过去必须"],
      ["なくちゃいけません", "なくてはいけない · 口语礼貌必须"],
      ["なくちゃいけない", "なくてはいけない · 口语必须"],
      ["なくちゃなりませんでした", "なくてはならない · 口语礼貌过去必须"],
      ["なくちゃならなかった", "なくてはならない · 口语过去必须"],
      ["なくちゃなりません", "なくてはならない · 口语礼貌必须"],
      ["なくちゃならない", "なくてはならない · 口语必须"],
      ["なくちゃ", "なくてはいけない · 口语必须"],
      ["なきゃいけませんでした", "なければいけない · 口语礼貌过去必须"],
      ["なきゃいけなかった", "なければいけない · 口语过去必须"],
      ["なきゃいけません", "なければいけない · 口语礼貌必须"],
      ["なきゃいけない", "なければいけない · 口语必须"],
      ["なきゃなりませんでした", "なければならない · 口语礼貌过去必须"],
      ["なきゃならなかった", "なければならない · 口语过去必须"],
      ["なきゃなりません", "なければならない · 口语礼貌必须"],
      ["なきゃならない", "なければならない · 口语必须"],
      ["なきゃ", "なければならない · 口语必须"],
    ]) {
      if (q.endsWith(end) && q.length > end.length) {
        push(q.slice(0, -end.length) + "ない", ANY_V | ADJI, note);
      }
    }
  }

  // 2. Auxiliary chains on て / で form (deinflect to stem + て/で for next step)
  if (mask & ANY_V) {
    for (const [end, note] of TE_AUX) {
      if (q.endsWith(end) && q.length > end.length) {
        const root = q.slice(0, -end.length);
        // Never misclassify negative obligation (〜なくては〜 / 〜なくてわ〜 / 〜なくちゃ〜) as prohibition (〜てはいけない).
        if (
          (end.startsWith("ては") || end.startsWith("てわ") || end.startsWith("ちゃ")) &&
          root.endsWith("なく")
        ) {
          continue;
        }
        push(root + "て", ANY_V, note);
      }
      const voicedEnd = end
        .replace(/^て/, "で")
        .replace(/^ちゃ/, "じゃ")
        .replace(/^と/, "ど");
      if (voicedEnd !== end && q.endsWith(voicedEnd) && q.length > voicedEnd.length) {
        const root = q.slice(0, -voicedEnd.length);
        push(root + "で", V5, note);
      }
    }
  }

  // 3. Polite ます endings (outermost surface inflection only: polite ます never
  //    conjugates into Godan potential 〜ませる or sits inside inner verb inflections).
  if (depth === 0 && (mask & ANY_V)) {
    for (const [end, note] of [
      ["ませんでした", "礼貌过去否定"],
      ["ましたら", "礼貌条件（如果……之后）"],
      ["ましたり", "礼貌列举（……等等）"],
      ["ました", "礼貌过去"],
      ["まして", "礼貌连接（……并且）"],
      ["ません", "礼貌否定"],
      ["ましょうか", "礼貌提议（ましょうか）"],
      ["ましょう", "礼貌劝诱（ましょう）"],
      ["ませんか", "礼貌邀请（ませんか）"],
      ["ます", "礼貌形"],
    ]) {
      if (q.endsWith(end) && q.length > end.length) {
        addMasuStemBase(q.slice(0, -end.length), note, push);
      }
    }
  }

  // 4. Desiderative たい (treat as i-adjective -> masu stem)
  if (mask & ANY_V) {
    for (const [end, note] of [
      ["たくなかった", "愿望过去否定（不想做）"],
      ["たかった", "愿望过去（想做）"],
      ["たくない", "愿望否定（不想做）"],
      ["たくて", "愿望连接"],
      ["たい", "愿望（想做）"],
    ]) {
      if (q.endsWith(end) && q.length > end.length) {
        addMasuStemBase(q.slice(0, -end.length), note, push);
      }
    }
  }

  // 5. Plain て / た / たら / たり (voiced & unvoiced)
  if (mask & ANY_V) {
    for (const [end, voiced, note] of [
      ["たら", false, "たら · 条件（如果/……之后）"],
      ["だら", true, "たら · 条件（如果/……之后）"],
      ["たり", false, "たり · 列举动作"],
      ["だり", true, "たり · 列举动作"],
      ["た", false, "た形 · 过去或完成"],
      ["だ", true, "た形 · 过去或完成"],
      ["て", false, "て形 · 动作连接"],
      ["で", true, "て形 · 动作连接"],
    ]) {
      if (q.endsWith(end) && q.length > end.length) {
        addTeOrTaBase(q.slice(0, -end.length), voiced, note, push);
      }
    }
  }

  // 6. Negative ない / なかった / なくて & literary negation (ざるを得ない / ずに / ぬ)
  if (mask & ANY_V) {
    for (const [end, note] of [
      ["なかった", "过去否定"],
      ["なくて", "否定连接"],
      ["ない", "否定"],
    ]) {
      if (q.endsWith(end) && q.length > end.length) {
        addNaiStemBase(q.slice(0, -end.length), note, push);
      }
    }
    for (const [end, note] of [
      ["ざるを得ませんでした", "ざるを得ない · 礼貌过去（不得不）"],
      ["ざるをえませんでした", "ざるを得ない · 礼貌过去（不得不）"],
      ["ざるを得ません", "ざるを得ない · 礼貌（不得不）"],
      ["ざるをえません", "ざるを得ない · 礼貌（不得不）"],
      ["ざるを得なかった", "ざるを得ない · 过去（不得不）"],
      ["ざるをえなかった", "ざるを得ない · 过去（不得不）"],
      ["ざるを得ない", "ざるを得ない · 不得不"],
      ["ざるをえない", "ざるを得ない · 不得不"],
      ["ざる", "ざる · 书面否定连体形"],
      ["ずにはいられなかった", "ずにはいられない · 过去（禁不住）"],
      ["ずにはいられない", "ずにはいられない · 禁不住"],
      ["ずにはおかない", "ずにはおかない · 必定……"],
      ["ずに", "ずに · 不做……而（书面）"],
      ["ず", "ず · 书面否定"],
      ["ぬ", "ぬ · 书面/古语否定"],
    ]) {
      if (q.endsWith(end) && q.length > end.length) {
        const root = q.slice(0, -end.length);
        // Protect basic kana nouns (ちず/かず/まず/きず/くず/きぬ) from false single-kana ず/ぬ deinflection.
        if (
          (end === "ず" || end === "ぬ") &&
          !(root.length >= 2 || root === "せ" || root === "こ" || /\p{Script=Han}/u.test(root))
        ) {
          continue;
        }
        addLiteraryNegBase(root, note, push);
      }
    }
    // N3-N2 progressive / impossibility / apprehension (つつある / っこない / かねない / かねる)
    for (const [end, note] of [
      ["つつありました", "つつある · 礼貌过去（当时正在逐渐）"],
      ["つつあります", "つつある · 礼貌（正在逐渐）"],
      ["つつあった", "つつある · 过去（当时正在逐渐）"],
      ["つつある", "つつある · 正在逐渐……"],
      ["つつ", "つつ · 一边……一边 / 尽管……"],
      ["っこありませんでした", "っこない · 礼貌过去（绝不可能）"],
      ["っこありません", "っこない · 礼貌（绝不可能）"],
      ["っこなかった", "っこない · 过去（绝不可能）"],
      ["っこない", "っこない · 绝不可能"],
      ["かねませんでした", "かねない · 礼貌过去（很可能造成不良后果）"],
      ["かねません", "かねない · 礼貌（很可能造成不良后果）"],
      ["かねなかった", "かねない · 过去（差点/很可能）"],
      ["かねない", "かねない · 很可能（造成不良后果）"],
      ["かねました", "かねる · 礼貌过去（难以做到）"],
      ["かねます", "かねる · 礼貌（难以做到）"],
      ["かねた", "かねる · 过去（难以做到）"],
      ["かねる", "かねる · 难以做到"],
    ]) {
      if (q.endsWith(end) && q.length > end.length) {
        addMasuStemBase(q.slice(0, -end.length), note, push);
      }
    }
    // N2 negative volition / conjecture (〜まい)
    if (q.endsWith("まい") && q.length > 2) {
      const root = q.slice(0, -2);
      const note = "まい · 否定意志/推量（绝不/恐怕不）";
      if (root.length >= 2 && GODAN_U.includes(root.at(-1))) {
        push(root, ANY_V, note);
      }
      if (root.length >= 2 || /\p{Script=Han}/u.test(root)) {
        push(root + "る", V1, note);
      }
      if (root === "す" || root === "し") {
        push("する", VS, note);
      } else if (root.length >= 3 && (root.endsWith("す") || root.endsWith("し"))) {
        push(root.slice(0, -1) + "する", VS, note);
      }
      if (root === "こ" || root === "き") push("くる", VK, note);
      if (root === "来") push("来る", VK, note);
    }
  }

  // 7. i-adjective inflections (including 良い/いい irregular よく〜/よかっ〜)
  if (mask & ADJI) {
    for (const [end, note] of [
      ["くありませんでした", "形容词礼貌过去否定"],
      ["くありません", "形容词礼貌否定"],
      ["くなかった", "形容词过去否定"],
      ["かったら", "形容词条件"],
      ["かった", "形容词过去式"],
      ["くない", "形容词否定"],
      ["くて", "形容词て形"],
      ["ければ", "形容词假定（如果）"],
    ]) {
      if (q.endsWith(end) && q.length > end.length) {
        const stem = q.slice(0, -end.length);
        push(stem + "い", ADJI, note);
        if (stem === "よ") push("いい", ADJI, note);
      }
    }
  }

  // 8. na-adjective & copula inflections (きれいじゃなかった / 静かだった / 元気ではありませんでした)
  if (mask & ADJNA) {
    for (const [end, note] of [
      ["ではありませんでした", "礼貌过去否定"],
      ["じゃありませんでした", "口语礼貌过去否定"],
      ["ではありません", "礼貌否定"],
      ["じゃありません", "口语礼貌否定"],
      ["ではなかった", "过去否定"],
      ["じゃなかった", "口语过去否定"],
      ["ではない", "否定"],
      ["じゃない", "口语否定"],
      ["だったら", "条件（如果是）"],
      ["でした", "礼貌过去"],
      ["だった", "过去式"],
      ["です", "礼貌判断"],
    ]) {
      if (q.endsWith(end) && q.length > end.length) {
        const stem = q.slice(0, -end.length);
        if (stem.length >= 2 || /\p{Script=Han}/u.test(stem)) {
          push(stem, ADJNA, note);
        }
      }
    }
  }

  // 9. Causative-passive / passive / potential / causative (recurse back to V1/V5/VK/VS!)
  if (mask & V1) {
    if (q === "させられる") {
      push("する", VS, "使役被动");
    } else if (q.endsWith("させられる") && q.length > 5) {
      const stem = q.slice(0, -5);
      if (stem === "こ") push("くる", VK, "使役被动");
      else if (stem === "来") push("来る", VK, "使役被动");
      else {
        push(stem + "る", V1, "使役被动");
        push(stem + "する", VS, "使役被动");
      }
    }
    if (q.endsWith("せられる") && q.length > 4) {
      const stem = q.slice(0, -4);
      const k = GODAN_A.indexOf(stem.at(-1));
      if (k >= 0) push(stem.slice(0, -1) + GODAN_U[k], V5, "使役被动");
    }
    if (q === "される") {
      push("する", VS, "被动");
    } else if (q.endsWith("される") && q.length > 3) {
      const stem = q.slice(0, -3);
      const k = GODAN_A.indexOf(stem.at(-1));
      if (k >= 0) push(stem.slice(0, -1) + GODAN_U[k], V5, "使役被动");
      push(stem + "する", VS, "被动");
    }
    if (q.endsWith("られる") && q.length > 3) {
      const stem = q.slice(0, -3);
      if (stem === "こ") push("くる", VK, "可能或被动");
      else if (stem === "来") push("来る", VK, "可能或被动");
      else push(stem + "る", V1, "可能或被动");
    }
    if (q.endsWith("れる") && q.length > 2) {
      const stem = q.slice(0, -2);
      const k = GODAN_A.indexOf(stem.at(-1));
      if (k >= 0) push(stem.slice(0, -1) + GODAN_U[k], V5, "被动");
    }
    if (q === "させる") {
      push("する", VS, "使役");
    } else if (q.endsWith("させる") && q.length > 3) {
      const stem = q.slice(0, -3);
      if (stem === "こ") push("くる", VK, "使役");
      else if (stem === "来") push("来る", VK, "使役");
      else {
        push(stem + "る", V1, "使役");
        push(stem + "する", VS, "使役");
      }
    }
    if (q.endsWith("せる") && q.length > 2) {
      const stem = q.slice(0, -2);
      const k = GODAN_A.indexOf(stem.at(-1));
      if (k >= 0) push(stem.slice(0, -1) + GODAN_U[k], V5, "使役");
    }
    // Kana compound auxiliary verb 〜きれる (e.g. 持ちきれる / 持ちきれっこない -> 持ち切る / 持つ)
    if (q.endsWith("きれる") && q.length > 3) {
      const stem = q.slice(0, -3);
      if (stem.length >= 2 || /\p{Script=Han}/u.test(stem)) {
        push(stem + "切る", V5, "〜切る · 可能形（彻底做完）");
        addMasuStemBase(stem, "〜きる · 可能形（彻底做完）", push);
      }
    }
    // Godan potential form (え段 + る, e.g. 書ける -> 書く, 飲める -> 飲む, 行ける -> 行く).
    // Potential verbs cannot take passive/potential られる (blocks false chains like させられる -> 差す).
    const outerNote = state.reasons?.[0] || "";
    if (
      q.endsWith("る") &&
      q.length >= 2 &&
      outerNote !== "可能或被动" &&
      outerNote !== "被动"
    ) {
      const stem = q.slice(0, -1);
      const k = GODAN_E.indexOf(stem.at(-1));
      if (k >= 0 && stem.length >= 2) {
        push(stem.slice(0, -1) + GODAN_U[k], V5, "可能形");
      }
    }
  }

  // 10. Conditional ば, volitional おう/よう, imperative ろ/こい/しろ
  if (mask & ANY_V) {
    if (q.endsWith("れば") && q.length > 2) {
      const stem = q.slice(0, -2);
      if (stem === "く") push("くる", VK, "假定形（如果）");
      else if (stem === "来") push("来る", VK, "假定形（如果）");
      else if (stem.endsWith("す")) push(stem.slice(0, -1) + "する", VS, "假定形（如果）");
      else push(stem + "る", V1, "假定形（如果）");
    }
    if (q.endsWith("ば") && q.length > 2) {
      const stem = q.slice(0, -1);
      const k = GODAN_E.indexOf(stem.at(-1));
      if (k >= 0) push(stem.slice(0, -1) + GODAN_U[k], V5, "假定形（如果）");
    }
    if (q.endsWith("よう") && q.length > 2) {
      const stem = q.slice(0, -2);
      if (stem === "こ") push("くる", VK, "意向形（……吧）");
      else if (stem === "来") push("来る", VK, "意向形（……吧）");
      else if (stem.endsWith("し")) push(stem.slice(0, -1) + "する", VS, "意向形（……吧）");
      else push(stem + "る", V1, "意向形（……吧）");
    }
    if (q.endsWith("う") && q.length >= 3) {
      const stem = q.slice(0, -1);
      const k = GODAN_O.indexOf(stem.at(-1));
      if (k >= 0) push(stem.slice(0, -1) + GODAN_U[k], V5, "意向形（……吧）");
    }
    if (q.endsWith("ろ") && q.length >= 3) {
      const stem = q.slice(0, -1);
      if (stem.endsWith("し")) push(stem.slice(0, -1) + "する", VS, "命令形");
      else push(stem + "る", V1, "命令形");
    }
  }

  return next;
}

function candidates(q) {
  const best = new Map(); // term -> { hint, depth, mask }
  const setBest = (word, hint, depth, mask) => {
    if (!word) return;
    const prev = best.get(word);
    if (!prev || depth < prev.depth) {
      best.set(word, { hint, depth, mask });
    } else if (depth === prev.depth) {
      prev.mask |= mask;
    }
  };
  if (slang[q]) setBest(slang[q][0], slang[q][1], 0, ANY);
  setBest(q, "", 0, ANY);
  if (q === "ゆっくりと") setBest("ゆっくり", "副词加「と」，表示慢慢地。", 1, ANY);

  const queue = [{ term: q, mask: ANY, reasons: [], depth: 0 }];
  const visited = new Set([`${q}|${ANY}`]);
  const MAX_DEPTH = 4;
  const MAX_TERMS = 38;

  while (queue.length && best.size < MAX_TERMS) {
    const cur = queue.shift();
    if (cur.depth >= MAX_DEPTH) continue;
    for (const step of stepDeinflect(cur)) {
      const reasons = [step.note, ...cur.reasons];
      const hint = reasons.join(" → ");
      const depth = cur.depth + 1;
      setBest(step.term, hint, depth, step.mask);
      const key = `${step.term}|${step.mask}`;
      if (!visited.has(key) && depth < MAX_DEPTH) {
        visited.add(key);
        queue.push({ term: step.term, mask: step.mask, reasons, depth });
      }
    }
  }
  return best;
}

function posCompatible(senses, hint, mask, isSlang) {
  if (!hint || isSlang) return true;
  if (hint.startsWith("副词")) return true;
  const tags = senses.map((x) => x[1] || "").join(" ");
  if (mask === ADJNA) return /形容|名词|副词/.test(tags);
  if (mask === ADJI) return /形容词/.test(tags);
  if (mask & ANY_V) {
    if (!/动词/.test(tags)) return false;
    // Enforce V1/V5/VS/VK when the dictionary entry explicitly specifies a verb class
    // (blocks 五段 知る from matching 一段 して/しない, and 一段 いる from matching いって).
    if (mask !== ANY && (mask & ANY_V) !== ANY_V) {
      let entryMask = 0;
      if (tags.includes("一段动词")) entryMask |= V1;
      if (tags.includes("五段动词")) entryMask |= V5;
      if (tags.includes("サ变动词")) entryMask |= VS;
      if (tags.includes("カ变动词")) entryMask |= VK;
      if (entryMask !== 0 && (entryMask & mask) === 0) return false;
    }
    return true;
  }
  return /动词|形容词/.test(tags);
}

const LEVEL_RANK = { N5: 5, N4: 4, N3: 3, N2: 2, N1: 1 };

function cnMatchTier(senses, query) {
  if (!query || !Array.isArray(senses)) return 0;
  let best = 0;
  for (let i = 0; i < senses.length; i++) {
    const raw = String(senses[i]?.[0] || "");
    const clean = raw.replace(/（[^）]*）|\([^)]*\)/g, "");
    const parts = clean
      .split(/[；，、;]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.includes(query)) {
      return i === 0 ? (parts[0] === query ? 4 : 3) : Math.max(best, 2);
    }
    if (clean.includes(query)) {
      best = Math.max(best, 1);
    }
  }
  return best;
}

function cnCompositeScore(row, senses, query, tier) {
  const tierBase = tier === 4 ? 40 : tier === 3 ? 34 : tier === 2 ? 30 : 12;
  const lv = LEVEL_RANK[row.level] || 0;
  const rank = row.rank ?? 999999;
  const sense0 = String(senses?.[0]?.[0] || "").replace(/（[^）]*）|\([^)]*\)/g, "").trim();
  const startsFirst = tier >= 2 && sense0.startsWith(query) ? 8 : tier === 1 && sense0.startsWith(query) ? 6 : 0;
  const levelBonus = tier >= 2
    ? lv * 6.5 + (lv === 0 && rank >= 500000 ? -6 : 0)
    : lv * 4.5 + (lv === 0 && rank >= 500000 ? -4 : 0);
  const freqBonus = rank < 3000 ? 6 : rank < 15000 ? 3 : 0;
  return tierBase + startsFirst + levelBonus + freqBonus;
}

function search(raw) {
  return run(searchPlan(raw));
}

function* searchPlan(raw) {
  const rawClean = String(raw || "")
    .normalize("NFKC")
    .trim()
    .replace(/[！!？?。]+$/, "");
  const q = normalize(rawClean);
  if (!q) return { items: [] };

  const isRomaji = isRomajiInput(rawClean);
  const pureHan = /^[\p{Script=Han}]+$/u.test(rawClean);
  const singleHan = /^\p{Script=Han}$/u.test(rawClean);
  const hasKana = /[ぁ-ヿ]/.test(rawClean);

  const items = new Map();
  const insert = (rows, hint = "", mask = ANY, depth = 0) => {
    for (const r of rows) {
      if (!items.has(r.id)) {
        const { senses, word, kana } = adapt({
          ...r,
          senses: JSON.parse(r.senses),
          variants: [],
        });
        if (!posCompatible(senses, hint, mask, Boolean(slang[q]))) continue;
        items.set(r.id, {
          id: r.id,
          word,
          kana,
          level: r.level,
          rank: r.rank ?? 999999,
          zh: senses[0][0],
          senses,
          hint,
          depth,
        });
      }
    }
  };

  const matchesCourse = (row) => [row.word, row.kana, row.zh].map(normalize);
  insert(courseEntries.filter((row) => matchesCourse(row).includes(q)));

  const requests = [["contrast", rawClean]];
  if (priority.has(q)) requests.push(["word", priority.get(q)]);

  const candMap = candidates(q);
  // If Romaji query could map to katakana long vowel ー (e.g. koohii / kōhī -> こーひー), add fallback candidate.
  if (isRomaji) {
    const lv = longVowelFallback(q);
    if (lv && !candMap.has(lv)) {
      candMap.set(lv, { hint: "", depth: 0, mask: ANY });
    }
  }

  // Keep total SQL batch comfortably below Android/Rust 128-query cap.
  const matches = [];
  const MAX_BATCH = 96;
  for (const [term, meta] of candMap) {
    if (requests.length >= MAX_BATCH) break;
    const matchWord = term === q ? rawClean : term;
    requests.push(["exact", term, 0, matchWord]);
    matches.push({ term, hint: meta.hint, mask: meta.mask, depth: meta.depth, root: false });
    if (term.length >= 4 && term.endsWith("する") && requests.length < MAX_BATCH) {
      const root = term.slice(0, -2);
      requests.push(["exact", root, 0, root]);
      matches.push({
        term: root,
        hint: "する 动词 · " + (meta.hint || "名词接する"),
        mask: ANY,
        depth: meta.depth,
        root: true,
      });
    }
  }
  // Omitted trailing long vowel in Romaji (e.g. ohayo -> おはよう, arigato -> ありがとう, honto -> ほんとう).
  const hasRomajiLongTail =
    isRomaji &&
    q.length >= 2 &&
    /[おこそとのほもよろをごぞどぼぽょ]$/.test(q) &&
    requests.length < MAX_BATCH;
  if (hasRomajiLongTail) {
    const longQ = q + "う";
    requests.push(["exact", longQ, 0, longQ]);
  }
  requests.push(["exact", rawClean, 1, rawClean]);
  const hasSingleHanPrefix = singleHan && requests.length < MAX_BATCH;
  if (hasSingleHanPrefix) {
    requests.push(["prefix", q, q + "\u{10ffff}"]);
  }
  // Simplified Chinese -> Japanese Shinjitai expansion (e.g. 卖->売, 听->聞/聴, 馆->館, 语->語)
  const jpVariants = pureHan ? expandCnToJp(rawClean).slice(0, 2) : [];
  const jpVariantRequests = [];
  for (const variant of jpVariants) {
    if (requests.length + 2 > MAX_BATCH) break;
    requests.push(["exact", variant, 0, variant]);
    if (singleHan) {
      requests.push(["prefix", variant, variant + "\u{10ffff}"]);
      jpVariantRequests.push({ variant, hasPrefix: true });
    } else {
      jpVariantRequests.push({ variant, hasPrefix: false });
    }
  }

  const [[contrast], ...results] = yield requests;
  if (priority.has(q)) insert(results.shift());

  const exactBuckets = [];
  const deinflectedRows = [];
  for (const m of matches) {
    const rows = results.shift();
    if (!m.hint) {
      if (contrast) exactBuckets.push(rows.filter((r) => r.word === rawClean));
      else exactBuckets.push(rows);
    } else if (!m.root && slang[q]) {
      insert(rows.slice(0, 1), m.hint, m.mask, m.depth);
    } else {
      for (const r of rows) deinflectedRows.push({ r, m });
    }
  }

  const romajiLongTailRows = hasRomajiLongTail ? results.shift() || [] : [];
  const cnRowsRaw = results.shift() || [];
  const singleHanPrefixRows = hasSingleHanPrefix ? results.shift() || [] : [];
  const jpVariantRows = [];
  for (const vr of jpVariantRequests) {
    const exactV = results.shift() || [];
    const prefixV = vr.hasPrefix ? results.shift() || [] : [];
    for (const r of [...exactV, ...prefixV]) {
      if (r && r.word?.includes(vr.variant)) jpVariantRows.push({ r, variant: vr.variant });
    }
  }

  // Process CN (kind=1) matches with runtime bracket-tag pollution filter & composite JLPT+tier ranking.
  const cnScored = [];
  for (const r of cnRowsRaw) {
    const senses = JSON.parse(r.senses);
    const tier = cnMatchTier(senses, rawClean);
    if (tier === 0) continue; // Filter out pure parenthetical domain tags like （动物）/（电话）/（电脑）/（音乐）
    const score = cnCompositeScore(r, senses, rawClean, tier);
    cnScored.push({ r, senses, tier, score });
  }
  cnScored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.tier !== a.tier) return b.tier - a.tier;
    const la = LEVEL_RANK[a.r.level] || 0;
    const lb = LEVEL_RANK[b.r.level] || 0;
    if (lb !== la) return lb - la;
    return (a.r.rank ?? 999999) - (b.r.rank ?? 999999);
  });

  // Rank Shinjitai-mapped JP hits (e.g. 卖->売る, 馆->館/図書館, 语->語) so common JLPT words surface cleanly.
  const shinjitaiRanked = [];
  if (jpVariantRows.length) {
    const seenV = new Set();
    for (const { r, variant } of jpVariantRows) {
      if (seenV.has(r.id)) continue;
      seenV.add(r.id);
      const exactMatch = r.word === variant ? 3 : r.word.startsWith(variant) ? 2 : 1;
      const lv = LEVEL_RANK[r.level] || 0;
      const shortVerbOrWord = r.word.length <= 2 ? 2 : 0;
      shinjitaiRanked.push({ r, exactMatch, lv, shortVerbOrWord });
    }
    shinjitaiRanked.sort((a, b) => {
      if (b.lv !== a.lv) return b.lv - a.lv;
      if (b.exactMatch !== a.exactMatch) return b.exactMatch - a.exactMatch;
      if (b.shortVerbOrWord !== a.shortVerbOrWord) return b.shortVerbOrWord - a.shortVerbOrWord;
      return (a.r.rank ?? 999999) - (b.r.rank ?? 999999);
    });
  }

  const flatExact = exactBuckets.flat();
  const singleHanStandalone = [];
  const singleHanCompounds = [];
  if (singleHan) {
    const seenKanjiIds = new Set();
    const kanjiCandidates = [
      ...flatExact,
      ...singleHanPrefixRows,
      ...courseEntries.filter((row) => row.word.includes(rawClean)),
    ];
    for (const r of kanjiCandidates) {
      if (!r || seenKanjiIds.has(r.id) || !r.word?.includes(rawClean)) continue;
      seenKanjiIds.add(r.id);
      if (r.word === rawClean) singleHanStandalone.push(r);
      else singleHanCompounds.push(r);
    }
    const rankKanjiRow = (a, b) => {
      const la = LEVEL_RANK[a.level] || 0;
      const lb = LEVEL_RANK[b.level] || 0;
      if (lb !== la) return lb - la;
      const sa = a.word.startsWith(rawClean) ? 1 : 0;
      const sb = b.word.startsWith(rawClean) ? 1 : 0;
      if (sb !== sa) return sb - sa;
      return (a.rank ?? 999999) - (b.rank ?? 999999);
    };
    singleHanStandalone.sort(rankKanjiRow);
    singleHanCompounds.sort(rankKanjiRow);
  }
  const hasSingleHanCompounds =
    singleHan && (singleHanStandalone.length > 0 || singleHanCompounds.length > 0);
  const singleHanHasJlpt =
    singleHanStandalone.some((r) => LEVEL_RANK[r.level] > 0) ||
    singleHanCompounds.some((r) => LEVEL_RANK[r.level] > 0);

  if (contrast) {
    // When a curated Chinese-to-Japanese contrast group matches (e.g. 便宜->安い, 安静->静か, 走->歩く),
    // present the curated contrast entries first so false-friend N1/unranked Japanese homographs
    // (便宜[N1]=便利, 安静[N1]=静养, 走[-]=赛跑) don't bury the primary Chinese translation.
    const ids = JSON.parse(contrast.ids);
    const related = yield [...ids.map((id) => ["word", id]), ["exact", q, 0, rawClean]];
    const contrastRows = related
      .slice(0, ids.length)
      .flat()
      .map((r, idx) => ({ r, idx }))
      .sort((a, b) => {
        const la = LEVEL_RANK[a.r.level] || 0;
        const lb = LEVEL_RANK[b.r.level] || 0;
        return lb !== la ? lb - la : a.idx - b.idx;
      })
      .map((x) => x.r);
    insert(contrastRows);
    if (hasSingleHanCompounds) {
      insert(singleHanStandalone);
      insert(singleHanCompounds);
    }
    insert(flatExact);
    insert(related.slice(ids.length).flat());
  } else if (hasSingleHanCompounds && singleHanHasJlpt) {
    insert(singleHanStandalone);
    insert(singleHanCompounds);
    insert(flatExact);
    insert(cnScored.map((x) => x.r));
  } else if (pureHan && (cnScored.length || shinjitaiRanked.length)) {
    const topCn = cnScored[0];
    const topCnLevel = topCn ? (LEVEL_RANK[topCn.r.level] || 0) : 0;
    const strongExact = [];
    const weakExact = [];
    for (const r of flatExact) {
      const senses = JSON.parse(r.senses);
      const exactTier = cnMatchTier(senses, rawClean);
      const lv = LEVEL_RANK[r.level] || 0;
      const isFalseFriend =
        (topCn &&
          topCnLevel >= 3 &&
          ((exactTier === 0 && lv <= 2) || (lv < topCnLevel && exactTier < topCn.tier))) ||
        (singleHan && lv === 0 && (topCnLevel >= 3 || shinjitaiRanked.some((x) => x.lv >= 3)));
      if (isFalseFriend) weakExact.push(r);
      else strongExact.push(r);
    }
    insert(strongExact);
    // When Simplified Chinese maps to a JLPT Shinjitai entry (e.g. 卖->売る, 馆->館) and CN top hit is unranked
    // (like archaic ひさぐ or ワード), surface top JLPT Shinjitai candidates ahead of unranked CN hits.
    const topShinjitaiJlpt = shinjitaiRanked.filter((x) => x.lv >= 3).map((x) => x.r);
    const cnJlpt = cnScored.filter((x) => (LEVEL_RANK[x.r.level] || 0) >= 3 || x.score >= 54).map((x) => x.r);
    const cnRest = cnScored.filter((x) => !((LEVEL_RANK[x.r.level] || 0) >= 3 || x.score >= 54)).map((x) => x.r);
    if (cnJlpt.length) {
      insert(cnJlpt);
      insert(topShinjitaiJlpt);
    } else {
      insert(topShinjitaiJlpt);
    }
    insert(cnRest);
    insert(shinjitaiRanked.map((x) => x.r));
    insert(weakExact);
  } else if (hasSingleHanCompounds) {
    insert(singleHanStandalone);
    insert(singleHanCompounds);
    insert(flatExact);
    insert(cnScored.map((x) => x.r));
  } else {
    const promoteLongTail =
      hasRomajiLongTail &&
      romajiLongTailRows.some((r) => LEVEL_RANK[r.level] > 0) &&
      !flatExact.some((r) => LEVEL_RANK[r.level] > 0);
    if (promoteLongTail) {
      const rankedLong = [...romajiLongTailRows].sort((a, b) => {
        const la = LEVEL_RANK[a.level] || 0;
        const lb = LEVEL_RANK[b.level] || 0;
        if (lb !== la) return lb - la;
        return (a.rank ?? 999999) - (b.rank ?? 999999);
      });
      insert(rankedLong);
    }
    insert(flatExact);
  }

  // Insert deinflected results ranked so primary headwords & true dictionary roots
  // (headword match + higher JLPT + better frequency rank) beat rare kanji variants (e.g. 行る->やる)
  // and unranked derived/kana homographs (e.g. mattemasu -> 待つ[N5] before まう[-]).
  if (deinflectedRows.length) {
    const headScore = (r, term) => {
      if (/\p{Script=Han}/u.test(term)) return r.word === term ? 2 : 0;
      return r.word === term || r.kana === term ? 2 : 0;
    };
    const verbFit = (r, m) => {
      if (!m.root) return 2;
      return /动词/.test(r.senses) ? 1 : 0;
    };
    deinflectedRows.sort((a, b) => {
      const ha = headScore(a.r, a.m.term);
      const hb = headScore(b.r, b.m.term);
      if (hb !== ha) return hb - ha;
      const va = verbFit(a.r, a.m);
      const vb = verbFit(b.r, b.m);
      if (vb !== va) return vb - va;
      const la = LEVEL_RANK[a.r.level] || 0;
      const lb = LEVEL_RANK[b.r.level] || 0;
      if (lb !== la) return lb - la;
      const ra = a.r.rank ?? 999999;
      const rb = b.r.rank ?? 999999;
      if (ra !== rb) return ra - rb;
      return a.m.depth - b.m.depth;
    });
    for (const { r, m } of deinflectedRows) {
      insert([r], m.hint, m.mask, m.depth);
    }
  }

  if (!pureHan || contrast) {
    insert(cnScored.map((x) => x.r));
  }

  // Prefix expansion when fewer than 12 hits (skip prefix pollution when a deinflected verb already matched).
  const hasDeinflectedHit = [...items.values()].some((x) => Boolean(x.hint));
  if (items.size < 12 && !hasDeinflectedHit) {
    insert(
      courseEntries.filter((row) =>
        matchesCourse(row).some((term) => term.startsWith(q)),
      ),
    );
    const rows = hasSingleHanPrefix
      ? singleHanPrefixRows
      : (yield [["prefix", q, q + "\u{10ffff}"]])[0];
    if (pureHan) {
      insert(
        rows.filter(
          (r) =>
            r.word.startsWith(rawClean) ||
            cnMatchTier(JSON.parse(r.senses), rawClean) > 0,
        ),
      );
    } else {
      insert(rows);
    }
  }

  // Restrict expensive full-table `senses` scan to pure Chinese (Han-only, no kana) queries.
  if (!items.size && /\p{Script=Han}/u.test(rawClean) && !hasKana) {
    const [rows] = yield [["senses", rawClean]];
    insert(rows);
  }

  return {
    items: [...items.values()].slice(0, 24).map(({ id, word, kana, level, zh, hint }) => ({
      id,
      word,
      kana,
      level,
      zh,
      hint,
    })),
    contrast: contrast?.summary,
  };
}

function plan(url) {
  const id = url.searchParams.get("id");
  if (id) return detailPlan(Number(id));
  const q = (url.searchParams.get("q") || "").trim().slice(0, 64);
  return searchPlan(q);
}

function query(url) {
  return run(plan(url));
}

module.exports = { plan, query, search, normalize };
