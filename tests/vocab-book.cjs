const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

(async () => {
  const root = path.resolve(__dirname, "..");
  const { buildN5VocabPacks, getN5VocabPack, selectVocabBatch } = await import(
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
  assert.equal(allN5Ids.length, 936, `Expected 936 N5 words, got ${allN5Ids.length}`);

  const coreIdSet = new Set(store.inStage("w", 0));
  const packs = buildN5VocabPacks(allN5Ids, store.WORDS, coreIdSet);

  // 1. Overview packs partition all 936 N5 words cleanly.
  const core = packs.find((p) => p.id === "core");
  const extra = packs.find((p) => p.id === "extra");
  assert.ok(core && extra);
  assert.equal(core.ids.length + extra.ids.length, 936);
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
  const v3 = getN5VocabPack("verb-v3", allN5Ids, store.WORDS, coreIdSet);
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
})();
