// Keep spelling lookup and progress validation independent of the full lessons.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function levelData() {
  const context = vm.createContext({});
  for (const file of ["n4", "advanced"])
    vm.runInContext(fs.readFileSync(path.join(__dirname, "../data", file + ".js"), "utf8"), context);
  const levels = ["N4", "N3", "N2"].map(level => {
    const values = ["WORDS","GRAMMAR","LESSONS","CLOZE","CUES","LISTEN"]
      .map(key => vm.runInContext(level + "_" + key, context));
    const [words, grammar, lessons, gaps] = values;
    const index = {
      spellings: words.map(row => row[0]),
      lines: lessons.map(row => row[3].length),
      grammar: grammar.length,
      gaps: gaps.length,
    };
    values[0] = words.map(row => row.slice(1));
    const payload = JSON.stringify(values);
    return '{...'+ JSON.stringify(index) + ', read: () => JSON.parse(' + JSON.stringify(payload) + ')}';
  });
  return "// Adapted from OpenJLPT and Tomoshi (JMdict), CC BY-SA 4.0. See NOTICE.md.\nconst n4LessonMeta = " + JSON.stringify(vm.runInContext("N4_META", context)) +
    ";\nconst levelData = [" + levels.join(",\n") + "];\n";
}
module.exports = levelData;
