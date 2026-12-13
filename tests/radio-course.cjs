const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const [course, words, grammar] = vm.runInNewContext(
  ["words", "grammar"].map(file => fs.readFileSync("data/" + file + ".js", "utf8")).join("\n") +
  fs.readFileSync("scripts/n5-course.js","utf8")+";[RADIO_COURSE, N5_WORDS, N5_GRAMMAR]"
);
const forms = {
  47:"行き", 108:"押し", 135:"終わ", 146:"帰り", 149:"書い", 214:"来ま",
  370:"だれ", 384:"使い", 601:"みなさん", 670:"わたし"
};
const linked = new Set(), extra = new Set(), patterns = new Set(), audio = new Set();
let questions = 0;
for (const unit of course) {
  assert.equal(unit.sections.length, 6);
  for (const id of unit.extra) {
    assert.ok(words[id]);
    extra.add(id);
  }
  for (const [i, scene] of unit.sections.entries()) {
    const jp = scene.lines.map(([line]) => line.replace(/\{([^|]+)\|[^}]+\}/g, "$1")).join("");
    for (const id of scene.words) {
      assert.ok(words[id] && (jp.includes(words[id][0]) || (forms[id] && jp.includes(forms[id]))), scene.title + " " + id);
      linked.add(id);
    }
    for (const entry of scene.extensions || []) {
      const word=words[entry.id][0];
      assert.ok(unit.extra.slice(i*3,i*3+3).includes(entry.id));
      assert.ok(!jp.includes(word) && entry.example[0].includes(word));
      assert.ok(entry.prompt && entry.scene && entry.usage && entry.example[1]);
      assert.ok(entry.choices.includes(word) && new Set(entry.choices).size===3);
    }
    for (const id of scene.grammar) {
      assert.ok(grammar[id]);
      patterns.add(id);
    }
    assert.ok(scene.rules.length >= 2);
    assert.equal(scene.questions.length, i === 4 ? 3 : scene.turns?.length ?? 1);
    if (i === 4 && scene.sources?.length) {
      let previous = -1;
      for (const source of scene.sources) {
        const start = source.start ?? source[0];
        assert.ok(start > previous && scene.lines[start]);
        if (previous === -1) assert.equal(start,0);
        previous = start;
      }
    }
    if (scene.turns) {
      for (const [k, j] of scene.turns.entries()) {
        const q=scene.questions[k];
        assert.equal(q.evidence,j+1);
        assert.equal(q.options[q.answer],scene.lines[j+1][0].replace(/\{([^|]+)\|[^}]+\}/g,"$1"));
      }
    } else if (i === 5) assert.equal(scene.pause, scene.questions[0].evidence);
    if (unit === course[0] && i<4) {
      for (const {form,note,line,hit,grammar:id,examples} of scene.rules) {
        assert.equal(examples.length,2);
        for(const [jp,zh,target] of examples) assert.ok(zh && jp.replace(/\{([^|]+)\|[^}]+\}/g,"$1").includes(target),form);
        assert.ok(form && note && scene.lines[line][0].replace(/\{([^|]+)\|[^}]+\}/g,"$1").includes(hit), form);
        if (id!=null) assert.ok(scene.grammar.includes(id));
      }
    }
    for (const q of scene.questions) {
      for (const n of [q.evidence].flat()) assert.ok(scene.lines[n]);
    }
    if (i !== 4) {
      const script = scene.listen.lines.map(row => row[0]).join("");
      assert.ok(script && !audio.has(script) && !scene.lines.map(row => row[0]).join("").includes(script));
      audio.add(script);
    }
    for (const q of scene.questions.concat(scene.listen || [])) {
      assert.equal(new Set(q.options).size, 3);
      assert.ok(q.options[q.answer] && q.why.length === 3 && q.why.every(Boolean));
      questions++;
    }
  }
}
console.log("Radio draft", course.length, "units,", questions, "questions,", audio.size, "listening tasks,",
  linked.size, "core words,", extra.difference(linked).size, "additional words,", patterns.size, "grammar links");

// Exercise the same data order as the mobile preview, including the reader's token boundaries.
const load = file => fs.readFileSync(file + ".js", "utf8");
vm.runInNewContext([
  ...["words","grammar","first-day","stories","lessons","context","plan"].map(name => load("data/"+name)),
  load("scripts/n5-course"), load("scripts/n5-preview"), load("data/n5-tokens"), load("data/study"),
  `const tokenize = Hiyori.createTokenizer(N5_INDEX, () => false);
  for (const [i,unit] of RADIO_COURSE.entries()) {
    for (const [n,section] of unit.sections.entries()) {
      const story = STORIES[6*i+n];
      assert.equal(story.note, "");
      assert.match(story.title, /[ぁ-ヿ]/u);
      for (const [jp] of story.lines) {
        const surface = jp.replace(/\\{([^|{}]+)\\|[^{}]+\\}/g, "$1");
        const tokens = tokenize(surface);
        assert.equal(tokens.map(token=>token.t).join(""),surface);
        Hiyori.readingWords(jp,tokens);
      }
    }
  }`
].join("\n"), {assert});
