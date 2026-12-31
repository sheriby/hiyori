const fs = require("node:fs"),
  path = require("node:path"),
  vm = require("node:vm"),
  assert = require("node:assert/strict");
const { Hiyori } = require("../src/domain/study.ts");
const { Review } = require("../src/domain/review.ts");
const { Insights } = require("../src/domain/insights.ts");
const { Drills } = require("../src/domain/drills.ts");
const { Romaji } = require("../src/domain/romaji.ts");
const { STORIES, TOKEN_INDEX } = vm.runInNewContext(
  ["words", "grammar", "plan", "context", "n5", "tokens"]
    .map((name) => fs.readFileSync("data/" + name + ".js", "utf8"))
    .join("\n") + "\n;({STORIES,TOKEN_INDEX})",
);
for (const [s, story] of STORIES.entries())
  for (const [j, [jp]] of story.lines.entries()) {
    const tokens = TOKEN_INDEX.lines[s][j].map((x) => TOKEN_INDEX.tokens[x]);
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

// Leading quote punctuation must be preserved on the right slot without merging across quotes.
const qSlots0 = Drills.dictationWordSlots(
  "「ほしぞら」の{木下|きのした}さん、{土曜日|どようび}も{働|はたら}きますか。",
);
assert.equal(qSlots0[0].punctBefore, "「");
assert.equal(qSlots0[0].kana, "ほしぞら");
assert.equal(qSlots0[0].punctAfter, "」");

const qSlots1 = Drills.dictationWordSlots(
  "{喫茶店|きっさてん}「ほしぞら」はどこですか。",
);
assert.equal(qSlots1[0].punctAfter, "");
assert.equal(qSlots1[1].punctBefore, "「");
assert.equal(qSlots1[1].kana, "ほしぞら");
assert.equal(qSlots1[1].punctAfter, "」");

// Pure 1-for-1 substitution must highlight only the wrong char, never emit a spurious missing blank.
const dSub = Drills.diffDictation(
  "「ほしぞら」の{木下|きのした}さん、{土曜日|どようび}も{働|はたら}きますか。",
  "ほしぞらのきのしたさんとようびもはたらきますか",
);
assert.equal(dSub.ok, false);
assert.equal(
  dSub.chunks
    .filter((c) => c.kind === "wrong")
    .map((c) => c.text)
    .join(""),
  "と",
);
assert.equal(
  dSub.chunks.filter((c) => c.kind === "miss").length,
  0,
);

// Wrong char combined with genuine omission must show both wrong and missing markers.
const dSubMiss = Drills.diffDictation("{土曜日|どようび}も", "とびも");
assert.equal(dSubMiss.ok, false);
assert.equal(
  dSubMiss.chunks
    .filter((c) => c.kind === "wrong")
    .map((c) => c.text)
    .join(""),
  "と",
);
assert.equal(dSubMiss.chunks.filter((c) => c.kind === "miss").length, 1);

// Leading and trailing omissions must still show missing markers.
const dLeadMiss = Drills.diffDictation("そうです", "です");
assert.equal(dLeadMiss.chunks.find((c) => c.kind === "miss")?.text, "＿");
const dTrailMiss = Drills.diffDictation("そうです", "そう");
assert.equal(dTrailMiss.chunks.find((c) => c.kind === "miss")?.text, "＿");

// Authored chunk texts must drive dictation slots verbatim (matching sentence breakdown).
const workSrc = "{今日|きょう}の{仕事|しごと}は{五時|ごじ}に{終|お}わります。{五時|ごじ}{半|はん}に{寝|ね}ますか。";
const workChunks = ["今日の", "仕事は", "五時に", "終わります。", "五時半に", "寝ますか。"];
const workSlots = Drills.dictationWordSlots(workSrc, workChunks);
assert.deepEqual(
  workSlots.map((s) => s.kana),
  ["きょうの", "しごとは", "ごじに", "おわります", "ごじはんに", "ねますか"],
);
assert.equal(workSlots[3].punctAfter, "。");
assert.equal(workSlots[5].punctAfter, "。");

// Embedded quotes inside an authored chunk must stay attached without dropping punctuation.
const quoteSlots = Drills.dictationWordSlots(
  "「ほしぞら」の{木下|きのした}さん、{土曜日|どようび}も{働|はたら}きますか。",
  ["「ほしぞら」の", "木下さん、", "土曜日も", "働きますか。"],
);
assert.deepEqual(
  quoteSlots.map((s) => s.kana),
  ["ほしぞら", "の", "きのしたさん", "どようびも", "はたらきますか"],
);
assert.equal(quoteSlots[0].punctBefore, "「");
assert.equal(quoteSlots[0].punctAfter, "」");
assert.equal(quoteSlots[2].punctAfter, "、");

// Pure fallback without authored chunks must still keep kanji stems and time compounds intact.
const workFallback = Drills.dictationWordSlots(workSrc).map((s) => s.kana);
assert.ok(!workFallback.includes("ごじにお"), workFallback.join("|"));
assert.ok(!workFallback.includes("わります"), workFallback.join("|"));
assert.ok(!workFallback.includes("はんにねますか"), workFallback.join("|"));
assert.ok(workFallback.includes("おわります"), workFallback.join("|"));
assert.ok(workFallback.includes("ねますか"), workFallback.join("|"));

// Every line across all 144 N5 stories must map cleanly to non-empty slots with exact reading parity.
for (const [s, story] of STORIES.entries()) {
  for (const [j, [jp]] of story.lines.entries()) {
    const chunkTexts = Array.isArray(story.chunks?.[j]) && story.chunks[j].length
      ? story.chunks[j].map((c) => c[0])
      : Hiyori.chunkTokens(
          TOKEN_INDEX.lines[s][j].map((x) => {
            const [t, b, p] = TOKEN_INDEX.tokens[x];
            return { t, b, p };
          }),
        ).map((c) => c.text);
    const lineSlots = Drills.dictationWordSlots(jp, chunkTexts);
    assert.ok(
      lineSlots.every((sl) => sl.kanaLen > 0),
      `Empty slot in story ${s} line ${j}: ${jp}`,
    );
    assert.equal(
      lineSlots.map((sl) => sl.kana).join(""),
      Hiyori.clean(Drills.reading(jp)),
      `Reading mismatch in story ${s} line ${j}: ${jp}`,
    );
  }
}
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
// Known (permanently mastered) words leave the due queue while counting as mastered.
const knownCard = Review.master(null, now);
assert.equal(knownCard.known, true);
assert.equal(knownCard.level, 5);
assert.equal(Review.isKnown(knownCard), true);
assert.equal(Review.due({ 1: knownCard }, now + 86400000 * 365).length, 0);
assert.equal(Review.clock(knownCard, now), "已熟记");
assert.equal(Insights.progress([1], { 1: knownCard }).mastered, 1);
// Re-grading a known word as missed puts it back into active review.
const regradedKnown = Review.grade(knownCard, false, now + 1000);
assert.ok(!regradedKnown.known);
assert.equal(Review.due({ 1: regradedKnown }, regradedKnown.due).length, 1);
// Snoozing backlog spreads excess due cards across future days without touching known cards.
const backlogQueue = { 999: Review.master(null, now) };
for (let k = 0; k < 55; k++) backlogQueue[k] = { level: 1, due: now - (55 - k) * 1000 };
const moved = Review.snoozeDue(backlogQueue, now, { keep: 20, dailyGoal: 20 });
assert.equal(moved, 35);
assert.equal(Review.due(backlogQueue, now).length, 20);
assert.equal(Review.due(backlogQueue, now + 86400000).length, 40);
assert.equal(Review.due(backlogQueue, now + 2 * 86400000).length, 55);
assert.equal(backlogQueue[999].known, true);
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
const tokenize = Hiyori.createTokenizer(TOKEN_INDEX, () => false);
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
  ["konnnichiha", "こんにちは"],
  ["onnna", "おんな"],
  ["onna", "おんあ"],
  ["honnya", "ほんや"],
  ["hon'ya", "ほんや"],
  ["kinnyoubi", "きんようび"],
  ["kanni", "かんい"],
  ["sennenn", "せんえん"],
  ["honnnya", "ほんにゃ"],
  ["on'na", "おんな"],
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
// Live typing mode holds a trailing single 'n' until disambiguated, while submit mode commits it.
for (const [roman, expected] of [
  ["n", "n"],
  ["ni", "に"],
  ["ny", "ny"],
  ["nya", "にゃ"],
  ["shashin", "しゃしn"],
  ["shashinn", "しゃしん"],
  ["shashin'", "しゃしん"],
  ["xn", "ん"],
  ["tenk", "てんk"],
  ["tenki", "てんき"],
  ["shashin,", "しゃしん、"],
  ["onna", "おんあ"],
  ["onnna", "おんな"],
  ["konnnichiha", "こんにちは"],
  ["honny", "ほんy"],
  ["honnya", "ほんや"],
  ["kanni", "かんい"],
  ["sennen", "せんえn"],
  ["sennenn", "せんえん"],
])
  assert.equal(Romaji.convert(roman, false, true), expected, "live:" + roman);
assert.equal(Romaji.convert("shashin"), "しゃしん");
const school = { answer: "学校", also: ["がっこう"] };
assert.ok(Drills.accepts(school, Romaji.convert("gakkou")));
assert.ok(!Drills.accepts(school, Romaji.convert("gakou")));
assert.ok(!Drills.accepts(school, Romaji.convert("gakko")));
console.log("Romaji conversion and kana grading OK");

// Exact lines never need the fallback phrase index.
let walks = 0;
const counted = new Proxy(TOKEN_INDEX.tokens, {
  get(rows, key) {
    if (key === Symbol.iterator) walks++;
    return rows[key];
  },
});
const lazy = Hiyori.createTokenizer({ ...TOKEN_INDEX, tokens: counted }, () => false);
lazy("おはようございます。");
assert.equal(walks, 0);
lazy("これは未登録の文章ですね。");
lazy("新しい文章ですか。");
assert.equal(walks, 1);

// Fallback phrase hits must always keep a string part-of-speech tag (never undefined).
for (const tok of tokenize("すみません、未登録のテスト文でした。")) {
  assert.equal(typeof tok.p, "string", `Fallback token ${tok.t} must have string POS`);
}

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
for (const story of STORIES) {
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
for (const [dir, expectedLessons] of [["docs/n5/v4", 24]]) {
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

// Full N4 (432) + N3 (432) + N2 (540) dialogue dictation slot parity gate.
const { buildN4CoursePack } = require("../src/domain/levels/n4/pack.ts");
const { buildN3CoursePack } = require("../src/domain/levels/n3/pack.ts");
const { buildN2CoursePack } = require("../src/domain/levels/n2/pack.ts");
let tryDictationLines = 0;
for (const [lvl, pack] of [
  ["N4", buildN4CoursePack()],
  ["N3", buildN3CoursePack()],
  ["N2", buildN2CoursePack()],
]) {
  for (const [si, st] of pack.stories.entries()) {
    if (!st || st.reading || st.speaking) continue;
    for (const [j, [jp]] of (st.lines || []).entries()) {
      tryDictationLines++;
      const chunkTexts = Array.isArray(st.chunks?.[j]) && st.chunks[j].length
        ? st.chunks[j].map((c) => c[0])
        : undefined;
      const slots = Drills.dictationWordSlots(jp, chunkTexts);
      assert.ok(
        slots.every((sl) => sl.kanaLen > 0),
        `Empty dictation slot in ${lvl} story ${si} line ${j}: ${jp}`,
      );
      assert.equal(
        slots.map((sl) => sl.kana).join(""),
        Hiyori.clean(Drills.reading(jp)),
        `Dictation reading mismatch in ${lvl} story ${si} line ${j}: ${jp}`,
      );
    }
  }
}
assert.equal(tryDictationLines, 1404, `Expected 1404 N4-N2 dialogue lines checked, got ${tryDictationLines}`);

// N2 Latin/alphanumeric & special punctuation dictation regressions (M-P0-47).
assert.ok(Drills.matchDictation("ATMで{下|お}ろします。", "ATMでおろします"), "Latin ATM dictation");
assert.ok(Drills.matchDictation("{容量|ようりょう}は4MBです。", "ようりょうは4MBです"), "Digit+Latin 4MB dictation");
assert.ok(Drills.matchDictation("LEDとB{案|あん}を{選|えら}ぶ。", "LEDとBあんをえらぶ"), "LED + B案 dictation");
assert.ok(Drills.matchDictation("①{時間|じかん}：9:00～17:00｜A＆B", "じかん9001700AB"), "Special punctuation ignored in dictation");

// Extended Romaji edge cases (n before b/p/m, katakana foreign combos, small tsu).
for (const [roman, expected] of [
  ["shinbun", "しんぶん"],
  ["enpitsu", "えんぴつ"],
  ["tsukue", "つくえ"],
  ["chichi", "ちち"],
  ["fuyu", "ふゆ"],
  ["xtsu", "っ"],
  ["ltsu", "っ"],
]) {
  assert.equal(Romaji.convert(roman), expected, "ext-romaji:" + roman);
}
assert.equal(Romaji.convert("pa-thi-", true), "パーティー");

// SavedView robustness regression (M-P0-48): must null-guard table lookups so stale/OOB stars never white-screen.
const savedViewSrc = fs.readFileSync(path.join(__dirname, "../src/views/SavedView.vue"), "utf8");
assert.doesNotMatch(
  savedViewSrc,
  /PASSAGES\[i\]\[j\]|LESSONS\[i\]\[3\]\[j\]/,
  "SavedView.vue must null-guard PASSAGES[i] and LESSONS[i] against stale/OOB bookmarks",
);
assert.doesNotMatch(
  savedViewSrc,
  /\bWORDS\[i\]\[0\]|\bLESSONS\[i\]\[0\]|\bGRAMMAR\[i\]\[0\]/,
  "SavedView.vue must null-guard WORDS[i]/LESSONS[i]/GRAMMAR[i] against OOB indices",
);

// Legacy broadcast/anime terms must be completely purged from drills.ts & study.ts (M-P0-34).
const LEGACY_STUDY_RE = /放送室|録音機|マイク|アニメ部|ぽてねこ|山崎|社长名|社员名/;
for (const rel of ["src/domain/drills.ts", "src/domain/study.ts"]) {
  const src = fs.readFileSync(path.join(__dirname, "..", rel), "utf8");
  const hit = src.match(LEGACY_STUDY_RE);
  assert.equal(hit, null, `${rel} must not contain legacy broadcast/anime term: ${hit?.[0]}`);
}

// P1-A2: Unified searchKeys helper (spaced Romaji + Simplified Chinese -> Japanese Kanji, zero 4x duplication)
const searchKeysMod = require("../src/utils/searchKeys.ts");
assert.ok(
  searchKeysMod.buildSearchKeys("te iru").includes("ている"),
  'buildSearchKeys("te iru") must include "ている"',
);
assert.ok(
  searchKeysMod.buildSearchKeys("te iru").includes("テイル"),
  'buildSearchKeys("te iru") must include "テイル"',
);
assert.ok(
  searchKeysMod.buildSearchKeys("to omoimasu").includes("とおもいます"),
  'buildSearchKeys("to omoimasu") must include "とおもいます"',
);
assert.ok(
  searchKeysMod.buildSearchKeys("电车").includes("電車"),
  'buildSearchKeys("电车") must expand to Shinjitai "電車"',
);
for (const viewRel of [
  "src/views/CatalogView.vue",
  "src/views/VocabBookView.vue",
  "src/views/SavedView.vue",
  "src/views/WordGuideView.vue",
]) {
  const viewSrc = fs.readFileSync(path.join(__dirname, "..", viewRel), "utf8");
  assert.ok(
    !viewSrc.includes("ROMAJI_QUERY_RE"),
    `${viewRel} must reuse shared src/utils/searchKeys.ts instead of duplicating ROMAJI_QUERY_RE`,
  );
}

console.log("Bunsetsu phrase chunking, N4-N2 dictation parity, SavedView safety & clean drills OK");
