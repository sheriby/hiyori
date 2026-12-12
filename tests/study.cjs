const fs = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict");
const { STORIES, N5_INDEX, Hiyori } = vm.runInNewContext(
  ["first-day", "stories", "n5-tokens", "study"]
    .map((name) => fs.readFileSync("data/" + name + ".js", "utf8"))
    .join("\n") + "\n;({STORIES,N5_INDEX,Hiyori})",
);
for (const [s, story] of STORIES.entries())
  for (const [j, [jp]] of story.lines.entries()) {
    const tokens = N5_INDEX.lines[s][j].map((x) => N5_INDEX.tokens[x]);
    assert.equal(
      tokens.map((t) => t[0]).join(""),
      jp.replace(/\{([^|]+)\|[^}]+\}/g, "$1").replaceAll(" ", ""),
    );
    tokens.forEach((_, k) => Hiyori.explain(tokens, k));
  }
assert.equal(Hiyori.clean("　ハロー！"), "はろー");
console.log("All N5 lines indexed");
