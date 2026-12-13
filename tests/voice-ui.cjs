const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const clips = require("../assets/n5-audio.json").slice();

clips.push("assets/voices/0/w89.mp3", "assets/voices/2/w2140.mp3", "assets/voices/8/w2024.mp3");

(async () => {
  const browser = await chromium.launch({channel:"chrome"});
  try {
    const page = await browser.newPage();
    await page.goto(process.env.HIYORI_URL || "http://127.0.0.1:5286/");
    const sample = new URL("assets/voices/2/w0.mp3", page.url()).href;
    const bytes = await (await page.request.get(sample)).body();
    const range = await page.request.get(sample, { headers: {Range: "bytes=240-719"} });
    assert.equal(range.status(), 206);
    assert.equal(range.headers()["content-range"], "bytes 240-719/" + bytes.length);
    assert.deepEqual(await range.body(), bytes.subarray(240, 720));
    assert.equal(Number((await page.request.head(sample)).headers()["content-length"]), bytes.length);
    const quiet = await page.evaluate(async paths => {
      const context = new OfflineAudioContext(1, 24000, 24000);
      const failures = [];
      async function check() {
        while (paths.length) {
          const path = paths.pop();
          const data = await (await fetch(path)).arrayBuffer();
          const samples = (await context.decodeAudioData(data)).getChannelData(0);
          // Test the actual served bytes. No manual seeking should be needed.
          if (!samples.subarray(0, 12000).some(x => Math.abs(x) > 0.01))
            failures.push([path, "silent first half second"]);
          const power = [];
          for (let i = 0; i + 240 <= samples.length; i += 240) {
            let sum = 0;
            for (let j = i; j < i + 240; j++) sum += samples[j] ** 2;
            power.push(Math.sqrt(sum / 240));
          }
          const peak = power.sort((a,b) => b-a).slice(0,10).reduce((a,b) => a+b,0) / 10;
          if (peak < 0.1) failures.push([path, Math.round(20*Math.log10(peak))]);
        }
      }
      await Promise.all(Array.from({length: 6}, check));
      return failures;
    }, clips);
    assert.deepEqual(quiet, []);
    console.log(clips.length, "course recordings decoded and checked");
  } finally { await browser.close(); }
})();
