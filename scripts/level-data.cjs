// Keep spelling lookup and grammar baselines independent of authored courses.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function levelData() {
  const context = vm.createContext({});
  for (const file of ["n4", "advanced"])
    vm.runInContext(fs.readFileSync(path.join(__dirname, "../data", file + ".js"), "utf8"), context);
  const levels = ["N4", "N3", "N2"].map(level => {
    const words = vm.runInContext(level + "_WORDS", context);
    const grammar = vm.runInContext(level + "_GRAMMAR", context);
    const index = {
      spellings: words.map(row => row[0]),
      lines: [],
      grammar: grammar.length,
      gaps: 0,
    };
    const payload = JSON.stringify([words.map(row => row.slice(1)), grammar, [], [], [], []]);
    return '{...' + JSON.stringify(index) + ', read: () => JSON.parse(' + JSON.stringify(payload) + ')}';
  });
  return "// Adapted from OpenJLPT and Tomoshi (JMdict), CC BY-SA 4.0. See NOTICE.md.\nconst levelData = [" +
    levels.join(",\n") + "];\n";
}
module.exports = levelData;
