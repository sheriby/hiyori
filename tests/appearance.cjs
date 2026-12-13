const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const routes = ["home","kana","words","lessons","grammar","roadmap","flash/lesson/0",
  "lesson/0","listen/0","point/0","practice","train/hear","train/recall",
  "quiz/grammar","saved","dictionary","sources"];
(async () => {
  const mobile = process.argv.includes("--mobile");
  const browser = await chromium.launch({channel:"chrome"});
  try {
    const page = await browser.newPage({
      viewport: mobile ? {width:390,height:844} : {width:1280,height:720},
      isMobile:mobile, hasTouch:mobile,
    });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto(process.env.HIYORI_URL || (mobile ? "http://127.0.0.1:5299/" : "http://127.0.0.1:5286/"));
    for (const mode of ["light","dark"]) {
      await page.emulateMedia({colorScheme:mode});
      await page.waitForFunction(mode => document.documentElement.dataset.theme === mode, mode);
      for (const route of routes) {
        const issues = await page.evaluate(async ({mode, route}) => {
          await new Promise(resolve => {
            window.addEventListener("hashchange", () => requestAnimationFrame(() => requestAnimationFrame(resolve)), {once:true});
            location.hash = route;
          });
          const issues = [];
          const rgb = color => color.match(/[\d.]+/g)?.map(Number) || [];
          const wrong = color => {
            const [r,g,b,a=1] = rgb(color);
            return a > .9 && (mode === "dark" ? Math.min(r,g,b)>220 : Math.max(r,g,b)<60);
          };
          if (!document.querySelector("main").innerText.trim()) issues.push("empty");
          if (document.documentElement.scrollWidth > innerWidth + 1) issues.push("overflow");
          for (const el of document.querySelectorAll("body, header, main, main *, nav, footer")) {
            const {width,height} = el.getBoundingClientRect();
            if (width < innerWidth*.38 || height < 50 || !wrong(getComputedStyle(el).backgroundColor)) continue;
            issues.push(el.tagName + "." + el.className);
          }
          return [...new Set(issues)];
        }, {mode, route});
        if (issues.length) errors.push({mode,route,issues});
      }
    }
    assert.deepEqual(errors, []);
    console.log(routes.length, "routes checked in both themes");
  } finally { await browser.close(); }
})();
