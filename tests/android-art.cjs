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
assert.ok(!fs.existsSync("dist/assets/coast.jpg"), "coast.jpg must not be duplicated under dist/assets/");
assert.ok(!fs.existsSync("dist/assets/study.jpg"), "study.jpg must not be duplicated under dist/assets/");
assert.ok(fs.statSync("dist/app/coast.jpg").size > 5000);
assert.ok(fs.statSync("dist/app/study.jpg").size > 5000);

// Verify Android bundles the compact JLPT+frequent core offline dictionary (< 14 MB gzip)
const dictSize = fs.statSync("dist/dictionary.bin").size;
assert.ok(
  dictSize > 2 * 1024 * 1024 && dictSize < 14 * 1024 * 1024,
  `Expected compact Android dictionary between 2 MB and 14 MB, got ${(dictSize / 1024 / 1024).toFixed(2)} MB`,
);

const { speechBytes } = require("../scripts/audio-bytes.cjs");
const { hasFfmpeg } = require("../scripts/android-audio.cjs");
const useFfmpeg = hasFfmpeg();
let totalAudioBytes = 0;
for (const rel of require("../assets/n5-audio.json")) {
  const outBuf = fs.readFileSync("dist/" + rel);
  totalAudioBytes += outBuf.length;
  if (useFfmpeg) {
    assert.ok(outBuf.length > 200, "transcoded clip too small: " + rel);
    const isMp3 =
      (outBuf[0] === 0x49 && outBuf[1] === 0x44 && outBuf[2] === 0x33) || // ID3
      (outBuf[0] === 0xff && (outBuf[1] & 0xe0) === 0xe0); // MPEG sync
    assert.ok(isMp3, "invalid MP3 header: " + rel);
  } else {
    const original = fs.readFileSync(rel);
    assert.ok(outBuf.equals(speechBytes(original)), rel);
  }
}
if (useFfmpeg) {
  assert.ok(
    totalAudioBytes < 36 * 1024 * 1024,
    `Expected transcoded N5 audio < 36 MB, got ${(totalAudioBytes / 1024 / 1024).toFixed(2)} MB`,
  );
}

// Verify Android bundle maps coverStyle sheets to individual cut covers and omits topic-cover
const appJs = fs
  .readdirSync("dist/app")
  .filter((f) => f.endsWith(".js"))
  .map((f) => fs.readFileSync("dist/app/" + f, "utf8"))
  .join("\n");
assert.ok(
  appJs.includes("assets/cover-") && appJs.includes("assets/cover-s1-"),
  "Android JS bundle must resolve N5/N4/N3/N2 covers to individual assets/cover-*.jpg files",
);
assert.ok(
  !appJs.includes("topic-cover"),
  "TopicsList must not render the deprecated topic-cover thumbnail",
);
