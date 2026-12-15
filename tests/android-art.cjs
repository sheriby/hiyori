const assert = require("node:assert/strict");
const fs = require("node:fs");
const html = fs.readFileSync("dist/index.html", "utf8");
assert.ok(html.includes('href="data/android-art.css"'), "dist/index.html must include android-art.css");
const css = fs.readFileSync("dist/data/android-art.css", "utf8");
for (const name of [
  "coast-phone",
  ...Array.from({ length: 27 }, (_, i) => "cover-" + i),
  ...Array.from({ length: 27 }, (_, i) => "cover-s1-" + i),
]) {
  assert.ok(css.includes(name + ".jpg"), name);
  assert.ok(fs.statSync("dist/assets/" + name + ".jpg").size > 1000);
}
assert.ok(!fs.existsSync("dist/assets/n5-v3-01-09.jpg"));
assert.ok(!fs.existsSync("dist/assets/n4-v2-01-09.jpg"));

const { speechBytes } = require("../scripts/audio-bytes.cjs");
for (const path of require("../assets/n5-audio.json")) {
  const original = fs.readFileSync(path);
  assert.ok(fs.readFileSync("dist/" + path).equals(speechBytes(original)), path);
}
