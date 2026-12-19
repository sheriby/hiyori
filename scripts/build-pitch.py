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

# Authoritative manual overrides for common multi-morpheme words that pyopenjtalk splits into 2 phrases
OVERRIDES = {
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
    "また明日|またあした": 4,
    "一昨日|おととい": 3,
    "おととい|おととい": 3,
    "昨日|きのう": 2,
    "今日|きょう": 1,
    "明日|あした": 3,
    "あさって|あさって": 2,
    "わたし|わたし": 0,
    "私|わたし": 0,
}


def count_mora(kana: str) -> int:
    # Small yoon chars combine with preceding kana into 1 mora
    s = re.sub(r"[^ぁ-んァ-ヶー]", "", kana or "")
    return len(re.sub(r"[ゃゅょぁぃぅぇぉャュョァィゥェォ]", "", s))


def infer_pitch(word: str, kana: str) -> int | None:
    key = f"{word}|{kana}"
    if key in OVERRIDES:
        return OVERRIDES[key]
    mora = count_mora(kana)
    if mora <= 0 or mora > 14:
        return None
    try:
        f0 = pyopenjtalk.run_frontend(word)
    except Exception:
        return None
    if not f0:
        return None
    if len(f0) == 1 and f0[0]["mora_size"] > 0:
        acc = int(f0[0]["acc"])
        return acc if 0 <= acc <= mora else None

    # Multi-morpheme compound: append が to distinguish heiban(0) vs odaka(n)
    mora_total = sum(x["mora_size"] for x in f0)
    if mora_total <= 0:
        return None
    try:
        labels = pyopenjtalk.extract_fullcontext(word + "が")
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
            # Split into multiple phrases: only accept if first phrase covers most of word
            break
    return None


def load_course_words() -> list[tuple[str, str]]:
    js = r"""
const fs = require("fs"), vm = require("vm");
const files = ["words","grammar","plan","n4","advanced","context","n5"];
const code = files.map(f => fs.readFileSync("data/" + f + ".js", "utf8")).join("\n");
const data = vm.runInNewContext(code + "\n({N5_WORDS,N4_WORDS,N3_WORDS,N2_WORDS,ADDITIONS})");
const out = [];
for (const arr of [data.N5_WORDS, data.N4_WORDS, data.N3_WORDS, data.N2_WORDS]) {
  for (const r of arr) out.push([r[0], r[1]]);
}
for (const r of data.ADDITIONS) out.push([r[1], r[2]]);
const { compileLevel } = require("./scripts/course-compiler.cjs");
for (const e of compileLevel({ dir: "docs/n5/v4" }).extra) out.push([e.jp, e.kana]);
console.log(JSON.stringify(out));
"""
    raw = subprocess.check_output(["node", "-e", js], cwd=ROOT)
    return [(w, k) for w, k in json.loads(raw) if w and k]


def main() -> None:
    pitch: dict[str, int] = {}

    # 1. All course words (100% priority)
    course_words = load_course_words()
    for w, k in course_words:
        key = f"{w}|{k}"
        if key in pitch:
            continue
        acc = infer_pitch(w, k)
        if acc is not None:
            pitch[key] = acc
    print(f"Course words covered: {len(pitch)} / {len(set((w,k) for w,k in course_words))}", flush=True)

    # 2. High-frequency & JLPT dictionary words from lexicon/ja-zh.sqlite.gz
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
