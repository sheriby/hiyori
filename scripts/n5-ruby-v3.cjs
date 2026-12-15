// N5 v3 ruby annotator wrapper over the generic cumulative-level ruby engine.
const { createAnnotator } = require("./ruby-annotator.cjs");
module.exports = createAnnotator({ level: "N5" });
