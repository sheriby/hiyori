"""Rebuild the offline reading index with fugashi and Naist-JDIC/ipadic. Run at the project root."""
import atexit
import json
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path
import fugashi


def resolve_mecab_args() -> str:
    try:
        import ipadic
        return ipadic.MECAB_ARGS
    except ImportError:
        pass
    dic_env = os.environ.get("OPEN_JTALK_DIC")
    if dic_env:
        dic_dir = Path(dic_env)
    else:
        try:
            import pyopenjtalk
            raw_dic = pyopenjtalk.OPEN_JTALK_DICT_DIR
            dic_dir = Path(raw_dic.decode() if isinstance(raw_dic, bytes) else raw_dic)
        except ImportError:
            dic_dir = (
                Path(__file__).resolve().parents[2]
                / "sbv2-sabbat/.venv/lib/python3.11/site-packages/pyopenjtalk/open_jtalk_dic_utf_8-1.11"
            )
    if dic_dir.is_dir() and not (dic_dir / "dicrc").exists():
        # OpenJTalk ships compiled MeCab binaries without dicrc; stage a temporary symlink dir.
        tmp_dic = Path(tempfile.mkdtemp(prefix="hiyori-ojt-dic-"))
        atexit.register(shutil.rmtree, tmp_dic, True)
        for item in dic_dir.iterdir():
            (tmp_dic / item.name).symlink_to(item)
        (tmp_dic / "dicrc").write_text(
            "cost-factor = 800\n"
            "bos-feature = BOS/EOS,*,*,*,*,*,*,*,*\n"
            "eval-size = 6\n"
            "unk-eval-size = 4\n"
            "config-charset = UTF-8\n",
            encoding="utf-8",
        )
        dic_dir = tmp_dic
    return f'-d "{dic_dir}" -r /dev/null'


tagger = fugashi.GenericTagger(resolve_mecab_args())

stories = json.loads(
    subprocess.check_output(
        [
            "node",
            "-e",
            """
const fs = require("node:fs"), vm = require("node:vm");
const files = ["words", "grammar", "context", "plan", "n5"];
const code = files.map((x) => fs.readFileSync("data/" + x + ".js", "utf8")).join("\\n");
console.log(JSON.stringify(vm.runInNewContext(code + "\\nSTORIES")));
""",
        ]
    )
)

# Keep functional endings, colloquial forms and high-frequency phrases together.
chunks = """おはようございます ありがとうございます ありがとうございました こんにちは こんばんは お願いします どういたしまして すみません いただきます ごちそうさま よろしく はじめまして さようなら ごめんなさい もしもし ううん うん えっ ねえ あれ ほら えっと ふふっ にゃあ ごうごう うがい いつ そうですね もう一度 いっしょ お兄さん お姉さん お父さん お母さん お祖父さん おばあさん お風呂 みなさん 皆さん わたし 日本語 星川 図書館 図書室 映画館 一番星 一人 二人 三人 一つ 二つ 二十日 二十歳 毎朝 毎日 家族 お酒 お茶 お皿 お祭り 電話 名前 何時 何か 誰か どこか どちら どっち どれ どの どこ ここ そこ あそこ どなた どのくらい という ている でいる ていません てくれる てもいい てもらう てください ないでください てはいけません ではありません なければなりません なくてもいい たことがある だことがある てから た後で 前に ましょうか ましょう ませんか ませんでした ません ました です でした でしょう んだって んだ んです だって じゃん ちゃった じゃった てる でる じゃない てない でない てた でた てみよう ながら たり ぐらい くらい ごろ のに より ずつ ちゃん さん""".split()
chunks += "ていました ています でたんだって でいます てみて ていい".split()
chunks += [
    "一日目", "一日", "一枚目", "二枚目", "三枚目", "お手洗い", "晩御飯",
    "どうぞ", "あいさつ", "お弁当", "お金", "お菓子", "お店", "おかあさん",
    "わかんない", "何してんの", "すげえ", "やべえ", "マジで", "おばさん", "コーヒー",
]
# Hoshikawa High School library committee + Cafe Hoshizora cast & core vocabulary.
names = set("心羽 柚葉 七瀬 美織 コハネ ユズハ ナナセ ミオリ 星川 星野 木下 ほしぞら".split())
chunks += list(names)
chunks += "図書委員 図書委員長 喫茶店 書市 貸出カード 返却 見学 本屋 上映会 交換会 読書会 写生会 美術部 星川高校 文化祭 先輩 講座 仲間 事務室 売り場 落とし物 時計台 八時半 来賓 館長 東口 西口 南口 北口 案内 舞台 印刷 到着 公民館 広場 施設 音響 主人公 子ども用 案内用 記録用 練習用 本番用 時刻表 男の子 女の子 大学生 四人 六十人 八十人 一歳 八歳 十歳 十二歳 十八歳 一票 四票 六票 八票 十票 三本 六本 八本 十本 何本 一冊 八冊 十冊 三十六冊 何冊 一枚 二十枚 五十枚 三十席 三杯 四杯 六杯 八杯 十杯 何杯 二千円 三千円 八千円 一万円 三百メートル 三日間 二十年 何番 一番 二番 三番 五番 八番".split()
chunk_set = set(chunks)

forms = {"わたし": "私", "あいさつ": "挨拶", "いっしょ": "一緒", "みなさん": "皆さん", "お店": "店"}
parts = {
    "助動詞": "助动",
    "助詞": "助词",
    "動詞": "动词",
    "名詞": "名词",
    "形容詞": "形容",
    "副詞": "副词",
    "接頭詞": "前缀",
    "連体詞": "连体",
    "接続詞": "连接",
    "感動詞": "感叹",
    "フィラー": "语气",
    "記号": "标点",
}


def split(jp: str):
    text = re.sub(r"{([^|]+)\|[^}]+}", r"\1", jp)
    tokens = list(tagger(text))
    result = []
    i = 0
    while i < len(tokens):
        t = tokens[i]
        s = t.surface
        f = t.feature
        base = (f[6] if f[6] != "*" else s).replace(":", "")
        tag = parts.get(f[0], f[0])
        for end in range(min(i + 9, len(tokens)), i, -1):
            group = "".join(x.surface for x in tokens[i:end])
            if group in chunk_set and (end > i + 1 or group in forms):
                s = group
                base = forms.get(s, s)
                tag = "名词" if s in names else "表达"
                i = end - 1
                break
        if tag == "动词" and f[5] == "未然ウ接続":
            tag = "意向"
        # Spoken stammers (e.g. す、すみません / ちょ、ちょっと) should not be tagged as classical verbs.
        if (
            len(s) <= 2
            and re.fullmatch(r"[ぁ-ん]+", s)
            and i + 2 < len(tokens)
            and tokens[i + 1].surface == "、"
            and tokens[i + 2].surface.startswith(s)
        ):
            base = s
            tag = "语气"
        # Standalone emphatic glottal stop before punctuation (e.g. すみませんっ！)
        elif s == "っ" and (
            i + 1 >= len(tokens) or tokens[i + 1].surface in "！。、？…・「」『』"
        ):
            base = "っ"
            tag = "语气"
        result.append([s, base, tag])
        i += 1
    assert re.sub(r"\s+", "", "".join(t[0] for t in result)) == re.sub(r"\s+", "", text), text
    return result


lex = {}


def encode(line: str):
    return [lex.setdefault(tuple(t), len(lex)) for t in split(line)]


rows = [[encode(line[0]) for line in scene["lines"]] for scene in stories]

# Index all other teaching surfaces (N5-N2) with the same morphology as the N5 reader.
# Store token IDs only. Sentence keys are reconstructed from their surfaces.
course = json.loads(
    subprocess.check_output(
        [
            "node",
            "--input-type=module",
            "-e",
            r"""
import fs from "node:fs";
import vm from "node:vm";
import { createRequire } from "node:module";
import { Drills } from "./src/domain/drills.ts";

const require = createRequire(import.meta.url);
const meta = require("./data/course-meta.js").levelSources || {};
void meta;

const files = ["words", "grammar", "n4", "advanced", "context", "plan", "n5", "passages"];
if (fs.existsSync("data/levels.js")) files.push("levels");
const code = files.map((x) => fs.readFileSync("data/" + x + ".js", "utf8")).join("\n");
const rows = vm.runInNewContext(
  code + `
;(() => {
  const allStories = [...STORIES];
  const allThemes = typeof N5_THEMES !== "undefined" ? [...N5_THEMES] : [];
  const allPapers = [...N5_PAPERS, ...N5_REVIEWS];
  const out = [
    ...allStories.map((s) => s.title),
    ...N5_SPOKEN.map((a) => a[2]),
    ...PASSAGES.flatMap((rows) => rows.map((a) => a[0])),
    ...PAIRS.flatMap((a) => (a ? a.slice(1, 3) : [])),
    ...Drills.frames.map((a) => a[0].replaceAll("|", "")),
  ];
  if (typeof levelData !== "undefined" && Array.isArray(levelData)) {
    for (const lv of levelData) {
      if (Array.isArray(lv.spellings)) {
        for (const w of lv.spellings) if (typeof w === "string") out.push(w);
      }
      if (Array.isArray(lv.grammar)) {
        for (const g of lv.grammar) {
          if (typeof g?.[0] === "string") out.push(g[0]);
          if (typeof g?.[3] === "string") out.push(g[3]);
        }
      }
      if (Array.isArray(lv.gaps)) {
        for (const c of lv.gaps) {
          if (typeof c?.[0] === "string") out.push(c[0]);
          if (Array.isArray(c?.[1])) out.push(...c[1]);
        }
      }
      if (Array.isArray(lv.lines)) {
        for (const l of lv.lines) {
          if (typeof l?.[1] === "string") out.push(l[1]);
          if (Array.isArray(l?.[3])) {
            for (const pair of l[3]) if (typeof pair?.[0] === "string") out.push(pair[0]);
          }
        }
      }
    }
  }
  for (const [grammar, lessons, cloze] of [
    [N5_GRAMMAR, N5_LESSONS, N5_CLOZE],
    [N4_GRAMMAR, [], []],
    [N3_GRAMMAR, [], []],
    [N2_GRAMMAR, [], []],
  ]) {
    for (const g of grammar) out.push(g[0], g[3]);
    for (const l of lessons) out.push(l[1], ...l[3].map((a) => a[0]));
    for (const c of cloze) out.push(c[0], ...c[1]);
  }
  for (const section of allStories) {
    for (const rule of section.rules || []) for (const [jp] of rule.examples) out.push(jp);
    for (const t of section.tasks || []) {
      if (t.options) out.push(...t.options);
      if (t.drillAnswer) out.push(t.drillAnswer);
    }
  }
  for (const theme of allThemes) {
    for (const p of theme.pages || []) for (const c of p.clips || []) out.push(c.jp);
    for (const q of theme.quiz || []) out.push(q.ask, ...q.options);
  }
  for (const paper of [...allPapers, ...allStories.filter((s) => s.rules).map((s) => ({ questions: s.tasks }))]) {
    for (const q of paper.questions || []) out.push(q.ask, ...(q.options || []), ...(q.turns || []).map((t) => t.jp));
    for (const block of paper.blocks || []) out.push(...block.lines);
  }
  return out.filter((t) => typeof t === "string");
})()`,
  { Drills },
);

// Scan src/domain/levels/{n5,n4,n3,n2} TS curriculum modules for TRY! dialogues, grammar, quizzes & compareTables.
const walkTs = (dir) => {
  const acc = [];
  if (!fs.existsSync(dir)) return acc;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = dir + "/" + ent.name;
    if (ent.isDirectory()) acc.push(...walkTs(p));
    else if (ent.name.endsWith(".ts")) acc.push(p);
  }
  return acc;
};
for (const lv of ["n5", "n4", "n3", "n2"]) {
  for (const file of walkTs("src/domain/levels/" + lv)) {
    const src = fs.readFileSync(file, "utf8");
    for (const m of src.matchAll(/(?:"(?:jp|text|stem|form|ask|partnerLine|swapAnswer|prefix|suffix|left|right|titleJa)"|\b(?:jp|text|stem|form|ask|partnerLine|swapAnswer|prefix|suffix|left|right|titleJa))\s*:\s*"([^"\\]*(?:\\.[^"\\]*)*)"/g)) {
      const s = m[1].replace(/\\n/g, "\n").replace(/\\"/g, "\"");
      if (/[ぁ-ヿ]/.test(s)) rows.push(...s.split("\n"));
    }
    for (const m of src.matchAll(/(?:"(?:opts|options|pair|chips|lines)"|\b(?:opts|options|pair|chips|lines))\s*:\s*\[([^\]]+)\]/g)) {
      for (const qm of m[1].matchAll(/"([^"\\]*(?:\\.[^"\\]*)*)"/g)) {
        const s = qm[1].replace(/\\n/g, "\n").replace(/\\"/g, "\"");
        if (/[ぁ-ヿ]/.test(s)) rows.push(...s.split("\n"));
      }
    }
  }
}
console.log(JSON.stringify(rows));
""",
        ]
    )
)

# Keep bunsetsu chunking regression benchmark lines asserted by tests/study.cjs indexed.
benchmark_lines = [
    "あっ、す、すみませんっ！しゃべりすぎました！",
    "ふふっ、もう高校二年生だね。",
    "鏡の前で練習しようよ！",
    "ねえ心羽、去年の文化祭のあと、「次は心羽が主人公のアニメを作ろう」って話したの、覚えてる？",
]


def surface(s: str) -> str:
    return re.sub(r"{([^|]+)\|[^}]+}", r"\1", s)


seen = {surface(line[0]) for scene in stories for line in scene["lines"]}
extra = []
for line in course + chunks + benchmark_lines:
    text = surface(line)
    for part in [text, *re.findall(r"[ぁ-ヿ一-鿿々ーヶヵ]+", text)]:
        if not part or part in seen or re.search(r"[ \t\r\n]", part):
            continue
        seen.add(part)
        extra.append(encode(part))

with open("data/tokens.js", "w", encoding="utf-8") as out:
    out.write("// Generated by scripts/build-tokens.py\nconst TOKEN_INDEX = {tokens:[\n")
    for t in lex:
        out.write(json.dumps(t, ensure_ascii=False) + ",\n")
    out.write("],lines:[\n")
    for r in rows:
        out.write(json.dumps(r) + ",\n")
    out.write("],extra:[\n")
    for r in extra:
        out.write(json.dumps(r) + ",\n")
    out.write("]};\n")
