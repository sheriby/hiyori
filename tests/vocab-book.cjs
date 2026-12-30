const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

(async () => {
  const root = path.resolve(__dirname, "..");
  const { buildVocabPacks, getVocabPack, selectVocabBatch } = await import(
    "../src/domain/vocabBook.ts"
  );
  const { classifyN5Word } = await import("../src/domain/wordGuide.ts");

  const code = [
    "words",
    "grammar",
    "plan",
    "n4",
    "advanced",
    "context",
    "n5",
  ]
    .map((f) => fs.readFileSync(path.join(root, "data", f + ".js"), "utf8"))
    .join("\n");
  const { courseStoreCode } = require("./helpers/load-course-store.cjs");
  const store = vm.runInNewContext(
    code +
      "\n" +
      require("../scripts/level-data.cjs")() +
      "\n" +
      courseStoreCode() +
      "\n({WORDS,owners,inStage,N5_CONTEXTUAL})",
  );

  const allN5Ids = [];
  for (let i = 0; i < store.owners.w.length; i++) {
    if (store.owners.w[i] === 0) allN5Ids.push(i);
  }
  assert.equal(allN5Ids.length, 939, `Expected 939 N5 words, got ${allN5Ids.length}`);

  const coreIdSet = new Set(store.inStage("w", 0));
  const packs = buildVocabPacks(allN5Ids, store.WORDS, coreIdSet, 0);

  // 1. Overview packs partition all 939 N5 words cleanly.
  const core = packs.find((p) => p.id === "core");
  const extra = packs.find((p) => p.id === "extra");
  assert.ok(core && extra);
  assert.equal(core.ids.length + extra.ids.length, 939);
  const overlap = core.ids.filter((id) => extra.ids.includes(id));
  assert.equal(overlap.length, 0);

  // 2. POS packs cover every verb & adj across all 936 words.
  const posIds = ["verb-v1", "verb-v2", "verb-v3", "adj-i", "adj-na"];
  const posUnion = new Set();
  for (const pid of posIds) {
    const p = packs.find((x) => x.id === pid);
    assert.ok(p && p.ids.length > 0, `POS pack ${pid} must be non-empty`);
    for (const id of p.ids) {
      assert.ok(!posUnion.has(id), `Duplicate id ${id} across POS packs`);
      posUnion.add(id);
    }
  }
  const v3 = getVocabPack("verb-v3", allN5Ids, store.WORDS, coreIdSet, 0);
  assert.ok(v3.ids.includes(322), "verb-v3 must include する (322)");
  assert.ok(v3.ids.includes(214), "verb-v3 must include 来る (214)");
  assert.ok(v3.ids.includes(249), "verb-v3 must include コピーする (249)");
  assert.ok(
    v3.ids.some((id) => store.WORDS[id]?.[0] === "運転します"),
    "verb-v3 must include 運転します",
  );

  // 3. Theme packs partition 100% of pos === "other" words with zero drops or overlaps.
  const otherExpected = allN5Ids.filter(
    (id) => classifyN5Word(id, store.WORDS[id]).pos === "other",
  );
  const themeIds = [
    "time-num",
    "place-move",
    "people-life",
    "food-daily",
    "school-work",
    "expr-gram",
  ];
  const themeUnion = new Set();
  const themeCounts = {};
  for (const tid of themeIds) {
    const p = packs.find((x) => x.id === tid);
    assert.ok(p && p.ids.length > 0, `Theme pack ${tid} must be non-empty`);
    themeCounts[tid] = p.ids.length;
    for (const id of p.ids) {
      assert.ok(!themeUnion.has(id), `Duplicate id ${id} across theme packs`);
      themeUnion.add(id);
    }
  }
  assert.equal(
    themeUnion.size,
    otherExpected.length,
    `Theme union (${themeUnion.size}) must equal pos==="other" count (${otherExpected.length})`,
  );
  assert.ok(
    themeCounts["expr-gram"] / otherExpected.length < 0.65,
    `expr-gram bucket too lopsided: ${themeCounts["expr-gram"]}/${otherExpected.length}`,
  );

  // 4. selectVocabBatch prioritizes due -> fresh, respects batchSize, and falls back to oldest due.
  const samplePack = [1, 2, 3, 4, 5, 6];
  const reviewMap = {
    1: { due: 500 },
    2: { due: 100 },
    3: { due: 900 },
  };
  const dueSet = new Set([1, 2]);
  assert.deepEqual(selectVocabBatch(samplePack, reviewMap, dueSet, 4), [2, 1, 4, 5]);
  assert.deepEqual(selectVocabBatch(samplePack, reviewMap, dueSet, 2), [2, 1]);
  assert.deepEqual(selectVocabBatch([1, 2, 3], reviewMap, new Set(), 2), [2, 1]);

  console.log(
    `N5 vocab book OK: ${allN5Ids.length} words (${core.ids.length} core + ${extra.ids.length} extra), themes ${JSON.stringify(themeCounts)}`,
  );
  const allStageThemeIndex = [{ label: "N5", packs, wordsMap: store.WORDS }];

  // 5. N4 vocab book invariants (630 words: 499 dialogue + 131 decoupled).
  const { N4_DIALOGUE_WORD_IDS } = await import("../src/domain/levels/n4/wordGuide.ts");
  const { classifyWord } = await import("../src/domain/wordGuide.ts");
  const n4Ctx = {};
  vm.runInNewContext(
    fs.readFileSync(path.join(root, "data/n4.js"), "utf8") + "\nthis.N4_WORDS = N4_WORDS;",
    n4Ctx,
  );
  const n4Offset = 10000;
  const n4WordsMap = {};
  const allN4Ids = [];
  for (let i = 0; i < n4Ctx.N4_WORDS.length; i++) {
    allN4Ids.push(n4Offset + i);
    n4WordsMap[n4Offset + i] = n4Ctx.N4_WORDS[i];
  }
  assert.equal(allN4Ids.length, 630);
  const n4CoreSet = new Set([...N4_DIALOGUE_WORD_IDS].map((id) => id + n4Offset));
  const n4Packs = buildVocabPacks(allN4Ids, n4WordsMap, n4CoreSet, 1, n4Offset);
  const n4Core = n4Packs.find((p) => p.id === "core");
  const n4Extra = n4Packs.find((p) => p.id === "extra");
  assert.equal(n4Core.ids.length, 500);
  assert.equal(n4Extra.ids.length, 130);
  assert.equal(n4Core.ids.length + n4Extra.ids.length, 630);

  const n4PosUnion = new Set();
  for (const pid of posIds) {
    const p = n4Packs.find((x) => x.id === pid);
    assert.ok(p && p.ids.length > 0, `N4 POS pack ${pid} must be non-empty`);
    for (const id of p.ids) {
      assert.ok(!n4PosUnion.has(id), `Duplicate N4 id ${id} across POS packs`);
      n4PosUnion.add(id);
    }
  }
  const n4OtherExpected = allN4Ids.filter(
    (id) => classifyWord(1, id - n4Offset, n4WordsMap[id]).pos === "other",
  );
  const n4ThemeUnion = new Set();
  const n4ThemeCounts = {};
  for (const tid of themeIds) {
    const p = n4Packs.find((x) => x.id === tid);
    assert.ok(p && p.ids.length > 0, `N4 theme pack ${tid} must be non-empty`);
    n4ThemeCounts[tid] = p.ids.length;
    for (const id of p.ids) {
      assert.ok(!n4ThemeUnion.has(id), `Duplicate N4 id ${id} across theme packs`);
      n4ThemeUnion.add(id);
    }
  }
  assert.equal(n4ThemeUnion.size, n4OtherExpected.length);
  assert.ok(
    n4ThemeCounts["expr-gram"] / n4OtherExpected.length < 0.55,
    `N4 expr-gram bucket too lopsided: ${n4ThemeCounts["expr-gram"]}/${n4OtherExpected.length}`,
  );
  console.log(
    `N4 vocab book OK: ${allN4Ids.length} words (${n4Core.ids.length} dialogue + ${n4Extra.ids.length} decoupled), themes ${JSON.stringify(n4ThemeCounts)}`,
  );
  allStageThemeIndex.push({ label: "N4", packs: n4Packs, wordsMap: n4WordsMap });

  // 6. N3 (1659 words: 540 lesson + 1119 contextual) & N2 (1778 words: 675 lesson + 1103 contextual) vocab books.
  const advCtx = {};
  vm.runInNewContext(
    fs.readFileSync(path.join(root, "data/advanced.js"), "utf8") + "\nthis.N3_WORDS = N3_WORDS; this.N2_WORDS = N2_WORDS;",
    advCtx,
  );
  const { buildN3CoursePack } = await import("../src/domain/levels/n3/pack.ts");
  const { buildN2CoursePack } = await import("../src/domain/levels/n2/pack.ts");
  for (const [label, stage, rows, pack, expectedTotal, expectedCore, offset] of [
    ["N3", 2, advCtx.N3_WORDS, buildN3CoursePack(), 1659, 540, 20000],
    ["N2", 3, advCtx.N2_WORDS, buildN2CoursePack(), 1778, 675, 30000],
  ]) {
    assert.equal(rows.length, expectedTotal);
    const allIds = rows.map((_, i) => offset + i);
    const wordsMap = Object.fromEntries(rows.map((r, i) => [offset + i, r]));
    const ctxSet = new Set(pack.contextual || []);
    const coreSet = new Set(allIds.filter((gid) => !ctxSet.has(gid - offset)));
    assert.equal(coreSet.size, expectedCore, `${label} core count mismatch`);
    const lvPacks = buildVocabPacks(allIds, wordsMap, coreSet, stage, offset);
    const coreP = lvPacks.find((p) => p.id === "core");
    const extraP = lvPacks.find((p) => p.id === "extra");
    assert.equal(coreP.ids.length, expectedCore);
    assert.equal(extraP.ids.length, expectedTotal - expectedCore);
    assert.equal(coreP.ids.length + extraP.ids.length, expectedTotal);
    const posUnion = new Set();
    for (const pid of posIds) {
      const p = lvPacks.find((x) => x.id === pid);
      assert.ok(p && p.ids.length > 0, `${label} POS pack ${pid} must be non-empty`);
      for (const id of p.ids) {
        assert.ok(!posUnion.has(id), `Duplicate ${label} id ${id} across POS packs`);
        posUnion.add(id);
      }
    }
    const otherExpected = allIds.filter((id) => classifyWord(stage, id - offset, wordsMap[id]).pos === "other");
    const themeUnion = new Set();
    const tCounts = {};
    for (const tid of themeIds) {
      const p = lvPacks.find((x) => x.id === tid);
      assert.ok(p && p.ids.length > 0, `${label} theme pack ${tid} must be non-empty`);
      tCounts[tid] = p.ids.length;
      for (const id of p.ids) {
        assert.ok(!themeUnion.has(id), `Duplicate ${label} id ${id} across theme packs`);
        themeUnion.add(id);
      }
    }
    assert.equal(themeUnion.size, otherExpected.length, `${label} theme union mismatch`);
    assert.ok(
      tCounts["expr-gram"] / otherExpected.length < 0.65,
      `${label} expr-gram bucket too lopsided: ${tCounts["expr-gram"]}/${otherExpected.length}`,
    );
    console.log(
      `${label} vocab book OK: ${expectedTotal} words (${coreP.ids.length} core + ${extraP.ids.length} extra), themes ${JSON.stringify(tCounts)}`,
    );
    allStageThemeIndex.push({ label, packs: lvPacks, wordsMap });
  }

  // 7. Wave 5C blind-review A/B theme-bucket regression gate across all 4 levels.
  const expectedBuckets = {
    "school-work": [
      "プログラム", "代名詞", "ポスター", "長方形", "平仮名", "科目", "学部", "奨学金", "部首",
    ],
    "place-move": [
      "私鉄", "南米", "乗換", "別荘", "遊園地", "回り道", "名所", "県", "国境", "都会",
    ],
    "food-daily": [
      "乾電池", "電池", "日用品", "お昼", "昼食", "昼寝", "庖丁", "梯子", "空気", "茶", "飯", "鍋", "餅", "枕",
    ],
    "people-life": [
      "代表", "代理", "大統領", "首相", "助手", "人物", "サラリーマン", "孫", "姪", "坊さん",
    ],
    "expr-gram": [
      "流石", "そういえば", "さて", "どんなに", "そこで", "そのうち", "一体", "元々", "一通り",
    ],
    "time-num": ["リットル"],
  };
  let checkedBucketWords = 0;
  for (const [wantBucket, wordList] of Object.entries(expectedBuckets)) {
    for (const word of wordList) {
      let matched = 0;
      for (const { label, packs: stPacks, wordsMap } of allStageThemeIndex) {
        for (const tid of themeIds) {
          const pack = stPacks.find((p) => p.id === tid);
          if (!pack) continue;
          for (const id of pack.ids) {
            if (wordsMap[id]?.[0] === word) {
              matched++;
              assert.equal(
                tid,
                wantBucket,
                `[${label}] "${word}" (${wordsMap[id]?.[2]}) placed in "${tid}", expected "${wantBucket}"`,
              );
            }
          }
        }
      }
      assert.ok(matched >= 1, `Expected "${word}" to appear in at least one level theme pack`);
      checkedBucketWords += matched;
    }
  }
  console.log(`Wave 5C theme-bucket regressions OK: ${checkedBucketWords} word occurrences verified`);
})();
