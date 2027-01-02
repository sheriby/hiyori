// Generic cumulative-level ruby annotator for N5 / N4 / N3 / N2 manuscripts.
// Loads word stems from prerequisite levels plus level-specific extra words and overrides.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const load = (file) => fs.readFileSync(path.join(root, file), "utf8");

const LEVEL_WORD_SOURCES = {
  N5: [["data/words.js", "N5_WORDS"]],
  N4: [
    ["data/words.js", "N5_WORDS"],
    ["data/n4.js", "N4_WORDS"],
  ],
  N3: [
    ["data/words.js", "N5_WORDS"],
    ["data/n4.js", "N4_WORDS"],
    ["data/advanced.js", "N3_WORDS"],
  ],
  N2: [
    ["data/words.js", "N5_WORDS"],
    ["data/n4.js", "N4_WORDS"],
    ["data/advanced.js", "N3_WORDS"],
    ["data/advanced.js", "N2_WORDS"],
  ],
};

const kDigit = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
const kRead = ["", "いち", "に", "さん", "よん", "ご", "ろく", "なな", "はち", "きゅう"];
function kanjiNum(n) {
  if (n === 100) return "百";
  if (n < 10) return kDigit[n];
  const t = Math.floor(n / 10);
  const u = n % 10;
  return (t > 1 ? kDigit[t] : "") + "十" + (u ? kDigit[u] : "");
}
function numPrefix(n) {
  const t = Math.floor(n / 10);
  if (t === 0) return "";
  return (t > 1 ? kRead[t] : "") + "じゅう";
}

function addCounters(forms, suffix, unitMap, overrides = {}) {
  for (let n = 1; n <= 100; n++) {
    const key = kanjiNum(n) + suffix;
    if (overrides[n]) {
      forms.set(key, overrides[n]);
      continue;
    }
    if (n === 100) {
      if (unitMap[100]) forms.set(key, unitMap[100]);
      continue;
    }
    const u = n % 10;
    const base =
      u === 0
        ? (Math.floor(n / 10) > 1 ? kRead[Math.floor(n / 10)] : "") +
          (unitMap[10] || "じゅう" + unitMap.def)
        : numPrefix(n) + (unitMap[u] || kRead[u] + unitMap.def);
    forms.set(key, base);
  }
}

const SHARED_READINGS = `
一番:いちばん 日記:にっき 礼:れい １年:いちねん ２年:にねん ３年:さんねん １組:いちくみ ２組:にくみ ３組:さんくみ 一組:いちくみ 二組:にくみ 三組:さんくみ
山崎:やまさき 山田:やまだ 田中:たなか 山本:やまもと 木村:きむら 鈴木:すずき 森:もり 星野:ほしの 木下:きのした 星川:ほしかわ 星川高校:ほしかわこうこう 高校:こうこう
部:ぶ 部室:ぶしつ 部長:ぶちょう 先輩:せんぱい 見学:けんがく 入部:にゅうぶ 本屋:ほんや 映写機:えいしゃき 上映会:じょうえいかい 上映:じょうえい 交換会:こうかんかい 交換:こうかん 原画展:げんがてん 原画:げんが 読書会:どくしょかい 写生会:しゃせいかい 写生:しゃせい 同好会:どうこうかい 展示会:てんじかい 映画会:えいがかい 音楽会:おんがくかい 発表会:はっぴょうかい 美術部:びじゅつぶ 美術:びじゅつ 道具:どうぐ 古本:ふるほん 窓口:まどぐち
来賓:らいひん 館長:かんちょう 東口:ひがしぐち 西口:にしぐち 南口:みなみぐち 北口:きたぐち 駅前:えきまえ 案内:あんない 舞台:ぶたい 展示:てんじ 開場:かいじょう 海辺:うみべ 活動:かつどう 遠足:えんそく 発表:はっぴょう 絵本:えほん 風呂:ふろ 広場:ひろば 公民館:こうみんかん 施設:しせつ 音響:おんきょう
男の子:おとこのこ 女の子:おんなのこ 大学生:だいがくせい 小学生:しょうがくせい 中学生:ちゅうがくせい 高校生:こうこうせい 主人公:しゅじんこう 祖母:そぼ 祖父:そふ 地域:ちいき
本当:ほんとう 当日:とうじつ 第一:だいいち 第二:だいに 第三:だいさん 第四:だいよん 大変:たいへん 大切:たいせつ 大事:だいじ 親切:しんせつ 面白:おもしろ 今回:こんかい 実際:じっさい 決定:けってい 変更:へんこう 了解:りょうかい 印刷:いんさつ 到着:とうちゃく 参加:さんか 候補:こうほ 状況:じょうきょう 記録用:きろくよう 記録:きろく 時刻表:じこくひょう 週末:しゅうまつ 気持ち:きもち 歌詞:かし 値段:ねだん 料金:りょうきん 以上:いじょう 以内:いない 以下:いか 大歓迎:だいかんげい
壁:かべ 波:なみ 線:せん 鍵:かぎ 展:てん 別:べつ 気:き 子:こ 用:よう 機:き 発:はつ 済:すみ 未:み 覧:らん 受:う 増:ふ 描:か 変:か 決:き 喜:よろこ 頑張:がんば 確:たし 助:たす 破:やぶ 直:なお 伝:つた 作品:さくひん 体験:たいけん 企画:きかく 意見:いけん 理由:りゆう 目印:めじるし 来客:らいきゃく 校内:こうない 表:ひょう 他:ほか 祝:いわ 香:かお 比:くら 誘:さそ 季節:きせつ
何階:なんがい 何時間:なんじかん 何時:なんじ 何色:なにいろ 何分:なんぷん 何人:なんにん 何回:なんかい 何本:なんぼん 何票:なんびょう 何歳:なんさい 何冊:なんさつ 何枚:なんまい 何杯:なんばい 何番:なんばん 何月:なんがつ 何日:なんにち 何曜日:なんようび 何:なに 一つ:ひとつ 二つ:ふたつ 三つ:みっつ 四つ:よっつ 五つ:いつつ 六つ:むっつ 七つ:ななつ 八つ:やっつ 九つ:ここのつ
一時:いちじ 二時:にじ 三時:さんじ 四時:よじ 五時:ごじ 六時:ろくじ 七時:しちじ 八時:はちじ 九時:くじ 十時:じゅうじ 十一時:じゅういちじ 十二時:じゅうにじ 半:はん
一月:いちがつ 二月:にがつ 三月:さんがつ 四月:しがつ 五月:ごがつ 六月:ろくがつ 七月:しちがつ 八月:はちがつ 九月:くがつ 十月:じゅうがつ 十一月:じゅういちがつ 十二月:じゅうにがつ
十一日:じゅういちにち 十二日:じゅうににち 十三日:じゅうさんにち 十四日:じゅうよっか 十五日:じゅうごにち 十六日:じゅうろくにち 十七日:じゅうしちにち 十八日:じゅうはちにち 十九日:じゅうくにち 二十一日:にじゅういちにち 二十二日:にじゅうににち 二十三日:にじゅうさんにち 二十四日:にじゅうよっか 二十五日:にじゅうごにち 二十六日:にじゅうろくにち 二十七日:にじゅうしちにち 二十八日:にじゅうはちにち 二十九日:にじゅうくにち 三十日:さんじゅうにち 三十一日:さんじゅういちにち
1日:ついたち 2日:ふつか 3日:みっか 4日:よっか 5日:いつか 6日:むいか 7日:なのか 8日:ようか 9日:ここのか 10日:とおか 11日:じゅういちにち 12日:じゅうににち 13日:じゅうさんにち 14日:じゅうよっか 15日:じゅうごにち 16日:じゅうろくにち 17日:じゅうしちにち 18日:じゅうはちにち 19日:じゅうくにち 20日:はつか 21日:にじゅういちにち 22日:にじゅうににち 23日:にじゅうさんにち 24日:にじゅうよっか 25日:にじゅうごにち 26日:にじゅうろくにち 27日:にじゅうしちにち 28日:にじゅうはちにち 29日:にじゅうくにち 30日:さんじゅうにち 31日:さんじゅういちにち
二日間:ふつかかん 三日間:みっかかん 四日間:よっかかん 五日間:いつかかん 一週間:いっしゅうかん 二週間:にしゅうかん 三週間:さんしゅうかん 一か月:いっかげつ
予約表:よやくひょう 飯:はん 弁当:べんとう 間:あいだ 合:あ 約束:やくそく 月:つき 週:しゅう 週間:しゅうかん 一度:いちど 願:ねが 一日:いちにち 日:ひ
茶:ちゃ 会計:かいけい 円:えん 金:かね 釣:つ 屋:や 菓子:かし 土産:みやげ 毎月:まいつき 毎年:まいとし
二十:にじゅう 三十:さんじゅう 四十:よんじゅう 五十:ごじゅう 六十:ろくじゅう 七十:ななじゅう 八十:はちじゅう 九十:きゅうじゅう 二百:にひゃく 三百:さんびゃく 四百:よんひゃく 五百:ごひゃく 六百:ろっぴゃく 七百:ななひゃく 八百:はっぴゃく 九百:きゅうひゃく
百円:ひゃくえん 百五十円:ひゃくごじゅうえん 二百円:にひゃくえん 二百五十円:にひゃくごじゅうえん 三百円:さんびゃくえん 三百五十円:さんびゃくごじゅうえん 四百円:よんひゃくえん 四百五十円:よんひゃくごじゅうえん 五百円:ごひゃくえん 五百五十円:ごひゃくごじゅうえん 六百円:ろっぴゃくえん 六百五十円:ろっぴゃくごじゅうえん 七百円:ななひゃくえん 七百五十円:ななひゃくごじゅうえん 八百円:はっぴゃくえん 八百五十円:はっぴゃくごじゅうえん 九百円:きゅうひゃくえん 九百五十円:きゅうひゃくごじゅうえん
千円:せんえん 二千円:にせんえん 三千円:さんぜんえん 四千円:よんせんえん 五千円:ごせんえん 六千円:ろくせんえん 七千円:ななせんえん 八千円:はっせんえん 九千円:きゅうせんえん 一万円:いちまんえん 二万円:にまんえん 三万円:さんまんえん
貸出:かしだし 停:てい 換:か 計画:けいかく 客:きゃく 選:えら 一袋:ひとふくろ 二袋:ふたふくろ 前日:ぜんじつ 火:か 字:じ 約:やく 有料:ゆうりょう 裏:うら 順番:じゅんばん 自由:じゆう 置:お 日本語:にほんご 日本:にほん 英語:えいご 中国語:ちゅうごくご 注文:ちゅうもん 十個:じゅっこ 韓国:かんこく
話:はなし 来:き 分:わ 後:あと 遅:おそ 閉:し 開:あ 入:はい 着:き 降:ふ 少:すこ 止:と 一:ひと 二:ふた 三:みっ 行:い 辛:から 足:あし 方:かた 嫌:いや
`.trim();

const VARIANTS = {
  曲: [[/^(?:が[るりっられろ]|げ)/, "ま"]],
  何: [[/^(?:です|だ|の|と|でも|でもない|でしょう|だろう)/, "なん"]],
  変: [[/^(?:な|だ|です|に)/, "へん"]],
  急: [[/^に/, "きゅう"]],
  来: [
    [/^る|^れ/, "く"],
    [/^な|^られ|^させ|^よう|^い/, "こ"],
  ],
  着: [[/^[いきくか]/, "つ"]],
  話: [[/^[すしさせそ]/, "はな"]],
  後: [[/^ろ/, "うし"]],
  入: [[/^れ/, "い"]],
  遅: [[/^れ/, "おく"]],
  少: [[/^な/, "すく"]],
  出: [
    [/^[さしすせ]/, "だ"],
    [/^([るてたよなれ]|られ|させ)/, "で"],
  ],
  足: [[/^り/, "た"]],
  消: [[/^え/, "き"]],
  上: [[/^(が[らりるれろっ]|げ)/, "あ"]],
  下: [
    [/^さ/, "くだ"],
    [/^(が[らりるれろっ]|げ)/, "さ"],
  ],
  楽: [[/^し/, "たの"]],
  嫌: [[/^い/, "きら"]],
  鳴: [[/^い|^き|^く/, "な"]],
  熱: [[/^い|^く|^かっ/, "あつ"]],
  空: [[/^い[てた]|^き|^く|^か/, "あ"]],
  終: [[/^わ/, "お"]],
  光: [[/^[らりるれろっ]/, "ひか"]],
  温: [[/^(た|か)/, "あたた"]],
  表: [[/^[わすしさせそ]/, "あらわ"]],
  済: [[/^[まみむめもん]/, "す"]],
  重: [
    [/^ね/, "かさ"],
    [/^(い|く|かっ|さ)/, "おも"],
  ],
  細: [
    [/^か/, "こま"],
    [/^(い|く|かっ|め)/, "ほそ"],
  ],
};

function createAnnotator({ level = "N5", extraWords = [], overrides = {} } = {}) {
  const sources = LEVEL_WORD_SOURCES[level] || LEVEL_WORD_SOURCES.N5;
  const wordRows = [];
  for (const [srcIdx, [file, varName]] of sources.entries()) {
    const arr = vm.runInNewContext(load(file) + ";" + varName);
    for (const row of arr) wordRows.push([row[0], row[1], srcIdx]);
  }
  const n5WordsPath = path.join(root, "docs/n5/v4/words.md");
  if (fs.existsSync(n5WordsPath)) {
    for (const m of fs
      .readFileSync(n5WordsPath, "utf8")
      .matchAll(/^\| `X\d{3}` \| [^|]+ \| ([^|]+) \| ([^|]+) \|/gm)) {
      wordRows.push([m[1].trim(), m[2].trim(), 0]);
    }
  }
  const v4Extras = [
    ["曲", "きょく"], ["開始", "かいし"], ["体育館", "たいいくかん"],
    ["佐藤", "さとう"], ["伊藤", "いとう"], ["桜", "さくら"],
    ["１階", "いっかい"], ["２階", "にかい"], ["３階", "さんがい"],
    ["売り場", "うりば"], ["土", "ど"], ["腕時計", "うでどけい"],
    ["限定", "げんてい"], ["放課後", "ほうかご"], ["特に", "とくに"],
    ["新刊", "しんかん"], ["一対一", "いったいいち"], ["今度", "こんど"],
    ["京都", "きょうと"], ["寺", "てら"], ["お腹", "おなか"],
    ["渇く", "かわく"], ["渇き", "かわき"], ["受付", "うけつけ"],
    ["職員室", "しょくいんしつ"], ["袋", "ふくろ"], ["館内", "かんない"],
    ["寝坊", "ねぼう"], ["苦手", "にがて"], ["浴び", "あび"],
    ["絶対", "ぜったい"], ["無理", "むり"], ["酒", "さけ"],
    ["払う", "はらう"], ["払わ", "はらわ"], ["払い", "はらい"],
    ["任せ", "まかせ"], ["祭り", "まつり"], ["資料", "しりょう"],
    ["無料", "むりょう"], ["市民", "しみん"], ["交流会", "こうりゅうかい"],
    ["返却", "へんきゃく"], ["初心者", "しょしんしゃ"], ["将来", "しょうらい"],
    ["朝日", "あさひ"], ["普通形", "ふつうけい"], ["敬体", "けいたい"],
    ["必ず", "かならず"], ["役に立", "やくにた"], ["試食", "ししょく"],
    ["皆様", "みなさま"], ["拾う", "ひろう"], ["拾い", "ひろい"],
    ["息", "いき"], ["氷", "こおり"], ["自動販売機", "じどうはんばいき"],
    ["今学期", "こんがっき"], ["連れ", "つれ"], ["引っ越し", "ひっこし"],
    ["階", "かい"], ["場", "ば"], ["予定", "よてい"], ["越", "こ"],
    ["腹", "なか"], ["利用", "りよう"], ["役", "やく"],
    ["一年生", "いちねんせい"], ["二年生", "にねんせい"], ["三年生", "さんねんせい"],
    ["青空", "あおぞら"], ["中間", "ちゅうかん"], ["住所", "じゅうしょ"],
    ["間違", "まちが"], ["一晩", "ひとばん"], ["店長", "てんちょう"],
    ["初夏", "しょか"],
    ["４月", "しがつ"], ["５月", "ごがつ"], ["６月", "ろくがつ"],
    ["１８日", "じゅうはちにち"], ["１９日", "じゅうくにち"],
    ["２０日", "はつか"], ["２４日", "にじゅうよっか"], ["２５日", "にじゅうごにち"],
    ["寄", "よ"], ["当番", "とうばん"], ["年齢", "ねんれい"], ["恋愛", "れんあい"],
    ["窓際", "まどぎわ"], ["秘密", "ひみつ"], ["戻", "もど"], ["最後", "さいご"],
    ["最初", "さいしょ"], ["夕", "ゆう"], ["白衣", "はくい"], ["逆", "ぎゃく"],
    ["砂", "すな"], ["預", "あず"], ["名札", "なふだ"], ["電子", "でんし"],
    ["材料", "ざいりょう"], ["正解", "せいかい"], ["敬語", "けいご"],
    ["失礼", "しつれい"], ["何個", "なんこ"], ["飾", "かざ"], ["競争", "きょうそう"],
    ["星", "ほし"], ["豆", "まめ"], ["十秒", "じゅうびょう"],
    ["表紙", "ひょうし"], ["集合", "しゅうごう"], ["午前中", "ごぜんちゅう"],
    ["心羽", "こはね"], ["柚葉", "ゆずは"], ["美織", "みおり"], ["七瀬", "ななせ"],
    ["上海", "しゃんはい"], ["急に", "きゅうに"], ["変", "へん"],
    ["目覚まし", "めざまし"], ["委員長", "いいんちょう"], ["北海道", "ほっかいどう"],
    ["図書委員長", "としょいいんちょう"], ["落とし物", "おとしもの"], ["講座", "こうざ"],
    ["仲間", "なかま"], ["新メンバー", "しんメンバー"], ["事務室", "じむしつ"],
    ["気象", "きしょう"], ["健康", "けんこう"], ["思い出", "おもいで"],
  ];
  for (const [jp, kana] of v4Extras) wordRows.push([jp, kana, 0]);
  for (const ew of extraWords) {
    if (Array.isArray(ew)) wordRows.push([ew[0], ew[1], 99]);
    else if (ew && ew.jp && ew.kana) wordRows.push([ew.jp, ew.kana, 99]);
  }

  const forms = new Map();
  if (level === "N5") {
    for (const [jpRaw, kanaRaw] of wordRows) {
      const jp = String(jpRaw || "");
      const kana = String(kanaRaw || "");
      if (!jp || !kana) continue;
      const m = jp.match(/^([一-龯々]+)([ぁ-ん]*)$/u);
      if (m && kana.endsWith(m[2])) {
        forms.set(m[1], kana.slice(0, kana.length - m[2].length));
        continue;
      }
      // Also register explicit v4Extras/extraWords with digits, medial okurigana, or katakana tails
      // (e.g. １階, ２０日, 売り場, 落とし物, 変な, 急に, 新メンバー)
      if (/^[0-9０-９一-龯々]/.test(jp) && /[一-龯々]/.test(jp)) {
        forms.set(jp, kana);
      }
    }
  } else {
    // For N4/N3/N2:
    // 1. Seed verified JMdict+MeCab multi-char lexicon first (highest accuracy for compounds & inflections).
    const lexPath = path.join(__dirname, "ruby-lexicon.json");
    if (fs.existsSync(lexPath)) {
      const lex = JSON.parse(fs.readFileSync(lexPath, "utf8"));
      for (const [k, v] of Object.entries(lex)) {
        if (k && v) forms.set(k, v);
      }
    }
    // 2. Register full kanji+okurigana surfaces & multi-kanji words from course vocab;
    //    for single-kanji keys, ONLY seed pure-kanji nouns (never okurigana verb/adj stems like 温->ぬる, 上->あ, 出->だ).
    for (const [jpRaw, kanaRaw, srcIdx] of wordRows) {
      const jp = String(jpRaw || "");
      const kana = String(kanaRaw || "");
      if (!jp || !kana) continue;
      if (/[一-龯々]/.test(jp) && jp.length >= 2 && (!forms.has(jp) || srcIdx === 99)) {
        forms.set(jp, kana);
      }
      const m = jp.match(/^([一-龯々]+)([ぁ-ん]*)$/u);
      if (m && kana.endsWith(m[2])) {
        const stem = m[1];
        const stemKana = kana.slice(0, kana.length - m[2].length);
        if (!stemKana) continue;
        if (stem.length >= 2) {
          if (!forms.has(stem) || srcIdx === 99) forms.set(stem, stemKana);
        } else if (m[2].length === 0 && !forms.has(stem)) {
          // Seed pure-kanji standalone 1-char nouns (no okurigana verbs/adjs) across N5..level;
          // annotate() guards against matching adjacent to another kanji.
          forms.set(stem, stemKana);
        }
      }
    }
  }

  addCounters(forms, "人", { def: "にん", 4: "よにん", 7: "ななにん", 10: "じゅうにん", 100: "ひゃくにん" }, { 1: "ひとり", 2: "ふたり", 14: "じゅうよにん", 24: "にじゅうよにん" });
  addCounters(forms, "歳", { def: "さい", 1: "いっさい", 8: "はっさい", 10: "じゅっさい", 100: "ひゃくさい" }, { 20: "はたち" });
  addCounters(forms, "票", { def: "ひょう", 1: "いっぴょう", 3: "さんびょう", 4: "よんひょう", 6: "ろっぴょう", 8: "はっぴょう", 10: "じゅっぴょう", 100: "ひゃっぴょう" });
  addCounters(forms, "本", { def: "ほん", 1: "いっぽん", 3: "さんぼん", 6: "ろっぽん", 8: "はっぽん", 10: "じゅっぽん", 100: "ひゃっぽん" });
  addCounters(forms, "冊", { def: "さつ", 1: "いっさつ", 8: "はっさつ", 10: "じゅっさつ", 100: "ひゃくさつ" });
  addCounters(forms, "枚", { def: "まい", 10: "じゅうまい", 100: "ひゃくまい" });
  addCounters(forms, "杯", { def: "はい", 1: "いっぱい", 3: "さんばい", 6: "ろっぱい", 8: "はっぱい", 10: "じゅっぱい", 100: "ひゃっぱい" });
  addCounters(forms, "席", { def: "せき", 1: "いっせき", 8: "はっせき", 10: "じゅっせき", 100: "ひゃくせき" });
  addCounters(forms, "番", { def: "ばん", 10: "じゅうばん", 100: "ひゃくばん" });
  addCounters(forms, "回", { def: "かい", 1: "いっかい", 6: "ろっかい", 8: "はっかい", 10: "じゅっかい", 100: "ひゃっかい" });
  addCounters(forms, "階", { def: "かい", 1: "いっかい", 3: "さんがい", 6: "ろっかい", 8: "はっかい", 10: "じゅっかい" });
  addCounters(forms, "年", { def: "ねん", 4: "よねん", 10: "じゅうねん", 100: "ひゃくねん" });
  addCounters(forms, "分", { def: "ふん", 1: "いっぷん", 3: "さんぷん", 4: "よんぷん", 6: "ろっぷん", 8: "はっぷん", 10: "じゅっぷん" });
  addCounters(forms, "時間", { def: "じかん", 4: "よじかん", 7: "しちじかん", 9: "くじかん", 10: "じゅうじかん" });

  const toFullwidth = (s) =>
    String(s).replace(/[0-9]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0));
  const addArabicMap = (pairs) => {
    for (const [num, suf, rd] of pairs) {
      forms.set(String(num) + suf, rd);
      forms.set(toFullwidth(num) + suf, rd);
    }
  };
  const floorReads = {
    1: "いっかい", 2: "にかい", 3: "さんがい", 4: "よんかい", 5: "ごかい",
    6: "ろっかい", 7: "ななかい", 8: "はっかい", 9: "きゅうかい", 10: "じゅっかい",
  };
  addArabicMap(Object.entries(floorReads).map(([n, r]) => [n, "階", r]));
  const monthReads = {
    1: "いちがつ", 2: "にがつ", 3: "さんがつ", 4: "しがつ", 5: "ごがつ", 6: "ろくがつ",
    7: "しちがつ", 8: "はちがつ", 9: "くがつ", 10: "じゅうがつ", 11: "じゅういちがつ", 12: "じゅうにがつ",
  };
  addArabicMap(Object.entries(monthReads).map(([n, r]) => [n, "月", r]));
  const dayReads = {
    1: "ついたち", 2: "ふつか", 3: "みっか", 4: "よっか", 5: "いつか", 6: "むいか",
    7: "なのか", 8: "ようか", 9: "ここのか", 10: "とおか", 11: "じゅういちにち",
    12: "じゅうににち", 13: "じゅうさんにち", 14: "じゅうよっか", 15: "じゅうごにち",
    16: "じゅうろくにち", 17: "じゅうしちにち", 18: "じゅうはちにち", 19: "じゅうくにち",
    20: "はつか", 21: "にじゅういちにち", 22: "にじゅうににち", 23: "にじゅうさんにち",
    24: "にじゅうよっか", 25: "にじゅうごにち", 26: "にじゅうろくにち", 27: "にじゅうしちにち",
    28: "にじゅうはちにち", 29: "にじゅうくにち", 30: "さんじゅうにち", 31: "さんじゅういちにち",
  };
  addArabicMap(Object.entries(dayReads).map(([n, r]) => [n, "日", r]));
  const minUnit = { 1: "いっぷん", 3: "さんぷん", 4: "よんぷん", 6: "ろっぷん", 8: "はっぷん", 10: "じゅっぷん" };
  for (let n = 1; n <= 59; n++) {
    const u = n % 10;
    const t = Math.floor(n / 10);
    const rd =
      u === 0
        ? (t > 1 ? kRead[t] : "") + "じゅっぷん"
        : (t ? (t > 1 ? kRead[t] : "") + "じゅう" : "") + (minUnit[u] || kRead[u] + "ふん");
    forms.set(String(n) + "分", rd);
    forms.set(toFullwidth(n) + "分", rd);
  }

  // For N4/N3/N2: avoid overriding multi-char lexicon entries with single-kanji stem guesses
  // (like 表:ひょう, 済:すみ, 上:あ, 温:ぬる), while still keeping N5 bit-for-bit identical.
  const SKIP_SINGLE_NON_N5 = new Set([
    "表", "済", "展", "別", "気", "子", "用", "機", "発", "未", "覧", "受", "増", "描", "変",
    "決", "喜", "確", "助", "破", "直", "伝", "他", "祝", "香", "比", "誘", "合", "願", "釣",
    "屋", "停", "換", "選", "置", "来", "分", "遅", "閉", "開", "入", "着", "降", "少", "止",
    "一", "二", "三", "行", "辛", "嫌", "話", "方",
  ]);
  for (const pair of SHARED_READINGS.split(/\s+/)) {
    const [k, v] = pair.split(":");
    if (!k || !v) continue;
    if (level !== "N5" && k.length === 1 && SKIP_SINGLE_NON_N5.has(k)) continue;
    if (level !== "N5" && k === "十分") continue;
    forms.set(k, v);
  }
  if (level !== "N5") {
    forms.delete("開く");
    forms.delete("開ける");
    forms.set("上", "うえ");
    forms.set("下", "した");
    forms.set("中", "なか");
    forms.set("前", "まえ");
    forms.set("後", "あと");
    forms.set("火", "ひ");
    forms.set("光", "ひかり");
    forms.set("私", "わたし");
    forms.set("出", "で");
    forms.set("土", "つち");
    forms.set("木", "き");
    forms.set("水", "みず");
    forms.set("金", "かね");
    forms.set("見", "み");
    forms.set("来", "き");
    forms.set("書", "か");
    forms.set("開", "あ");
    forms.set("十分", "じゅうぶん");
  }
  for (const [k, v] of Object.entries(overrides || {})) {
    forms.set(k, v);
  }

  const keys = [...forms.keys()].sort((a, b) => b.length - a.length);
  const matcher = new RegExp(keys.join("|"), "gu");

  function annotate(text) {
    const input = String(text || "");
    // Pre-compute character coverage so N5 can also refuse splitting unknown multi-kanji
    // compounds (e.g. 講{座|すわ}, 仲{間|あいだ}) while keeping valid adjacent annotated tokens
    // like {三人|さんにん}{分|ぶん} and {一時|いちじ}{着|ちゃく}.
    const covered = new Uint8Array(input.length);
    for (const m of input.matchAll(matcher)) {
      covered.fill(1, m.index, m.index + m[0].length);
    }
    return input.replace(matcher, (word, pos) => {
      const prev = input.slice(0, pos);
      const tail = input.slice(pos + word.length);
      // Disambiguate verb 思い出す (おもいだす) inflections vs noun 思い出 (おもいで).
      if (word.startsWith("思い出")) {
        const rest = word.slice(3) + tail;
        if (/^(?:す|し|さ|せ|そ)/.test(rest)) {
          return "{思|おも}い{出|だ}" + word.slice(3);
        }
        return "{思い出|おもいで}";
      }
      if (word.length === 1 && /[一-龯々]/.test(word)) {
        if (
          level !== "N5" &&
          !(word === "開" && /^[きくいけこか]/.test(tail)) &&
          (/[一-龯々]$/u.test(prev) || /^[一-龯々]/u.test(tail))
        ) {
          return word;
        }
        if (
          level === "N5" &&
          ((pos > 0 && !covered[pos - 1] && /[一-龯々]/.test(input[pos - 1])) ||
            (pos + 1 < input.length && !covered[pos + 1] && /[一-龯々]/.test(input[pos + 1])))
        ) {
          return word;
        }
      }
      let kana = VARIANTS[word]?.find(([regex]) => regex.test(tail))?.[1] || forms.get(word);
      if (level !== "N5" && word === "十分") {
        kana =
          /[0-9０-９一二三四五六七八九十]時$/.test(prev) ||
          /^(?:間|前|後|ほど|くらい|ぐらい|程度|以内|おき|遅れ|前後|弱|強|ばかり)/.test(tail)
            ? "じゅっぷん"
            : "じゅうぶん";
      }
      if (word === "降" && /^り/.test(tail)) {
        kana = /(?:雨|雪)[^。！？]*$/.test(prev) ? "ふ" : "お";
      }
      if (word === "開") {
        if (level === "N5") {
          if (/(?:(?:会|展|会議|カフェ|コーナー|コンサート|ノート|本|」)を(?:いつ)?|曜日に|で|通り|どおり)$/.test(prev) && /^[きくいけこか]/.test(tail)) kana = "ひら";
        } else {
          const nearPrev = prev.slice(-16);
          if (/^け/.test(tail)) {
            kana = /道[がは](?:必ず)?$/.test(prev) ? "ひら" : "あ";
          } else if (/^かれ/.test(tail)) {
            kana = "ひら";
          } else if (
            /^い(?:てい|てる|てま)/.test(tail) ||
            /^かな/.test(tail) ||
            /(?:時から|時まで|はい、)$/.test(prev) ||
            /(?:窓|ドア|カバン|缶|袋|雨戸|引き出し|扉|蓋|口|幕が|支店が)/.test(nearPrev)
          ) {
            kana = "あ";
          } else if (/^[きくいこか]/.test(tail)) {
            kana = "ひら";
          } else {
            kana = "あ";
          }
        }
      }
      if (word === "間" && tail.startsWith("に合")) kana = "ま";
      if (text[pos - 1] === "お" && tail.startsWith("さん")) {
        kana = ({ 父: "とう", 母: "かあ", 兄: "にい", 姉: "ねえ", 祖父: "じい", 祖母: "ばあ" })[word] || kana;
      }
      if (word === "一日" && /月$/.test(prev)) kana = "ついたち";
      if (word === "一" && /^(?:ページ|キロ)/.test(tail)) kana = "いち";
      if (word === "二" && /^(?:ページ|キロ)/.test(tail)) kana = "に";
      if (word === "三" && /^(?:ページ|キロ)/.test(tail)) kana = "さん";
      if (word === "四" && tail.startsWith("コマ")) kana = "よん";
      if (word === "会" && !/^[ういっわえお]/.test(tail)) kana = "かい";
      if (word === "分" && !/^[かけ]/.test(tail)) {
        const dm = prev.match(/([0-9０-９])[\s　]*$/);
        if (dm) {
          const d = dm[1].replace(/[０-９]/, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
          kana = /[134680]/.test(d) ? "ぷん" : "ふん";
        } else {
          kana = "ぶん";
        }
      }
      if (level !== "N5" && word === "光" && tail.startsWith("って") && prev.endsWith("の")) {
        kana = "ひかり";
      }
      if (level !== "N5" && word === "出" && tail.startsWith("そう")) {
        kana = /(?:を|も)$/.test(prev) ? "だ" : "で";
      }
      if (level !== "N5" && word === "末" && prev.endsWith("の")) {
        kana = "すえ";
      }
      if (word === "曲" && !/^(?:が|げ)/.test(tail)) kana = "きょく";
      if (word === "下" && /^り/.test(tail)) kana = "お";
      if (word === "止" && /^(?:み|む|ん|ま(?:な|ず|ぬ|れ|せ))/.test(tail)) kana = "や";
      if (word === "二" && /^、三/.test(tail)) kana = "に";
      if (word.length === 1 && /[0-9０-９]$/.test(prev)) {
        const digitCounter = {
          名: "めい", 月: "がつ", 日: "にち", 時: "じ", 年: "ねん", 円: "えん", 人: "にん",
          枚: "まい", 冊: "さつ", 回: "かい", 階: "かい", 番: "ばん", 点: "てん",
          部: "ぶ", 台: "だい", 秒: "びょう", 歳: "さい", 本: "ほん", 杯: "はい",
          席: "せき", 割: "わり", 行: "ぎょう", 件: "けん", 度: "ど", 週: "しゅう",
          組: "くみ", 章: "しょう", 課: "か", 節: "せつ", 話: "わ", 巻: "かん",
          号: "ごう", 位: "い", 着: "ちゃく",
        };
        if (digitCounter[word]) kana = digitCounter[word];
      }
      if (
        (prev.endsWith("（") || prev.endsWith("(") || prev.endsWith("・")) &&
        (tail.startsWith("）") || tail.startsWith(")") || tail.startsWith("・") || /^[\s　]/.test(tail))
      ) {
        kana = ({ 月: "げつ", 火: "か", 水: "すい", 木: "もく", 金: "きん", 土: "ど", 日: "にち" })[word] || kana;
      }
      if (word === "後" && /(?:分|週間)$/.test(prev)) kana = "ご";
      if (word === "間" && /(?:分|日)$/.test(prev)) kana = "かん";
      if (word === "着" && /(?:時|分|前|駅|口)$/.test(prev)) kana = "ちゃく";
      // For N5, keep existing kanji+okurigana whole-token format (e.g. {五つ|いつつ}),
      // but always strip trailing katakana so <rt> stays pure hiragana (e.g. {新|しん}メンバー).
      if (level === "N5") {
        const kataTail = word.match(/^([0-9０-９一-龯々]+)([ァ-ヶー]+)$/u);
        if (kataTail && kana.endsWith(kataTail[2]) && kana.length > kataTail[2].length) {
          return "{" + kataTail[1] + "|" + kana.slice(0, kana.length - kataTail[2].length) + "}" + kataTail[2];
        }
      } else {
        const surfM = word.match(/^([0-9０-９一-龯々]+)([ぁ-んァ-ヶー]+)$/u);
        if (surfM && kana.endsWith(surfM[2]) && kana.length > surfM[2].length) {
          return "{" + surfM[1] + "|" + kana.slice(0, kana.length - surfM[2].length) + "}" + surfM[2];
        }
        const leadM = word.match(/^([ぁ-んァ-ヶー]+)([一-龯々]+)$/u);
        if (leadM && kana.startsWith(leadM[1]) && kana.length > leadM[1].length) {
          return leadM[1] + "{" + leadM[2] + "|" + kana.slice(leadM[1].length) + "}";
        }
      }
      return "{" + word + "|" + kana + "}";
    });
  }

  return { annotate };
}

module.exports = { createAnnotator };
