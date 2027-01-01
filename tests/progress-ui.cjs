const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

function parseStudyProgressKeys() {
  const src = fs.readFileSync(
    path.join(__dirname, "../android/app/src/main/java/app/hiyori/study/StudyProgress.java"),
    "utf8",
  );
  const block = src.match(/KEYS\s*=\s*\{([\s\S]*?)\};/);
  assert.ok(block, "StudyProgress.java must define KEYS");
  return [...block[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
}

async function testNativeAndroidRestart(browser, url) {
  const keys = parseStudyProgressKeys();
  const prefs = {
    "hiyori-progress-2": JSON.stringify({
      stars: ["w0", "l0-0"],
      done: [0, 24],
      groups: { 0: { passed: [0], sessions: {} }, 24: { passed: [0], sessions: {} } },
      history: { 0: { i: 0, step: 0 }, 1: { i: 24, step: 0 } },
    }),
  };

  async function openNativeSession() {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.exposeFunction("__nativeStudyBridge", (plugin, method, options) => {
      if (plugin === "StudyProgress" && method === "load") {
        const result = {};
        for (const k of keys) if (prefs[k] != null) result[k] = prefs[k];
        return result;
      }
      if (plugin === "StudyProgress" && method === "write") {
        for (const k of keys) if (options && options[k] != null) prefs[k] = String(options[k]);
        return {};
      }
      if (plugin === "CourseAudio" && method === "installed") return { files: [] };
      if (plugin === "CourseAudio" && method === "list") return {};
      if (plugin === "CloudAudioPack" && method === "listInstalled") return { basePath: "", packs: [] };
      if (plugin === "CloudAudioPack" && method === "fetchCatalog") return { body: '{"schemaVersion":2,"packs":[]}' };
      if (plugin === "AppUpdater" && method === "getAppVersion") return { versionCode: 15, versionName: "0.6.2" };
      if (plugin === "AppUpdater" && method === "fetchManifest") return { body: "{}" };
      if (plugin === "LocalNotifications" && method === "checkPermissions") return { display: "denied" };
      if (plugin === "LocalNotifications" && method === "getPending") return { notifications: [] };
      return {};
    });
    await page.addInitScript(() => {
      window.androidBridge = {};
      window.Capacitor = {
        PluginHeaders: [
          { name: "StudyProgress", methods: [{ name: "load", rtype: "promise" }, { name: "write", rtype: "promise" }] },
          { name: "App", methods: [{ name: "addListener", rtype: "callback" }, { name: "minimizeApp", rtype: "promise" }] },
          { name: "StudyFeedback", methods: [{ name: "theme", rtype: "promise" }, { name: "play", rtype: "promise" }, { name: "setStatusBarBackground", rtype: "promise" }] },
          { name: "CourseAudio", methods: [{ name: "installed", rtype: "promise" }, { name: "list", rtype: "promise" }, { name: "addListener", rtype: "callback" }] },
          { name: "CloudAudioPack", methods: [{ name: "listInstalled", rtype: "promise" }, { name: "fetchCatalog", rtype: "promise" }, { name: "addListener", rtype: "callback" }] },
          { name: "AppUpdater", methods: [{ name: "getAppVersion", rtype: "promise" }, { name: "fetchManifest", rtype: "promise" }, { name: "addListener", rtype: "callback" }] },
          { name: "LocalNotifications", methods: [{ name: "checkPermissions", rtype: "promise" }, { name: "getPending", rtype: "promise" }, { name: "cancel", rtype: "promise" }] },
        ],
        nativePromise: (plugin, method, options) => window.__nativeStudyBridge(plugin, method, options || {}),
        nativeCallback: () => "0",
      };
    });
    await page.goto(url);
    await page.waitForFunction(() => typeof db !== "undefined" && Boolean(window.studyStorage));
    return { context, page, errors };
  }

  // Session 1: upgrade from v2 -> v3, save progress, take manual backup, flush, then force-close
  const s1 = await openNativeSession();
  try {
    assert.deepEqual(await s1.page.evaluate(() => db.stars), ["w0"]);
    assert.deepEqual(await s1.page.evaluate(() => db.done), [24]);
    await s1.page.evaluate(async () => {
      db.stars.push("w1");
      db.done.push(0);
      save();
      await progress.flush();
    });
    await s1.page.click(".profile-menu");
    await s1.page.getByRole("button", { name: "进度备份", exact: true }).click();
    await s1.page.getByRole("button", { name: "备份到本机" }).click();
    await s1.page.evaluate(() => progress.flush());
    assert.deepEqual(s1.errors, []);
  } finally {
    await s1.context.close();
  }

  // Session 2 (cold restart, fresh empty WebView localStorage): progress & backups must survive
  const s2 = await openNativeSession();
  try {
    assert.deepEqual(await s2.page.evaluate(() => db.stars), ["w0", "w1"]);
    assert.deepEqual(await s2.page.evaluate(() => db.done), [24, 0]);
    assert.ok(prefs["hiyori-progress-2"], "v2 progress must remain preserved");
    assert.ok(prefs["hiyori-progress-3"], "v3 primary progress must persist natively");
    assert.ok(prefs["hiyori-progress-3-manual"], "v3 manual backup must persist natively");
    assert.ok(prefs["hiyori-progress-3-previous"], "v3 previous snapshot must persist natively");
    await s2.page.click(".profile-menu");
    await s2.page.getByRole("button", { name: "进度备份", exact: true }).click();
    await s2.page.getByRole("button", { name: /恢复手动备份/ }).waitFor();
    await s2.page.getByRole("button", { name: /恢复上次保存/ }).waitFor();
    assert.deepEqual(s2.errors, []);
  } finally {
    await s2.context.close();
  }

  // Session 3 (damaged v3 slot -> restore manual backup -> cold restart -> verify damaged slot)
  prefs["hiyori-progress-3"] = "{";
  const s3 = await openNativeSession();
  try {
    assert.equal(await s3.page.evaluate(() => progress.readOnly), true);
    await s3.page.click(".profile-menu");
    await s3.page.getByRole("button", { name: "进度备份", exact: true }).click();
    await s3.page.getByRole("button", { name: /恢复手动备份/ }).click();
    await s3.page.locator("#confirm-dialog[open]").waitFor();
    await Promise.all([
      s3.page.waitForEvent("load"),
      s3.page.locator("#confirm-dialog .confirm-ok").click(),
    ]);
    await s3.page.waitForFunction(() => typeof db !== "undefined" && Boolean(window.studyStorage));
    assert.deepEqual(await s3.page.evaluate(() => db.stars), ["w0", "w1"]);
    assert.equal(prefs["hiyori-progress-3-damaged"], "{");
    assert.deepEqual(s3.errors, []);
  } finally {
    await s3.context.close();
  }
}

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const mobile = process.argv.includes("--mobile");
    const url = process.env.HIYORI_URL || (mobile ? "http://127.0.0.1:5299/" : "http://127.0.0.1:5286/");
    const page = await browser.newPage(mobile ? {viewport:{width:390,height:844},isMobile:true,hasTouch:true} : {});
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(url);
    for (const raw of ["{", '{"groups":{"0":{"passed":"bad"}}}', '{"version":99}']) {
      await page.evaluate(text => localStorage.setItem("hiyori-progress-3", text), raw);
      await page.reload();
      const after = await page.evaluate(() => {
        save();
        return localStorage.getItem("hiyori-progress-3");
      });
      assert.equal(after, raw, "Never overwrite unreadable or newer progress");
    }
    await page.evaluate(() => localStorage.setItem("hiyori-progress-3", JSON.stringify({
      stars: ["w0"], done: [0], groups: { 0: { passed: [0], sessions: {} } },
    })));
    await page.reload();
    await page.evaluate(() => save());
    await page.reload();
    const snapshot = await page.evaluate(() => db);
    assert.deepEqual(snapshot.groups[0].passed, [0]);
    assert.deepEqual(snapshot.stars, ["w0"]);
    assert.equal(snapshot.version, 2);
    assert.deepEqual(snapshot.skills.hear, {});
    async function manage() {
      if (mobile) await page.click(".profile-menu");
      await page.getByRole("button", {name:"进度备份", exact:true}).click();
    }
    await manage();
    await page.getByRole("button", {name:"备份到本机"}).click();
    await page.evaluate(() => localStorage.setItem("hiyori-progress-3", "{"));
    await page.reload();
    await manage();
    await page.getByRole("button", {name:/恢复手动备份/}).click();
    await page.locator("#confirm-dialog[open]").waitFor();
    await Promise.all([page.waitForEvent("load"), page.locator("#confirm-dialog .confirm-ok").click()]);
    assert.deepEqual(await page.evaluate(() => db.stars), ["w0"]);
    assert.equal(await page.evaluate(() => localStorage.getItem("hiyori-progress-3-damaged")), "{");
    // Populate all three review tracks. Keep room for both snapshot slots.
    const result = await page.evaluate(() => {
      const entry = Review.grade(null, true);
      for (const table of [db.review, db.skills.recall, db.skills.hear])
        for (let i = 0; i < WORDS.length; i++) table[i] = entry;
      const first = progress.save();
      db.review[1] = Review.grade(entry, false);
      return { saved: [first, progress.save(), progress.backup()], row: JSON.stringify(db.review[1]) };
    });
    assert.deepEqual(result.saved, [true, true, true]);
    await page.reload();
    assert.deepEqual(await page.evaluate(() => JSON.parse(JSON.stringify(db.review[1]))), JSON.parse(result.row));
    const wordTotal = await page.evaluate(() => WORDS.length);
    assert.ok(wordTotal >= 4970, "Expected >= 4970 words across N5-N2, got " + wordTotal);
    assert.equal(await page.evaluate(() => Object.keys(db.skills.hear).length), wordTotal);
    assert.deepEqual(errors, []);
    if (mobile) await testNativeAndroidRestart(browser, url);
  } finally {
    await browser.close();
  }
})();
