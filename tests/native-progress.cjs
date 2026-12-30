const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { nativeProgress } = require("../mobile/progress.ts");
const { openProgress, migrateV2ToV3 } = require("../core/progress.ts");

function parseJavaKeys() {
  const src = fs.readFileSync(
    path.join(__dirname, "../android/app/src/main/java/app/hiyori/study/StudyProgress.java"),
    "utf8",
  );
  const block = src.match(/KEYS\s*=\s*\{([\s\S]*?)\};/);
  assert.ok(block, "StudyProgress.java must define KEYS");
  return [...block[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
}

function parseMobileAuxKeys() {
  const src = fs.readFileSync(path.join(__dirname, "../mobile/main.js"), "utf8");
  const block = src.match(/AUX_KNOWN_KEYS\s*=\s*\[([\s\S]*?)\];/);
  assert.ok(block, "mobile/main.js must define AUX_KNOWN_KEYS");
  return [...block[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
}

function parseAppProgressKey() {
  const src = fs.readFileSync(
    path.join(__dirname, "../src/stores/useAppStore.ts"),
    "utf8",
  );
  const match = src.match(/export const progressKey\s*=\s*"([^"]+)"/);
  assert.ok(match, "useAppStore.ts must export progressKey");
  return match[1];
}

function createJavaSharedPrefsBridge(prefs, keys) {
  return {
    async load() {
      const result = {};
      for (const key of keys) {
        if (prefs[key] != null) result[key] = prefs[key];
      }
      return result;
    },
    async write(call) {
      for (const key of keys) {
        if (call[key] != null) prefs[key] = String(call[key]);
      }
    },
  };
}

(async () => {
  const writes = [];
  const key = parseAppProgressKey();
  const legacy = { getItem: () => "old" };
  const store = await nativeProgress({
    load: async () => ({ [key]: "new" }),
    write: async (patch) => { writes.push(patch); },
  }, legacy);
  assert.equal(store.getItem(key), "new");
  assert.equal(store.getItem(key + "-manual"), "old");
  store.setItem(key + "-previous", "new");
  store.setItem(key, "updated");
  await store.flush();
  assert.deepEqual(writes, [{ [key + "-previous"]: "new", [key]: "updated" }]);

  const failed = await nativeProgress({
    load: async () => ({}),
    write: async () => { throw Error("disk full"); },
  }, legacy);
  failed.setItem(key, "unwritten");
  await assert.rejects(failed.flush(), /disk full/);
  assert.throws(() => failed.setItem(key, "another"), /disk full/);

  // Regression: consecutive write failures on the same key must keep the latest value on recovery (never roll back to stale v1).
  let transientFails = 2;
  const recoveredPatches = [];
  const flaky = await nativeProgress(
    {
      load: async () => ({}),
      write: async (patch) => {
        if (transientFails > 0) {
          transientFails--;
          throw Error("transient disk error");
        }
        recoveredPatches.push(patch);
      },
    },
    legacy,
  );
  flaky.setItem(key, "v1");
  await assert.rejects(flaky.flush(), /transient disk error/);
  assert.throws(() => flaky.setItem(key, "v2"), /transient disk error/);
  flaky.setItem(key, "v2");
  await assert.rejects(flaky.flush(), /transient disk error/);
  assert.throws(() => flaky.setItem(key + "-previous", "v1"), /transient disk error/);
  flaky.setItem(key + "-previous", "v1");
  await flaky.flush();
  assert.equal(recoveredPatches.length, 1);
  assert.equal(
    recoveredPatches[0][key],
    "v2",
    "recovery write must flush latest value (v2), not roll back to older failed value (v1)",
  );
  assert.equal(recoveredPatches[0][key + "-previous"], "v1");
  assert.equal(flaky.getItem(key), "v2");

  // Guard: Android StudyProgress.java must cover all 4 slots of active progressKey
  // and retain v2 keys so v0.2.0 users migrate cleanly on upgrade.
  const javaKeys = parseJavaKeys();
  const mobileAuxKeys = parseMobileAuxKeys();
  for (const suffix of ["", "-previous", "-manual", "-damaged"]) {
    assert.ok(
      javaKeys.includes(key + suffix),
      `StudyProgress.java KEYS missing ${key + suffix}`,
    );
    assert.ok(
      javaKeys.includes("hiyori-progress-2" + suffix),
      `StudyProgress.java KEYS must retain hiyori-progress-2${suffix} for migration`,
    );
  }
  // Wave 8A + 11B: Both StudyProgress.java KEYS and mobile/main.js AUX_KNOWN_KEYS must whitelist
  // all auxiliary persistence keys and stay strictly in sync.
  for (const requiredAux of ["hiyori-shadow-gap", "hiyori-dojo-stats", "hiyori-kana-lab-stats"]) {
    assert.ok(
      javaKeys.includes(requiredAux),
      `StudyProgress.java KEYS missing "${requiredAux}"`,
    );
    assert.ok(
      mobileAuxKeys.includes(requiredAux),
      `mobile/main.js AUX_KNOWN_KEYS missing "${requiredAux}"`,
    );
  }
  for (const auxKey of mobileAuxKeys) {
    assert.ok(
      javaKeys.includes(auxKey),
      `StudyProgress.java KEYS missing mobile/main.js AUX_KNOWN_KEYS entry "${auxKey}"`,
    );
  }

  // Wave 11B: StudyProgress.java EXPORT_NAME must allow .json/.tsv/.md and reject "..", leading "." & dangerous extensions.
  const javaSrc = fs.readFileSync(
    path.join(__dirname, "../android/app/src/main/java/app/hiyori/study/StudyProgress.java"),
    "utf8",
  );
  const exportReMatch = javaSrc.match(/EXPORT_NAME\s*=\s*Pattern\.compile\(\s*"([^"]+)"\s*\)/);
  assert.ok(exportReMatch, "StudyProgress.java must define EXPORT_NAME Pattern");
  assert.ok(
    javaSrc.includes('!rawName.contains("..")') && javaSrc.includes('!rawName.startsWith(".")'),
    "StudyProgress.java must reject '..' and leading '.' before matching EXPORT_NAME",
  );
  const exportRe = new RegExp(exportReMatch[1].replaceAll("\\\\", "\\"));
  const isAllowedExport = (name) =>
    typeof name === "string" &&
    !name.includes("..") &&
    !name.startsWith(".") &&
    exportRe.test(name);
  for (const okName of [
    "hiyori-progress.json",
    "hiyori-saved-2026-12-30.tsv",
    "hiyori-saved-2026-12-30.md",
    "backup_v1.2.json",
  ]) {
    assert.equal(isAllowedExport(okName), true, `EXPORT_NAME must accept "${okName}"`);
  }
  for (const badName of [
    "../evil.json",
    "a..b.tsv",
    ".hidden.md",
    ".env.json",
    "payload.html",
    "script.sh",
    "evil.apk",
    "dir/file.json",
    "dir\\file.tsv",
    "has space.md",
    "",
    "a".repeat(81) + ".json",
  ]) {
    assert.equal(isAllowedExport(badName), false, `EXPORT_NAME must reject "${badName}"`);
  }

  // End-to-end offline force-close & restart simulation through StudyProgress.java KEYS
  const emptyWebView = { getItem: () => null };
  const prefs = {};
  const bridge = createJavaSharedPrefsBridge(prefs, javaKeys);

  // Session 0 (v0.2.0): write genuine encoded v2 progress & manual backup into native storage
  const s0 = await nativeProgress(bridge, emptyWebView);
  const p0 = openProgress(() => s0, "hiyori-progress-2");
  p0.state.stars.push("w0", "l0-0");
  p0.state.done.push(0, 24);
  p0.state.groups[0] = { passed: [0], sessions: {} };
  p0.state.groups[24] = { passed: [0], sessions: {} };
  p0.state.history[0] = { i: 0, step: 0 };
  p0.state.history[1] = { i: 24, step: 0 };
  assert.equal(p0.save(), true);
  assert.equal(p0.backup(), true);
  await p0.flush();
  assert.ok(prefs["hiyori-progress-2"], "v2 progress written to native SharedPreferences");

  // Session 1 (v0.3.0 upgrade): migrate v2 -> v3, save progress, create manual backup, flush
  const s1 = await nativeProgress(bridge, emptyWebView);
  assert.equal(migrateV2ToV3(() => s1, "hiyori-progress-2", key), true);
  const p1 = openProgress(() => s1, key);
  assert.deepEqual(p1.state.stars, ["w0"]);
  assert.deepEqual(p1.state.done, [24]);
  p1.state.stars.push("w1");
  p1.state.done.push(0);
  assert.equal(p1.save(), true);
  assert.equal(p1.backup(), true);
  await p1.flush();

  // Force-close & restart -> Session 2: read strictly from persisted SharedPreferences
  const s2 = await nativeProgress(bridge, emptyWebView);
  assert.equal(migrateV2ToV3(() => s2, "hiyori-progress-2", key), false);
  const p2 = openProgress(() => s2, key);
  assert.equal(p2.readOnly, false);
  assert.deepEqual(p2.state.stars, ["w0", "w1"]);
  assert.deepEqual(p2.state.done, [24, 0]);
  assert.ok(Number.isFinite(p2.backupTime("manual")), "manual backup must survive restart");
  assert.ok(Number.isFinite(p2.backupTime("previous")), "previous snapshot must survive restart");
  assert.ok(prefs["hiyori-progress-2"], "v2 progress must remain preserved in native storage");

  // Corrupt primary v3 slot -> force-close & restart -> Session 3: restore manual backup
  prefs[key] = "{";
  const s3 = await nativeProgress(bridge, emptyWebView);
  const p3 = openProgress(() => s3, key);
  assert.equal(p3.readOnly, true);
  assert.equal(p3.restore("manual"), true);
  await p3.flush();

  // Force-close & restart -> Session 4: restored data & damaged snapshot both persisted
  const s4 = await nativeProgress(bridge, emptyWebView);
  const p4 = openProgress(() => s4, key);
  assert.equal(p4.readOnly, false);
  assert.deepEqual(p4.state.stars, ["w0", "w1"]);
  assert.equal(prefs[key + "-damaged"], "{");
})();
