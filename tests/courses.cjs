const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "..");
const code = [
  "words",
  "grammar",
  "first-day",
  "stories",
  "lessons",
  "n4",
  "advanced",
  "context",
]
  .map((file) => fs.readFileSync(path.join(root, "data", file + ".js"), "utf8"))
  .join("\n");
const data = vm.runInNewContext(
  code +
    "\n({N5_WORDS,N5_GRAMMAR,N5_LESSONS,N5_CLOZE,N5_DAILY,KANA_GROUPS,N4_WORDS,N4_GRAMMAR,N4_LESSONS,N4_CLOZE,N4_META,N4_CUES,N4_LISTEN,N5_LISTEN,N5_CUES,N3_WORDS,N3_GRAMMAR,N3_LESSONS,N3_CLOZE,N3_LISTEN,N3_CUES,N2_WORDS,N2_GRAMMAR,N2_LESSONS,N2_CLOZE,N2_LISTEN,N2_CUES,FOCUS,ADDITIONS,PAIRS,LINKED,RECALL,N4_FOCUS_NOTES})",
);
const clips = new Set(["sample"]);
const dictionary = new Set();
const linkedWords = new Set(data.LINKED.flat());
let offset = 0,
  first = 0;
function fields(row, n) {
  assert.equal(row.length, n);
  assert.ok(
    row.every((x) => typeof x === "string" && x.trim()),
    JSON.stringify(row),
  );
}
function options(list) {
  fields(list, 3);
  assert.equal(new Set(list).size, 3);
}
function plain(s) {
  const clean = s.replace(/\{([^|{}]+)\|([^{}]+)\}/g, "$1");
  assert.doesNotMatch(clean, /[{}|]/);
  return clean;
}
for (const [level, nWords, nGrammar, base] of [
  ["N5", 674, 81, 0],
  ["N4", 630, 98, 1000],
  ["N3", 1659, 101, 2000],
  ["N2", 1778, 123, 5000],
]) {
  const words = data[level + "_WORDS"],
    grammar = data[level + "_GRAMMAR"],
    lessons = data[level + "_LESSONS"],
    gaps = data[level + "_CLOZE"];
  assert.equal(words.length, nWords);
  assert.equal(grammar.length, nGrammar);
  assert.equal(lessons.length, 18);
  words.forEach((w, i) => {
    fields(w, 3);
    const required = base < 2000 || linkedWords.has(first + i);
    (required ? clips : dictionary).add("w" + (base + i));
  });
  grammar.forEach((g, i) => {
    fields(g, 4);
    plain(g[3]);
    clips.add("g" + (base + i));
  });
  gaps.forEach(([stem, opts, gi]) => {
    assert.ok(stem && grammar[gi]);
    options(opts);
  });
  if (level !== "N5") {
    assert.equal(new Set(gaps.map((row) => row[2])).size, nGrammar);
    assert.equal(gaps.length, nGrammar);
  }
  lessons.forEach(([cn, jp, gi, lines, question, choices, why], i) => {
    fields([cn, jp, question, why], 4);
    assert.ok(grammar[gi]);
    options(choices);
    lines.forEach((line, j) => {
      fields(line, 2);
      plain(line[0]);
      if (base + i !== 0) clips.add("l" + (base + i) + "-" + j);
    });
    if (level === "N4") {
      const [ref, ids] = data.N4_META[i];
      assert.ok(
        [1, 2].includes(Math.floor(ref / 100)) &&
          ref % 100 > 0 &&
          ref % 100 <= 18,
      );
      assert.ok(ids.length >= 3 && ids.every((id) => words[id]));
      assert.equal(gaps[i][2], gi);
    }
    {
      const [j, token, distractors] = data.FOCUS[offset + i];
      assert.ok(
        plain(lines[j][0]).includes(token),
        level + " / " + i + " / " + token,
      );
      options([token, ...distractors]);
      const pair = data.PAIRS[offset + i];
      if (offset < 36) assert.ok(pair[4].every((g) => grammar[g]));
      else assert.ok(data.LINKED[offset + i - 36].length >= 3);
      const [q, opts, explanation] = data[level + "_LISTEN"][i];
      fields([q, explanation], 2);
      options(opts);
      assert.notEqual(q, question);
      const [line, cue, note] = data[level + "_CUES"][i];
      assert.ok(note && plain(lines[line][0]).includes(cue), cue);
    }
  });
  offset += lessons.length;
  first += words.length;
  console.log(
    level,
    words.length,
    "words,",
    grammar.length,
    "grammar points,",
    lessons.length,
    "lessons,",
    gaps.length,
    "cloze exercises",
  );
}
data.N5_DAILY.forEach((_, i) => clips.add("d" + i));
data.KANA_GROUPS.forEach(([, , rom], i) =>
  rom.split(" ").forEach((_, j) => clips.add("k" + i + "-" + j)),
);
assert.equal(offset, 72);
assert.equal(data.FOCUS.length, offset);
assert.equal(data.PAIRS.length, 36);
assert.equal(data.RECALL.length, offset);
fields(data.N4_FOCUS_NOTES, data.N4_LESSONS.length);
const course = ["N5", "N4", "N3", "N2"].flatMap((s) => data[s + "_LESSONS"]);
for (let i = 1; i < offset; i++) {
  const [from, note, line = data.FOCUS[from][0]] = data.RECALL[i];
  assert.ok(from < i && course[from][3][line] && note);
  if (i >= 18) assert.ok(Math.floor(from / 18) < Math.floor(i / 18));
}
data.ADDITIONS.forEach(([level, ...fieldsForWord], i) => {
  if (level < 0) return;
  fields(fieldsForWord, 3);
  assert.ok(linkedWords.has(first + i));
  clips.add("w" + (8000 + i));
});
assert.ok(
  !/<select[ >]/i.test(
    ["index.html", "app.js"]
      .map((f) => fs.readFileSync(path.join(root, f), "utf8"))
      .join(""),
  ),
);
const issues = [];
let cached = 0;
const bundledVoices = [2, 8];
for (const v of bundledVoices) {
  const folder = path.join(root, "assets", "voices", String(v));
  const samples = new Set(fs.readdirSync(folder));
  const lead = fs
    .readFileSync(path.join(folder, "sample.mp3"))
    .subarray(0, 44 * 240);
  for (const id of [...clips, ...dictionary]) {
    const file = id + ".mp3";
    if (!samples.has(file)) {
      if (dictionary.has(id)) continue;
      issues.push(v + "/" + file + " missing");
      continue;
    }
    cached++;
    const buf = fs.readFileSync(path.join(folder, file));
    if (
      buf.length < lead.length + 1500 ||
      buf.length % 240 ||
      !buf.subarray(0, lead.length).equals(lead)
    )
      issues.push(v + "/" + file + " invalid or missing lead-in");
  }
}
assert.equal(issues.length, 0, issues.slice(0, 4).join(", "));
console.log(
  cached,
  "audio files checked across bundled voices, including",
  clips.size * bundledVoices.length,
  "required lesson and core audio files",
);

// Check the same global IDs and level boundaries the browser uses, including
// supplemental vocabulary and lesson grammar that appears in multiple scenes.
const source = fs.readFileSync(path.join(root, "app.js"), "utf8");
const planSource = fs.readFileSync(path.join(root, "data/plan.js"), "utf8");
const inventory = vm.runInNewContext(
  code +
    "\n" +
    planSource +
    require("../scripts/level-data.cjs")() +
    "\n" +
    source.slice(
      source.indexOf("const STAGES"),
      source.indexOf("const progressKey"),
    ) +
    "\n({PLAN,GRAMMAR,WORDS,LESSONS,owners})",
);
const allW = new Set(),
  allG = new Set();
assert.equal(inventory.PLAN.length, inventory.LESSONS.length);
inventory.PLAN.forEach((rows, i) => {
  const stage = inventory.owners.l[i];
  assert.equal(rows.length, [4, 4, 6, 7][stage]);
  assert.ok(rows.some(([, gs]) => gs.includes(inventory.LESSONS[i][2])));
  for (const [ws, gs] of rows) {
    assert.ok(ws.length >= 8 && ws.length <= 16);
    assert.ok(gs.length >= 1 && gs.length <= 2);
    for (const w of ws) {
      assert.equal(inventory.owners.w[w], stage);
      assert.ok(!allW.has(w));
      allW.add(w);
    }
    for (const g of gs) {
      assert.equal(inventory.owners.g[g], stage);
      allG.add(g);
    }
  }
});
assert.equal(allW.size, inventory.WORDS.length);
assert.equal(allG.size, inventory.GRAMMAR.length);
console.log(
  inventory.PLAN.flat().length,
  "groups cover",
  allW.size,
  "words and",
  allG.size,
  "grammar points",
);
const { PASSAGES, PASSAGE_FOCUS } = vm.runInNewContext(
  code +
    "\n" +
    fs.readFileSync(path.join(root, "data/passages.js"), "utf8") +
    "\n({PASSAGES,PASSAGE_FOCUS})",
);
const sections = inventory.PLAN.flat();
assert.equal(PASSAGES.length, sections.length);
assert.equal(PASSAGE_FOCUS.length, sections.length);
const usedWords = new Set();
let count = 0;
for (const [k, rows] of PASSAGES.entries()) {
  const [ws, gs] = sections[k];
  assert.ok(
    k < 72
      ? rows.length >= 8 && rows.length <= 12
      : rows.length >= 2 && rows.length <= 4,
  );
  assert.equal(PASSAGE_FOCUS[k].length, gs.length);
  for (const t of PASSAGE_FOCUS[k])
    assert.ok(t && rows.some(([jp]) => plain(jp).includes(t)), k + " " + t);
  count += gs.length;
  const linked = new Set();
  for (const [jp, zh, hits] of rows) {
    fields([jp, zh], 2);
    for (const [id, token] of Object.entries(hits)) {
      assert.ok(
        (k < 72
          ? inventory.PLAN[Math.floor(k / 4)].some(([ids]) => ids.includes(+id))
          : ws.includes(+id)) &&
          token &&
          plain(jp).includes(token),
        k + " " + token,
      );
      linked.add(+id);
      usedWords.add(+id);
    }
  }
  assert.ok(linked.size);
  if (k < 4) assert.equal(linked.size, ws.length);
}
console.log(
  PASSAGES.length,
  "passages,",
  PASSAGES.flat().length,
  "lines,",
  usedWords.size,
  "matched vocabulary IDs,",
  count,
  "grammar occurrences",
);

// Every selectable style and course clip must resolve without pre-rendering audio.
const { styles, lookup } = require("../scripts/voice-data.cjs");
assert.deepEqual(
  [...styles.keys()].map(Number).sort((a, b) => a - b),
  [0, 2, 4, 6, 8, 10, 36, 37],
);
assert.deepEqual(new Set(styles.values()), new Set([0, 5]));
assert.equal(styles.get("0"), 0);
assert.equal(lookup("w999999"), undefined);
assert.equal(lookup("p0-999"), undefined);
const playable = new Set([...clips, ...dictionary, "demo"]);
playable.delete("sample");
PASSAGES.forEach((rows, i) =>
  rows.forEach((_, j) => playable.add("p" + i + "-" + j)),
);
for (const clip of playable) {
  const pair = lookup(clip);
  assert.ok(
    pair &&
      pair.length === 2 &&
      pair.every((t) => typeof t === "string" && t.trim().length),
    clip,
  );
}
console.log(
  styles.size,
  "voice styles,",
  playable.size,
  "synthesis inputs checked",
);

const { FIRST_DAY, FIRST_PATTERNS, FIRST_CHECK, FIRST_GLOSS } =
  vm.runInNewContext(
    code + "\n({FIRST_DAY, FIRST_PATTERNS, FIRST_CHECK, FIRST_GLOSS})",
  );
assert.equal(FIRST_DAY.length, 6);
assert.equal(FIRST_DAY.filter((scene) => scene.reading).length, 1);
assert.equal(FIRST_PATTERNS.length, 4);
assert.equal(FIRST_CHECK.length, 20);
FIRST_DAY.forEach((scene, s) => {
  assert.ok(scene.lines.length >= 8 && scene.lines.length <= 12);
  if (scene.reply) assert.ok(scene.lines[scene.reply[0] + 1]);
  assert.ok(FIRST_GLOSS[s].length);
  scene.lines.forEach(([jp, zh, hits], j) => {
    fields([plain(jp), zh], 2);
    const [text] = lookup("s" + s + "-" + j);
    assert.ok(text && !/[{}|]/.test(text));
    for (const [w, form] of Object.entries(hits || {}))
      assert.equal(form, data.N5_WORDS[w][0]);
  });
});
FIRST_PATTERNS.forEach(({ examples }, i) => {
  assert.equal(examples.length, 5);
  for (const [s, j, expr, note] of examples) {
    assert.ok(plain(FIRST_DAY[s].lines[j][0]).includes(expr) && note);
    assert.ok(expr.includes(["です", "は", "ね", "よ"][i]));
  }
});
for (const [kind, s, j, stem, opts, why, g] of FIRST_CHECK) {
  fields([kind, stem, why], 3);
  options(opts);
  assert.ok(FIRST_DAY[s].lines[j]);
  if (g != null) assert.ok(inventory.PLAN[0][s][1].includes(g));
}
console.log(
  "First lesson:",
  FIRST_DAY.flatMap((s) => s.lines).length,
  "lines, 20 annotated examples and 20 review questions",
);
const stories = vm.runInNewContext(code + "\nSTORIES");
assert.equal(stories.length, 108);
for (let i = 0; i < 18; i++) {
  const scenes = stories.slice(i * 6, i * 6 + 6);
  const { split, explanation, comprehension } = scenes[4];
  assert.ok(split && explanation && comprehension, "Missing reading guide " + (i + 1));
  const [line, chunks] = split;
  assert.equal(chunks.replaceAll("/", ""), scenes[4].lines[line][0].replace(/\{([^|]+)\|[^}]*\}/g, "$1"));
  const [evidence, question, ...choices] = comprehension;
  assert.ok(scenes[4].lines[evidence] && question && choices.length === 3);
  assert.equal(new Set(choices).size, 3);
  assert.ok(scenes[5].reply && scenes[5].speech && scenes[5].cue);
  const words = new Set(inventory.PLAN[i].flatMap(([ws]) => ws));
  const covered = new Set();
  scenes.forEach((scene, n) => {
    assert.equal(!!scene.reading, n === 4);
    assert.ok(scene.lines.length >= 6);
    if (scene.reply) assert.ok(scene.lines[scene.reply[0] + 1]);
    if (i && n < 4) {
      const [line, stem, ...opts] = scene.check;
      assert.ok(scene.lines[line] && stem && scene.tip);
      options(opts);
      scene.focus.forEach((t, k) => options([t, ...scene.alternatives[k]]));
      assert.equal(scene.focus.length, inventory.PLAN[i][n][1].length);
      assert.ok(
        scene.lines.some(([, , hits]) =>
          Object.values(hits).some((t) => t.length >= 2),
        ),
      );
    }
    scene.lines.forEach(([jp, zh, hits], j) => {
      fields([plain(jp), zh], 2);
      const text = lookup("s" + (i * 6 + n) + "-" + j)?.[0];
      assert.ok(text && !/[{}|?]/.test(text), text);
      for (const [w, t] of Object.entries(hits || {})) {
        assert.ok(words.has(+w) && plain(jp).includes(t), w + " " + t);
        covered.add(+w);
      }
    });
  });
  assert.deepEqual(covered, words);
}
console.log(
  "N5:",
  stories.length,
  "scenes,",
  stories.flatMap((s) => s.lines).length,
  "lines, all target words linked",
);
const pairs = vm.runInNewContext(code + "\nN5_SPOKEN");
assert.equal(pairs.length, 18);
pairs.forEach(([s, j, text, note], i) => {
  assert.equal(Math.floor(s / 6), i);
  assert.ok(stories[s].lines[j] && note && stories[s].lines.length < 90);
  assert.ok(plain(text) !== plain(stories[s].lines[j][0]));
  assert.ok(lookup("s" + s + "-" + (90 + j))?.[0]);
});

const { speechText, cacheClip } = require("../scripts/voice-data.cjs");
assert.equal(speechText("そうか。行きませんか。"), "そうか。行きませんか？");
assert.equal(speechText("いいですか。はい。"), "いいですか？はい。");
assert.equal(
  speechText("いつか。まさか。行くものか。いいですか？"),
  "いつか。まさか。行くものか。いいですか？",
);
assert.equal(cacheClip("s0-2"), "s0-2_rise1");
assert.ok(lookup("s0-2")[0].endsWith("ですか？"));
assert.equal(cacheClip("s0-1"), "s0-1");

// Persisted IDs are immutable numeric slots within each catalogue namespace.
// Extending a table is safe only when its original prefix still identifies the
// same content. Reordering requires a new catalogue version and migration.
const { createHash } = require("node:crypto");
const passages = vm.runInNewContext(code + "\n" + fs.readFileSync(path.join(root,"data/passages.js"),"utf8") + "\nPASSAGES");
const namespaces = {
  w: inventory.WORDS.map(row => row.slice(0,2)),
  g: inventory.GRAMMAR.map(row => row.slice(0,2)),
  l: inventory.LESSONS.map(([zh,jp,,lines]) => [zh,jp,lines.map(row => row[0])]),
  s: stories.map(scene => scene.lines.map(row => row[0])),
  p: passages.map(rows => rows.map(row => row[0])),
  sections: inventory.PLAN,
};
const registry = require("./catalogue-v1.json");
for (const [kind, rows] of Object.entries(namespaces)) {
  const [count, expected] = registry[kind] || [rows.length];
  const fingerprint = createHash("sha256").update(JSON.stringify(rows.slice(0,count))).digest("hex");
  assert.equal(fingerprint, expected, "Catalogue migration required for " + kind);
}
