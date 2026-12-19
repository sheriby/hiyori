// Pure surface-form grammar highlight extractor for all 81 N5 grammar points (G00..G80).
// Returns exact, non-overlapping character spans in plain(jp) for <mark> rendering.
// No unconditional single-kana fallbacks: when a particle/form cannot be verified, returns [].
// Zero DOM, storage, Vue, or upward layer imports.
import type { TextSpan } from "./n5LessonGrammarMap.ts";

function findAll(text: string, re: RegExp, group = 0): TextSpan[] {
  const flags = re.flags.includes("g") ? re.flags : re.flags + "g";
  const gRe = new RegExp(re.source, flags);
  const spans: TextSpan[] = [];
  let m: RegExpExecArray | null;
  while ((m = gRe.exec(text)) !== null) {
    const val = m[group];
    if (val) {
      const offset = group === 0 ? m.index : m.index + m[0].indexOf(val);
      spans.push({ at: offset, len: val.length });
    }
    if (!m[0].length) gRe.lastIndex++;
  }
  return spans;
}

function findGroupAll(text: string, re: RegExp, group = 1): TextSpan[] {
  const flags = re.flags.includes("g") ? re.flags : re.flags + "g";
  const gRe = new RegExp(re.source, flags);
  const spans: TextSpan[] = [];
  let m: RegExpExecArray | null;
  while ((m = gRe.exec(text)) !== null) {
    const val = m[group];
    if (val) {
      const subIdx = m[0].lastIndexOf(val);
      spans.push({ at: m.index + (subIdx >= 0 ? subIdx : 0), len: val.length });
    }
    if (!m[0].length) gRe.lastIndex++;
  }
  return spans;
}

function mergeSpans(spans: TextSpan[], mergeAdjacent = false): TextSpan[] {
  const valid = spans
    .filter((s) => s.at >= 0 && s.len > 0)
    .sort((a, b) => a.at - b.at || b.len - a.len);
  const out: TextSpan[] = [];
  for (const s of valid) {
    const prev = out[out.length - 1];
    const touches = mergeAdjacent ? s.at <= prev?.at + prev?.len : s.at < prev?.at + prev?.len;
    if (prev && touches) {
      const end = Math.max(prev.at + prev.len, s.at + s.len);
      prev.len = end - prev.at;
    } else if (!prev || s.at >= prev.at + prev.len) {
      out.push({ ...s });
    }
  }
  return out;
}

function hasAny(t: string, re: RegExp): boolean {
  return re.test(t);
}

// Excluded words containing deceptive single kana
const EXCLUDE_WA = [
  "おはよう", "はじめまして", "こんにちは", "こんばんは",
  "はい", "はさみ", "はる", "はな", "はし", "はこ", "はく", "はたらく", "はいる", "はじまる", "はやい", "はれ",
];
const EXCLUDE_GA = [
  "ありがとう", "がっこう", "がいこく", "がんば", "がくせい", "がかり", "がわ", "がっかい",
];
const EXCLUDE_NI = [
  "なに", "なにか", "なにも", "にちよう", "にほん", "にんき", "にぎやか", "にし", "にわ", "にもつ", "にく", "にがい",
  "一緒に", "いっしょに", "すぐに", "本当に", "ほんとうに", "特に", "とくに", "きれいに", "静かに", "元気に", "普通に",
];
const EXCLUDE_DE = [
  "です", "でした", "ですか", "ですね", "ですよ", "でも", "では", "でしょう", "できます", "できる", "できない", "できた", "でんしゃ", "でんき", "でんわ", "でかける", "でる", "でて", "あとで", "後で", "まで", "までに", "自分で", "一人で", "ひとりで",
];
const EXCLUDE_NO = [
  "この", "その", "あの", "どの", "ものの", "きのう", "のむ", "のみ", "のる", "のぼる", "のこる", "のに",
];

function isInExcluded(text: string, idx: number, excludes: string[]): boolean {
  for (const w of excludes) {
    let from = Math.max(0, idx - w.length + 1);
    while (from <= idx) {
      const pos = text.indexOf(w, from);
      if (pos < 0 || pos > idx) break;
      if (idx >= pos && idx < pos + w.length) return true;
      from = pos + 1;
    }
  }
  return false;
}

function particleMatches(
  text: string,
  ch: string,
  excludes: string[],
  allowBefore?: RegExp,
  allowAfter?: RegExp,
): TextSpan[] {
  const out: TextSpan[] = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== ch) continue;
    if (i === 0) continue; // particles never begin a sentence
    if (isInExcluded(text, i, excludes)) continue;
    const prev = text[i - 1];
    const next = text[i + 1] || "";
    if (/[、。？！「」『』（()\s]/.test(prev)) continue;
    if (allowBefore && !allowBefore.test(prev)) continue;
    if (allowAfter && !allowAfter.test(next)) continue;
    out.push({ at: i, len: 1 });
  }
  return out;
}

const KNOWN_TE_VERBS =
  /(?:行っ|買っ|待っ|帰っ|会っ|取っ|立っ|乗っ|座っ|降っ|切っ|作っ|使っ|洗っ|歌っ|持っ|習っ|送っ|走っ|入っ|終わっ|始ま|払っ|もらっ|撮っ|折っ|降っ|売っ|閉ま|曇っ|上がっ|下がっ|書い|聞い|歩い|働い|急い|泳い|引い|脱い|脱ぎ|置い|付い|着い|吹い|鳴い|開い|叩い|磨い|弾い|話し|出し|押し|消し|貸し|直し|渡し|探し|落とし|なくし|読ん|飲ん|遊ん|死ん|飛ん|呼ん|並ん|運ん|食べ|見|起き|寝|来|し|浴び|降り|借り|止め|開け|閉め|付け|つけ|消え|教え|覚え|忘れ|並べ|集め|始め|辞め|やめ|疲れ|出|かけ|かぶっ|はいて|履いて|調べ|迎え|伝え|片付け|助かっ|曲がっ|渡っ|困っ|勝っ|負け|飾っ|決め|引っ越し|続け|答え|間違え|変え|考え|調べ|教え)(?:て|で)/;

type Extractor = (t: string) => TextSpan[];

const RULES: Record<number, Extractor> = {
  // 00 〜は (topic / contrast)
  0: (t) => {
    const out: TextSpan[] = [];
    const comps = findAll(t, /では|には|からは|までは|へは/);
    for (const c of comps) out.push(c);
    const singles = particleMatches(
      t,
      "は",
      [...EXCLUDE_WA, "では", "には", "からは", "までは", "へは"],
    ).filter((s) => {
      // Skip は when part of common word endings or standalone greetings/interjections
      const before = t.slice(Math.max(0, s.at - 4), s.at);
      const after = t[s.at + 1] || "";
      if (after === "ず" || after === "っ") return false;
      // Avoid inside "わたしは" falsely skipping — "わたし" ends with し, fine!
      // Exclude hiragana-only words ending in は inside compound words like やはり / はっきり
      if (before.endsWith("や") && after === "り") return false;
      if (before.endsWith("あ") && after === "は") return false;
      return true;
    });
    // Also skip "は" right after "お" (おはよう) or at sentence/quote start (already handled by i===0 and punct)
    for (const s of singles) {
      if (t[s.at - 1] === "お") continue;
      if (t[s.at - 1] === "わ" && (t[s.at + 1] === "は" || t[s.at + 1] === "っ")) continue;
      out.push(s);
    }
    return mergeSpans(out);
  },

  // 01 〜が (subject / object of likes/ability)
  1: (t) =>
    particleMatches(t, "が", EXCLUDE_GA).filter((s) => {
      const prev = t[s.at - 1] || "";
      const next = t[s.at + 1] || "";
      // Exclude contrastive clause-final が、/ ますが / ですが / ましたが / でしたが
      if (/[、。？！]/.test(next)) return false;
      if ((prev === "す" || prev === "た" || prev === "だ") && (next === "、" || next === " ")) return false;
      // Exclude が inside common nouns/verbs (ながい / あがる / みがく / がんばる / えいが)
      const ctx = t.slice(Math.max(0, s.at - 2), s.at + 3);
      if (/えいが|いがく|おんがく|まんが|てがみ|めがね|ねがい|ちがい|ながい|さがす|あがる|まがる|みがく|はがき|かぎ|つぎ/.test(ctx)) {
        // Wait: えいが / まんが / おんがく etc. contain が INSIDE the word, check exact index
        if (/(?:えい|まん|おん|て|め|ね|ち|な|さ|あ|ま|み|は|い)が/.test(t.slice(Math.max(0, s.at - 2), s.at + 1))) {
          if (t.slice(Math.max(0, s.at - 2), s.at + 1) === "てが" && next === "み") return false;
          if (t.slice(Math.max(0, s.at - 2), s.at + 1) === "えいが") return false;
          if (t.slice(Math.max(0, s.at - 2), s.at + 1) === "まんが") return false;
          if (t.slice(Math.max(0, s.at - 2), s.at + 1) === "おんが" && next === "く") return false;
          if (t.slice(Math.max(0, s.at - 1), s.at + 1) === "めが" && next === "ね") return false;
          if (t.slice(Math.max(0, s.at - 1), s.at + 1) === "はが" && next === "き") return false;
        }
      }
      return true;
    }),

  // 02 〜を
  2: (t) => findAll(t, /を/),

  // 03 〜に (time point)
  3: (t) => findGroupAll(t, /(?:[0-9０-９一二三四五六七八九十]+(?:時|分|日|月|年)|時半|半|(?:月|火|水|木|金|土|日|何)曜日|何時|今度|朝|昼|夜|夕方|春|夏|秋|冬|週末|来週|先週|来月|先月|来年|去年|誕生日|休み|正月|クリスマス)(に)/, 1),

  // 04 〜に (destination / arrival point)
  4: (t) => findGroupAll(t, /(?<![一緒時分半日月年曜日])(に)(?=(?:行|来|帰|着|入|乗|座|戻|出|い|き|かえ|つ|はい|の|すわ|もど))/, 1)
    .filter((s) => !isInExcluded(t, s.at, EXCLUDE_NI) && !/(?:時|分|半|日|月|年|曜日|何時|友達|先生|母|父|兄|姉|弟|妹|さん|くん|ちゃん|買い|見|遊び|食べ|飲み)$/.test(t.slice(Math.max(0, s.at - 3), s.at))),

  // 05 〜に (location of existence / placement)
  5: (t) => findGroupAll(t, /(?:上|下|中|外|前|後|後ろ|隣|そば|近く|間|右|左|角|部屋|机|箱|駅|公園|庭|家|うち|学校|教室|図書館|図書室|池|日本|東京|京都|大阪|名古屋|福岡|北海道|ベッド|棚|本棚|引き出し|冷蔵庫|いす|椅子|壁|床|窓|交差点|ここ|そこ|あそこ|どこ|街|町|店|病院|会社)(に)(?!(?:行|来|帰|着|いっしょ|一緒))/, 1),

  // 06 〜に (target person / recipient / indirect object)
  6: (t) => findGroupAll(t, /(?:さん|くん|ちゃん|先生|先輩|店長|部長|社長|医者|友達|友だち|ともだち|母|父|姉|兄|弟|妹|祖母|祖父|おばあさん|おじいさん|彼|彼女|だれ|誰|私|わたし|僕|ぼく|あなた|みんな|お客さん|客|店員|警察官|お巡りさん|猫|犬|ペット|花|会社|学校|店)(に)/, 1),

  // 07 〜に (frequency per period)
  7: (t) => findGroupAll(t, /(?:週間|か月|ヶ月|ヵ月|日|年|時間|月|回)(に)(?=.*(?:回|日|度|つ|個|枚|冊|本|杯|人|時間))/, 1),

  // 08 〜へ (direction) — ALL occurrences, never falls back to に
  8: (t) =>
    findAll(t, /(?<![、。？！「」『』（()\s])(?:へも|へ)(?!(?:や|ん|た))/).filter(
      (s) => s.at > 0,
    ),

  // 09 〜で (location of action / scope)
  9: (t) => findAll(t, /(?:公園|学校|教室|部屋|家|うち|店|本屋|駅|図書館|図書室|喫茶店|カフェ|レストラン|食堂|コンビニ|スーパー|デパート|銀行|郵便局|病院|会社|オフィス|会議室|庭|外|海|山|川|プール|ジム|東京|京都|大阪|日本|中国|韓国|アメリカ|フランス|世界|クラス|ここ|そこ|あそこ|どこ|一番|1階|2階|3階|会場|商店街|町|街)(で)(?!す|し|は|も)/).map((s) => ({ at: s.at + s.len - 1, len: 1 })),

  // 10 〜で (means / transport / tool / language)
  10: (t) => {
    const out: TextSpan[] = [];
    for (const s of findGroupAll(t, /(?:電車|バス|地下鉄|新幹線|自転車|車|タクシー|飛行機|船|歩き|徒歩|箸|はし|フォーク|スプーン|ナイフ|ペン|鉛筆|ボールペン|えんぴつ|スマホ|携帯|パソコン|カメラ|はさみ|ハサミ|カード|現金|メール|電話|手紙|日本語|英語|中国語|韓国語|フランス語|ローマ字|ひらがな|カタカナ|漢字|声|手|目)(で)(?!す|し|は|も)/, 1)) {
      out.push(s);
    }
    // Also support 歩いて in contrast/example like 駅から家まで歩いて10分です
    if (!out.length) {
      out.push(...findAll(t, /歩いて/));
    }
    return mergeSpans(out);
  },

  // 11 〜と (exhaustive noun list "and")
  11: (t) => findGroupAll(t, /(?:[一-龯々ァ-ヶーa-zA-Z0-9]|つ|パン|ケーキ|りんご|みかん|たまご|コーヒー|うさぎ|ねこ|いぬ|ほん|ペン|ノート|かばん|かさ|くつ|ぼうし|シャツ|つくえ|いす|みず|おちゃ|にく|さかな|やさい|くだもの|これ|それ|あれ|わたし|ぼく|あなた|みんな|月曜日|火曜日|水曜日|木曜日|金曜日|土曜日|日曜日)(と)(?!き|思|おも|言|い[ういまっ]|っ|て|ても|も|こ|り|にかく|ても|なら|すぐ)/, 1)
    .filter((s) => {
      const after = t.slice(s.at + 1, s.at + 4);
      if (/^(?:一緒|いっしょ|会|あ[いう]|話|はな|相談|結婚|約束|同じ)/.test(after)) return false;
      return true;
    }),

  // 12 〜と (together with)
  12: (t) => findGroupAll(t, /(?:さん|くん|ちゃん|先生|先輩|友達|友だち|ともだち|家族|両親|母|父|姉|兄|弟|妹|彼|彼女|だれ|誰|犬|猫|みんな|二人|三人)(と)(?!き|思|おも|言|い(?:う|い|ま|っ(?!しょ))|っ|て|も)|(?<![こっおえ])(と)(?=(?:一緒|いっしょ|会|あ[いう]|話|はな|相談|結婚|約束|戦|遊|あそ|住|すん))/, 1),

  // 13 〜や (non-exhaustive listing)
  13: (t) =>
    mergeSpans([
      ...particleMatches(t, "や", [
        "にぎやか",
        "やすい",
        "やすみ",
        "やさしい",
        "やま",
        "やさい",
        "やめる",
        "やる",
        "やっぱり",
        "やくそく",
        "やっと",
      ]),
      ...findAll(t, /など/),
    ]),

  // 14 〜か (or — ONLY between two options, never word-initial or sentence-final question!)
  14: (t) => {
    const out: TextSpan[] = [];
    for (let i = 1; i < t.length - 1; i++) {
      if (t[i] !== "か") continue;
      const prev = t[i - 1];
      const next = t[i + 1];
      if (/[、。？！「」『』（()\s]/.test(prev) || /[。？！、\s]/.test(next)) continue;
      // Exclude question endings / words like ですか / ますか / でしたか / 何か / 誰か / どこか / これから / かりる / かわいい / から
      if (/(?:す|た)$/.test(prev)) continue;
      if (prev === "ん" && !/[一-龯々ァ-ヶーお茶う]/.test(next)) continue;
      if (/(?:ら|わ|り|る|れ|ろ|え|お|い|ば|さ|し|せ|ぞ|ず|な|ね|の|ま|み|む|め|も|や|ゆ|よ|ぎ|ぐ|げ|ご)/.test(next)) {
        // Still allow common nouns starting with those kana (e.g., かばん, お茶, かりんとう, パンかうどん, コーヒーか紅茶, りんごかみかん, 月曜か火曜)
        if (/^(?:から|かわいい|かれ|かのじょ|かり|かえ|かお|かい|かう|かく|かぐ|かぜ|かた|かぞく|かばん|かべ|かみ|かむ|かよ|かよう|かさ|かな|かね|かの|かぶ)/.test(t.slice(i, i + 4))) continue;
      }
      // Require noun/katakana/kanji/pronoun-like boundary on both sides
      if (
        /[一-龯々ァ-ヶーん茶水酒肉魚パン朝昼夜駅店家今昨明何誰]/.test(prev) &&
        (/[一-龯々ァ-ヶーa-zA-Z0-9お茶う]/.test(next) ||
          (prev === "ン" && next === "ご"))
      ) {
        out.push({ at: i, len: 1 });
      }
    }
    return out;
  },

  // 15 〜も (also)
  15: (t) =>
    particleMatches(t, "も", ["もう", "もし", "もちろん", "もの", "もっ", "もら", "もど", "もく", "もんだい", "いつも", "とても", "もっとも", "ことも", "でも", "どうも", "もしもし", "かも", "つもり", "ともだち", "おもい", "おもう", "きもち", "にもつ", "こども", "のみもの", "たべもの", "くだもの", "かいもの", "おもしろい", "さむい", "おそい"])
      .filter((s) => {
        const prev = t[s.at - 1] || "";
        const next = t[s.at + 1] || "";
        // Avoid inside 何も/誰も/どこへも (G72) unless specifically paired
        if (prev === "何" || prev === "誰" || prev === "ど") return false;
        // Avoid もう/もし/もどる/もくようび
        if (s.at === 0) return false;
        if (next === "ど" || next === "ち" || next === "う" || next === "り") return false;
        return true;
      }),

  // 16 〜の (possession / modification / nominalizer) — excludes この/その/あの/どの and conjunction ので!
  16: (t) =>
    particleMatches(t, "の", EXCLUDE_NO).filter((s) => {
      const prev = t[s.at - 1] || "";
      const next = t[s.at + 1] || "";
      const next2 = t.slice(s.at + 1, s.at + 3);
      if (next === "で" && next2 !== "です" && next2 !== "でし" && next2 !== "では") return false;
      if (next === "に" || (next === "ほ" && t.slice(s.at, s.at + 3) === "のほ")) return false;
      // Exclude もの / きのう / たのしい / のむ / のる
      if (prev === "た" && next === "し") return false;
      if (prev === "き" && next === "う") return false;
      if (prev === "も" && (next === "" || /[、。？！はがをにで]/.test(next))) return false;
      return true;
    }),

  // 17 〜から (starting point — time/place)
  17: (t) => findAll(t, /から(?=[0-9０-９一-龯々]|まで|です|でし|始|はじ|開|あ[いくき])/g).length
    ? findAll(t, /から/)
    : findAll(t, /から/),

  // 18 〜まで (ending point)
  18: (t) => findAll(t, /までに|まで/),

  // 19 〜か (question particle at clause/sentence end)
  19: (t) => findAll(t, /ですか|ませんか|ましょうか|ますか|ましたか|でしたか|でしょうか|(?<=[るたないだす])か(?=[。？！\s]|$)/),

  // 20 〜ね (confirmation / empathy)
  20: (t) => findAll(t, /ですね|ますね|ませんね|ましたね|でしたね|だね|ないね|いいよね|よね|(?<![あ-ん])ね(?=[。？！…\s]|$)|(?<=[いたなるだようえおさしすせそ])ね(?=[。？！…\s]|$)/)
    .filter((s) => !/^(?:ねこ|ねむ|ねる|ねだん|ねつ|ねえ)/.test(t.slice(s.at, s.at + 3))),

  // 21 〜よ (informing / assertion)
  21: (t) => findAll(t, /ですよ|ますよ|ませんよ|ましたよ|でしたよ|だよ|ないよ|いいよ|(?<=[いたなるだようえおさしすせそくぐぶむぬ])よ(?=[。？！…\s]|$)/)
    .filter((s) => !/^(?:よく|よい|よる|よむ|よぶ|ようこそ|よろしく|よかった|よやく)/.test(t.slice(s.at, s.at + 4))),

  // 22 〜より
  22: (t) => findAll(t, /より/),

  // 23 〜の方が〜より
  23: (t) => mergeSpans([...findAll(t, /の方が|のほうが/), ...findAll(t, /より/)]),

  // 24 〜と〜とどちらが
  24: (t) => {
    const q = findAll(t, /どちらが|どっちが|どちら|どっち/);
    if (!q.length) return [];
    const tos = findAll(t, /と(?=[^。？！、]{0,16}(?:と|どちら|どっち))/);
    return mergeSpans([...tos, ...q]);
  },

  // 25 〜の中で〜が一番
  25: (t) => mergeSpans([
    ...findAll(t, /の中で|のなかで/),
    ...findGroupAll(t, /(?:日本|世界|クラス|一年|四季|家族|部屋|学校|お店)(で)(?=.*(?:一番|いちばん))/, 1),
    ...findAll(t, /一番|いちばん/),
  ]),

  // 26 〜です
  26: (t) => findAll(t, /ではありませんでした|じゃありませんでした|ではありません|じゃありません|でした|ですか|ですね|ですよ|です/),

  // 27 〜だ (plain copula — excludes だれ / まだ / だめ / だいじょうぶ / だいがく / ただ!)
  27: (t) => findAll(t, /だと思う|だとおも|だから|だね|だよ|だが|だと|(?<![ま誰たれこただ])だ(?=[。？！、…\s]|$)/)
    .map((s) => ({ at: s.at, len: 1 })),

  // 28 〜ではありません / 〜じゃない
  28: (t) => findAll(t, /ではありませんでした|じゃありませんでした|ではありません|じゃありません|ではないです|じゃないです|ではない|じゃない/),

  // 29 〜でした
  29: (t) => findAll(t, /ではありませんでした|じゃありませんでした|でした/),

  // 30 〜ます (affirmative non-past ONLY — excludes すみません / ました / ませんでした!)
  30: (t) => findAll(t, /ませんでしたが|ませんでした|ました|ません|ます/)
    .filter((s) => {
      const val = t.slice(s.at, s.at + s.len);
      return val === "ます";
    }),

  // 31 〜ません (excludes greeting すみません & longer ませんでした!)
  31: (t) => findAll(t, /ませんでした|ません/)
    .filter((s) => {
      const val = t.slice(s.at, s.at + s.len);
      if (val !== "ません") return false;
      if (t.slice(Math.max(0, s.at - 2), s.at) === "すみ") return false;
      return true;
    }),

  // 32 〜ました (excludes ませんでした)
  32: (t) => findAll(t, /ませんでした|ました/).filter((s) => t.slice(s.at, s.at + s.len) === "ました"),

  // 33 〜ませんでした
  33: (t) => findAll(t, /ませんでした/),

  // 34 〜ない (plain verb negative — excludes い形容词 negatives like くない, and 危ない/少ない/つまらない unless verb)
  34: (t) => findAll(t, /(?:ない|なかった)(?![でくけ])/)
    .filter((s) => {
      const prev = t[s.at - 1] || "";
      if (prev === "く" || prev === "ゃ" || prev === "は" || prev === "危" || prev === "少" || prev === "汚" || prev === "あぶ" || prev === "すく" || prev === "きた" || prev === "つまら") return false;
      return true;
    }),

  // 35 〜た (plain past — excludes polite ました/でした)
  35: (t) => {
    const out: TextSpan[] = [];
    for (const m of findAll(t, /(?:行っ|買っ|待っ|帰っ|会っ|取っ|立っ|乗っ|座っ|降っ|作っ|使っ|洗っ|歌っ|持っ|習っ|送っ|走っ|入っ|終わっ|始まっ|書い|聞い|歩い|働い|急い|泳い|話し|出し|押し|消し|貸し|直し|読ん|飲ん|遊ん|死ん|飛ん|呼ん|食べ|見|起き|寝|来|し|降り|借り|浴び|忘れ|覚え|教え|並べ|集め|始め|やめ|疲れ|調べ|決め|撮っ|くれ|あげ|もらっ)(?:た|だ)/)) {
      out.push(m);
    }
    if (!out.length) {
      out.push(...findAll(t, /(?<![ましかで])(?:た|だ)(?=[。？！よかとなと]|$)/).filter((s) => {
        const before = t.slice(Math.max(0, s.at - 2), s.at);
        return !before.endsWith("まし") && !before.endsWith("でし");
      }));
    }
    return mergeSpans(out);
  },

  // 36 〜ましょう
  36: (t) => findAll(t, /ましょうか|ましょう/).filter((s) => !t.slice(s.at, s.at + s.len).endsWith("か")),

  // 37 〜ましょうか
  37: (t) => findAll(t, /ましょうか/),

  // 38 〜ませんか
  38: (t) => findAll(t, /ませんか/),

  // 39 〜たい (verb stem + たい — strictly excludes 冷たい/痛い/暖かい/みたい!)
  39: (t) => findAll(t, /たくないです|たくない|たかったです|たかった|たくなかったです|たくなかった|たいです|たい/)
    .filter((s) => {
      const prev2 = t.slice(Math.max(0, s.at - 2), s.at);
      const prev1 = t[s.at - 1] || "";
      const val = t.slice(s.at, s.at + s.len);
      if (/(?:冷|痛|暖|温|重|硬|堅|固|平|眠|つめ|いた|あたた|あった|おも|かた|ねむ)$/.test(prev2) || /(?:冷|痛|暖|温|重|硬|堅|固|平|眠)$/.test(prev1)) {
        return false;
      }
      if (prev1 === "み" && val === "たい" && !/(?:見|飲|読|休|書|聞|泳|走|住|立|持|待|撮|乗|降|遊|呼|死|飛|進|頼|選|並|運|届|続|集|始|止|起|寝|食|来|買|帰|会|取|使|洗|歌|習|送|終|払|行|言|思|作|出|押|消|貸|直|渡|探|落|話|働|急|引|脱|置|付|着|吹|鳴|開|叩|磨|弾)/.test(prev2)) {
        return false;
      }
      return true;
    }),

  // 40 〜がほしい (ALL occurrences!)
  40: (t) => findAll(t, /(?:が|は)?(?:ほしかったです|ほしかった|ほしくなかったです|ほしくなかった|ほしくないです|ほしくない|ほしいです|ほしい|欲しかったです|欲しかった|欲しくなかったです|欲しくなかった|欲しくないです|欲しくない|欲しいです|欲しい)/),

  // 41 〜をください (includes を + counter + ください!)
  41: (t) => {
    const out: TextSpan[] = [];
    for (const c of findAll(t, /ください/)) {
      out.push(c);
      const before = t.slice(Math.max(0, c.at - 10), c.at);
      const woIdx = before.lastIndexOf("を");
      if (woIdx >= 0) out.push({ at: c.at - before.length + woIdx, len: 1 });
    }
    return mergeSpans(out, true);
  },

  // 42 〜てください (excludes ないでください!)
  42: (t) => findAll(t, /(?<!ない)て(?:ください|下さい)|(?<!ない)で(?:ください|下さい)/),

  // 43 〜ないでください
  43: (t) =>
    findAll(
      t,
      /(?<![危少汚く])ないでください|(?<![危少汚く])ないで下さい|(?<![危少汚く])ないでね|(?<![危少汚く])ないで(?![すし])/,
    ).filter(
      (s) => !/(?:あぶ|すく|きた|つまら)$/.test(t.slice(Math.max(0, s.at - 4), s.at)),
    ),

  // 44 〜てもいい (excludes なくてもいい!)
  44: (t) => findAll(t, /(?<!なく)(?:ても|でも)(?:いいですか|いいです|いい|かまいません)/),

  // 45 〜てはいけない
  45: (t) => findAll(t, /(?:ては|では)(?:いけません|いけない|だめです|だめ)|ちゃだめ|じゃだめ/),

  // 46 〜なければならない / 〜なくてはいけない
  46: (t) => findAll(t, /なければなりません|なければならない|なければいけません|なければいけない|なくてはなりません|なくてはならない|なくてはいけません|なくてはいけない|なきゃ/),

  // 47 〜なくてもいい
  47: (t) => findAll(t, /なくてもいいです|なくてもいい|なくてもかまいません|なくても大丈夫です|なくても大丈夫/),

  // 48 〜ている
  48: (t) => findAll(t, /(?:て|で)(?:いますか(?!ら)|いました|いません|います|いない|いた|いる|ます|ました|ません|る)/),

  // 49 〜て (sequential verbs ONLY — excludes です/でした/てください/てから/てもいい/ています/てはいけない!)
  49: (t) => {
    const out: TextSpan[] = [];
    const gRe = new RegExp(KNOWN_TE_VERBS.source, "g");
    let m: RegExpExecArray | null;
    while ((m = gRe.exec(t)) !== null) {
      const end = m.index + m[0].length;
      const after = t.slice(end, end + 6);
      if (/^(?:ください|下さい|から|も|は|い[るたま]|ませ|しま|くれ|あげ|もら|み)/.test(after)) continue;
      out.push({ at: m.index, len: m[0].length });
    }
    return mergeSpans(out);
  },

  // 50 〜てから
  50: (t) => findAll(t, /(?:て|で)から/),

  // 51 〜たり〜たりする (anchor-gated on たり/だり!)
  51: (t) => {
    const items = findAll(t, /たり|だり/);
    if (!items.length) return [];
    const lastTari = items[items.length - 1];
    const tail = findAll(t.slice(lastTari.at + lastTari.len), /したいです|したい|します|しました|しましょう|する|した|して/).map((s) => ({
      at: s.at + lastTari.at + lastTari.len,
      len: s.len,
    }));
    return mergeSpans([...items, ...(tail.length ? [tail[0]] : [])]);
  },

  // 52 〜たことがある
  52: (t) => findAll(t, /(?:た|だ)(?:ことがあります|ことがありません|ことがある|ことがない|ことあります|ことない)/),

  // 53 〜前に
  53: (t) => findAll(t, /前に|まえに/),

  // 54 〜後で (excludes 後です!)
  54: (t) => findAll(t, /(?:後で|あとで|後に|あとに)(?!す)/),

  // 55 〜ながら
  55: (t) => findAll(t, /ながら/),

  // 56 〜に行く (supports にも!)
  56: (t) => findAll(t, /に(?:も)?(?:行きませんか|行きましょう|行きます|行きました|行きたい|行く|行った|来ませんか|来ましょう|来ます|来ました|来る|来た|帰りませんか|帰りましょう|帰ります|帰りました|帰る|帰った|いきませんか|いきましょ|いきます|きます|かえります)/),

  // 57 〜が好き / 〜が嫌い
  57: (t) => findAll(t, /(?:が|は)?(?:大好きです|大好き|好きです|好き|嫌いです|嫌い|すきです|すき|きらいです|きらい)/),

  // 58 〜が上手 / 〜が下手
  58: (t) => findAll(t, /(?:が|は)?(?:上手です|上手|下手です|下手|得意です|得意|苦手です|苦手|じょうずです|じょうず|へたです|へた)/),

  // 59 〜がある / 〜がいる (excludes 会います, allows counters between が and あります/います!)
  59: (t) => {
    const verbs = findAll(t, /(?<![会あ])(?:ありませんでした|ありました|ありません|あります|いませんでした|いました|いません|います|ある|いる)/);
    const out: TextSpan[] = [];
    for (const v of verbs) {
      out.push(v);
      const before = t.slice(Math.max(0, v.at - 10), v.at);
      const gaIdx = before.lastIndexOf("が");
      if (gaIdx >= 0 && /^[0-9０-９一二三四五六七八九十百千つ個枚冊本杯人匹台頭だけぐらいくらい]*$/.test(before.slice(gaIdx + 1))) {
        out.push({ at: v.at - before.length + gaIdx, len: 1 });
      }
    }
    return mergeSpans(out, true);
  },

  // 60 〜から (reason — prefers clause-ending から)
  60: (t) => {
    const reason = findAll(t, /(?<=(?:です|ます|ました|でした|ません|ませんでした|ない|なかった|たい|かった|だ|る|た|う|く|ぐ|す|つ|ぬ|ぶ|む))から/);
    return reason.length ? reason : findAll(t, /から/);
  },

  // 61 〜が (contrastive — prefers ですが / ますが / が、)
  61: (t) => {
    const con = findAll(t, /(?:ですが|ますが|ましたが|でしたが|ませんでしたが|ませんが|かったが|ないが|だが|(?<![一-龯々ぁ-ゖ])が)(?=、)/);
    if (con.length) return con.map((s) => ({ at: s.at + s.len - 1, len: 1 }));
    return findAll(t, /(?:です|ます|ました|でした|ません)(が)/).map((s) => ({ at: s.at + s.len - 1, len: 1 }));
  },

  // 62 〜でしょう
  62: (t) => findAll(t, /でしょう|だろう/),

  // 63 〜くなる / 〜になる (excludes past negative くなかった!)
  63: (t) => findAll(t, /くなりました|くなります|くなって|くなる|くならない|になりたかったです|になりたかった|になりたい|になりました|になります|になって|になる|になら/),

  // 64 〜にする
  64: (t) => findAll(t, /にしましょう|にします|にしました|にする|にした|にしよう/),

  // 65 まだ〜ていない (anchor-gated on まだ!)
  65: (t) => {
    const anchors = findAll(t, /まだ/);
    if (!anchors.length) return [];
    const out: TextSpan[] = [...anchors];
    for (const a of anchors) {
      const rest = t.slice(a.at + a.len);
      const nextStop = rest.search(/[。？！]/);
      const clause = nextStop >= 0 ? rest.slice(0, nextStop) : rest;
      const tails = findAll(clause, /ていません|ていない|でいません|でいない|です/).map((s) => ({
        at: a.at + a.len + s.at,
        len: s.len,
      }));
      if (tails.length) out.push(tails[tails.length - 1]);
    }
    return mergeSpans(out);
  },

  // 66 もう〜た (anchor-gated on もう, ALL occurrences!)
  66: (t) => {
    const anchors = findAll(t, /もう/);
    if (!anchors.length) return [];
    const out: TextSpan[] = [...anchors];
    for (const a of anchors) {
      const rest = t.slice(a.at + a.len);
      const nextStop = rest.search(/[。？！]/);
      const clause = nextStop >= 0 ? rest.slice(0, nextStop) : rest;
      const m = /(?:ました|でした|た|だ)/.exec(clause);
      if (m) out.push({ at: a.at + a.len + m.index, len: m[0].length });
    }
    return mergeSpans(out);
  },

  // 67 あまり〜ない (anchor-gated on あまり/あんまり!)
  67: (t) => {
    const anchors = findAll(t, /あまり|あんまり/);
    if (!anchors.length) return [];
    const negs = findAll(t, /ませんでした|ません|くありませんでした|くありません|くなかったです|くなかった|くないです|くない|じゃありませんでした|じゃありません|ではない|じゃない|ありません|ない|なかった/);
    return mergeSpans([...anchors, ...negs]);
  },

  // 68 全然〜ない (anchor-gated on 全然/ぜんぜん!)
  68: (t) => {
    const anchors = findAll(t, /全然|ぜんぜん/);
    if (!anchors.length) return [];
    const negs = findAll(t, /ませんでした|ません|くありませんでした|くありません|くなかったです|くなかった|くないです|くない|じゃありませんでした|じゃありません|ではない|じゃない|ありません|ない|なかった/);
    return mergeSpans([...anchors, ...negs]);
  },

  // 69 〜だけ
  69: (t) => findAll(t, /だけ/),

  // 70 〜くらい / 〜ぐらい
  70: (t) => findAll(t, /くらい|ぐらい/),

  // 71 〜ごろ
  71: (t) => findAll(t, /ごろ/),

  // 72 何も〜ない / 誰も〜ない (anchor-gated, excludes いつも!)
  72: (t) => {
    const anchors = findAll(t, /何も|なにも|誰も|だれも|誰にも|だれにも|誰とも|だれとも|どこへも|どこにも|どこも|どれも/);
    if (!anchors.length) return [];
    const negs = findAll(t, /ませんでした|ません|ていません|ていない|でいません|でいない|ない|なかった/);
    return mergeSpans([...anchors, ...negs]);
  },

  // 73 何か / 誰か / どこか
  73: (t) => findAll(t, /何か|なにか|誰か|だれか|どこか|いつか|どれか/),

  // 74 これ / それ / あれ / どれ
  74: (t) => findAll(t, /これ|それ|あれ|どれ/),

  // 75 この / その / あの / どの
  75: (t) => findAll(t, /この|その|あの|どの/),

  // 76 ここ / そこ / あそこ / どこ
  76: (t) => findAll(t, /あそこ|ここ|そこ|どこ/),

  // 77 〜くない / 〜かった / 〜くなかった (ALL occurrences!)
  77: (t) => findAll(t, /くありませんでした|くありません|くなかったです|くなかった|くないです|くない|かったです|かった|よくなかった|よくない|よかった|よくて|いいです/),

  // 78 〜な (na-adj modifier — strictly excludes どんな / みんな / そんな / こんな / あんな!)
  78: (t) => findGroupAll(t, /(?:静か|元気|きれい|有名|親切|便利|不便|暇|ひま|にぎやか|好き|大好き|嫌い|上手|下手|大切|大事|簡単|大変|すてき|素敵|安全|危険|丁寧|真面目|丈夫|特別|変|へん|嫌|いや|楽|らく|自由|じゆう)(な)/, 1),

  // 79 〜くて / 〜で (adj/noun connector — strictly excludes です/でした!)
  79: (t) => {
    const iAdj = findAll(t, /よくて|くて/);
    const nConn = findGroupAll(t, /(?:静か|元気|きれい|有名|親切|便利|不便|暇|ひま|にぎやか|学生|先生|会社員|日本人|中国人|アメリカ人|韓国人|雨|晴れ|曇り|雪|二十歳|木曜日|月曜日|日曜日|男|女|犬|猫|春|夏|秋|冬|好き|嫌い|上手|下手|親切|簡単|大変|大切|大事)(で)(?!す|し|は|も)/, 1);
    return mergeSpans([...iAdj, ...nConn]);
  },

  // 80 〜という
  80: (t) => findAll(t, /という|っていう/),
};

export function extractGrammarHighlights(
  grammarId: number,
  plainJp: string,
): TextSpan[] {
  if (!plainJp) return [];
  const fn = RULES[grammarId];
  if (!fn) return [];
  return mergeSpans(fn(plainJp));
}
