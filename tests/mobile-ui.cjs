// Run against a local static server serving the generated dist/ directory.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { lookup } = require("../scripts/voice-data.cjs");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.setDefaultTimeout(5000);
    await page.goto(process.env.HIYORI_URL || "http://127.0.0.1:5299/");
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (
        url.origin === new URL(page.url()).origin &&
        !url.pathname.startsWith("/api/")
      )
        return route.continue();
      errors.push(url.pathname);
      return route.abort();
    });
    const hit = await page.evaluate(
      async () => (await offlineLookup("q=天気")).items[0],
    );
    assert.equal(hit.kana, "てんき");
    const { outputFiles } = require("esbuild").buildSync({
      entryPoints: [require.resolve("../mobile/lesson.js")],
      bundle: true,
      globalName: "manifest",
      write: false,
    });
    await page.addScriptTag({ content: outputFiles[0].text });
    const files = await page.evaluate(() =>
      LESSONS.map((_, i) => manifest.lessonFiles(i)),
    );
    assert.equal(files.length, 72);
    for (const clips of files)
      for (const file of clips)
        assert.ok(lookup(file.split("/").pop().slice(0, -4)), file);
    if (process.env.STARTER_PACK)
      assert.deepEqual(
        await page.evaluate(
          (paths) => paths.filter((p) => !mobileAudio.source(p)),
          files.slice(0, 2).flat(),
        ),
        [],
      );
    for (const hash of [
      "flash/lesson/0",
      "lesson/0/0",
      "listen/0",
      "practice",
      "quiz/daily",
      "roadmap",
      "saved",
    ]) {
      await page.evaluate((hash) => (location.hash = hash), hash);
      await page.waitForTimeout(250);
      assert.ok(
        await page.evaluate(
          () =>
            document.body.scrollWidth <= innerWidth &&
            app.scrollWidth <= app.clientWidth + 1,
        ),
        hash,
      );
      if (hash === "lesson/0/0") {
        await page.locator(".scene-lines [data-word]").first().tap();
        await page.locator("#lex-dialog[open]").waitFor();
        await page.evaluate(() =>
          document.querySelector("#lex-dialog").close(),
        );
      }
    }
    assert.deepEqual(errors, []);
    console.log("Mobile layout, lookup and 72 audio manifests OK");
  } finally {
    await browser.close();
  }
})();
