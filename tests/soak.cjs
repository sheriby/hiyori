// Default to mobile preview. Pass --desktop for the Node server.
const desktop = process.argv.includes("--desktop");
const { chromium } = require("playwright");
const { execFileSync } = require("node:child_process");
const assert = require("node:assert/strict");
const url = new URL(process.env.HIYORI_URL || (desktop ? "http://127.0.0.1:5286/" : "http://127.0.0.1:5299/"));
const cycles = Number(process.env.CYCLES || 100);
const started = Date.now();
async function cycle(i) {
  for (const target of ["words", "lesson/0", "listen/0", "train/recall", "dictionary", "home"]) {
    await new Promise(resolve => {
      window.addEventListener("hashchange", () => requestAnimationFrame(() => resolve()), {once:true});
      location.hash = target;
    });
    if (target === "train/recall") {
      const input = document.querySelector(".drill-input");
      input.value = "ねこ";
      input.dispatchEvent(new Event("input", {bubbles:true}));
    }
    if (target === "dictionary") {
      const q = ["電車","学校","天気","猫","先生"][i % 5];
      const result = await window.soakLookup(q);
      if (!result.items.length) throw Error(q);
    }
    await new Promise(resolve => setTimeout(resolve, 90));
  }
}
module.exports = cycle;
if (require.main === module) (async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage(desktop ? {viewport: {width:1440,height:900}} : { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.route("**/*", route => {
      const target = new URL(route.request().url());
      return target.origin === url.origin && (!target.pathname.startsWith("/api/") || desktop && target.pathname === "/api/lexicon") ? route.continue() : route.abort();
    });
    await page.goto(url.href);
    await page.evaluate(desktop => {
      window.soakLookup = q => desktop
        ? fetch("/api/lexicon?" + new URLSearchParams({q})).then(r => r.json())
        : offlineLookup(new URLSearchParams({q}));
    }, desktop);
    const session = await page.context().newCDPSession(page);
    const system = await browser.newBrowserCDPSession();
    async function sample(label) {
      await session.send("HeapProfiler.collectGarbage");
      const { usedSize } = await session.send("Runtime.getHeapUsage");
      const { nodes, jsEventListeners } = await session.send("Memory.getDOMCounters");
      const { processInfo } = await system.send("SystemInfo.getProcessInfo");
      const ids = processInfo.filter(p => p.type === "renderer").map(p => p.id);
      const rss = execFileSync("ps", ["-o", "rss=", "-p", ids.join(",")], {encoding:"utf8"});
      const rendererMiB = Math.round(rss.trim().split(/\s+/).reduce((a,b) => a + Number(b), 0)/1024);
      console.log({ label, rendererMiB, heapMiB: +(usedSize / 1048576).toFixed(2), nodes, jsEventListeners });
      return { usedSize, nodes, jsEventListeners };
    }
    await sample("cold");
    const start = Date.now();
    await page.evaluate(async () => {
      const results = await Promise.all(["朝", "学校", "天気"].map(window.soakLookup));
      if (results.some(r => !r.items.length)) throw Error("cold lookup");
    });
    console.log("First concurrent lookup ms", Date.now() - start);
    await sample("loaded");
    let baseline;
    for (let i = 1; i <= cycles; i++) {
      await page.evaluate(cycle, i);
      if (i === 10 || i % 50 === 0 || i === cycles) {
        const current = await sample(i);
        baseline ??= current;
        assert.equal(page.workers().length, desktop ? 0 : 1);
        assert.ok(current.usedSize < baseline.usedSize + 16 * 1048576);
        assert.ok(current.nodes < baseline.nodes + 1000);
        assert.ok(current.jsEventListeners < baseline.jsEventListeners + 100);
        assert.deepEqual(errors, []);
      }
    }
    console.log("Elapsed seconds", (Date.now() - started)/1000);
  } finally { await browser.close(); }
})();
