const {chromium}=require("playwright");
const assert=require("node:assert/strict");
(async()=>{
  const browser=await chromium.launch({channel:"chrome"});
  try{
    const mobile=process.argv.includes("--mobile");
    const page=await browser.newPage({viewport:mobile?{width:360,height:740}:{width:1280,height:720},isMobile:mobile,hasTouch:mobile});
    const errors=[];
    page.on("pageerror",e=>{errors.push(e.message);console.error(e.stack.slice(0,350));});
    page.setDefaultTimeout(2200);
    const base=process.env.HIYORI_URL||(mobile?"http://127.0.0.1:5299/":"http://127.0.0.1:5286/");
    await page.route("**/*.mp3*",r=>r.fulfill({status:204}));
    const go=async(hash,sel)=>{
      await page.goto(base+'#'+hash);
      await page.locator(sel).first().waitFor({state:"attached"});
      assert.deepEqual(errors,[]);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),hash);
    };
    await go("lesson/23/4",'[data-study-title="阅读课文"]');
    const click=action=>page.locator('[data-do="'+action+'"]').first().click();
    assert.equal(await page.locator("[data-reading-source]").count(),3);
    await click("sheet-next");
    for(const correct of [2,3,1]){
      assert.equal(await page.locator(".sheet-choices button").count(),4);
      await click("sheet-pick:"+correct);await click("sheet-next");
    }
    assert.equal(await page.locator(".sheet-right").count(),3);
    await go("lesson/22/5",'[data-study-title="口语接话"]');
    assert.match(await page.locator(".sheet-task").innerText(),/やまさき/);
    await click("sheet-next");
    assert.match(await page.locator(".sheet-task").innerText(),/参考答法/);
    await go("point/26/0/0",".rule-slider");
    await click("rule-page:1");
    assert.match(await page.locator(".rule-main").innerText(),/は/);
    await go("quiz/read/23",".quiz-stem");
    assert.match(await page.locator(".progresslabel").innerText(),/20/);
    await go("quiz/unit/21",".quiz-stem");
    assert.match(await page.locator(".progresslabel").innerText(),/12/);
    console.log("N5 study",mobile?"mobile":"desktop","OK");
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
