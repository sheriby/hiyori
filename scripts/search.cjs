const { detailPlan, priority, adapt, courseEntries } = require("./lexicon.cjs");
const { run } = require("./lookup.cjs");
const syllables = {
  shi: "し",
  chi: "ち",
  tsu: "つ",
  fu: "ふ",
  ji: "じ",
  ja: "じゃ",
  ju: "じゅ",
  jo: "じょ",
  wo: "を",
  wa: "わ",
  wi: "うぃ",
  we: "うぇ",
  vu: "ゔ",
  "-": "ー",
};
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
})) {
  [...row].forEach((ch, i) => (syllables[c + "aiueo"[i]] = ch));
  if (c)
    [..."ゃゅょ"].forEach(
      (ch, i) => (syllables[c + "y" + "auo"[i]] = row[1] + ch),
    );
}
for (const [c, base] of Object.entries({ sh: "し", ch: "ち", y: "" }))
  [...(c === "y" ? "やゆよ" : "ゃゅょ")].forEach(
    (ch, i) => (syllables[c + "auo"[i]] = base + ch),
  );
function normalize(s) {
  s = s
    .normalize("NFKC")
    .trim()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 96));
  if (!/^[a-zāūēīō '-]+$/i.test(s)) return s;
  let r = s
      .toLowerCase()
      .replaceAll("ō", "ou")
      .replaceAll("ū", "uu")
      .replaceAll("ā", "aa")
      .replaceAll("ī", "ii")
      .replaceAll("ē", "ee")
      .replaceAll(" ", ""),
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
    const k = [3, 2, 1].map((n) => r.slice(0, n)).find((t) => syllables[t]);
    if (!k) return s;
    out += syllables[k];
    r = r.slice(k.length);
  }
  return out;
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
function candidates(q) {
  const a = new Map();
  const add = (word, hint) => {
    if (word && !a.has(word)) a.set(word, hint);
  };
  if (slang[q]) add(...slang[q]);
  add(q, "");
  if (q === "ゆっくりと") add("ゆっくり", "副词加「と」，表示慢慢地。");
  for (const [end, note] of [
    ["ている", "ている · 正在进行或状态持续"],
    ["てる", "ている 的口语缩约"],
    ["ていた", "ていた · 过去的进行或状态"],
    ["ています", "ています · 礼貌的进行或状态"],
    ["ちゃった", "てしまった · 口语中的完成或遗憾"],
    ["た", "た形 · 过去或完成"],
    ["て", "て形 · 动作连接"],
  ]) {
    for (const [tail, base] of [
      ["っ", "うつる"],
      ["い", "く"],
      ["し", "す"],
      ["", "る"],
      ["ん", "むぶぬ"],
      ["い", "ぐ"],
    ]) {
      const voiced = base === "むぶぬ" || base === "ぐ";
      const suffix =
        tail +
        (voiced
          ? end
              .replace(/^て/, "で")
              .replace(/^た/, "だ")
              .replace(/^ちゃ/, "じゃ")
          : end);
      if (!q.endsWith(suffix)) continue;
      const root = q.slice(0, -suffix.length);
      if (!root) continue;
      if (tail === "し") add(root + "する", note);
      if (tail === "っ" && /[行い]$/.test(root)) add(root + "く", note);
      if (tail === "" && root === "き") add("くる", note);
      for (const c of base) add(root + c, note);
    }
  }
  for (const [end, hint] of Object.entries({
    ませんでした: "礼貌过去否定",
    ました: "礼貌过去",
    ません: "礼貌否定",
    ます: "礼貌形",
    たい: "愿望",
    たくない: "不想做",
    なかった: "过去否定",
    ない: "否定",
    なくて: "否定连接",
    られる: "可能或被动",
    させる: "使役",
    かった: "形容词过去式",
    くない: "形容词否定",
    くなかった: "形容词过去否定",
  })) {
    if (!q.endsWith(end) || q === end) continue;
    const r = q.slice(0, -end.length);
    if (hint.startsWith("形容词")) {
      add(r + "い", hint);
      continue;
    }
    const neg = /^な/.test(end),
      row = neg ? "わかがさたなばまら" : "いきぎしちにびみり";
    const k = row.indexOf(r.at(-1));
    if (k >= 0) add(r.slice(0, -1) + "うくぐすつぬぶむる"[k], hint);
    if (r.endsWith("し")) add(r.slice(0, -1) + "する", hint);
    if (r === (neg ? "こ" : "き")) add("くる", hint);
    add(r + "る", hint);
  }
  return a;
}
function termIsVerb(hint) {
  return !hint.startsWith("副词") && !hint.startsWith("する");
}
function search(raw) {
  return run(searchPlan(raw));
}
function* searchPlan(raw) {
  const q = normalize(raw.replace(/[！!？?。]+$/, ""));
  if (!q) return { items: [] };
  const items = new Map();
  const insert = (rows, hint = "") => {
    for (const r of rows)
      if (!items.has(r.id)) {
        const { senses, word, kana } = adapt({
          ...r,
          senses: JSON.parse(r.senses),
          variants: [],
        });
        if (
          hint &&
          termIsVerb(hint) &&
          !slang[q] &&
          !senses.some((x) => /动词|形容词/.test(x[1]))
        )
          continue;
        items.set(r.id, {
          id: r.id,
          word,
          kana,
          level: r.level,
          zh: senses[0][0],
          hint,
        });
      }
  };
  const matchesCourse = row => [row.word,row.kana,row.zh].map(normalize);
  insert(courseEntries.filter(row=>matchesCourse(row).includes(q)));
  const requests = [["contrast", raw]];
  if (priority.has(q)) requests.push(["word", priority.get(q)]);
  const matches = [];
  for (const [term, hint] of candidates(q)) {
    requests.push(["exact", term, 0, term]);
    matches.push({ hint });
    if (term.length > 2 && term.endsWith("する")) {
      const root = term.slice(0, -2);
      requests.push(["exact", root, 0, root]);
      matches.push({ hint: "する 动词 · " + (hint || "名词接する"), root: true });
    }
  }
  requests.push(["exact", raw, 1, raw]);
  const [[contrast], ...results] = yield requests;
  if (priority.has(q)) insert(results.shift());
  for (const { hint, root } of matches) {
    const rows = results.shift();
    if (!hint && contrast) insert(rows.filter((r) => r.word === raw));
    else insert(!root && slang[q] && hint ? rows.slice(0, 1) : rows, hint);
  }
  if (contrast) {
    const ids = JSON.parse(contrast.ids);
    const related = yield [...ids.map((id) => ["word", id]), ["exact", q, 0, q]];
    insert(related.flat());
  }
  insert(results.shift());
  if (items.size < 12) {
    insert(courseEntries.filter(row=>matchesCourse(row).some(term=>term.startsWith(q))));
    const [rows] = yield [["prefix", q, q + "\u{10ffff}"]];
    insert(rows);
  }
  if (!items.size && /\p{Script=Han}/u.test(q)) {
    const [rows] = yield [["senses", raw]];
    insert(rows);
  }
  return {
    items: [...items.values()].slice(0, 24),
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
