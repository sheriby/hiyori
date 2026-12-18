// Build N5 v4 runtime data from docs/n5/v4/ via the generic level compiler & manifest.
const path = require("node:path");
const { compileLevel } = require("./course-compiler.cjs");
const { annotate } = require("./n5-ruby-v3.cjs");

function compile() {
  return compileLevel({ dir: path.join(__dirname, "../docs/n5/v4") });
}

module.exports = { compile, annotate };
