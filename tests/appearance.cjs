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
    await page.waitForSelector(".hero, #app > *");
    for (const mode of ["light","dark"]) {
      await page.emulateMedia({colorScheme:mode});
      await page.waitForFunction(mode => document.documentElement.dataset.theme === mode, mode);
      for (const route of routes) {
        const issues = await page.evaluate(async ({mode, route, mobile}) => {
          await new Promise(resolve => {
            window.addEventListener("hashchange", () => requestAnimationFrame(() => requestAnimationFrame(resolve)), {once:true});
            location.hash = route;
          });
          const waitEl = async (sel) => {
            for (let k = 0; k < 40; k++) {
              const found = document.querySelector(sel);
              if (found) return found;
              await new Promise(r => requestAnimationFrame(r));
            }
            return null;
          };
          const issues = [];
          if (mobile) {
            const surfaces = {
              kana: ".panel:has(.kanagrid)", dictionary: "#app > .lex",
              sources: ".resources > .panel", "listen/0": ".ear-line",
            };
            if (route==="listen/0") (await waitEl('.ear [data-do="script"]'))?.click();
            if (surfaces[route]) {
              const el = await waitEl(surfaces[route]);
              if (!el) issues.push("missing "+surfaces[route]);
              else {
                const style = getComputedStyle(el);
                if (style.backgroundImage!=="none" || style.backgroundColor!=="rgba(0, 0, 0, 0)")
                  issues.push("extra background on "+surfaces[route]);
              }
            }
          }
          if (mobile && route==="flash/lesson/0") {
            const card = document.querySelector(".word-card");
            const background = el => getComputedStyle(el).backgroundColor;
            const face = background(card.closest(".panel"));
            if (face !== background(document.body))
              issues.push("word card surface");
            for (const el of card.querySelectorAll(".card-tools button, .actions button:not(.primary)"))
              if (background(el) === face) issues.push("word card control lacks contrast");
          }
          if (mobile && route==="grammar") {
            const row = document.querySelector("#results .catalog a.tile");
            if (!row || row.offsetWidth!==row.parentElement.clientWidth) issues.push("grammar row leaves an empty column");
          }
          if (mobile && route==="lessons") {
            const rows = [...document.querySelectorAll(".lessonmap .route-item")];
            if (!rows.length || rows.some(row=>row.scrollWidth>row.clientWidth+1))
              issues.push("lesson row overflow");
          }
          if (mobile) {
            for (const el of document.querySelectorAll("*")) {
              const style = getComputedStyle(el);
              if (el !== document.scrollingElement && !/auto|scroll/.test(style.overflow)) continue;
              if (style.scrollbarWidth !== "none" || getComputedStyle(el, "::-webkit-scrollbar").display !== "none")
                issues.push("scrollbar on " + el.tagName + "." + el.className);
            }
          }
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
        }, {mode, route, mobile});
        if (issues.length) errors.push({mode,route,issues});
      }
    }
    assert.deepEqual(errors, []);
    console.log(routes.length, "routes checked in both themes");
  } finally { await browser.close(); }
})();
