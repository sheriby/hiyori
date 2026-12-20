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

  // 6. W322 (する) must be introduced in N5 core lessons (not hidden in N5_CONTEXTUAL).
  const n5Src = fs.readFileSync("data/n5.js", "utf8");
  const mCtx =
    n5Src.match(/const N5_CONTEXTUAL\s*=\s*(\[[^\]]*\])/) ||
    n5Src.match(/contextual:\s*(\[[^\]]*\])/);
  assert.ok(mCtx, "N5_CONTEXTUAL missing from data/n5.js");
  assert.ok(!new Set(JSON.parse(mCtx[1])).has(322), "W322 する must not be in N5_CONTEXTUAL");

  // 7. Classification & conjugation for N5 v4 ADDITIONS verbs/adjectives.
  assert.equal(wg.classifyN5Word(4891, ["運転します", "うんてんします", "开车"]).sub, "v3");
  assert.equal(wg.classifyN5Word(4995, ["連れて来ます", "つれてきます", "带来"]).sub, "v3");
  assert.equal(wg.classifyN5Word(4994, ["連れて行きます", "つれていきます", "带去"]).sub, "v1");
  assert.equal(wg.classifyN5Word(4897, ["捨てます", "すてます", "扔掉"]).sub, "v2");
  assert.equal(wg.classifyN5Word(4978, ["嬉しい", "うれしい", "高兴的"]).sub, "adj-i");
  assert.equal(wg.classifyN5Word(4793, ["親切", "しんせつ", "亲切的"]).sub, "adj-na");

  assert.equal(wg.verbDictForm("運転します", "v3"), "運転する");
  assert.equal(wg.verbDictForm("持って来ます", "v3"), "持って来る");
  assert.equal(wg.verbDictForm("連れて行きます", "v1"), "連れて行く");
  assert.equal(wg.verbDictForm("思います", "v1"), "思う");
  assert.equal(wg.verbDictForm("捨てます", "v2"), "捨てる");

  assert.deepEqual(wg.conjugateVerb("する", "する", "v3"), {
    masu: "します",
    te: "して",
    nai: "しない",
    ta: "した",
  });
  assert.deepEqual(wg.conjugateVerb("運転します", "うんてんします", "v3"), {
    masu: "運転します",
    te: "運転して",
    nai: "運転しない",
    ta: "運転した",
  });
  assert.deepEqual(wg.conjugateVerb("持って来ます", "もってきます", "v3"), {
    masu: "持って来ます",
    te: "持って来て",
    nai: "持って来ない",
    ta: "持って来た",
  });
  assert.deepEqual(wg.conjugateVerb("連れて行きます", "つれていきます", "v1"), {
    masu: "連れて行きます",
    te: "連れて行って",
    nai: "連れて行かない",
    ta: "連れて行った",
  });
  assert.deepEqual(wg.conjugateVerb("思います", "おもいます", "v1"), {
    masu: "思います",
    te: "思って",
    nai: "思わない",
    ta: "思った",
  });
  assert.deepEqual(wg.conjugateVerb("捨てます", "すてます", "v2"), {
    masu: "捨てます",
    te: "捨てて",
    nai: "捨てない",
    ta: "捨てた",
  });

  console.log(
    `N5 word guide OK: ${wg.N5_VERB_V1_IDS.size} v1, ${wg.N5_VERB_V2_IDS.size} v2, ${wg.N5_VERB_V3_IDS.size} v3, ${wg.N5_ADJ_I_IDS.size} adj-i, ${wg.N5_ADJ_NA_IDS.size} adj-na`,
  );

  // 8. N4 word guide invariants & special keigo conjugations.
  const n4wg = await import("../src/domain/levels/n4/wordGuide.ts");
  const n4Ctx = {};
  vm.runInNewContext(
    fs.readFileSync("data/n4.js", "utf8") + "\nthis.N4_WORDS = N4_WORDS;",
    n4Ctx,
  );
  const n4Words = n4Ctx.N4_WORDS;
  assert.equal(n4Words.length, 630);
  assert.equal(n4wg.N4_DIALOGUE_WORD_IDS.size, 500);
  assert.equal(wg.hasWordGuide(0), true);
  assert.equal(wg.hasWordGuide(1), true);
  assert.equal(wg.hasWordGuide(2), true);
  assert.equal(wg.hasWordGuide(3), true);
  assert.equal(wg.hasWordGuide(4), false);

  const n4PosSeen = new Set();
  for (const s of [
    n4wg.N4_VERB_V1_IDS,
    n4wg.N4_VERB_V2_IDS,
    n4wg.N4_VERB_V3_IDS,
    n4wg.N4_ADJ_I_IDS,
    n4wg.N4_ADJ_NA_IDS,
  ]) {
    for (const id of s) {
      assert.ok(id >= 0 && id < 630, `Invalid N4 word id ${id}`);
      assert.ok(!n4PosSeen.has(id), `Duplicate N4 POS id ${id}`);
      n4PosSeen.add(id);
    }
  }
  assert.equal(wg.classifyWord(1, 325).tricky, "特殊一类"); // 滑る
  assert.equal(wg.classifyWord(1, 547).tricky, "特殊一类"); // 参る
  assert.equal(wg.classifyWord(1, 45).tricky, "敬语一类"); // いらっしゃる
  assert.equal(wg.classifyWord(1, 408).tricky, "假い形"); // 丁寧
  assert.equal(wg.classifyWord(1, 305).sub, "adj-na"); // 心配

  for (const [jp, stem] of [
    ["いらっしゃる", "いらっしゃ"],
    ["おっしゃる", "おっしゃ"],
    ["くださる", "くださ"],
    ["なさる", "なさ"],
  ]) {
    assert.deepEqual(wg.conjugateVerb(jp, jp, "v1"), {
      masu: stem + "います",
      te: stem + "って",
      nai: stem + "らない",
      ta: stem + "った",
    });
  }
  for (const g of n4wg.N4_VERB_SCENE_GROUPS) {
    assert.ok(g.ids.length >= 14, `N4 verb scene ${g.id} too small`);
    for (const id of g.ids) {
      assert.ok(n4Words[id], `Bad N4 scene id ${id}`);
      assert.equal(wg.classifyWord(1, id).pos, "verb", `N4 scene id ${id} must be verb`);
    }
  }
  for (const g of n4wg.N4_VERB_PAIR_GROUPS) {
    assert.ok(g.pairs.length >= 4, `N4 pair group ${g.id} too small`);
    for (const p of g.pairs) {
      assert.ok(n4Words[p.left] && n4Words[p.right], `Bad N4 pair ${p.left}/${p.right}`);
      assert.equal(wg.classifyWord(1, p.left).pos, "verb");
      assert.equal(wg.classifyWord(1, p.right).pos, "verb");
    }
  }
  for (const g of n4wg.N4_ADJ_PAIR_GROUPS) {
    assert.ok(g.pairs.length >= 4, `N4 pair group ${g.id} too small`);
    for (const p of g.pairs) {
      assert.ok(n4Words[p.left] && n4Words[p.right], `Bad N4 pair ${p.left}/${p.right}`);
      assert.equal(wg.classifyWord(1, p.left).pos, "adj");
      assert.equal(wg.classifyWord(1, p.right).pos, "adj");
    }
  }
  // Compound verb conjugations
  assert.equal(wg.conjugateVerb("おいでになる", "おいでになる", "v1").masu, "おいでになります");
  assert.equal(wg.conjugateVerb("ごらんになる", "ごらんになる", "v1").masu, "ごらんになります");
  assert.equal(wg.conjugateVerb("役に立つ", "やくにたつ", "v1").te, "役に立って");
  assert.equal(wg.conjugateVerb("亡くなる", "なくなる", "v1").nai, "亡くならない");
  assert.equal(wg.conjugateVerb("無くなる", "なくなる", "v1").te, "無くなって");
  assert.equal(wg.conjugateVerb("チェックする", "チェックする", "v3").te, "チェックして");
  console.log(
    `N4 word guide OK: ${n4wg.N4_VERB_V1_IDS.size} v1, ${n4wg.N4_VERB_V2_IDS.size} v2, ${n4wg.N4_VERB_V3_IDS.size} v3, ${n4wg.N4_ADJ_I_IDS.size} adj-i, ${n4wg.N4_ADJ_NA_IDS.size} adj-na`,
  );

  // 9. N3 & N2 word guide invariants and edge-case conjugations (愛する, 〜ずる, 減る, よい, あいまい).
  const advCtx = {};
  vm.runInNewContext(
    fs.readFileSync("data/advanced.js", "utf8") + "\nthis.N3_WORDS = N3_WORDS; this.N2_WORDS = N2_WORDS;",
    advCtx,
  );
  const n3wg = await import("../src/domain/levels/n3/wordGuide.ts");
  const n2wg = await import("../src/domain/levels/n2/wordGuide.ts");

  for (const [label, stage, wordsArr, mod, v1, v2, v3, ai, an, sg, vp, ap] of [
    ["N3", 2, advCtx.N3_WORDS, n3wg, n3wg.N3_VERB_V1_IDS, n3wg.N3_VERB_V2_IDS, n3wg.N3_VERB_V3_IDS, n3wg.N3_ADJ_I_IDS, n3wg.N3_ADJ_NA_IDS, n3wg.N3_VERB_SCENE_GROUPS, n3wg.N3_VERB_PAIR_GROUPS, n3wg.N3_ADJ_PAIR_GROUPS],
    ["N2", 3, advCtx.N2_WORDS, n2wg, n2wg.N2_VERB_V1_IDS, n2wg.N2_VERB_V2_IDS, n2wg.N2_VERB_V3_IDS, n2wg.N2_ADJ_I_IDS, n2wg.N2_ADJ_NA_IDS, n2wg.N2_VERB_SCENE_GROUPS, n2wg.N2_VERB_PAIR_GROUPS, n2wg.N2_ADJ_PAIR_GROUPS],
  ]) {
    const seen = new Set();
    for (const s of [v1, v2, v3, ai, an]) {
      for (const id of s) {
        assert.ok(id >= 0 && id < wordsArr.length, `Invalid ${label} id ${id}`);
        assert.ok(!seen.has(id), `Duplicate ${label} POS id ${id}`);
        seen.add(id);
      }
    }
    for (const g of sg) {
      assert.ok(g.ids.length >= 10, `${label} scene ${g.id} too small`);
      for (const id of g.ids) {
        assert.equal(wg.classifyWord(stage, id).pos, "verb", `${label} scene ${id} (${wordsArr[id]?.[0]}) must be verb`);
      }
    }
    for (const g of vp) {
      for (const p of g.pairs) {
        assert.equal(wg.classifyWord(stage, p.left).pos, "verb", `${label} verb pair left ${p.left}`);
        assert.equal(wg.classifyWord(stage, p.right).pos, "verb", `${label} verb pair right ${p.right}`);
      }
    }
    for (const g of ap) {
      for (const p of g.pairs) {
        assert.equal(wg.classifyWord(stage, p.left).pos, "adj", `${label} adj pair left ${p.left}`);
        assert.equal(wg.classifyWord(stage, p.right).pos, "adj", `${label} adj pair right ${p.right}`);
      }
    }
    assert.equal(wg.getWordGuideData(stage).levelLabel, label);
    console.log(`${label} word guide OK: ${v1.size} v1, ${v2.size} v2, ${v3.size} v3, ${ai.size} adj-i, ${an.size} adj-na`);
  }

  // N3 edge cases
  assert.equal(wg.classifyWord(2, 5).sub, "v1"); // 愛する
  assert.deepEqual(wg.conjugateVerb("愛する", "あいする", "v1"), {
    masu: "愛します",
    te: "愛して",
    nai: "愛さない",
    ta: "愛した",
  });
  assert.equal(wg.classifyWord(2, 1415).tricky, "特殊一类"); // 減る
  assert.deepEqual(wg.conjugateVerb("減る", "へる", "v1"), {
    masu: "減ります",
    te: "減って",
    nai: "減らない",
    ta: "減った",
  });
  assert.equal(wg.classifyWord(2, 1585).sub, "adj-i"); // よい
  assert.deepEqual(wg.conjugateAdj("よい", "よい", "adj-i"), {
    neg: "よくない",
    past: "よかった",
    mod: "よい＋名",
  });
  // N2 edge cases
  assert.equal(wg.classifyWord(3, 150).sub, "v3"); // 応ずる
  assert.deepEqual(wg.conjugateVerb("応ずる", "おうずる", "v3"), {
    masu: "応じます",
    te: "応じて",
    nai: "応じない",
    ta: "応じた",
  });
  assert.equal(wg.classifyWord(3, 2).tricky, "假い形"); // あいまい
  assert.deepEqual(wg.conjugateAdj("あいまい", "あいまい", "adj-na"), {
    neg: "あいまいじゃない",
    past: "あいまいだった",
    mod: "あいまいな＋名",
  });
})();
