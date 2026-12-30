const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

(async () => {
  const {
    getGrammarChapter,
    getGrammarChapters,
    getGrammarEntry,
    getGrammarGuideMap,
    getGrammarNeighbors,
  } = await import("../src/domain/grammarGuide/index.ts");
  const N5_GRAMMAR_CHAPTERS = getGrammarChapters(0);
  const N5_GRAMMAR_GUIDE = getGrammarGuideMap(0);
  const getN5GrammarChapter = (id) => getGrammarChapter(id, 0);
  const getN5GrammarEntry = (id) => getGrammarEntry(id, 0);
  const getN5GrammarNeighbors = (id) => getGrammarNeighbors(id, 0);
  const { extractGrammarHighlights } = await import(
    "../src/domain/grammarHighlight.ts"
  );
  const gCtx = { console };
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, "../data/grammar.js"), "utf8"),
    gCtx,
  );
  const grammar = vm.runInNewContext("N5_GRAMMAR", gCtx);
  const plain = (s) => String(s || "").replace(/\{([^|{}]+)\|[^{}]+\}/g, "$1");

  // 1. All 81 IDs (0..80) covered in both chapters & guide map, zero duplicates.
  const seen = new Set();
  for (const ch of N5_GRAMMAR_CHAPTERS) {
    assert.ok(ch.id && ch.num && ch.title && ch.desc && ch.ids.length > 0);
    for (const id of ch.ids) {
      assert.ok(!seen.has(id), `Duplicate grammar id ${id} in chapters`);
      seen.add(id);
    }
  }
  assert.equal(seen.size, 81, `Expected 81 grammar ids in chapters, got ${seen.size}`);

  function checkRubyBalanced(text, label) {
    let depth = 0;
    for (const ch of text) {
      if (ch === "{") depth++;
      else if (ch === "}") {
        depth--;
        assert.ok(depth >= 0, `Unmatched } in ${label}: ${text}`);
      }
    }
    assert.equal(depth, 0, `Unmatched { in ${label}: ${text}`);
    for (const m of text.matchAll(/\{([^{}]+)\}/g)) {
      assert.ok(m[1].includes("|"), `Missing | in ruby token {${m[1]}} at ${label}`);
    }
  }

  let contrastCount = 0;
  let formsCount = 0;
  let totalExamples = 0;
  let totalChecks = 0;
  let shortWhyCount = 0;

  for (let id = 0; id < 81; id++) {
    assert.ok(seen.has(id), `Missing id ${id} in N5_GRAMMAR_CHAPTERS`);
    const entry = getN5GrammarEntry(id);
    assert.ok(entry, `Missing entry ${id} in N5_GRAMMAR_GUIDE`);
    assert.equal(entry.id, id);
    assert.ok(getN5GrammarChapter(id)?.id === entry.chapter, `Chapter mismatch for id ${id}`);
    assert.ok(entry.meaning?.trim(), `Empty meaning for G${id}`);
    assert.ok(entry.connection.length >= 1, `Empty connection for G${id}`);
    assert.ok(entry.nuance.length >= 2, `Expected >=2 nuance tips for G${id}`);
    assert.ok(entry.examples.length >= 3, `Expected >=3 examples for G${id}`);
    totalExamples += entry.examples.length;
    for (const ex of entry.examples) {
      assert.ok(ex.jp?.trim() && ex.zh?.trim(), `Incomplete example in G${id}`);
      checkRubyBalanced(ex.jp, `G${id}.example`);
      const exSpans = extractGrammarHighlights(id, plain(ex.jp));
      assert.ok(exSpans.length >= 1, `No highlight span for G${id} example: ${ex.jp}`);
      for (const sp of exSpans) {
        assert.ok(sp.at >= 0 && sp.len > 0 && sp.at + sp.len <= plain(ex.jp).length);
      }
    }
    const demoSpans = extractGrammarHighlights(id, plain(grammar[id][3]));
    assert.ok(demoSpans.length >= 1, `No highlight span for G${id} demo: ${grammar[id][3]}`);
    for (const sp of demoSpans) {
      assert.ok(sp.at >= 0 && sp.len > 0 && sp.at + sp.len <= plain(grammar[id][3]).length);
    }
    if (entry.forms?.length) formsCount++;
    if (entry.contrast) {
      contrastCount++;
      assert.ok(entry.contrast.title?.trim() && entry.contrast.explain?.trim());
      assert.equal(entry.contrast.pair.length, 2);
      checkRubyBalanced(entry.contrast.pair[0], `G${id}.contrast[0]`);
      checkRubyBalanced(entry.contrast.pair[1], `G${id}.contrast[1]`);
      if (entry.contrast.pairHighlights) {
        for (const [idx, ph] of entry.contrast.pairHighlights.entries()) {
          if (ph === null) continue;
          const plainLine = plain(entry.contrast.pair[idx]);
          const targets = Array.isArray(ph) ? ph : [ph];
          for (const target of targets) {
            assert.ok(
              target && plainLine.includes(target),
              `Missing pairHighlight "${target}" in G${id}.contrast[${idx}]: ${plainLine}`,
            );
          }
        }
      }
    }
    assert.ok(entry.checks.length >= 3, `Expected >=3 checks for G${id}`);
    totalChecks += entry.checks.length;
    for (const [ci, q] of entry.checks.entries()) {
      assert.ok(q.stem?.includes("（") || q.stem?.includes("("), `Check stem missing blank in G${id}#${ci}: ${q.stem}`);
      assert.ok(q.zh?.trim() && q.why?.trim(), `Incomplete check zh/why in G${id}#${ci}`);
      if (q.why.trim().length < 22) shortWhyCount++;
      assert.ok(
        q.why.trim().length >= 22,
        `Check explanation too short (<22 chars) in G${id}#${ci} (${q.why.trim().length} chars): ${q.why}`,
      );
      assert.equal(q.opts.length, 3, `Expected 3 options in G${id}#${ci}`);
      assert.equal(new Set(q.opts).size, 3, `Duplicate options in G${id}#${ci}`);
      assert.ok([0, 1, 2].includes(q.ans), `Invalid ans index in G${id}#${ci}`);
      checkRubyBalanced(q.stem, `G${id}.check#${ci}`);
    }
  }

  assert.equal(Object.keys(N5_GRAMMAR_GUIDE).length, 81);
  assert.equal(shortWhyCount, 0, `Expected 0 short check explanations (<22 chars), got ${shortWhyCount}`);
  assert.ok(contrastCount >= 30, `Expected >=30 contrast cards, got ${contrastCount}`);

  // 2. Neighbors traverse all 81 entries in reading order.
  const firstId = N5_GRAMMAR_CHAPTERS[0].ids[0];
  let cur = firstId;
  const walked = [];
  while (cur != null) {
    walked.push(cur);
    cur = getN5GrammarNeighbors(cur).next;
  }
  assert.equal(walked.length, 81);
  assert.equal(new Set(walked).size, 81);
  assert.equal(getN5GrammarNeighbors(firstId).prev, null);
  assert.equal(getN5GrammarNeighbors(walked.at(-1)).next, null);

  // 3. Mandatory Astra highlight precision regressions (positive, negative, repeat-match).
  const spansOf = (id, text) =>
    extractGrammarHighlights(id, text).map((s) => text.slice(s.at, s.at + s.len));

  // Astra 5 fixed samples
  assert.deepEqual(spansOf(0, "おはようございます。"), []);
  assert.deepEqual(spansOf(6, "友達に誕生日のプレゼントをあげました。"), ["に"]);
  assert.deepEqual(spansOf(16, "その赤いかばんは兄のです。"), ["の"]);
  assert.deepEqual(spansOf(39, "冷たい水が飲みたいです。"), ["たいです"]);
  assert.deepEqual(spansOf(79, "ミラーさんはアメリカ人で、会社員です。"), ["で"]);

  // Negative false-positive guards
  assert.deepEqual(spansOf(1, "ありがとうございます。"), []);
  assert.deepEqual(spansOf(5, "一緒に行きませんか。"), []);
  assert.deepEqual(spansOf(8, "七時に起きます。"), []);
  assert.deepEqual(spansOf(10, "駅から家まで歩いて10分です。"), ["歩いて"]);
  assert.deepEqual(spansOf(14, "かばんか傘ですか。"), ["か"]);
  assert.deepEqual(spansOf(31, "すみません、その人の名前を知りません。"), ["ません"]);
  assert.deepEqual(spansOf(54, "食事の後ですよね？"), []);
  assert.deepEqual(spansOf(59, "友達に会います。"), []);
  assert.deepEqual(spansOf(63, "寒くなかったです。"), []);
  assert.deepEqual(spansOf(72, "いつもパンを食べます。"), []);
  assert.deepEqual(spansOf(78, "どんな店がいいですか。みんなと一緒です。"), []);

  // Repeat-match guards
  assert.deepEqual(spansOf(0, "肉は食べますが、魚は食べません。"), ["は", "は"]);
  assert.deepEqual(spansOf(8, "駅へ行きます。それからうちへ帰ります。"), ["へ", "へ"]);

  // Astra Round-2 highlight boundary regressions
  assert.deepEqual(spansOf(48, "ネクタイをしていますから"), ["ています"]);
  assert.deepEqual(spansOf(43, "危ないですから"), []);
  assert.deepEqual(spansOf(8, "へやがきれいです"), []);
  assert.deepEqual(spansOf(13, "にぎやかな町です"), []);
  assert.deepEqual(spansOf(14, "パンかごはん"), ["か"]);
  assert.deepEqual(spansOf(65, "まだです。今日は暑いです。"), ["まだ", "です"]);
  assert.deepEqual(getN5GrammarEntry(49).contrast?.pairHighlights, [["洗って", "食べて"], null]);

  console.log(
    `N5 grammar guide OK: ${N5_GRAMMAR_CHAPTERS.length} chapters, 81 entries, ${totalExamples} examples, ${contrastCount} contrasts, ${formsCount} form tables, ${totalChecks} checks`,
  );
})();
