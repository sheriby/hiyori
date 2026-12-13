// Run against a mobile build made with --n5-draft.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");

(async () => {
  const browser = await chromium.launch({channel:"chrome"});
  try {
    const errors = [];
    for (const width of [393,320]) {
      const page = await browser.newPage({viewport:{width,height:width===320?640:852},
        isMobile:true,hasTouch:true,colorScheme:width===320?"dark":"light"});
      page.setDefaultTimeout(3500);
      page.on("pageerror", error=>errors.push(error.message));
      const tap = action => page.locator('[data-do="'+action+'"]').first().tap();
      const expectSheet = async title => {
        await page.locator('[data-study-title="'+title+'"]').waitFor();
        assert.equal(await page.locator("#nav").isVisible(),false);
        assert.ok(await page.locator(".sheet-body").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      };
      await page.goto((process.env.HIYORI_URL || "http://127.0.0.1:5399/")+"#lesson/0/1");
      await page.locator(".lesson-picker").tap();
      await page.getByRole("button",{name:"精讲",exact:true}).tap();
      await expectSheet("精讲");
      assert.equal(await page.locator(".lesson-rule").count(),1);
      assert.equal(await page.locator(".rule-example").count(),3);
      const touch = await page.context().newCDPSession(page);
      async function swipe(direction) {
        const x=direction>0?width-40:40, y=235;
        const send=(type,touchPoints)=>touch.send("Input.dispatchTouchEvent",{type,touchPoints});
        await send("touchStart",[{x,y}]);
        for(let i=1;i<=5;i++) await send("touchMove",[{x:x-direction*i*30,y}]);
        await send("touchEnd",[]);
      }
      await swipe(1);
      await page.waitForSelector('[data-do="rule-page:1"][aria-pressed=true]');
      await swipe(-1);
      await page.waitForSelector('[data-do="rule-page:0"][aria-pressed=true]');
      assert.match(await page.locator(".lesson-rule h2").first().innerText(),/何/);
      for (const n of [1,0,2,3]) {
        await page.evaluate(n=>location.hash=FirstLesson.pointUrl(n),n);
        await page.waitForFunction(n=>document.querySelector(".lesson-picker").textContent.includes(STORIES[n].label),n);
        await expectSheet("精讲");
        for (let k=0;k<3;k++) {
          await tap("rule-page:"+k);
          assert.equal(await page.locator(".lesson-rule").count(),1);
          assert.equal(await page.locator(".rule-example").count(),3);
          assert.ok(await page.locator(".lesson-rule").evaluate(el=>!el.innerText.includes("{")));
          assert.equal(await page.locator(".rule-slider [aria-pressed=true]").getAttribute("data-do"),"rule-page:"+k);
        }
      }
      await page.evaluate(()=>location.hash="flash/lesson/0");
      await page.waitForSelector(".word-card");
      await page.evaluate(()=>{ groupSession(0).pos=4; render(false); });
      for (const id of [256,269,419]) {
        await tap("reveal");
        await page.waitForSelector('.extension-example [data-do="audio:extra-'+id+'"]');
        assert.equal(await page.locator(".extension-example p").evaluate(el=>getComputedStyle(el).backgroundColor),"rgba(0, 0, 0, 0)");
        assert.ok(await page.locator(".word-body").evaluate(el=>el.scrollHeight<=el.clientHeight+2));
        await tap("learn:1");
      }
      await page.locator(".touch-gloss").tap();
      const sheet = page.locator(".gloss-sheet[open]");
      await sheet.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
      assert.deepEqual(await sheet.boundingBox(),{x:0,y:page.viewportSize().height/2,width,height:page.viewportSize().height/2});
      assert.equal(await sheet.locator(".gloss-list > *").count(),7);
      assert.equal(await sheet.locator('[data-do^="audio:"]').count(),7);
      assert.equal(await sheet.locator('[data-do^="locate:"]').count(),7);
      assert.ok(await sheet.locator(".gloss-list").evaluate(el=>
        getComputedStyle(el).scrollbarWidth==="none"));
      assert.ok(await page.locator(".scene-lines").evaluate(el=>{
        el.scrollTop=el.scrollHeight;
        return el.scrollTop>0 && el.getBoundingClientRect().bottom<=innerHeight/2;
      }));
      const list = sheet.locator(".gloss-list");
      assert.equal(await list.evaluate(el=>el.scrollTop),0);
      if (width===320) assert.ok(await list.evaluate(el=>{
        el.scrollTop=el.scrollHeight;
        return el.scrollTop>0;
      }));
      await page.locator(".gloss-dismiss").tap();
      assert.ok(await page.evaluate(()=>STORIES[0].extensions.every(entry=>{
        const q=groupTest(0,0).qs.find(q=>q.type==="word" && q.i===entry.id);
        return q.stem===entry.prompt && q.ans===WORDS[q.i][0] && q.opts.includes(q.ans);
      })));
      await tap("section-grammar");
      await expectSheet("精讲");
      await tap("rule-page:1");
      await page.reload();
      await page.waitForSelector('[data-do="rule-page:1"][aria-pressed=true]');
      await swipe(1);
      await tap("section-listen");
      await page.waitForSelector(".ear");
      await page.evaluate(()=>document.querySelector('[data-do="group:4"]').click());
      await expectSheet("阅读课文");
      assert.equal(await page.locator(".source-note").count(),2);
      assert.equal(await page.locator(".sheet-choices").count(),0);
      assert.deepEqual(await page.evaluate(()=>{
        const lines=[["はじめまして。"],["ここは教室です。"],["また明日。"]];
        return [undefined,[{start:0,title:"案内"}],[{start:0},{start:1,title:"メモ"},{start:2,time:"17:00"}]].map(sources=>{
          const box=document.createElement("div");
          box.innerHTML=FirstLesson.materials({lines,sources});
          return [box.children.length,box.querySelectorAll("h3").length,box.querySelectorAll('[lang="ja"]').length];
        });
      }),[[1,0,3],[1,1,3],[3,2,3]]);
      await tap("sheet-ruby");
      assert.equal(await page.locator(".source-note rt").count(),0);
      await tap("sheet-next");
      await expectSheet("阅读理解");
      const sources = page.locator(".sheet-sources");
      assert.equal(await sources.isVisible(),false);
      await page.locator(".sheet-ref summary").tap();
      assert.equal(await sources.isVisible(),true);
      assert.ok(await page.locator(".sheet-body").evaluate(el=>{
        el.scrollTop=el.scrollHeight;
        const scrolled=el.scrollTop>0;
        el.scrollTop=0;
        return scrolled && getComputedStyle(el).scrollbarWidth==="none";
      }),"Expanded reading must scroll without a visible scrollbar");
      await page.locator(".sheet-ref summary").tap();
      await tap("sheet-pick:0");
      await tap("sheet-next");
      await page.reload();
      await expectSheet("阅读理解");
      await tap("sheet-back");
      assert.equal(await page.locator(".choice").first().getAttribute("aria-pressed"),"true");
      await tap("sheet-next");
      for (const pick of [0,2]) {
        await tap("sheet-pick:"+pick);
        await tap("sheet-next");
      }
      await expectSheet("阅读精讲");
      assert.equal(await page.locator(".sheet-wrong").count(),1);
      assert.equal(await page.locator(".lesson-rule").count(),3);
      assert.equal(await page.evaluate(()=>passed(0).includes(4)),false);
      await tap("sheet-done");
      await page.evaluate(()=>document.querySelector('[data-do="group:5"]').click());
      await expectSheet("口语接话");
      for(const pick of [2,0,1]) {
        assert.equal(await page.locator(".turn-prompt").count(),1);
        if (pick!==2) {
          assert.deepEqual(await page.locator(".turn-schedule time").allTextContents(),["07:30","08:00"]);
          assert.match(await page.locator(".turn-schedule").innerText(),/教室/);
        }
        assert.equal(await page.locator(".choice").count(),0);
        await tap("sheet-next");
        if(pick===2) {
          await tap("sheet-pick:0");
          await tap("sheet-retry");
        }
        await tap("sheet-pick:"+pick);
        await page.waitForSelector(".sheet-right");
        await tap(pick===1?"sheet-done":"sheet-next");
      }
      assert.deepEqual(await page.evaluate(()=>passed(0)),[4,5]);
      await page.close();
    }
    assert.deepEqual(errors,[]);
    console.log("First lesson navigation, reading formats, review, replies and resume OK");
  } finally { await browser.close(); }
})();
