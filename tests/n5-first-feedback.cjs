// Check grammar-sheet transitions for horizontal overflow and quiz feedback for flat surfaces.
// Supports --desktop / --mobile (defaults to testing both).
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

(async () => {
  const onlyDesktop = process.argv.includes("--desktop");
  const onlyMobile = process.argv.includes("--mobile");
  const targets = onlyDesktop
    ? [[false, 1280, 720]]
    : onlyMobile
      ? [[true, 390, 844], [true, 320, 640]]
      : [[true, 390, 844], [true, 320, 640], [false, 1280, 720]];

  const browser = await chromium.launch({
    channel: "chrome",
    ignoreDefaultArgs: ["--hide-scrollbars"],
    args: ["--disable-features=OverlayScrollbar"],
  });
  const failures = [];
  try {
    for (const [mobile, width, height] of targets) {
      const page = await browser.newPage({
        viewport: { width, height },
        hasTouch: mobile,
        isMobile: mobile,
        colorScheme: "dark",
        reducedMotion: "no-preference",
      });
      page.setDefaultTimeout(4000);
      page.on("pageerror", (e) => failures.push(e.message));
      await page.addInitScript(() => localStorage.setItem("hiyori-auto", "off"));
      await page.route("**/*.mp3*", (r) => r.abort());
      const base =
        (mobile
          ? process.env.MOBILE_URL || (onlyMobile ? process.env.HIYORI_URL : "") || "http://127.0.0.1:5299/"
          : process.env.HIYORI_URL || "http://127.0.0.1:5286/") + "#";

      await page.goto(base + "point/0/0/0");
      await page.waitForSelector(".rule-slider");
      const overflow = await page.evaluate(async () => {
        const issues = new Set();
        const tabs = [...document.querySelectorAll('.rule-slider button[data-do^="rule-page:"]')];
        const seq = tabs.length > 1 ? [...tabs.slice(1), ...tabs.slice(0, -1).reverse()] : tabs;
        for (const btn of seq) {
          btn.click();
          const pane = document.querySelector(".sheet-body");
          const end = performance.now() + 200;
          do {
            for (const node of [pane, document.scrollingElement].filter(Boolean)) {
              if (node.scrollWidth > node.clientWidth + 1)
                issues.add((node.className || node.tagName) + " overflows during transition");
            }
            await new Promise(requestAnimationFrame);
          } while (performance.now() < end);
        }
        return [...issues];
      });
      failures.push(...overflow.map((x) => `${width} ${x}`));

      await page.goto(base + "flash/lesson/0");
      await page.waitForSelector(".word-card");
      for (const theme of ["dark", "light"]) {
        await page.emulateMedia({ colorScheme: theme });
        for (const correct of [true, false]) {
          const index = await page.evaluate((wantCorrect) => {
            const test = (groupSession(0).quiz = groupTest(0, 0));
            const listenIdx = test.qs.findIndex((q) => q.kind === "听力");
            test.idx = listenIdx >= 0 ? listenIdx : 0;
            test.answers = test.qs.slice(0, test.idx).map((q) => q.ans);
            render(false);
            const q = test.qs[test.idx];
            return q.opts.findIndex((o) => (o === q.ans) === wantCorrect);
          }, correct);
          await page.locator('[data-do="answer:' + index + '"]').click();
          const note = page.locator('.feedback[data-correct="' + correct + '"] .usage').first();
          await note.waitFor();
          if (
            !(await note.evaluate((el) =>
              [el, ...el.querySelectorAll("p")].every(
                (node) => getComputedStyle(node).backgroundColor === "rgba(0, 0, 0, 0)",
              ),
            ))
          ) {
            failures.push([width, theme, correct, "nested background"]);
          }
          if (process.env.REVIEW_DIR) {
            await page.screenshot({
              animations: "disabled",
              path: `${process.env.REVIEW_DIR}/feedback-${width}-${theme}-${correct}.png`,
            });
          }
        }
      }
      await page.close();
    }
    assert.deepEqual(failures, []);
    console.log("First lesson transitions and quiz feedback OK");
  } finally {
    await browser.close();
  }
})();
