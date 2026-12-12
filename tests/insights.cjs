const assert = require("node:assert/strict");
const { clock, track, progress, calendar } = require("node:vm").runInNewContext(
  require("node:fs").readFileSync("data/insights.js", "utf8") + ";Insights",
);
let duration = 0;
const tick = clock((a, b) => (duration += b - a));
tick(0, true);
tick(20000, true, true);
tick(100000, true);
tick(120000, false);
assert.equal(duration, 80000);
tick(140000, true);
tick(142000, false);
assert.equal(duration, 82000);
const stats = calendar(
  { "2026-12-30": true },
  { "2026-12-31": 90000 },
  +new Date(2027, 0, 1),
  (d) =>
    [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0"),
    ].join("-"),
);
assert.equal(stats.streak, 2);
assert.equal(stats.cells.filter((c) => c.level).length, 2);
assert.equal(stats.cells.filter((c) => c.future).length, 2);
const errors = {};
for (const ok of [false, true, false, true]) track(errors, "g1", ok);
assert.equal(errors.g1.misses, 2);
track(errors, "g1", true);
assert.equal(errors.g1, undefined);
const counts = progress(
  [0, 1, 2, 3, 4],
  { 0: { level: 0 }, 1: { level: 2 }, 2: { level: 3 } },
  new Set([3]),
);
assert.deepEqual(
  { ...counts },
  { mastered: 1, learning: 1, touched: 2, total: 5 },
);
console.log("Activity, streak, mastery and weak topics OK");
