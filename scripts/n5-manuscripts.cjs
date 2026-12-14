// Build N5 v3 runtime data from docs/n5/v3/ via the generic level compiler.
const path = require("node:path");
const { compileLevel } = require("./course-compiler.cjs");
const { annotate } = require("./n5-ruby-v3.cjs");

function compile() {
  return compileLevel({
    dir: path.join(__dirname, "../docs/n5/v3"),
    extraV2Path: path.join(__dirname, "../docs/n5/v2/extra.md"),
    lessonsPlanPath: path.join(__dirname, "../docs/n5/v2/lessons.md"),
  });
}

module.exports = { compile, annotate };
