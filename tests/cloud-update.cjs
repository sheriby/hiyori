const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");

const {
  DEFAULT_MODELSCOPE_DATASET,
  DEFAULT_UPDATE_MANIFEST_URL,
  buildApkFilename,
  formatUpdateSize,
  isPrereleaseVersion,
  isUpdateAvailable,
  parseUpdateManifest,
} = require("../src/domain/appUpdate.ts");

const {
  DEFAULT_AUDIO_CATALOG_URL,
  DEFAULT_CLOUD_AUDIO_PACKS,
  formatPackBytes,
  isValidClipPath,
  mergeAudioCatalog,
  parseAudioCatalog,
  summarizeCloudPack,
} = require("../src/domain/cloudAudio.ts");

const {
  buildLevelAudioMap,
  hashClipKey,
  resolveLevelSpeakerVoice,
} = require("../src/domain/levels/shared/levelAudioMap.ts");

const {
  CourseAudioValidRe,
  buildJobsForLevel,
  loadLegacyTables,
} = require("../scripts/export-colab-jobs.cjs");

// 1. appUpdate.ts pure domain tests
assert.equal(DEFAULT_MODELSCOPE_DATASET, "sheriby/Hiyori_Voice_DataSet");
assert.ok(DEFAULT_UPDATE_MANIFEST_URL.startsWith("https://modelscope.cn/datasets/sheriby/Hiyori_Voice_DataSet/"));
assert.equal(isPrereleaseVersion("0.7.0-beta.1"), true);
assert.equal(isPrereleaseVersion("0.7.0", true), true);
assert.equal(isPrereleaseVersion("0.7.0", false, "beta"), true);
assert.equal(isPrereleaseVersion("0.7.0", false, "stable"), false);

const validSha = "a".repeat(64);
const parsedManifest = parseUpdateManifest({
  schemaVersion: 1,
  versionCode: 16,
  versionName: "0.7.0",
  apkUrl: "https://modelscope.cn/datasets/sheriby/Hiyori_Voice_DataSet/resolve/master/app/hiyori-v0.7.0.apk",
  sha256: validSha.toUpperCase(),
  sizeBytes: 42 * 1024 * 1024,
  notes: ["  新增云端语音包  ", "", "支持自动更新"],
});
assert.ok(parsedManifest);
assert.equal(parsedManifest.sha256, validSha);
assert.deepEqual(parsedManifest.notes, ["新增云端语音包", "支持自动更新"]);
assert.equal(isUpdateAvailable(15, parsedManifest), true);
assert.equal(isUpdateAvailable(16, parsedManifest), false);
assert.equal(
  isUpdateAvailable(15, { ...parsedManifest, versionName: "0.7.0-rc.1" }),
  false,
);
assert.equal(
  parseUpdateManifest({ ...parsedManifest, apkUrl: "http://insecure.example/a.apk" }),
  null,
);
assert.equal(parseUpdateManifest({ ...parsedManifest, sha256: "bad" }), null);
assert.equal(formatUpdateSize(1536), "2 KB");
assert.equal(formatUpdateSize(5 * 1024 * 1024), "5.0 MB");
assert.equal(buildApkFilename("0.7.0"), "hiyori-v0.7.0.apk");
assert.equal(buildApkFilename("../evil"), "hiyori-v.._evil.apk");

// 2. cloudAudio.ts pure domain tests
assert.ok(DEFAULT_AUDIO_CATALOG_URL.startsWith("https://modelscope.cn/datasets/sheriby/Hiyori_Voice_DataSet/"));
assert.deepEqual(
  DEFAULT_CLOUD_AUDIO_PACKS.map((p) => p.id),
  ["n4", "n3", "n2"],
);
assert.equal(isValidClipPath("assets/voices/8/s12345-67890.mp3"), true);
assert.equal(isValidClipPath("assets/voices/2/w1000.mp3"), true);
assert.equal(isValidClipPath("assets/voices/2/g1005-2.mp3"), true);
assert.equal(isValidClipPath("assets/voices/../evil.mp3"), false);
assert.equal(formatPackBytes(2048), "2 KB");
assert.equal(formatPackBytes(12.5 * 1024 * 1024), "12.5 MB");

const catalog = parseAudioCatalog({
  schemaVersion: 2,
  packs: [
    {
      id: "n4",
      stage: 1,
      indexUrl: "https://modelscope.cn/datasets/sheriby/Hiyori_Voice_DataSet/resolve/master/audio/packs2/n4/index.json",
      indexVersion: 2,
      clipCount: 1200,
      totalBytes: 24_000_000,
    },
    {
      id: "n3",
      stage: 2,
      indexUrl: "http://insecure.example/index.json", // rejected
      indexVersion: 1,
      clipCount: 800,
    },
  ],
});
assert.equal(catalog.length, 3);
assert.ok(catalog[0].indexUrl?.startsWith("https://"));
assert.equal(catalog[1].indexUrl, undefined);

const merged = mergeAudioCatalog(DEFAULT_CLOUD_AUDIO_PACKS, catalog);
const n4Pack = merged.find((p) => p.id === "n4");
const n4Empty = summarizeCloudPack(n4Pack, {}, undefined);
assert.equal(n4Empty.isInstalled, false);
assert.equal(n4Empty.hasRemoteIndex, true);
assert.equal(n4Empty.pendingBytes, 24_000_000);

const n4Partial = summarizeCloudPack(
  n4Pack,
  { n4: { packId: "n4", receivedBytes: 6_000_000, totalBytes: 24_000_000, percent: 25 } },
  { packId: "n4", cachedClips: 300, cachedBytes: 6_000_000, indexVersion: 1 },
);
assert.equal(n4Partial.isPartial, true);
assert.equal(n4Partial.isDownloading, true);
assert.equal(n4Partial.downloadPercent, 25);
assert.equal(n4Partial.hasUpdate, true);

const n4Done = summarizeCloudPack(
  n4Pack,
  {},
  { packId: "n4", cachedClips: 1200, cachedBytes: 24_000_000, indexVersion: 2 },
);
assert.equal(n4Done.isInstalled, true);
assert.equal(n4Done.hasUpdate, false);

// 3. levelAudioMap.ts pure tests
const h1 = hashClipKey("8|dialogue|おはよう！");
const h2 = hashClipKey("8|dialogue|おはよう！");
assert.equal(h1, h2);
assert.match(h1, /^s[0-9]+-[0-9]+$/);
assert.equal(resolveLevelSpeakerVoice("心羽"), "a");
assert.equal(resolveLevelSpeakerVoice("柚葉"), "b");
assert.equal(resolveLevelSpeakerVoice("七瀬学姐"), 2);
assert.equal(resolveLevelSpeakerVoice("木下さん"), 13);
assert.equal(resolveLevelSpeakerVoice("星野老师"), 20);
assert.equal(resolveLevelSpeakerVoice("美織"), 46);
assert.equal(resolveLevelSpeakerVoice("駅員"), 11);
assert.equal(resolveLevelSpeakerVoice("女店员"), 14);

const miniMap = buildLevelAudioMap({
  prefix: "n4-",
  stories: [
    {
      lines: [["おはよう！", "早！"]],
      roles: ["心羽"],
      rules: [{ examples: [["{今日|きょう}はいい{天気|てんき}。"]] }],
    },
  ],
  papers: [{ questions: [{ turns: [{ speaker: "柚葉", jp: "はい！" }] }] }],
  reviews: [{ questions: [{ turns: [{ speaker: "七瀬", jp: "よし。" }] }] }],
});
assert.ok(miniMap.audio["n4-s0-0"]);
assert.ok(miniMap.audio["n4-e0-0-0"]);
assert.ok(miniMap.audio["n4-t80-0"]);
assert.ok(miniMap.audio["n4-t100-0"]);
assert.equal(miniMap.clips.length, 4);
for (const c of miniMap.clips) {
  assert.ok(CourseAudioValidRe.test(`assets/voices/${c.actor}/${c.key}.mp3`));
}

// 4. export-colab-jobs.cjs determinism & CourseAudio allowlist across N4/N3/N2
const legacy = loadLegacyTables();
const counts = {};
for (const lv of ["n4", "n3", "n2"]) {
  const run1 = buildJobsForLevel(lv, legacy);
  const run2 = buildJobsForLevel(lv, legacy);
  assert.ok(run1.clipCount > 500, `Expected >500 clips for ${lv}, got ${run1.clipCount}`);
  assert.equal(run1.clipCount, run2.clipCount);
  assert.deepEqual(
    run1.jobs.map((j) => j.clipKey),
    run2.jobs.map((j) => j.clipKey),
    `Jobs for ${lv} must be deterministic`,
  );
  const seen = new Set();
  for (const job of run1.jobs) {
    assert.ok(CourseAudioValidRe.test(job.clipKey), `Invalid clipKey: ${job.clipKey}`);
    assert.equal(seen.has(job.clipKey), false, `Duplicate clipKey: ${job.clipKey}`);
    seen.add(job.clipKey);
  }
  counts[lv] = run1.clipCount;
}

// 5. Android native config & security contract guards
const signSh = fs.readFileSync(path.join(root, "scripts/sign-apk.sh"), "utf8");
const expectedCertMatch = signSh.match(/expected=([a-f0-9]{64})/i);
assert.ok(expectedCertMatch, "scripts/sign-apk.sh must define expected SHA-256 cert");
const updaterJava = fs.readFileSync(
  path.join(root, "android/app/src/main/java/app/hiyori/study/AppUpdater.java"),
  "utf8",
);
assert.ok(
  updaterJava.includes(expectedCertMatch[1]),
  "AppUpdater.java PINNED_RELEASE_CERT_SHA256 must match scripts/sign-apk.sh",
);
const cloudJava = fs.readFileSync(
  path.join(root, "android/app/src/main/java/app/hiyori/study/CloudAudioPack.java"),
  "utf8",
);
assert.ok(cloudJava.includes('name = "CloudAudioPack"'));
assert.ok(cloudJava.includes("CourseAudio.valid("));
assert.ok(cloudJava.includes("hasMp3Magic("));

const mainActivity = fs.readFileSync(
  path.join(root, "android/app/src/main/java/app/hiyori/study/MainActivity.java"),
  "utf8",
);
assert.ok(mainActivity.includes("registerPlugin(CloudAudioPack.class);"));
assert.ok(mainActivity.includes("registerPlugin(AppUpdater.class);"));

const manifest = fs.readFileSync(
  path.join(root, "android/app/src/main/AndroidManifest.xml"),
  "utf8",
);
assert.ok(manifest.includes("android.permission.REQUEST_INSTALL_PACKAGES"));

const filePaths = fs.readFileSync(
  path.join(root, "android/app/src/main/res/xml/file_paths.xml"),
  "utf8",
);
assert.ok(filePaths.includes('name="updates"') && filePaths.includes('path="updates/"'));

const netCfg = fs.readFileSync(
  path.join(root, "android/app/src/main/res/xml/network_security_config.xml"),
  "utf8",
);
assert.ok(netCfg.includes("modelscope.cn") && netCfg.includes('cleartextTrafficPermitted="false"'));

// 6. Colab notebook JSON validity & zero leaked tokens in tracked files
const notebookRaw = fs.readFileSync(
  path.join(root, "scripts/colab-synth-hiyori.ipynb"),
  "utf8",
);
const notebook = JSON.parse(notebookRaw);
assert.equal(notebook.nbformat, 4);
assert.ok(Array.isArray(notebook.cells) && notebook.cells.length >= 5);
assert.ok(!/ms-[a-f0-9-]{20,}/i.test(notebookRaw), "colab-synth-hiyori.ipynb must not hardcode tokens");

const pubPy = fs.readFileSync(path.join(root, "scripts/publish-modelscope.py"), "utf8");
assert.ok(!/ms-[a-f0-9-]{20,}/i.test(pubPy), "publish-modelscope.py must not hardcode tokens");

const envExample = fs.readFileSync(path.join(root, ".env.example"), "utf8");
assert.ok(!/ms-[a-f0-9-]{20,}/i.test(envExample), ".env.example must not hardcode tokens");

console.log(
  `Cloud update, Packfile v2 & Colab A100 pipeline OK (N4=${counts.n4}, N3=${counts.n3}, N2=${counts.n2} clips)`,
);
