// Backward-compatible N5 wrapper over the generic level audio builder.
process.argv.splice(2, 0, "--dir", "docs/n5/v3");
require("./build-audio.cjs");
