const assert = require("node:assert/strict");
const fs = require("node:fs");
const css = fs.readFileSync("dist/data/mobile.css", "utf8");
for (const name of ["coast-phone", ...Array.from({length:18}, (_, i) => "cover-" + i)]) {
  assert.ok(css.includes(name + ".jpg"), name);
  assert.ok(fs.statSync("dist/assets/" + name + ".jpg").size > 1000);
}
assert.ok(!fs.existsSync("dist/assets/n5-01-09.jpg"));
