const { speechBytes } = require("./scripts/audio-bytes.cjs");
const prepareWord = require("./scripts/word-voice.cjs");
const { styles, cacheClip } = require("./scripts/voice-data.cjs");
const bundled = new Set(require("./assets/n5-audio.json"));
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const args = process.argv.slice(2);
const option = (name, fallback) =>
  args.includes(name) &&
  args[args.indexOf(name) + 1] &&
  !args[args.indexOf(name) + 1].startsWith("-")
    ? args[args.indexOf(name) + 1]
    : fallback;
const port = Number(option("--port", process.env.PORT || 5286));
const host = option("--host", "127.0.0.1");
const pin = args.includes("--audio-only")
  ? String(require("node:crypto").randomInt(10000000, 100000000))
  : "";
const draft = !pin && args.includes("--n5-draft") && require("./scripts/n5-draft.cjs");
if (!pin) require("./scripts/build-core.cjs");
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".mp3": "audio/mpeg",
  ".md": "text/plain; charset=utf-8",
};
http
  .createServer(async (req, res) => {
    let pathname;
    try {
      pathname = decodeURIComponent(
        new URL(req.url, "http://localhost").pathname,
      );
    } catch {
      res.writeHead(400).end();
      return;
    }
    if (pin) {
      if (
        req.method !== "GET" ||
        !pathname.startsWith("/" + pin + "/assets/voices/") ||
        pathname.includes("/x")
      ) {
        res.writeHead(404).end();
        return;
      }
      pathname = pathname.slice(pin.length + 1);
    }
    if (pathname === "/api/lexicon") {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      try {
        const data = require("./scripts/search.cjs").query(
          new URL(req.url, "http://localhost"),
        );
        res.writeHead(data ? 200 : 404).end(JSON.stringify(data));
      } catch (error) {
        console.error(error);
        res.writeHead(500).end("{}");
      }
      return;
    }
    const name = pathname === "/" ? "index.html" : pathname.slice(1);
    if (
      !["index.html", "app.js", "style.css"].includes(name) &&
      !/^(assets|data)\/[\w.-]+$/.test(name) &&
      !(
        styles.has(name.split("/")[2]) &&
        /^assets\/voices\/\d{1,3}\/(?:demo|sample|[wdgx]\d+|[lkps]\d+-\d+)\.mp3$/.test(
          name,
        )
      )
    ) {
      res.writeHead(404).end();
      return;
    }
    let file = path.join(__dirname, name);
    if (draft && name === "index.html") {
      const html = draft.inject(fs.readFileSync(file, "utf8"), true);
      res.writeHead(200, { "Content-Type": types[".html"], "Cache-Control": "no-store" }).end(html);
      return;
    }
    if (draft && (name === "data/n5-desktop.css" || draft.assets.some(asset => name === "data/" + asset)))
      file = path.join(__dirname, "scripts", path.basename(name));
    if (name.startsWith("assets/voices/")) {
      const actor = name.split("/")[2],
        clip = path.basename(name, ".mp3");
      const target = cacheClip(clip);
      const dir = path.join(__dirname, ".voicevox/cache", actor);
      const cached = path.join(dir, target + ".mp3");
      // Distributed word files already have corrected levels. Only cached
      // synthesis needs a new key, unlike revised sentence intonation.
      if (!fs.existsSync(file) || (target.endsWith("_rise1") && !bundled.has(name))) {
        if (!fs.existsSync(cached)) await prepareWord(name);
        if (fs.existsSync(cached)) file = cached;
        else if (!fs.existsSync(file)) file = path.join(dir, clip + ".mp3");
      }
    }
    // Range and HEAD responses describe the same trimmed bytes as a full GET.
    function send(err, data) {
      if (err || (!Buffer.isBuffer(data) && !data.isFile())) {
        res.writeHead(404).end();
        return;
      }
      const audio = Buffer.isBuffer(data) ? speechBytes(data) : null;
      const size = audio ? audio.length : data.size;
      const headers = {
        "Content-Type": types[path.extname(file)] || "application/octet-stream",
        "Accept-Ranges": "bytes",
      };
      const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
      const start = range ? Number(range[1]) : 0,
        end =
          range && range[2]
            ? Math.min(+range[2], size - 1)
            : size - 1;
      if (start > end) {
        res.writeHead(416, { "Content-Range": "bytes */" + size }).end();
        return;
      }
      if (range)
        headers["Content-Range"] =
          "bytes " + start + "-" + end + "/" + size;
      headers["Content-Length"] = end - start + 1;
      res.writeHead(range ? 206 : 200, headers);
      if (req.method === "HEAD") res.end();
      else if (audio) res.end(audio.subarray(start, end + 1));
      else fs.createReadStream(file, { start, end }).pipe(res);
    }
    if (name.startsWith("assets/voices/")) fs.readFile(file, send);
    else fs.stat(file, send);
  })
  .listen(port, host, () => {
    if (!pin) return console.log("Hiyori http://" + host + ":" + port);
    for (const net of Object.values(
      require("node:os").networkInterfaces(),
    ).flat()) {
      if (net.family === "IPv4" && !net.internal)
        console.log("手机离线课程  " + net.address + "  配对码 " + pin);
    }
    console.log("Ctrl+C 结束共享");
  });
