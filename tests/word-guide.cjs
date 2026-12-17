const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

(async () => {
  const wg = await import("../src/domain/wordGuide.ts");
  const ctx = {};
  vm.runInNewContext(
    fs.readFileSync("data/words.js", "utf8") + "\nthis.N5_WORDS = N5_WORDS;",
    ctx,
  );
  const words = ctx.N5_WORDS;

  // 1. All curated IDs must be valid N5_WORDS indices.
  for (const id of [
    ...wg.N5_VERB_V1_IDS,
    ...wg.N5_VERB_V2_IDS,
    ...wg.N5_VERB_V3_IDS,
    ...wg.N5_ADJ_I_IDS,
    ...wg.N5_ADJ_NA_IDS,
  ]) {
    assert.ok(id >= 0 && id < words.length, `Invalid word id ${id}`);
  }

  // 2. Classification sanity checks.
  assert.deepEqual(wg.classifyN5Word(0), {
    pos: "verb",
    sub: "v1",
    badge: "一类",
    tricky: undefined,
  });
  assert.equal(wg.classifyN5Word(146).tricky, "特殊一类"); // 帰る
  assert.equal(wg.classifyN5Word(368).sub, "v2"); // 食べる
  assert.equal(wg.classifyN5Word(214).sub, "v3"); // 来る
  assert.equal(wg.classifyN5Word(19).sub, "adj-i"); // 新しい
  assert.equal(wg.classifyN5Word(198).tricky, "假い形"); // きれい
  assert.equal(wg.classifyN5Word(195).tricky, "假い形"); // 嫌い

  // 3. Verb conjugation accuracy across all sound-change classes & irregulars.
  assert.deepEqual(wg.conjugateVerb("会う", "あう", "v1"), {
    masu: "会います",
    te: "会って",
    nai: "会わない",
    ta: "会った",
  });
  assert.deepEqual(wg.conjugateVerb("行く", "いく", "v1"), {
    masu: "行きます",
    te: "行って",
    nai: "行かない",
    ta: "行った",
  });
  assert.deepEqual(wg.conjugateVerb("泳ぐ", "およぐ", "v1"), {
    masu: "泳ぎます",
    te: "泳いで",
    nai: "泳がない",
    ta: "泳いだ",
  });
  assert.deepEqual(wg.conjugateVerb("飲む", "のむ", "v1"), {
    masu: "飲みます",
    te: "飲んで",
    nai: "飲まない",
    ta: "飲んだ",
  });
  assert.deepEqual(wg.conjugateVerb("話す", "はなす", "v1"), {
    masu: "話します",
    te: "話して",
    nai: "話さない",
    ta: "話した",
  });
  assert.deepEqual(wg.conjugateVerb("帰る", "かえる", "v1"), {
    masu: "帰ります",
    te: "帰って",
    nai: "帰らない",
    ta: "帰った",
  });
  assert.deepEqual(wg.conjugateVerb("ある", "ある", "v1"), {
    masu: "あります",
    te: "あって",
    nai: "ない",
    ta: "あった",
  });
  assert.deepEqual(wg.conjugateVerb("食べる", "たべる", "v2"), {
    masu: "食べます",
    te: "食べて",
    nai: "食べない",
    ta: "食べた",
  });
  assert.deepEqual(wg.conjugateVerb("来る", "くる", "v3"), {
    masu: "来ます",
    te: "来て",
    nai: "来ない",
    ta: "来た",
  });
  assert.deepEqual(wg.conjugateVerb("コピーする", "コピーする", "v3"), {
    masu: "コピーします",
    te: "コピーして",
    nai: "コピーしない",
    ta: "コピーした",
  });

  // 4. Adjective conjugation accuracy including irregular いい & な-adj.
  assert.deepEqual(wg.conjugateAdj("新しい", "あたらしい", "adj-i"), {
    neg: "新しくない",
    past: "新しかった",
    mod: "新しい＋名",
  });
  assert.deepEqual(wg.conjugateAdj("いい", "いい", "adj-i"), {
    neg: "よくない",
    past: "よかった",
    mod: "いい＋名",
  });
  assert.deepEqual(wg.conjugateAdj("きれい", "きれい", "adj-na"), {
    neg: "きれいじゃない",
    past: "きれいだった",
    mod: "きれいな＋名",
  });

  // 5. Curated groups and pairs must reference valid words.
  for (const g of wg.VERB_SCENE_GROUPS) {
    assert.ok(g.ids.length >= 10, `Verb scene group ${g.id} too small`);
    for (const id of g.ids) {
      assert.equal(wg.classifyN5Word(id).pos, "verb", `Expected verb for ${id} (${words[id]?.[0]})`);
    }
  }
  for (const g of wg.VERB_PAIR_GROUPS) {
    for (const p of g.pairs) {
      assert.equal(wg.classifyN5Word(p.left).pos, "verb", `Expected verb left ${p.left}`);
      assert.equal(wg.classifyN5Word(p.right).pos, "verb", `Expected verb right ${p.right}`);
    }
  }
  for (const g of wg.ADJ_PAIR_GROUPS) {
    for (const p of g.pairs) {
      assert.equal(wg.classifyN5Word(p.left).pos, "adj", `Expected adj left ${p.left}`);
      assert.equal(wg.classifyN5Word(p.right).pos, "adj", `Expected adj right ${p.right}`);
    }
  }

  console.log(
    `N5 word guide OK: ${wg.N5_VERB_V1_IDS.size} v1, ${wg.N5_VERB_V2_IDS.size} v2, ${wg.N5_VERB_V3_IDS.size} v3, ${wg.N5_ADJ_I_IDS.size} adj-i, ${wg.N5_ADJ_NA_IDS.size} adj-na`,
  );
})();
