const { compile, annotate } = require("./n5-manuscripts.cjs");
const { recordingsForLevel } = require("./level-recordings.cjs");

function recordings(pkg = compile()) {
  return recordingsForLevel(pkg, { prefix: "", annotate });
}

module.exports = { recordings };
