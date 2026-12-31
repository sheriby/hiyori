// Assemble compact Tauri v2 desktop bundle (dist-desktop/) and external
// runtime resources (src-tauri/resources/). Uses the core JLPT+ranked SQLite
// dictionary and 32 kbps transcoded speech clips. Never bundles .sbv2/ caches.
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const esbuild = require("esbuild");
const meta = require("../data/course-meta.js");
const { statements } = require("./lookup.cjs");
const { buildAndroidLexicon } = require("./android-lexicon.cjs");
const { copyAndroidAudio } = require("./android-audio.cjs");

const root = path.resolve(__dirname, "..");
const webOut = path.join(root, "dist-web");
const desktopOut = path.join(root, "dist-desktop");
const resourcesOut = path.join(root, "src-tauri", "resources");

function listFilesRecursive(dir, base = dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listFilesRecursive(full, base));
    } else if (entry.isFile()) {
      out.push(path.relative(base, full).split(path.sep).join("/"));
    }
  }
  return out;
}

function verifyDesktopAppChunks(targetDesktopOut, sourceWebOut = null) {
  const indexPath = path.join(targetDesktopOut, "index.html");
  const appDir = path.join(targetDesktopOut, "app");
  if (!fs.existsSync(indexPath)) {
    throw new Error("缺少桌面入口文件: " + indexPath);
  }
  if (!fs.existsSync(appDir)) {
    throw new Error("缺少桌面构建资源目录: " + appDir);
  }

  const copiedFiles = listFilesRecursive(appDir);
  const jsChunks = copiedFiles.filter((f) => f.endsWith(".js"));
  if (!jsChunks.length) {
    throw new Error("dist-desktop/app/ 中未找到任何 JS chunk");
  }

  // Ensure every script/modulepreload/stylesheet referenced by index.html exists.
  const html = fs.readFileSync(indexPath, "utf8");
  for (const m of html.matchAll(/(?:src|href)=["'](?:\.\/)?(app\/[^"'?#]+)["']/g)) {
    const rel = m[1];
    const full = path.join(targetDesktopOut, rel);
    if (!fs.existsSync(full)) {
      throw new Error("index.html 引用的桌面分包缺失: " + rel);
    }
  }

  // Ensure 1:1 parity with every emitted Vite chunk in dist-web/app/.
  if (sourceWebOut) {
    const srcAppDir = path.join(sourceWebOut, "app");
    const expectedFiles = listFilesRecursive(srcAppDir);
    const copiedSet = new Set(copiedFiles);
    for (const rel of expectedFiles) {
      if (!copiedSet.has(rel)) {
        throw new Error("异步分包未完整打入 dist-desktop/app/: " + rel);
      }
      const srcSize = fs.statSync(path.join(srcAppDir, rel)).size;
      const dstSize = fs.statSync(path.join(appDir, rel)).size;
      if (srcSize !== dstSize) {
        throw new Error(`桌面分包大小不一致 (${rel}: ${srcSize} vs ${dstSize})`);
      }
    }
  }

  const totalBytes = copiedFiles.reduce(
    (sum, rel) => sum + fs.statSync(path.join(appDir, rel)).size,
    0,
  );
  return { fileCount: copiedFiles.length, jsChunkCount: jsChunks.length, jsChunks, totalBytes };
}

function moveDirResilient(src, dst) {
  try {
    fs.renameSync(src, dst);
  } catch (err) {
    if (err && ["EPERM", "EBUSY", "EXDEV"].includes(err.code)) {
      fs.cpSync(src, dst, { recursive: true });
      fs.rmSync(src, { recursive: true, force: true });
    } else {
      throw err;
    }
  }
}

async function buildDesktop() {
  // 1. Rebuild shared core bundles + Vite Vue 3 desktop web bundle (dist-web/)
  require("./build-web.cjs");

  // 2. Assemble dist-desktop/ (copy index.html + ALL code-split app/ chunks)
  fs.rmSync(desktopOut, { recursive: true, force: true });
  fs.mkdirSync(desktopOut, { recursive: true });

  fs.copyFileSync(
    path.join(webOut, "index.html"),
    path.join(desktopOut, "index.html"),
  );
  fs.cpSync(path.join(webOut, "app"), path.join(desktopOut, "app"), {
    recursive: true,
  });

  const chunkSummary = verifyDesktopAppChunks(desktopOut, webOut);

  const skipDataFiles = new Set([
    path.join(root, "data", "advanced.js"),
    path.join(root, "data", "n4.js"),
    path.join(root, "data", "lessons.js"),
    path.join(root, "data", "n5.js"),
  ]);
  fs.cpSync(path.join(root, "data"), path.join(desktopOut, "data"), {
    recursive: true,
    filter: (src) => !skipDataFiles.has(src) && !src.endsWith(".md"),
  });

  // Minify static curriculum data scripts to trim embedded frontend payload
  const dataOut = path.join(desktopOut, "data");
  for (const file of fs.readdirSync(dataOut)) {
    if (!file.endsWith(".js") || file === "core.js") continue;
    const full = path.join(dataOut, file);
    const src = fs.readFileSync(full, "utf8");
    const min = esbuild.transformSync(src, {
      minify: true,
      charset: "utf8",
      loader: "js",
      target: ["chrome105", "safari15"],
    });
    fs.writeFileSync(full, min.code);
  }

  const assetsSrc = path.join(root, "assets");
  const assetsDst = path.join(desktopOut, "assets");
  fs.mkdirSync(assetsDst, { recursive: true });
  for (const entry of fs.readdirSync(assetsSrc, { withFileTypes: true })) {
    if (
      entry.name === "voices" ||
      entry.name.endsWith("-audio.json") ||
      entry.name.endsWith(".md")
    ) {
      continue;
    }
    fs.cpSync(
      path.join(assetsSrc, entry.name),
      path.join(assetsDst, entry.name),
      { recursive: true },
    );
  }

  // 3. Stage external runtime resources into src-tauri/resources/
  fs.rmSync(resourcesOut, { recursive: true, force: true });

  // Core offline dictionary (100% JLPT N5-N1 + frequent words + course vocab + notes/contrasts/kanji)
  const lexiconBytes = buildAndroidLexicon(root);
  const lexiconDir = path.join(resourcesOut, "lexicon");
  fs.mkdirSync(lexiconDir, { recursive: true });
  fs.writeFileSync(path.join(lexiconDir, "ja-zh.sqlite.gz"), lexiconBytes);
  fs.writeFileSync(
    path.join(lexiconDir, "lookup.json"),
    JSON.stringify({
      version: crypto.createHash("sha256").update(lexiconBytes).digest("hex"),
      size: lexiconBytes.readUInt32LE(lexiconBytes.length - 4),
      statements,
    }),
  );

  // Released stages' voice clips (32 kbps / 24 kHz mono MP3 with silent padding stripped)
  const releasedStages = meta.releasedStages || ["N5"];
  const bundled = [
    ...new Set(
      releasedStages.flatMap((lv) => {
        const p = path.join(root, `assets/${lv.toLowerCase()}-audio.json`);
        return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : [];
      }),
    ),
  ];

  for (const rel of bundled) {
    if (!/^assets\/voices\/(\d{1,3}\/[\w-]+\.mp3)$/.test(rel)) {
      throw new Error("非法音频清单路径: " + rel);
    }
    const src = path.join(root, rel);
    if (!fs.existsSync(src)) {
      throw new Error("缺少已发布音频文件: " + src);
    }
  }

  await copyAndroidAudio({ root, out: resourcesOut, bundled });
  const stagedAssetsVoices = path.join(resourcesOut, "assets", "voices");
  const finalVoices = path.join(resourcesOut, "voices");
  if (fs.existsSync(stagedAssetsVoices)) {
    moveDirResilient(stagedAssetsVoices, finalVoices);
    fs.rmSync(path.join(resourcesOut, "assets"), {
      recursive: true,
      force: true,
    });
  }

  const lexiconMb = (lexiconBytes.length / 1024 / 1024).toFixed(2);
  const appMb = (chunkSummary.totalBytes / 1024 / 1024).toFixed(2);
  console.log(
    `Desktop bundle ready: dist-desktop/ (${chunkSummary.jsChunkCount} JS chunks, ${appMb} MB app/) + src-tauri/resources/ (${bundled.length} voices, core lexicon ${lexiconMb} MB)`,
  );
}

if (require.main === module) {
  buildDesktop().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { buildDesktop, verifyDesktopAppChunks };
