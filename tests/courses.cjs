const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "..");
const code = [
  "words",
  "grammar",
  "plan",
  "n4",
  "advanced",
  "context",
  "n5",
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
  assert.equal(lessons.length, level==="N5"?24:18);
  words.forEach((w, i) => {
    fields(w, 3);
    const required = base < 2000 || linkedWords.has(first + i);
    (required ? clips : dictionary).add("w" + (base + i));
  });
  grammar.forEach((g, i) => {
    fields(g, 4);
    plain(g[3]);
    if(base || i<81) clips.add("g" + (base + i));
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
    assert.ok(choices.length>=3 && choices.length===new Set(choices).size);
    lines.forEach((line, j) => {
      fields(line, 2);
      plain(line[0]);
      if (base) clips.add("l" + (base + i) + "-" + j);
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
    if (base) {
      const [j, token, distractors] = data.FOCUS[offset + i];
      assert.ok(
        plain(lines[j][0]).includes(token),
        level + " / " + i + " / " + token,
      );
      options([token, ...distractors]);
      const pair = data.PAIRS[offset + i];
      if (offset < 42) assert.ok(pair[4].every((g) => grammar[g]));
      else assert.ok(data.LINKED[offset + i - 42].length >= 3);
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
assert.equal(offset, 78);
assert.equal(data.FOCUS.length, offset);
assert.equal(data.PAIRS.length, 42);
assert.equal(data.RECALL.length, offset);
fields(data.N4_FOCUS_NOTES, data.N4_LESSONS.length);
const course = ["N5", "N4", "N3", "N2"].flatMap((s) => data[s + "_LESSONS"]);
for (let i = 24; i < offset; i++) {
  const [from, note, line = data.FOCUS[from][0]] = data.RECALL[i];
  assert.ok(from < i && course[from][3][line] && note);
  assert.ok(from < 24 || Math.floor((from-24)/18)<Math.floor((i-24)/18));
}
data.ADDITIONS.forEach(([level, ...fieldsForWord], i) => {
  if (level < 0) return;
  fields(fieldsForWord, 3);
  if(level===0)return;
  assert.ok(linkedWords.has(first + i));
  clips.add("w" + (8000 + i));
});
assert.ok(
  !/<select[ >]/i.test(
    ["index.html", "src/App.vue", "src/components/AppHeader.vue", "src/components/StageDialog.vue"]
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
  for (const id of [...clips, ...dictionary]) {
    const file = id + ".mp3";
    if (!samples.has(file)) {
      if (dictionary.has(id)) continue;
      issues.push(v + "/" + file + " missing");
      continue;
    }
    cached++;
    const buf = fs.readFileSync(path.join(folder, file));
    if (buf.length < 1500 || buf.length % 240 || buf.readUInt16BE() !== 0xfff3)
      issues.push(v + "/" + file + " invalid MPEG audio");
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
const { courseStoreCode } = require("./helpers/load-course-store.cjs");

const inventory = vm.runInNewContext(
  code +
    "\n" +
    require("../scripts/level-data.cjs")() +
    "\n" +
    courseStoreCode() +
    "\n({PLAN,GRAMMAR,WORDS,LESSONS,owners})",
);
const allW = new Set(),
  allG = new Set();
assert.equal(inventory.PLAN.length, inventory.LESSONS.length);
inventory.PLAN.forEach((rows, i) => {
  const stage = inventory.owners.l[i];
  assert.equal(rows.length, [4, 4, 6, 7][stage]);
  if (stage) assert.ok(rows.some(([, gs]) => gs.includes(inventory.LESSONS[i][2])));
  for (const [ws, gs] of rows) {
    assert.ok(ws.length >= (stage?8:1) && ws.length <= 16);
    assert.ok(gs.length >= (stage?1:0) && gs.length <= (stage?2:4));
    for (const w of ws) {
      assert.equal(inventory.owners.w[w], stage);
      if(stage)assert.ok(!allW.has(w));
      allW.add(w);
    }
    for (const g of gs) {
      assert.equal(inventory.owners.g[g], stage);
      allG.add(g);
    }
  }
});
const contextual = vm.runInNewContext(code+"\nN5_CONTEXTUAL");
assert.ok(contextual.length > 0);
for(const w of contextual) assert.ok(!allW.has(w)&&inventory.WORDS[w]);
assert.equal(allW.size + contextual.length, inventory.WORDS.length);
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
    k < 96
      ? rows.length >= 4
      : rows.length >= 2 && rows.length <= 4,
  );
  if(k>=96) assert.equal(PASSAGE_FOCUS[k].length, gs.length);
  for (const t of PASSAGE_FOCUS[k])
    assert.ok(t && rows.some(([jp]) => plain(jp).includes(t)), k + " " + t);
  count += gs.length;
  const linked = new Set();
  for (const [jp, zh, hits] of rows) {
    fields([jp, zh], 2);
    for (const [id, token] of Object.entries(hits)) {
      assert.ok(
        (k < 96
          ? inventory.owners.w[id]===0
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
  [0, 2, 4, 6, 8, 10, 11, 13, 14, 20, 36, 37, 46],
);
assert.deepEqual(new Set(styles.values()), new Set([0, 5, 1, 4, 15]));
assert.equal(styles.get("0"), 0);
assert.equal(lookup("w999999"), undefined);
assert.equal(lookup("p0-999"), undefined);
const playable = new Set([...clips, ...dictionary, "demo"]);
playable.delete("sample");
PASSAGES.slice(96).forEach((rows, index) =>
  rows.forEach((_, j) => playable.add("p" + (index+72) + "-" + j)),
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

const {stories,audio}=vm.runInNewContext(code+"\n({stories:STORIES,audio:N5_AUDIO})");
for (const [i,scene] of stories.entries()){
  assert.equal(!!scene.reading,i%6===4);
  assert.equal(scene.tasks.length,i%6<4?5:3);
  scene.lines.forEach(([jp],j)=>{
    assert.ok(plain(jp));
    const [file]=audio["s"+i+"-"+j];
    assert.ok(lookup(file)?.[0]);
  });
}
const { speechText, cacheClip } = require("../scripts/voice-data.cjs");
assert.equal(speechText("そうか。行きませんか。"), "そうか。行きませんか？");
assert.equal(speechText("いいですか。はい。"), "いいですか？はい。");
assert.equal(
  speechText("いつか。まさか。行くものか。いいですか？"),
  "いつか。まさか。行くものか。いいですか？",
);
const question=audio["s0-0"][0];
assert.equal(cacheClip(question), question+"_rise1");
assert.ok(lookup(question)[0].endsWith("ですか？"));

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
const registry = require("./catalogue-v4.json");
for (const [kind, rows] of Object.entries(namespaces)) {
  const [count, expected] = registry[kind] || [rows.length];
  const fingerprint = createHash("sha256").update(JSON.stringify(rows.slice(0,count))).digest("hex");
  assert.equal(fingerprint, expected, "Catalogue migration required for " + kind);
}
