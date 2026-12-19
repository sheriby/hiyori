const fs = require("node:fs"),
  path = require("node:path"),
  vm = require("node:vm"),
  assert = require("node:assert/strict");
const { Hiyori } = require("../src/domain/study.ts");
const { Review } = require("../src/domain/review.ts");
const { Drills } = require("../src/domain/drills.ts");
const { Romaji } = require("../src/domain/romaji.ts");
const { STORIES, N5_INDEX } = vm.runInNewContext(
  ["words", "grammar", "plan", "context", "n5", "n5-tokens"]
    .map((name) => fs.readFileSync("data/" + name + ".js", "utf8"))
    .join("\n") + "\n;({STORIES,N5_INDEX})",
);
for (const [s, story] of STORIES.entries())
  for (const [j, [jp]] of story.lines.entries()) {
    const tokens = N5_INDEX.lines[s][j].map((x) => N5_INDEX.tokens[x]);
    assert.equal(
      tokens.map((t) => t[0]).join(""),
      jp.replace(/\{([^|]+)\|[^}]+\}/g, "$1").replaceAll(" ", ""),
    );
    tokens.forEach((_, k) => Hiyori.explain(tokens, k));
    const words = Hiyori.readingWords(
      jp,
      tokens.map(([t, b, p]) => ({ t, b, p })),
    );
    assert.equal(words.flatMap((w) => w.pieces.map((p) => p.src)).join(""), jp);
    for (const word of words) {
      const surface = word.pieces.map((p) => p.text).join("");
      if (["おいしい", "冷たい", "天気予報"].includes(surface))
        assert.equal(word.query, surface);
    }
    if (jp === "ありがとう。ああ、おいしいですね！") {
      const word = words.find((w) => w.query === "おいしい");
      assert.equal(word.pieces.map((p) => p.text).join(""), "おいしい");
    }
  }
assert.equal(Hiyori.clean("　ハロー！"), "はろー");
assert.equal(Hiyori.clean("はい、そうです。"), "はいそうです");
assert.equal(Hiyori.clean("『八時半』——（部室）"), "八時半部室");
assert.ok(Drills.accepts({ answer: "はい、そうです。" }, "はいそうです"));
assert.ok(Drills.accepts({ answer: "ユズハさん、どうぞよろしく！" }, "ゆずはさんどうぞよろしく"));
assert.ok(!Drills.accepts({ answer: "はい、そうです。" }, "はいそです"));
assert.ok(Drills.matchDictation("ここは{１年|いちねん}{２組|にくみ}ですか。", "ここは1年にくみですか"));
assert.ok(Drills.matchDictation("ここは{１年|いちねん}{２組|にくみ}ですか。", "ここは、いちねんにくみですか？"));
assert.ok(Drills.matchDictation("はい、そうです。", "はい、そうです。"));
assert.ok(Drills.matchDictation("はい、そうです。", "はいそうです"));
const dMiss = Drills.diffDictation("はい、そうです。", "はい、そです。");
assert.equal(dMiss.ok, false);
assert.ok(dMiss.percent >= 80 && dMiss.percent < 100);
assert.equal(dMiss.chunks.map((c) => c.text).join(""), "はい、そ＿です。");
assert.equal(dMiss.chunks.find((c) => c.kind === "miss")?.text, "＿");
console.log("All N5 lines indexed");
const now = Date.UTC(2026, 1, 1);
for (const old of [null, { level: 3, due: now }]) {
  const again = Review.grade(old, false, now);
  const good = Review.grade(old, true, now);
  assert.ok(again.due > now && again.due < good.due);
  const second = Review.grade(JSON.parse(JSON.stringify(good)), true, good.due);
  assert.ok(second.card.reps > good.card.reps && second.due > good.due);
  assert.equal(Review.due({ 1: again, 2: good }, again.due).join(","), "1");
}
for (let i = 0; i < 24; i++)
  for (const mode of ["order", "particle"]) {
    const f = Drills.frame(i, mode);
    assert.ok(Drills.accepts(f, f.answer));
    assert.ok(!Drills.accepts(f, ""));
    assert.equal(
      f.parts.join(""),
      mode === "order" ? f.answer : f.stem.replace("（　）", f.answer),
    );
  }
for (let i = 0; i < 24; i++) {
  for (const mode of ["particle", "order"]) {
    const qs = Drills.practiceFrames(
      i,
      mode,
      Array.from({ length: i }, (_, j) => j),
    );
    assert.ok(
      qs.length >= 3 &&
        qs.every((q) => q.i <= i && Drills.accepts(q, q.answer)),
    );
  }
}
const tokenize = Hiyori.createTokenizer(N5_INDEX, () => false);
for (const [jp, word, query] of [
  ["あたたかくなりましたね。", "あたたかく", "あたたかい"],
  ["ありがとうございます", "ありがとうございます", "ありがとうございます"],
  ["ありがとう。ああ、おいしいですね！", "おいしい", "おいしい"],
  ["おはようございます。", "おはようございます", "おはようございます"],
  ["{冷|つめ}たい（　）です。", "冷たい", "冷たい"],
  ["{毎朝|まいあさ}パンを{食|た}べます。", "食べ", "食べる"],
  ["いい天気", "天気", "天気"],
]) {
  const text = jp.replace(/\{([^|]+)\|[^}]+\}/g, "$1");
  const words = Hiyori.readingWords(jp, tokenize(text));
  const match = words.find(
    (w) => w.pieces.map((p) => p.text).join("") === word,
  );
  assert.equal(match?.query, query, jp);
}

for (const [roman, expected] of [
  ["tenki", "てんき"],
  ["gakkou", "がっこう"],
  ["kyou", "きょう"],
  ["shashin", "しゃしん"],
  ["shashinn", "しゃしん"],
  ["konnichiha", "こんにちは"],
  ["onna", "おんな"],
  ["nihongo", "にほんご"],
  ["shin'you", "しんよう"],
  ["shinyou", "しにょう"],
  ["kan'i", "かんい"],
  ["matcha", "まっちゃ"],
  ["ryokou", "りょこう"],
  ["byouin", "びょういん"],
  ["ＴＥＮＫＩ", "てんき"],
  ["gakusei", "がくせい"],
  ["kitte", "きって"],
  ["切手", "切手"],
  ["日ようbi", "日ようび"],
  ["きょう", "きょう"],
  ["k", "k"],
  ["gakk", "がっk"],
  ["hai,soudesu.", "はい、そうです。"],
  ["yuzuhasan,douzoyoroshiku!", "ゆずはさん、どうぞよろしく！"],
  ["desuka?", "ですか？"],
])
  assert.equal(Romaji.convert(roman), expected, roman);
assert.equal(Romaji.convert("ko-hi-", true), "コーヒー");
assert.equal(Romaji.convert("てんき", true), "てんき");
const school = { answer: "学校", also: ["がっこう"] };
assert.ok(Drills.accepts(school, Romaji.convert("gakkou")));
assert.ok(!Drills.accepts(school, Romaji.convert("gakou")));
assert.ok(!Drills.accepts(school, Romaji.convert("gakko")));
console.log("Romaji conversion and kana grading OK");

// Exact lines never need the fallback phrase index.
let walks = 0;
const counted = new Proxy(N5_INDEX.tokens, {
  get(rows, key) {
    if (key === Symbol.iterator) walks++;
    return rows[key];
  },
});
const lazy = Hiyori.createTokenizer({ ...N5_INDEX, tokens: counted }, () => false);
lazy("おはようございます。");
assert.equal(walks, 0);
lazy("これは未登録の文章ですね。");
lazy("新しい文章ですか。");
assert.equal(walks, 1);

// Fallback phrase hits must always keep a string part-of-speech tag (never undefined).
for (const tok of tokenize("すみません、未登録のテスト文でした。")) {
  assert.equal(typeof tok.p, "string", `Fallback token ${tok.t} must have string POS`);
}

// All N4 v2 lines must be indexed with full morphology (no Intl.Segmenter shredding).
const { COURSE_PACKS } = vm.runInNewContext(
  ["words", "grammar", "plan", "context", "n5", "n4-pack"]
    .map((name) => fs.readFileSync("data/" + name + ".js", "utf8"))
    .join("\n") + "\n;({COURSE_PACKS})",
);
const n4Stories = COURSE_PACKS[1].stories;
assert.ok(N5_INDEX.lines.length >= STORIES.length + n4Stories.length, "N4 stories missing from N5_INDEX.lines");
for (const [offset, story] of n4Stories.entries()) {
  const s = STORIES.length + offset;
  for (const [j, [jp]] of story.lines.entries()) {
    const tokens = N5_INDEX.lines[s][j].map((x) => N5_INDEX.tokens[x]);
    assert.equal(
      tokens.map((t) => t[0]).join(""),
      jp.replace(/\{([^|]+)\|[^}]+\}/g, "$1").replaceAll(" ", ""),
    );
    for (const [t, b, p] of tokens) {
      assert.equal(typeof t, "string");
      assert.equal(typeof b, "string");
      assert.equal(typeof p, "string");
    }
    tokens.forEach((_, k) => Hiyori.explain(tokens, k));
  }
}
const mioriLine = tokenize("あっ、す、すみませんっ！しゃべりすぎました！");
assert.ok(mioriLine.every((tok) => typeof tok.p === "string" && tok.p.length > 0));
assert.ok(mioriLine.some((tok) => tok.t === "しゃべり" && tok.b === "しゃべる"), "しゃべり must not be split into しゃ + べり");
console.log("All N4 v2 lines indexed");

// Bunsetsu phrase chunking for interlinear sentence breakdown
const chunkText = (jp) => [...Hiyori.chunkTokens(tokenize(jp)).map((c) => c.text)];
assert.deepEqual(chunkText("あっ、す、すみませんっ！しゃべりすぎました！"), [
  "あっ、",
  "す、すみませんっ！",
  "しゃべりすぎました！",
]);
assert.deepEqual(chunkText("ふふっ、もう高校二年生だね。"), [
  "ふふっ、",
  "もう",
  "高校二年生だね。",
]);
assert.deepEqual(chunkText("鏡の前で練習しようよ！"), [
  "鏡の",
  "前で",
  "練習しようよ！",
]);
assert.deepEqual(
  chunkText("ねえ心羽、去年の文化祭のあと、「次は心羽が主人公のアニメを作ろう」って話したの、覚えてる？"),
  [
    "ねえ",
    "心羽、",
    "去年の",
    "文化祭の",
    "あと、",
    "「次は",
    "心羽が",
    "主人公の",
    "アニメを",
    "作ろう」って",
    "話したの、",
    "覚えてる？",
  ],
);
for (const story of [...STORIES, ...n4Stories]) {
  for (const [jp] of story.lines) {
    const plain = jp.replace(/\{([^|]+)\|[^}]+\}/g, "$1").replaceAll(" ", "");
    const chunks = Hiyori.chunkTokens(tokenize(plain));
    assert.ok(chunks.length >= 1, "At least one chunk: " + plain);
    assert.equal(chunks.map((c) => c.text).join(""), plain, "Chunks must preserve full text: " + plain);
  }
}
// Particles must never hijack chunk labels when content words have no vocab gloss.
const guestChunks = Hiyori.chunkTokens([
  { t: "来賓", b: "来賓", p: "名词", note: "名词" },
  { t: "の", b: "の", p: "助词", note: "连接修饰语与名词，常表示所属" },
  { t: "リスト", b: "リスト", p: "名词", note: "名词" },
  { t: "も", b: "も", p: "助词", note: "也，追加同类信息" },
]);
assert.equal(guestChunks[0].label, "定语");
assert.equal(guestChunks[1].label, "也");
const { validateDir } = require("../scripts/validate-breakdowns.cjs");
for (const [dir, expectedLessons] of [
  ["docs/n5/v4", 24],
  ["docs/n4/v2", 24],
  ["docs/n3/v1", 18],
  ["docs/n2/v1", 18],
]) {
  assert.ok(fs.existsSync(path.join(dir, "breakdowns")), `${dir} missing breakdowns directory`);
  const res = validateDir(dir, null, true);
  assert.equal(res.errors.length, 0, `${dir} authored breakdowns errors: ${res.errors.slice(0, 3).join("; ")}`);
  assert.equal(res.checkedLessons, expectedLessons, `${dir} must cover all ${expectedLessons} lessons`);
}
let n5DialogueCount = 0;
for (let s = 0; s < 24 * 6; s++) {
  if (s % 6 >= 4) continue;
  const story = STORIES[s];
  assert.ok(
    story && Array.isArray(story.chunks) && story.chunks.length === story.lines.length,
    `data/n5.js story #${s} (${story?.label || "?"}) missing compiled chunks`,
  );
  n5DialogueCount++;
}
assert.equal(n5DialogueCount, 96, "Expected 96 N5 dialogue scenes with compiled chunks");
for (const [packFile, stageIdx, label] of [
  ["data/n3-pack.js", 2, "N3 v1"],
  ["data/n2-pack.js", 3, "N2 v1"],
]) {
  const packStories = vm.runInNewContext(
    fs.readFileSync(packFile, "utf8") + `\nCOURSE_PACKS[${stageIdx}].stories`,
  );
  for (const story of packStories) {
    for (const [jp] of story.lines) {
      const plain = jp.replace(/\{([^|]+)\|[^}]+\}/g, "$1").replaceAll(" ", "");
      const tokens = tokenize(plain);
      assert.equal(tokens.map((t) => t.t).join(""), plain, `${label} line missing from token index: ${plain}`);
    }
  }
  console.log(`All ${label} lines indexed`);
}
console.log("Bunsetsu phrase chunking and authored breakdowns OK");
