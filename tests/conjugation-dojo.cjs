// Comprehensive unit test for Wave 4 M3 Conjugation Dojo engine (src/domain/conjugationDojo.ts):
// 10 verb forms + 5 adjective forms + irregulars + u-onbin + godan -iru/-eru traps + kanji/kana grading.
const assert = require("node:assert/strict");
const dojo = require("../src/domain/conjugationDojo.ts");

const { generateDojoSession, checkDojoAnswer } = dojo;
assert.equal(typeof generateDojoSession, "function", "conjugationDojo.ts must export generateDojoSession");
assert.equal(typeof checkDojoAnswer, "function", "conjugationDojo.ts must export checkDojoAnswer");

const ALL_VERB_FORMS = [
  "masu",
  "te",
  "nai",
  "ta",
  "potential",
  "volitional",
  "passive",
  "causative",
  "conditional",
  "imperative",
];
const ALL_ADJ_FORMS = ["negative", "past", "pastNegative", "te", "adverb"];

function extractQuestions(session) {
  return Array.isArray(session) ? session : session?.questions || session?.qs || [];
}

function getDict(q) {
  return String(q.dict || q.base || q.word || q.jp || "").trim();
}

function getForm(q) {
  return String(q.form || q.targetForm || q.formKey || "").trim();
}

function getAnswers(q) {
  const list = [];
  if (typeof q.answer === "string") list.push(q.answer);
  if (Array.isArray(q.answers)) list.push(...q.answers);
  if (typeof q.kana === "string") list.push(q.kana);
  if (typeof q.answerKana === "string") list.push(q.answerKana);
  if (Array.isArray(q.accepted)) list.push(...q.accepted);
  return [...new Set(list.filter(Boolean))];
}

// 1. All 10 verb forms & all 5 adjective forms generate valid sessions and grade kanji + kana + wrong answers
for (const form of ALL_VERB_FORMS) {
  const qs = extractQuestions(
    generateDojoSession({ stage: 0, category: "verb", forms: [form], count: 12 }),
  );
  assert.ok(qs.length > 0, `Verb form "${form}" must generate >= 1 question on stage 0`);
  for (const q of qs) {
    const answers = getAnswers(q);
    assert.ok(answers.length >= 1, `Question for ${getDict(q)} (${form}) must provide answer/kana`);
    for (const ans of answers) {
      const res = checkDojoAnswer(q, ans);
      assert.equal(res.ok, true, `Expected checkDojoAnswer("${ans}") to pass for ${getDict(q)} -> ${form}`);
    }
    const wrong = checkDojoAnswer(q, "ぜったいまちがい");
    assert.equal(wrong.ok, false, `Wrong answer must fail for ${getDict(q)} -> ${form}`);
    const note = String(wrong.explanation || wrong.reason || wrong.feedback || wrong.hint || "");
    assert.ok(note.trim().length > 0, `Wrong answer for ${getDict(q)} -> ${form} must include explanation`);
  }
}

for (const form of ALL_ADJ_FORMS) {
  const qs = extractQuestions(
    generateDojoSession({ stage: 0, category: "adj", forms: [form], count: 12 }),
  );
  assert.ok(qs.length > 0, `Adjective form "${form}" must generate >= 1 question on stage 0`);
  for (const q of qs) {
    const answers = getAnswers(q);
    assert.ok(answers.length >= 1, `Adj question for ${getDict(q)} (${form}) must provide answer/kana`);
    for (const ans of answers) {
      const res = checkDojoAnswer(q, ans);
      assert.equal(res.ok, true, `Expected checkDojoAnswer("${ans}") to pass for adj ${getDict(q)} -> ${form}`);
    }
    const wrong = checkDojoAnswer(q, "まちがい");
    assert.equal(wrong.ok, false);
  }
}

// 2. Trap-only mode: must yield ONLY genuine trap / irregular verbs (never plain ichidan 食べる/見る/起きる)
const trapQs = extractQuestions(
  generateDojoSession({ stage: 0, category: "verb", forms: ["te", "nai"], count: 20, trapOnly: true }),
);
assert.ok(trapQs.length > 0, "trapOnly: true must return tricky / irregular trap verbs");
const ICHIDAN_NON_TRAPS = new Set(["食べる", "見る", "起きる", "寝る", "教える", "覚える", "開ける", "閉める"]);
for (const q of trapQs) {
  const d = getDict(q);
  assert.ok(!ICHIDAN_NON_TRAPS.has(d), `trapOnly must exclude plain ichidan verb "${d}"`);
  if ("tricky" in q) {
    assert.ok(Boolean(q.tricky), `trapOnly question "${d}" must carry non-empty tricky tag`);
  }
}

// 3. Multi-stage support (N5/N4/N3/N2) + anti-spoiler guard (meaning must never leak conjugation via → or ->)
for (const stage of [0, 1, 2, 3]) {
  const vQs = extractQuestions(
    generateDojoSession({ stage, category: "verb", forms: ALL_VERB_FORMS, count: 40 }),
  );
  assert.ok(vQs.length > 0, `Stage ${stage} must generate verb dojo questions`);
  for (const q of vQs) {
    const meaning = String(q.meaning || "");
    assert.ok(
      !meaning.includes("→") && !meaning.includes("->"),
      `Stage ${stage} verb "${getDict(q)}" meaning leaks spoiler arrow: "${meaning}"`,
    );
  }
  const aQs = extractQuestions(
    generateDojoSession({ stage, category: "adj", forms: ALL_ADJ_FORMS, count: 30 }),
  );
  assert.ok(aQs.length > 0, `Stage ${stage} must generate adj dojo questions`);
  for (const q of aQs) {
    const meaning = String(q.meaning || "");
    assert.ok(
      !meaning.includes("→") && !meaning.includes("->"),
      `Stage ${stage} adj "${getDict(q)}" meaning leaks spoiler arrow: "${meaning}"`,
    );
  }
}

// 4. Exhaustive linguistic accuracy oracle across irregulars, u-onbin, godan traps, ichidan, i-adj & na-adj
const VERB_ORACLE = {
  する: {
    masu: ["します"],
    te: ["して"],
    nai: ["しない"],
    ta: ["した"],
    potential: ["できる"],
    volitional: ["しよう"],
    passive: ["される"],
    causative: ["させる"],
    conditional: ["すれば"],
    imperative: ["しろ", "せよ"],
  },
  来る: {
    masu: ["来ます", "きます"],
    te: ["来て", "きて"],
    nai: ["来ない", "こない"],
    ta: ["来た", "きた"],
    potential: ["来られる", "こられる", "来れる", "これる"],
    volitional: ["来よう", "こよう"],
    passive: ["来られる", "こられる"],
    causative: ["来させる", "こさせる"],
    conditional: ["来れば", "くれば"],
    imperative: ["来い", "こい"],
  },
  行く: {
    masu: ["行きます", "いきます"],
    te: ["行って", "いって"],
    nai: ["行かない", "いかない"],
    ta: ["行った", "いった"],
    potential: ["行ける", "いける"],
    volitional: ["行こう", "いこう"],
    passive: ["行かれる", "いかれる"],
    causative: ["行かせる", "いかせる"],
    conditional: ["行けば", "いけば"],
    imperative: ["行け", "いけ"],
  },
  ある: {
    masu: ["あります"],
    te: ["あって"],
    nai: ["ない"],
    ta: ["あった"],
    conditional: ["あれば"],
  },
  帰る: {
    masu: ["帰ります", "かえります"],
    te: ["帰って", "かえって"],
    nai: ["帰らない", "かえらない"],
    ta: ["帰った", "かえった"],
    potential: ["帰れる", "かえれる"],
    volitional: ["帰ろう", "かえろう"],
    passive: ["帰られる", "かえられる"],
    causative: ["帰らせる", "かえらせる"],
    conditional: ["帰れば", "かえれば"],
    imperative: ["帰れ", "かえれ"],
  },
  切る: {
    masu: ["切ります", "きります"],
    te: ["切って", "きって"],
    nai: ["切らない", "きらない"],
    ta: ["切った", "きった"],
  },
  走る: {
    masu: ["走ります", "はしります"],
    te: ["走って", "はしって"],
    nai: ["走らない", "はしらない"],
    ta: ["走った", "はしった"],
  },
  入る: {
    masu: ["入ります", "はいります"],
    te: ["入って", "はいって"],
    nai: ["入らない", "はいらない"],
    ta: ["入った", "はいった"],
  },
  知る: {
    masu: ["知ります", "しります"],
    te: ["知って", "しって"],
    nai: ["知らない", "しらない"],
    ta: ["知った", "しった"],
  },
  食べる: {
    masu: ["食べます", "たべます"],
    te: ["食べて", "たべて"],
    nai: ["食べない", "たべない"],
    ta: ["食べた", "たべた"],
    potential: ["食べられる", "たべられる", "食べれる", "たべれる"],
    volitional: ["食べよう", "たべよう"],
    passive: ["食べられる", "たべられる"],
    causative: ["食べさせる", "たべさせる"],
    conditional: ["食べれば", "たべれば"],
    imperative: ["食べろ", "たべろ"],
  },
  問う: {
    te: ["問うて", "とうて"],
    ta: ["問うた", "とうた"],
  },
  請う: {
    te: ["請うて", "こうて"],
    ta: ["請うた", "こうた"],
  },
};

const ADJ_ORACLE = {
  いい: {
    negative: ["よくない", "良くない"],
    past: ["よかった", "良かった"],
    pastNegative: ["よくなかった", "良くなかった"],
    te: ["よくて", "良くて"],
    adverb: ["よく", "良く"],
  },
  高い: {
    negative: ["高くない", "たかくない"],
    past: ["高かった", "たかかった"],
    pastNegative: ["高くなかった", "たかくなかった"],
    te: ["高くて", "たかくて"],
    adverb: ["高く", "たかく"],
  },
  静か: {
    negative: ["静かではない", "静かじゃない", "しずかではない", "しずかじゃない"],
    past: ["静かだった", "しずかだった"],
    pastNegative: ["静かではなかった", "静かじゃなかった", "しずかではなかった", "しずかじゃなかった"],
    te: ["静かで", "しずかで"],
    adverb: ["静かに", "しずかに"],
  },
  きれい: {
    negative: ["きれいではない", "きれいじゃない", "綺麗ではない", "綺麗じゃない"],
    past: ["きれいだった", "綺麗だった"],
    pastNegative: ["きれいではなかった", "きれいじゃなかった", "綺麗ではなかった", "綺麗じゃなかった"],
    te: ["きれいで", "綺麗で"],
    adverb: ["きれいに", "綺麗に"],
  },
};

// Verify oracle entries through large generated pools across all 4 stages (zero private helper coupling)
const verifiedVerbs = new Set();
const verifiedAdjs = new Set();

for (const stage of [0, 1, 2, 3]) {
  const bigVerbPool = extractQuestions(
    generateDojoSession({ stage, category: "verb", forms: ALL_VERB_FORMS, count: 500 }),
  );
  for (const q of bigVerbPool) {
    const d = getDict(q);
    const f = getForm(q);
    const expected = VERB_ORACLE[d]?.[f];
    if (!expected) continue;
    verifiedVerbs.add(`${d}:${f}`);
    const actual = getAnswers(q);
    assert.ok(
      actual.some((a) => expected.includes(a)),
      `Oracle mismatch for verb ${d} (${f}): expected one of ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
    );
  }

  const bigAdjPool = extractQuestions(
    generateDojoSession({ stage, category: "adj", forms: ALL_ADJ_FORMS, count: 300 }),
  );
  for (const q of bigAdjPool) {
    const d = getDict(q);
    const f = getForm(q);
    const expected = ADJ_ORACLE[d]?.[f];
    if (!expected) continue;
    verifiedAdjs.add(`${d}:${f}`);
    const actual = getAnswers(q);
    assert.ok(
      actual.some((a) => expected.includes(a)),
      `Oracle mismatch for adj ${d} (${f}): expected one of ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
    );
  }
}

// Also verify direct conjugator helpers (covers u-onbin 請う/問う/乞う/厭う, keigo いらっしゃる, くれる, いい, きれい)
if (typeof dojo.conjugateVerbAll === "function") {
  for (const [dict, kana, sub] of [
    ["する", "する", "v3"],
    ["来る", "くる", "v3"],
    ["行く", "いく", "v1"],
    ["ある", "ある", "v1"],
    ["帰る", "かえる", "v1"],
    ["切る", "きる", "v1"],
    ["走る", "はしる", "v1"],
    ["入る", "はいる", "v1"],
    ["知る", "しる", "v1"],
    ["問う", "とう", "v1"],
    ["請う", "こう", "v1"],
    ["食べる", "たべる", "v2"],
  ]) {
    const out = dojo.conjugateVerbAll(dict, kana, sub);
    for (const [form, expected] of Object.entries(VERB_ORACLE[dict] || {})) {
      const val = out[form];
      assert.ok(val, `conjugateVerbAll(${dict}) missing form "${form}"`);
      const candidates = [val.answer, val.kana, ...(val.also || [])].filter(Boolean);
      verifiedVerbs.add(`${dict}:${form}`);
      assert.ok(
        candidates.some((c) => expected.includes(c)),
        `conjugateVerbAll mismatch for ${dict} (${form}): expected one of ${JSON.stringify(expected)}, got ${JSON.stringify(candidates)}`,
      );
    }
  }
  // Extra special irregulars: くれる imperative -> くれ, いらっしゃる masu -> いらっしゃいます, 乞う/厭う u-onbin
  assert.equal(dojo.conjugateVerbAll("くれる", "くれる", "v2").imperative.answer, "くれ");
  assert.equal(dojo.conjugateVerbAll("いらっしゃる", "いらっしゃる", "v1").masu.answer, "いらっしゃいます");
  assert.equal(dojo.conjugateVerbAll("乞う", "こう", "v1").te.answer, "乞うて");
  assert.equal(dojo.conjugateVerbAll("厭う", "いとう", "v1").te.answer, "厭うて");
}
if (typeof dojo.conjugateAdjAll === "function") {
  for (const [dict, kana, sub] of [
    ["いい", "いい", "adj-i"],
    ["高い", "たかい", "adj-i"],
    ["静か", "しずか", "adj-na"],
    ["きれい", "きれい", "adj-na"],
  ]) {
    const out = dojo.conjugateAdjAll(dict, kana, sub);
    for (const [form, expected] of Object.entries(ADJ_ORACLE[dict] || {})) {
      const val = out[form];
      assert.ok(val, `conjugateAdjAll(${dict}) missing form "${form}"`);
      const candidates = [val.answer, val.kana, ...(val.also || [])].filter(Boolean);
      verifiedAdjs.add(`${dict}:${form}`);
      assert.ok(
        candidates.some((c) => expected.includes(c)),
        `conjugateAdjAll mismatch for ${dict} (${form}): expected one of ${JSON.stringify(expected)}, got ${JSON.stringify(candidates)}`,
      );
    }
  }
}

// Verify romaji grading & structured errorKind diagnosis
{
  const kaeruQ = {
    id: "test-kaeru-te",
    stage: 0,
    category: "verb",
    sub: "v1",
    tricky: "形似一段的一类五段动词",
    dict: "帰る",
    reading: "かえる",
    meaning: "回去",
    form: "te",
    formLabel: "て形",
    answer: "帰って",
    kana: "かえって",
    also: [],
    ruleHint: "五段る结尾促音变",
  };
  assert.equal(checkDojoAnswer(kaeruQ, "kaette").ok, true, "Romaji input 'kaette' must pass for 帰る -> te");
  const badTrap = checkDojoAnswer(kaeruQ, "帰て");
  assert.equal(badTrap.ok, false);
  assert.equal(badTrap.errorKind, "tricky-godan-as-ichidan");
  assert.equal(checkDojoAnswer(kaeruQ, "   ").errorKind, "empty");
}

assert.ok(verifiedVerbs.size >= 15, `Expected >= 15 verified oracle verb pairs, got ${verifiedVerbs.size}`);
assert.ok(verifiedAdjs.size >= 5, `Expected >= 5 verified oracle adj pairs, got ${verifiedAdjs.size}`);

// Verify `ある` never produces `あらない`, `行く` never produces `行いて`, `帰る` never produces `帰て`, `いい` never produces `いくない`
for (const [badDict, badForm, forbidden] of [
  ["ある", "nai", "あらない"],
  ["行く", "te", "行いて"],
  ["帰る", "te", "帰て"],
  ["帰る", "nai", "帰ない"],
  ["いい", "negative", "いくない"],
  ["きれい", "negative", "きれくない"],
]) {
  const pool = extractQuestions(
    generateDojoSession({
      stage: 0,
      category: ["いい", "きれい"].includes(badDict) ? "adj" : "verb",
      forms: [badForm],
      count: 200,
    }),
  );
  for (const q of pool) {
    if (getDict(q) === badDict) {
      const res = checkDojoAnswer(q, forbidden);
      assert.equal(res.ok, false, `Forbidden non-standard form "${forbidden}" must be rejected for ${badDict}`);
    }
  }
}

console.log(
  `Conjugation Dojo OK: 10 verb forms + 5 adj forms, ${verifiedVerbs.size} verb & ${verifiedAdjs.size} adj oracle checks, trapOnly & forbidden forms verified`,
);
