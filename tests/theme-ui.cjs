const assert = require("node:assert/strict");
const { chromium } = require("playwright");

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const mobile = process.argv.includes("--mobile");
    const page = await browser.newPage({
      colorScheme: "dark",
      viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 },
      isMobile: mobile, hasTouch: mobile,
    });
    const errors = [];

    page.on("pageerror", e => errors.push(e.message));
    page.setDefaultTimeout(3500);
    const scheme = () => page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
    await page.goto(process.env.HIYORI_URL || (mobile ? "http://127.0.0.1:5299/" : "http://127.0.0.1:5286/"));
    assert.equal(await scheme(), "dark");
    await page.evaluate(() => location.hash = "practice");
    const art = page.locator(".daily-drill");
    await art.waitFor();
    const illustration = () => art.evaluate((el, pseudo) =>
      getComputedStyle(el, pseudo).backgroundImage, mobile ? "::after" : "::before");
    const darkArt = await illustration();
    if (mobile) {
      const count = art.locator(".count");
      const label = await count.textContent();
      await page.evaluate(() => {
        const marker = document.createComment("partial update");
        document.querySelector("main").append(marker);
        marker.remove();
      });
      assert.equal(await count.textContent(), label, "Do not remount the toolbar on partial updates");
      const nav = await page.locator("#nav").evaluate(el => {
        const style = getComputedStyle(el);
        return [style.borderWidth, style.boxShadow];
      });
      assert.equal(nav[0], "0px");
      assert.doesNotMatch(nav[1], /inset/);
    }
    async function choose(label) {
      if (mobile) await page.click(".profile-menu");
      await page.getByRole("button", { name: /外观/ }).click();
      await page.getByRole("button", { name: label, exact: true }).click();
    }
    await choose("浅色");
    await page.reload();
    assert.equal(await scheme(), "light");
    assert.equal(await illustration(), darkArt, "Use the same artwork in both themes");
    assert.match(darkArt, /checklist\.svg/);
    await page.evaluate(async (bgImage) => {
      const match = bgImage.match(/url\(["']?([^"')]+)["']?\)/);
      if (!match) throw Error("Missing checklist illustration URL: " + bgImage);
      const image = new Image();
      image.src = match[1];
      await image.decode();
    }, darkArt);
    await choose("深色");
    await page.emulateMedia({ colorScheme: "light" });
    assert.equal(await scheme(), "dark");
    await choose("跟随系统");
    assert.equal(await scheme(), "light");
    const navItem = await page.locator("#nav a").first().elementHandle();
    const expectedCtaColor = {
      dark: "rgb(230, 239, 250)", // #e6effa calm neutral-dark CTA text
      light: "rgb(255, 255, 255)", // #ffffff crisp clear-sky CTA text
    };
    for (const colorScheme of ["light", "dark"]) {
      await page.emulateMedia({ colorScheme });
      await page.waitForFunction(mode => document.documentElement.dataset.theme === mode, colorScheme);
      for (const [route, selector] of [
        ["practice", ".daily-drill .primary"], ["kana", 'a[href^="#quiz/kana/"]'],
        ...(mobile ? [["lessons", '.unit-review']] : []),
      ]) {
        await page.evaluate(route => location.hash = route, route);
        const control = page.locator(selector).first();
        await control.waitFor();
        const appearance = await control.evaluate(async el => {
          await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
          await Promise.allSettled(el.getAnimations().map(a => a.finished));
          const css = getComputedStyle(el);
          return [css.backgroundImage, css.boxShadow, css.backgroundColor, css.color];
        });
        if (route === "lessons") {
          assert.deepEqual(appearance.slice(0, 2), ["none", "none"], `${colorScheme} ${route}`);
          assert.equal(appearance[2], "rgba(0, 0, 0, 0)");
        } else {
          assert.match(appearance[0], /linear-gradient\(/, `${colorScheme} ${route} should use Expressive Airy CTA gradient`);
          assert.equal(appearance[3], expectedCtaColor[colorScheme], `${colorScheme} ${route} CTA ink`);
        }
      }
    }
    await page.evaluate(() => location.hash = "saved");
    const empty = page.locator(".saved-tools + .empty");
    await empty.waitFor();
    for (const mode of ["dark", "light"]) {
      await page.emulateMedia({colorScheme: mode});
      await page.waitForFunction(mode => document.documentElement.dataset.theme === mode, mode);
      const book = empty.locator("img");
      assert.ok(await book.isVisible(), mode + " empty favorites illustration");
      await book.evaluate(img => img.decode());
      assert.equal(await book.getAttribute("src"), "assets/saved-book.svg");
      if (mobile) assert.ok(await empty.locator('a[href="#lessons"]').isVisible());
    }
    if (mobile) {
      const nav = page.locator("#nav");
      for (const reducedMotion of ["no-preference", "reduce"]) {
        await page.emulateMedia({reducedMotion, colorScheme: reducedMotion === "reduce" ? "light" : "dark"});
        const result = await nav.evaluate(async el => {
          const next = el.querySelector('a[href="#home"]');
          const before = next.getBoundingClientRect().x;
          getComputedStyle(el, "::before").transform;
          await new Promise(resolve => {
            window.addEventListener("hashchange", resolve, {once:true});
            next.click();
          });
          const slides = el.getAnimations({subtree:true}).filter(a => a.transitionProperty === "transform");
          await Promise.all(slides.map(a => a.finished));
          return [slides.length, next.getBoundingClientRect().x - before];
        });
        assert.deepEqual(result, [reducedMotion === "reduce" ? 0 : 1, 0]);
        for (const target of ["practice", "lessons", "saved"])
          await nav.locator('a[href="#' + target + '"]').tap();
        await nav.locator('a.active[href="#saved"]').waitFor();
        const delta = await nav.evaluate(async el => {
          await Promise.allSettled(el.getAnimations({subtree:true}).map(a => a.finished));
          const pill = getComputedStyle(el, "::before");
          const x = parseFloat(pill.left) + new DOMMatrix(pill.transform).m41;
          const active = el.querySelector(".active").getBoundingClientRect();
          return Math.abs(x + el.getBoundingClientRect().left - active.left) +
            Math.abs(parseFloat(pill.width) - active.width);
        });
        assert.ok(delta < 1, "Pill lands under the last tapped item");
      }
    }
    await page.evaluate(() => location.hash = "train/recall");
    assert.ok(await navItem.evaluate(el => el.isConnected), "Keep the navigation mounted");
    const field = page.locator(".drill-input");
    await field.fill("あき");
    const original = await field.elementHandle();
    await page.emulateMedia({ colorScheme: "dark" });
    await page.waitForFunction(() => getComputedStyle(document.documentElement).colorScheme === "dark");
    assert.ok(await original.evaluate(el => el === document.activeElement));
    assert.equal(await field.inputValue(), "あき");
    assert.ok(await field.evaluate(el => parseInt(getComputedStyle(el).backgroundColor.match(/\d+/)[0]) < 80));
    assert.deepEqual(errors, []);
    console.log("System theme, manual overrides and live input OK");
  } finally {
    await browser.close();
  }
})();
