const { emitLevelRuntime } = require("./level-runtime.cjs");

function buildRuntime() {
  return emitLevelRuntime("docs/n5/v4");
}

module.exports = buildRuntime;
