#!/usr/bin/env node
"use strict";

/**
 * Hiyori Apple UI 自动化 DOM 体检与双端实拍脚本
 *
 * 用法：
 *   node .agents/skills/hiyori-apple-ui/scripts/capture-ui-audit.cjs [--out /tmp/hiyori-ui-audit] [--desktop http://127.0.0.1:5286/] [--mobile http://127.0.0.1:5299/]
 */

const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

function parseArgs(argv) {
  const args = {
    out: "/tmp/hiyori-ui-audit",
    desktop: process.env.HIYORI_DESKTOP_URL || "http://127.0.0.1:5286/",
    mobile: process.env.HIYORI_MOBILE_URL || "http://127.0.0.1:5299/",
  };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--out") args.out = argv[++i];
    else if (argv[i] === "--desktop") args.desktop = argv[++i];
    else if (argv[i] === "--mobile") args.mobile = argv[++i];
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  fs.mkdirSync(args.out, { recursive: true });
  const browser = await chromium.launch({ channel: "chrome" });
  const issues = [];

  try {
    const capture = async (page, base, hash, file, opts = {}) => {
      await page.goto(base + "#" + hash);
      await page.waitForTimeout(350);
      if (opts.dark) {
        await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
        await page.waitForTimeout(100);
      }
      if (opts.after) {
        await opts.after(page);
        await page.waitForTimeout(250);
      }
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      if (overflow) issues.push(`[OVERFLOW] ${file} (#${hash}) 存在横向溢出`);
      if (opts.check) {
        const res = await opts.check(page);
        if (res) issues.push(`[CHECK] ${file}: ${res}`);
      }
      await page.screenshot({ path: path.join(args.out, file) });
      console.log("Captured", file);
    };

    // 1. Desktop 1440x900
    const dp = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await dp.route("**/*.mp3*", (r) => r.fulfill({ status: 204 }));
    await capture(dp, args.desktop, "lessons", "d-lessons.png");
    await capture(dp, args.desktop, "topic/1", "d-topic02-p3.png", {
      after: async (p) => {
        await p.locator('[data-do="topic-page:2"]').click();
      },
      check: async (p) => {
        const box = await p.locator(".topic-page-body").boundingBox();
        return !box || box.width < 700 ? `桌面无听读专题主栏过窄 (${box?.width}px)` : null;
      },
    });
    await capture(dp, args.desktop, "lesson/23/4", "d-reading24.png");
    await capture(dp, args.desktop, "lesson/22/5", "d-speak23-intro.png", {
      check: async (p) => {
        const gaps = await p.locator(".turn-gap").count();
        return gaps > 0 ? "接话首步不应残留 .turn-gap 重复提示框" : null;
      },
    });
    await capture(dp, args.desktop, "point/26/0/0", "d-grammar-n5.png");

    // 2. Mobile 390x844 Light
    const mp = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await mp.route("**/*.mp3*", (r) => r.fulfill({ status: 204 }));
    await capture(mp, args.mobile, "home", "m-home.png");
    await capture(mp, args.mobile, "lessons", "m-lessons.png");
    await capture(mp, args.mobile, "topic/1", "m-topic02-p3.png", {
      after: async (p) => {
        await p.locator('[data-do="topic-page:2"]').click();
      },
    });
    await capture(mp, args.mobile, "topic/2", "m-topic03-p1.png", {
      check: async (p) => {
        const legend = await p.locator(".topic-table-legend").count();
        return legend < 1 ? "专题 03 称谓表缺少顶部说明" : null;
      },
    });
    await capture(mp, args.mobile, "topic/4", "m-topic05-p1.png");
    await capture(mp, args.mobile, "lesson/23/2", "m-lesson24-3.png");
    await capture(mp, args.mobile, "lesson/23/4", "m-reading24.png");
    await capture(mp, args.mobile, "lesson/22/5", "m-speak23-answered.png", {
      after: async (p) => {
        await p.locator('[data-do="sheet-next"]').click();
        await p.waitForTimeout(150);
        await p.locator('[data-do="sheet-speak:1"]').click();
      },
      check: async (p) => {
        const fb = await p.locator(".speak-feedback").boundingBox();
        return !fb || fb.y > 760 ? `接话答后精讲未出现在首屏 (y=${fb?.y})` : null;
      },
    });
    await capture(mp, args.mobile, "listen/0/0", "m-listen01.png");
    await capture(mp, args.mobile, "point/26/0/0", "m-grammar-n5.png");

    // 3. Mobile 390x844 Dark
    await mp.emulateMedia({ colorScheme: "dark" });
    await capture(mp, args.mobile, "lesson/23/2", "m-dark-lesson24.png", {
      dark: true,
      check: async (p) => {
        const bg = await p.evaluate(() => getComputedStyle(document.querySelector(".story-foot")).backgroundColor);
        return bg === "rgb(11, 11, 13)" ? "深色课文底栏仍为纯黑 --canvas，应为 --surface" : null;
      },
    });
    await capture(mp, args.mobile, "topic/2", "m-dark-topic03.png", { dark: true });

    console.log(`\nScreenshots saved to ${args.out}`);
    if (issues.length) {
      console.error("\n❌ Apple UI Audit Issues:");
      for (const i of issues) console.error("  " + i);
      process.exitCode = 1;
    } else {
      console.log("✅ Apple UI DOM audit passed (0 issues). 请继续用 read_file 目视复查截图！");
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
