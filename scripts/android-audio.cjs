// Parallel ffmpeg voice transcoder with content-hash caching for Android APK builds.
// Converts bundled 80 kbps CBR mono speech clips to 32 kbps CBR 24 kHz mono MP3
// after stripping legacy silent padding via speechBytes(), keeping original files untouched.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { spawn, spawnSync } = require("node:child_process");
const { speechBytes } = require("./audio-bytes.cjs");

const PRESET_TAG = "mp3-32k-24k-mono-v1";
const FFMPEG_ARGS = [
  "-v", "error",
  "-y",
  "-i", "pipe:0",
  "-map_metadata", "-1",
  "-c:a", "libmp3lame",
  "-b:a", "32k",
  "-ac", "1",
  "-ar", "24000",
  "-f", "mp3",
];

function hasFfmpeg() {
  const res = spawnSync("ffmpeg", ["-version"], { stdio: "ignore" });
  return res.status === 0;
}

function transcodeOne(inputBuf, outPath) {
  return new Promise((resolve, reject) => {
    const tmpPath = outPath + "." + process.pid + "." + Math.random().toString(36).slice(2, 8) + ".tmp";
    const child = spawn("ffmpeg", [...FFMPEG_ARGS, tmpPath], {
      stdio: ["pipe", "ignore", "pipe"],
    });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", (err) => {
      try { fs.rmSync(tmpPath, { force: true }); } catch {}
      reject(err);
    });
    child.on("close", (code) => {
      if (code === 0 && fs.existsSync(tmpPath) && fs.statSync(tmpPath).size > 200) {
        fs.renameSync(tmpPath, outPath);
        resolve();
      } else {
        try { fs.rmSync(tmpPath, { force: true }); } catch {}
        reject(new Error(`ffmpeg exited with code ${code}: ${stderr.trim()}`));
      }
    });
    child.stdin.on("error", () => {});
    child.stdin.end(inputBuf);
  });
}

async function copyAndroidAudio({ root, out, bundled }) {
  const ffmpegOk = hasFfmpeg();
  if (!ffmpegOk) {
    console.warn("[android-audio] ffmpeg not found; copying original speech MP3 bytes.");
    for (const rel of bundled) {
      const srcPath = path.join(root, rel);
      if (!fs.existsSync(srcPath)) continue;
      const dstPath = path.join(out, rel);
      fs.mkdirSync(path.dirname(dstPath), { recursive: true });
      fs.writeFileSync(dstPath, speechBytes(fs.readFileSync(srcPath)));
    }
    return { transcoded: false, count: bundled.length };
  }

  const cacheDir = path.join(root, ".cache", "android-audio", PRESET_TAG);
  fs.mkdirSync(cacheDir, { recursive: true });

  const jobs = [];
  let hits = 0;
  for (const rel of bundled) {
    const srcPath = path.join(root, rel);
    if (!fs.existsSync(srcPath)) continue;
    const raw = speechBytes(fs.readFileSync(srcPath));
    const hash = createHash("sha256").update(raw).digest("hex").slice(0, 24);
    const cacheFile = path.join(cacheDir, hash + ".mp3");
    const dstPath = path.join(out, rel);
    fs.mkdirSync(path.dirname(dstPath), { recursive: true });
    if (fs.existsSync(cacheFile) && fs.statSync(cacheFile).size > 200) {
      fs.copyFileSync(cacheFile, dstPath);
      hits++;
    } else {
      jobs.push({ raw, cacheFile, dstPath });
    }
  }

  if (jobs.length) {
    const concurrency = Math.max(2, Math.min(os.cpus().length || 4, 8));
    let cursor = 0;
    async function worker() {
      while (cursor < jobs.length) {
        const job = jobs[cursor++];
        await transcodeOne(job.raw, job.cacheFile);
        fs.copyFileSync(job.cacheFile, job.dstPath);
      }
    }
    await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length) }, worker));
  }

  console.log(
    `[android-audio] ${bundled.length} clips ready (${PRESET_TAG}: ${hits} cached, ${jobs.length} encoded)`,
  );
  return { transcoded: true, count: bundled.length, cached: hits, encoded: jobs.length };
}

module.exports = { copyAndroidAudio, hasFfmpeg, PRESET_TAG };
