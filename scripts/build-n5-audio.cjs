// Backward-compatible N5 wrapper over the generic level audio builder.
process.argv.splice(2, 0, "--dir", "docs/n5/v4");
require("./build-audio.cjs");
