#!/usr/bin/env python3
"""Generate compact Japanese pitch accent lookup table (src/data/pitch.json) using pyopenjtalk."""
import gzip
import json
import re
import sqlite3
import subprocess
import tempfile
from pathlib import Path

import pyopenjtalk

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "src" / "data" / "pitch.json"
LEXICON = ROOT / "lexicon" / "ja-zh.sqlite.gz"

# Authoritative Tokyo (NHK / Shinmeikai) pitch accent overrides for:
# 1) Multi-morpheme phrases & greetings that OpenJTalk splits into multiple accent phrases
# 2) Homographs & core JLPT words where OpenJTalk Naist-JDIC picks the wrong reading or outdated accent
OVERRIDES: dict[str, int] = {
    # Greetings & set expressions
    "朝ご飯|あさごはん": 3,
    "朝ごはん|あさごはん": 3,
    "昼ご飯|ひるごはん": 3,
    "昼御飯|ひるごはん": 3,
    "晩ご飯|ばんごはん": 3,
    "晩御飯|ばんごはん": 3,
    "おはようございます|おはようございます": 7,
    "おはよう|おはよう": 0,
    "こんにちは|こんにちは": 5,
    "こんばんは|こんばんは": 5,
    "はじめまして|はじめまして": 4,
    "どうぞよろしく|どうぞよろしく": 6,
    "ありがとうございます|ありがとうございます": 7,
    "ありがとう|ありがとう": 2,
    "すみません|すみません": 4,
    "さようなら|さようなら": 4,
    "ごめんなさい|ごめんなさい": 5,
    "お願いします|おねがいします": 6,
    "いっていらっしゃい|いっていらっしゃい": 6,
    "いってまいります|いってまいります": 7,
    "おじゃまします|おじゃまします": 6,
    "おかけください|おかけください": 5,
    "おまちください|おまちください": 5,
    "また明日|またあした": 4,
    # Core time & dates
    "一昨日|おととい": 3,
    "おととい|おととい": 3,
    "一昨年|おととし": 2,
    "おととし|おととし": 2,
    "昨日|きのう": 2,
    "今日|きょう": 1,
    "今日|こんにち": 1,
    "明日|あした": 3,
    "明日|あす": 2,
    "あさって|あさって": 2,
    "昨夜|ゆうべ": 3,
    "一日|ついたち": 4,
    "一日|いちにち": 4,
    "一月|いちがつ": 4,
    "一月|ひとつき": 2,
    "四時|よじ": 1,
    "二十歳|はたち": 1,
    "四|し": 1,
    "四|よん": 1,
    "七|しち": 2,
    "七|なな": 1,
    "先々月|せんせんげつ": 3,
    "先々週|せんせんしゅう": 3,
    "このあいだ|このあいだ": 5,
    # Core N5-N2 homographs & high-frequency corrections
    "わたし|わたし": 0,
    "私|わたし": 0,
    "私|わたくし": 0,
    "日本|にほん": 2,
    "日本|にっぽん": 3,
    "日本人|にほんじん": 4,
    "静か|しずか": 1,
    "晴れる|はれる": 2,
    "開く|あく": 0,
    "開く|ひらく": 2,
    "空く|あく": 0,
    "空く|すく": 0,
    "上|うえ": 2,
    "上|うわ": 0,
    "下|した": 0,
    "下|もと": 2,
    "人|ひと": 0,
    "映画|えいが": 1,
    "切手|きって": 3,
    "丈夫|じょうぶ": 0,
    "方|かた": 2,
    "方|ほう": 1,
    "表|おもて": 3,
    "表|ひょう": 0,
    "角|かど": 1,
    "角|つの": 2,
    "角|かく": 1,
    "辛い|からい": 2,
    "辛い|つらい": 0,
    "黄色|きいろ": 0,
    "温い|ぬるい": 2,
    "暇|ひま": 0,
    "辺|へん": 0,
    "何|なに": 1,
    "何|なん": 1,
    "何でも|なんでも": 1,
    "何とか|なんとか": 1,
    "何分|なにぶん": 1,
    "毛|け": 0,
    "米|こめ": 2,
    "大分|だいぶ": 0,
    "大分|だいぶん": 0,
    "汚れる|よごれる": 0,
    "汚す|よごす": 0,
    "市場|いちば": 1,
    "市場|しじょう": 0,
    "金|かね": 0,
    "金|きん": 1,
    "被る|かぶる": 2,
    "空|そら": 1,
    "空|から": 2,
    "球|たま": 2,
    "球|きゅう": 1,
    "管|くだ": 1,
    "語|ご": 1,
    "工場|こうば": 3,
    "工場|こうじょう": 3,
    "盛り|さかり": 0,
    "章|しょう": 1,
    "正|せい": 1,
    "背|せ": 1,
    "背|せい": 1,
    "他|ほか": 0,
    "他|た": 1,
    "度|たび": 2,
    "度|ど": 1,
    "中|なか": 1,
    "中|ちゅう": 1,
    "生|なま": 1,
    "生|せい": 1,
    "日|ひ": 0,
    "日|にち": 1,
    "後|あと": 1,
    "後|のち": 2,
    "縁|ふち": 2,
    "縁|えん": 1,
    "打つ|ぶつ": 1,
    "打つ|うつ": 1,
    "分|ぶん": 1,
    "分|ふん": 1,
    "仏|ほとけ": 0,
    "間|あいだ": 0,
    "間|ま": 0,
    "間|かん": 1,
    "密|みつ": 1,
    "都|みやこ": 0,
    "居る|おる": 1,
    "音|おと": 2,
    "音|おん": 1,
    "粗|あら": 2,
    "頬|ほほ": 1,
    "言う|いう": 0,
    "言う|ゆう": 0,
    "悪口|わるくち": 2,
    "風|かぜ": 0,
    "風|ふう": 1,
    "上手|じょうず": 3,
    "上手|うわて": 0,
    "下手|へた": 2,
    "下手|したて": 0,
    "生物|せいぶつ": 1,
    "生物|なまもの": 2,
    "大家|おおや": 1,
    "大家|たいか": 1,
    "大勢|おおぜい": 3,
    "大勢|たいせい": 0,
    "大事|だいじ": 3,
    "大事|おおごと": 0,
    "煩い|うるさい": 3,
    "煩い|わずらい": 0,
    "入る|はいる": 1,
    "入る|いる": 0,
    "来る|くる": 1,
    "来る|きたる": 2,
    "体|からだ": 0,
    "体|てい": 1,
    "東|ひがし": 0,
    "東|あずま": 1,
    "年|とし": 2,
    "年|ねん": 1,
    "戸|と": 0,
    "外|そと": 1,
    "前|まえ": 1,
    # N2 homographs misread by OpenJTalk
    "御辞儀|おじぎ": 0,
    "小父さん|おじさん": 0,
    "帰す|かえす": 1,
    "仮名|かな": 0,
    "言付ける|ことづける": 4,
    "冷ます|さます": 2,
    "白髪|しらが": 0,
    "好き好き|すきずき": 2,
    "赤道|せきどう": 0,
    "凸凹|でこぼこ": 0,
    "留まる|とどまる": 3,
    "生る|なる": 0,
    "捩る|ねじる": 2,
    "秤|はかり": 3,
    "日日|ひにち": 0,
    "捻る|ひねる": 2,
    "冷やす|ひやす": 2,
    "船便|ふなびん": 0,
    "父母|ふぼ": 1,
    "店屋|みせや": 0,
    "蒸す|むす": 1,
    "目下|めした": 0,
    "潜る|もぐる": 2,
    "燃やす|もやす": 0,
    "火傷|やけど": 0,
    "破れる|やぶれる": 3,
    "和英|わえい": 0,
    # Missing N5-N2 compound/suru words
    "コピーする|コピーする": 1,
    "あいさつする|あいさつする": 1,
    "けがする|けがする": 2,
    "けんかする|けんかする": 0,
    "チェックする|チェックする": 1,
    "びっくりする|びっくりする": 3,
    "高等学校|こうとうがっこう": 5,
    "おいでになる|おいでになる": 3,
    "ごらんになる|ごらんになる": 4,
    "男の人|おとこのひと": 5,
    "女の人|おんなのひと": 5,
    "お目に掛かる|おめにかかる": 4,
    "かもしれない|かもしれない": 4,
    "そのうち|そのうち": 0,
    "そのまま|そのまま": 0,
    "できれば|できれば": 2,
    "一人一人|ひとりひとり": 4,
    "わがまま|わがまま": 3,
    "ええと|ええと": 0,
    "気を付ける|きをつける": 4,
    "自然科学|しぜんかがく": 4,
    "そういえば|そういえば": 3,
    "そのころ|そのころ": 3,
    "そのため|そのため": 4,
    "そのほか|そのほか": 2,
    "昨日の晩|きのうのばん": 5,
    "何を|なにを": 1,
    "どのくらい|どのくらい": 0,
    "ほしいもの|ほしいもの": 2,
    "どうやって|どうやって": 1,
    "持って来ます|もってきます": 5,
    "持って行きます|もっていきます": 6,
    "じゃない|じゃない": 2,
    "じゃなかった|じゃなかった": 2,
    "について|について": 2,
    "という|という": 0,
    "何々|なになに": 1,
    "なんとなく|なんとなく": 4,
    "まあまあ|まあまあ": 1,
    "もしかしたら|もしかしたら": 1,
    "もしかすると|もしかすると": 1,
}


def to_hira(s: str) -> str:
    return "".join(chr(ord(c) - 96) if "ァ" <= c <= "ヶ" else c for c in (s or ""))


def norm_pron(s: str) -> str:
    return re.sub(r"[^ぁ-んー]", "", to_hira(s))


def to_pron_equiv(hira: str) -> str:
    h = norm_pron(hira)
    out: list[str] = []
    for ch in h:
        if ch == "う" and out and out[-1] in "おこそとのほもよろをごぞどぼぽょ":
            out.append("ー")
        elif ch == "い" and out and out[-1] in "えけせてねへめれげぜでべぺ":
            out.append("ー")
        elif ch == "お" and out and out[-1] in "おこそとのほもよろをごぞどぼぽょ":
            out.append("ー")
        elif ch == "あ" and out and out[-1] in "あかさたなはまやらわがざだばぱゃ":
            out.append("ー")
        elif ch == "い" and out and out[-1] in "いきしちにひみりぎじぢびぴ":
            out.append("ー")
        elif ch == "う" and out and out[-1] in "うくすつぬふむゆるぐずづぶぷゅ":
            out.append("ー")
        elif ch == "え" and out and out[-1] in "えけせてねへめれげぜでべぺ":
            out.append("ー")
        else:
            out.append(ch)
    return "".join(out).replace("ぢ", "じ").replace("づ", "ず").replace("を", "お")


def count_mora(kana: str) -> int:
    # Small yoon chars combine with preceding kana into 1 mora
    s = re.sub(r"[^ぁ-んァ-ヶー]", "", kana or "")
    return len(re.sub(r"[ゃゅょぁぃぅぇぉゎャュョァィゥェォヮ]", "", s))


def frontend_matches_kana(f0: list[dict], kana: str, mora: int) -> bool:
    if not f0:
        return False
    jt_mora = sum(int(x.get("mora_size", 0)) for x in f0)
    if jt_mora != mora:
        return False
    jt_read = to_hira("".join(x.get("read", "") for x in f0))
    jt_pron = norm_pron("".join(x.get("pron", "") for x in f0))
    target_hira = to_hira(kana)
    if target_hira == jt_read:
        return True
    eq_target = to_pron_equiv(target_hira)
    eq_read = to_pron_equiv(jt_read)
    eq_pron = jt_pron.replace("ぢ", "じ").replace("づ", "ず").replace("を", "お")
    return eq_target == eq_read or eq_target == eq_pron


def extract_accent(surface: str, f0: list[dict], mora: int) -> int | None:
    if len(f0) == 1 and int(f0[0].get("mora_size", 0)) == mora:
        acc = int(f0[0]["acc"])
        return acc if 0 <= acc <= mora else None

    # Multi-morpheme compound: append が to distinguish heiban(0) vs odaka(n)
    mora_total = sum(int(x.get("mora_size", 0)) for x in f0)
    if mora_total != mora:
        return None
    try:
        labels = pyopenjtalk.extract_fullcontext(surface + "が")
    except Exception:
        return None
    for l in labels:
        m = re.search(r"/F:(\d+)_(\d+)#", l)
        if m:
            a, b = int(m.group(1)), int(m.group(2))
            if a == mora_total + 1:
                if b == 0 or b == a:
                    return 0
                return b if 0 <= b <= mora else None
            break
    return None


def infer_pitch(word: str, kana: str) -> int | None:
    key = f"{word}|{kana}"
    if key in OVERRIDES:
        return OVERRIDES[key]
    mora = count_mora(kana)
    if mora <= 0 or mora > 14:
        return None

    # Polite 〜ます verbs/phrases in Tokyo Japanese always drop on ま (mora - 1).
    if kana.endswith("ます") and mora >= 3 and word.endswith("ます"):
        return mora - 1

    # 1. Try OpenJTalk on surface word, strictly verifying read/pron & mora match target kana.
    try:
        f0 = pyopenjtalk.run_frontend(word)
    except Exception:
        f0 = None
    if f0 and frontend_matches_kana(f0, kana, mora):
        acc = extract_accent(word, f0, mora)
        if acc is not None:
            return acc

    # 2. If surface was misread (homograph/wrong reading) or split wrong, retry on pure kana
    #    ONLY when OpenJTalk recognizes kana as a single cohesive lexical entry matching mora.
    if kana != word:
        try:
            f0_k = pyopenjtalk.run_frontend(kana)
        except Exception:
            f0_k = None
        if f0_k and len(f0_k) == 1 and frontend_matches_kana(f0_k, kana, mora):
            acc = int(f0_k[0]["acc"])
            if 0 <= acc <= mora:
                return acc

    return None


def load_course_words() -> list[tuple[str, str]]:
    js = r"""
const fs = require("fs"), vm = require("vm");
const files = ["words","grammar","plan","n4","advanced","context","n5"];
const code = files.map(f => fs.readFileSync("data/" + f + ".js", "utf8")).join("\n");
const data = vm.runInNewContext(code + "\n({N5_WORDS,N4_WORDS,N3_WORDS,N2_WORDS,ADDITIONS})");
const meta = require("./data/course-meta.js");
const out = [];
data.N5_WORDS.forEach((r, i) => {
  const ov = meta.n5WordOverrides && meta.n5WordOverrides[i];
  out.push(ov ? [ov[0], ov[1]] : [r[0], r[1]]);
});
for (const arr of [data.N4_WORDS, data.N3_WORDS, data.N2_WORDS]) {
  for (const r of arr) out.push([r[0], r[1]]);
}
for (const r of data.ADDITIONS) out.push([r[1], r[2]]);
const { compileLevel, loadManifest } = require("./scripts/course-compiler.cjs");
for (const e of compileLevel({ dir: "docs/n5/v4", manifest: loadManifest("docs/n5/v4") }).extra) {
  out.push([e.jp, e.kana]);
}
console.log(JSON.stringify(out));
"""
    raw = subprocess.check_output(["node", "-e", js], cwd=ROOT)
    return [(w, k) for w, k in json.loads(raw) if w and k]


def main() -> None:
    pitch: dict[str, int] = {}

    # 1. Seed explicit authoritative overrides first
    for key, acc in OVERRIDES.items():
        w, k = key.split("|", 1)
        m = count_mora(k)
        if 0 <= acc <= m:
            pitch[key] = acc

    # 2. All course words (100% priority)
    course_words = load_course_words()
    course_hit = 0
    unique_course = list(dict.fromkeys(course_words))
    for w, k in unique_course:
        key = f"{w}|{k}"
        if key not in pitch:
            acc = infer_pitch(w, k)
            if acc is not None:
                pitch[key] = acc
        if key in pitch:
            course_hit += 1
    print(f"Course words covered: {course_hit} / {len(unique_course)}", flush=True)

    # 3. High-frequency & JLPT dictionary words from lexicon/ja-zh.sqlite.gz
    added_lex = 0
    with gzip.open(LEXICON, "rb") as gz, tempfile.NamedTemporaryFile(suffix=".db") as tmp:
        tmp.write(gz.read())
        tmp.flush()
        db = sqlite3.connect(tmp.name)
        rows = db.execute(
            "select word, kana from words where level is not null or rank < 999999 order by rank asc"
        ).fetchall()
        for w, k in rows:
            key = f"{w}|{k}"
            if key in pitch:
                continue
            acc = infer_pitch(w, k)
            if acc is not None:
                pitch[key] = acc
                added_lex += 1
        db.close()

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(pitch, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    size_kb = OUT.stat().st_size / 1024
    print(f"Total pitch entries: {len(pitch)} (+{added_lex} lexicon), saved to {OUT} ({size_kb:.1f} KB)", flush=True)


if __name__ == "__main__":
    main()
