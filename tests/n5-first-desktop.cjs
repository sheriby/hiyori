// Start node server.cjs --n5-draft --port 5398 before running.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const base = process.env.HIYORI_URL || "http://127.0.0.1:5398/";
(async () => {
  const browser = await chromium.launch({channel:"chrome"});
  try {
    for (const [width,height,colorScheme] of [[1280,720,"light"],[1440,900,"dark"]]) {
      const p = await browser.newPage({viewport:{width,height},colorScheme});
      p.setDefaultTimeout(4000);
      const errors = [];
      p.on("pageerror",e=>errors.push(e.message));
      const click = action=>p.locator('[data-do="'+action+'"]').first().click();
      const capture = async name=>{
        if (process.env.REVIEW_DIR) await p.screenshot({path:process.env.REVIEW_DIR+"/"+name+width+".png"});
      };
      async function columns(left,right) {
        const a=await p.locator(left).boundingBox(), b=await p.locator(right).boundingBox();
        assert.ok(a && b && a.x+a.width<=b.x && Math.abs(a.y-b.y)<2,left+" / "+right);
        assert.ok(await p.locator("main").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
        const footer=await p.evaluate(()=>document.querySelector(".sheet-footer")?.getBoundingClientRect().toJSON());
        if (footer) assert.ok(footer.y+footer.height<=height+1);
      }
      await p.goto(base+"#lesson/0/0");
      await p.waitForSelector(".glossary");
      assert.equal(await p.locator('.gloss-list [data-do^="audio:"]').count(),7);
      await columns(".story-panel",".glossary");
      await capture("text");
      for (let n=0;n<4;n++) {
        await p.goto(base+"#point/26/0/"+n+"/0");
        await p.waitForFunction(n=>document.querySelector(".lesson-sheet .story-tabs .chosen")?.textContent===STORIES[n].label,n);
        for (let k=0;k<3;k++) {
          await click("rule-page:"+k);
          await p.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.effect.target.matches(".lesson-rule")).map(a=>a.finished)));
          await columns(".rule-main",".rule-examples");
          assert.equal(await p.locator(".rule-example").count(),3);
          assert.equal(await p.locator(".rule-slider [aria-pressed=true]").getAttribute("data-do"),"rule-page:"+k);
          if (n===1 && !k) await capture("grammar");
        }
      }
      await p.goto(base+"#flash/lesson/0");
      await p.waitForSelector(".word-card");
      for (let k=0;k<4;k++) await click("learn:1");
      await click("reveal");
      await p.waitForSelector(".extension-example");
      await capture("word");
      for (let k=0;k<3;k++) await click("learn:1");
      await click("section-grammar");
      await columns(".rule-main",".rule-examples");
      await click("rule-page:2");
      await click("section-listen");
      await p.waitForSelector(".ear");
      await click("group:4");
      await columns(".source-note:first-child",".source-note:last-child");
      await capture("reading");
      await click("sheet-next");
      for (const pick of [0,0,2]) {
        await columns(".sheet-reference",".sheet-task");
        await click("sheet-pick:"+pick);
        if ((await p.locator(".sheet-count").textContent()).includes("1 /")) await capture("question");
        await click("sheet-next");
      }
      await columns(".sheet-reference",".sheet-task");
      assert.equal(await p.locator(".sheet-task .lesson-rule").count(),3);
      await capture("review");
      await click("sheet-done");
      await click("group:5");
      for (const pick of [2,0,1]) {
        await columns(".turn-context",".sheet-task");
        await click("sheet-next");
        if (pick===2) {
          await click("sheet-pick:0");
          await click("sheet-retry");
        }
        if (pick===0) {
          assert.ok(await p.locator(".groupbar button").evaluateAll(rows=>rows.every(el=>el.scrollWidth<=el.clientWidth)));
          if (process.env.REVIEW_DIR) await p.locator("#toast.show").waitFor({state:"hidden"});
          await capture("reply");
        }
        await click("sheet-pick:"+pick);
        await p.waitForSelector(".sheet-right");
        await click(pick===1?"sheet-done":"sheet-next");
      }
      assert.deepEqual(await p.evaluate(()=>passed(0)),[4,5]);
      assert.deepEqual(errors,[]);
      await p.close();
      console.log(width,height,colorScheme,"first lesson OK");
    }
  } finally { await browser.close(); }
})();
