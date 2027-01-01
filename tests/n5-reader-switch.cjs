const {chromium}=require("playwright");
const assert=require("node:assert/strict");

(async()=>{
  const browser=await chromium.launch({channel:"chrome"});
  try {
    const failures=[];
    for (const width of [412,390,360,320]) {
      const page=await browser.newPage({viewport:{width,height:820},isMobile:true,hasTouch:true});
      page.setDefaultTimeout(3500);
      const base=process.env.HIYORI_URL || "http://127.0.0.1:5299/";
      await page.goto(base+"#lesson/0/0");
      const bar=await page.waitForSelector(".study-bar");
      const touch=await page.context().newCDPSession(page);
      const swipe=async direction=>{
        const x=direction>0?width-36:36;
        const send=(type,touchPoints)=>touch.send("Input.dispatchTouchEvent",{type,touchPoints});
        await send("touchStart",[{x,y:260}]);
        for(let i=1;i<=5;i++) await send("touchMove",[{x:x-direction*i*28,y:260}]);
        await send("touchEnd",[]);
      };
      const checkLookup=async (selector,expected)=>{
        await page.locator(selector+" [data-word]").first().tap();
        const opened=await page.evaluate(()=>{
          const dialog=document.querySelector("#lex-dialog");
          if(!dialog.open) return false;
          dialog.close();
          return true;
        });
        if(opened!==expected) failures.push({width,selector,opened});
      };
      if(width===412){
        const highlights=await page.evaluate(()=>[...document.querySelectorAll("a,button,[data-word],summary")]
          .filter(el=>getComputedStyle(el).webkitTapHighlightColor!=="rgba(0, 0, 0, 0)").length);
        if(highlights) failures.push({highlights});
        await checkLookup(".story-head h2",false);
        await checkLookup(".scene-lines .jp",false);
        await page.waitForSelector(".detail-pane:not([hidden]) .chunk-flow .chunk");
        // Top-left back button must close sentence breakdown instead of exiting the lesson.
        await page.locator(".study-bar button").first().tap();
        await page.waitForSelector(".detail-pane[hidden]", { state: "attached" });
        assert.ok(page.url().includes("#lesson/0/0"), "Back from breakdown must stay in lesson");
      }
      for(const n of [1,0,1,2,3,1,3]) {
        const current=Number(await page.locator(".scene-lines").getAttribute("data-scene"));
        if (Math.abs(n-current)===1) await swipe(n-current);
        else {
          await page.locator(".lesson-picker").tap();
          const name=await page.evaluate(n=>STORIES[n].label,n);
          await page.locator("dialog.phone-sheet button").filter({ hasText: name }).first().tap();
          if (await page.locator(".word-card").count()) {
            await page.locator(".lesson-picker").tap();
            await page.waitForSelector("dialog.phone-sheet[open]");
            await page.locator('dialog.phone-sheet .sheet-steps [data-step="read"]').tap();
          }
        }
        await page.waitForSelector('.scene-lines[data-scene="'+n+'"]');
        const ok=await page.evaluate(({bar,n})=>{
          const head=document.querySelector(".story-head");
          const play=head.querySelector('[data-do="story:'+n+'"]');
          const title=head.querySelector("h2");
          return [
            bar.isConnected && bar.innerText.includes("第 " + (n + 1) + " 节"),
            head.clientHeight<=96 && head.scrollWidth<=head.clientWidth+1 &&
              title.scrollWidth<=title.clientWidth+1 && play.offsetWidth>=34,
            document.querySelectorAll(".touch-gloss").length===1 &&
              Boolean(document.querySelector('.story-foot [data-do="section-grammar"]'))
          ];
        },{bar,n});
        if (ok.includes(false)) failures.push({width,n,ok});
      }
      for (const [n,direction] of [[4,1],[5,1],[4,-1],[3,-1]]) {
        await swipe(direction);
        try {
          await page.waitForSelector('.groupbar button.chosen[data-do="group:'+n+'"]',{state:"attached",timeout:900});
        } catch {
          failures.push({width,n,actual:page.url()});
          break;
        }
        if(width===412 && n===4) await checkLookup(".source-note [lang=ja]",true);
        if(width===412 && n===5) {
          await checkLookup(".turn-prompt .turn-text",true);
          const audioBtn=page.locator('.turn-prompt button[data-do^="audio:"]').first();
          if(await audioBtn.count()){
            await audioBtn.tap();
            const openedByAudio=await page.evaluate(()=>{
              const dialog=document.querySelector("#lex-dialog");
              if(!dialog?.open) return false;
              dialog.close();
              return true;
            });
            if(openedByAudio) failures.push({width,selector:".turn-prompt button[data-do^='audio:']",opened:true});
          }
        }
      }
      if(width===412){
        await page.goto(base+"#point/0/0/0/0");
        // A word inside an action must never consume or delay its click.
        const clicks=await page.evaluate(()=>{
          const source=document.querySelector(".gp-demo [lang=ja]");
          return ["button","a","summary","[role=button]","[data-do]"].map(kind=>{
            const node=document.createElement(kind.startsWith("[")?"span":kind);
            if(kind==="[role=button]") node.role="button";
            if(kind==="[data-do]") node.dataset.do="test";
            const word=source.querySelector("[data-word]").cloneNode(true);
            node.append(word);
            source.append(node);
            let count=0;
            node.onclick=e=>{e.preventDefault();e.stopPropagation();count++};
            word.dispatchEvent(new PointerEvent("click",{pointerType:"touch",detail:1,bubbles:true,cancelable:true}));
            const dialog=document.querySelector("#lex-dialog");
            if(dialog.open) dialog.close();
            node.remove();
            return count;
          });
        });
        assert.deepEqual(clicks,[1,1,1,1,1]);
        await checkLookup(".gp-demo",true);
        await page.getByRole("tab", { name: /例句/ }).tap();
        await checkLookup(".gp-ex-item",true);
        await page.goto(base+"#point/0");
        await checkLookup(".gp-demo .jp",true);
        await page.goto(base+"#flash/lesson/0");
        await checkLookup(".word-card",false);
        await page.locator('[data-do="reveal"]').tap();
        await checkLookup(".word-card .usage",true);
        await page.goto(base+"#lessons");
        for(const selector of [".tabbar .tab","#nav .navlink","#results a"]){
          await page.waitForSelector(selector);
          assert.ok(await page.locator(selector).evaluateAll(nodes=>nodes.every(
            el=>getComputedStyle(el).webkitTapHighlightColor==="rgba(0, 0, 0, 0)"
          )),selector);
        }
      }
      await page.close();
    }
    assert.deepEqual(failures,[]);
    console.log("Reader swipe, menu, toolbar, title and next lesson OK");
  } finally {await browser.close()}
})();
