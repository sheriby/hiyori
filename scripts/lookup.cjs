const { open } = require("./sqlite.cjs");

// Android bundles this allowlist. Only statement names and values cross the bridge.
const statements = {
  exact: "select words.* from terms join words using(id) where term=? and kind=? order by level desc,word=? desc,rank limit 24",
  contrast: "select summary,ids from contrast where cn=?",
  word: "select * from words where id=?",
  prefix: "select words.* from terms join words using(id) where term>=? and term<? order by length(term),level desc,rank limit 32",
  senses: "select * from words where instr(senses,?) order by rank limit 12",
  notes: "select info from notes where id=?",
  kanji: "select info from kanji where literal=?",
};

// Desktop and the browser worker can execute each batch synchronously.
function run(steps) {
  let step = steps.next();
  while (!step.done) {
    const rows = step.value.map(([key, ...args]) =>
      open().prepare(statements[key]).all(...args),
    );
    step = steps.next(rows);
  }
  return step.value;
}

async function runAsync(steps, read) {
  let step = steps.next();
  while (!step.done) step = steps.next(await read(step.value));
  return step.value;
}

module.exports = { statements, run, runAsync };
