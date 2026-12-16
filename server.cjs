const { speechBytes } = require("./scripts/audio-bytes.cjs");
const prepareWord = require("./scripts/word-voice.cjs");
const { styles, cacheClip } = require("./scripts/voice-data.cjs");
const { createLanSync, readJsonBody } = require("./scripts/lan-sync.cjs");
const meta = require("./data/course-meta.js");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const lanSync = createLanSync();
const bundled = new Set(
  (meta.releasedStages || ["N5"]).flatMap((stage) => {
    const p = path.join(__dirname, `assets/${stage.toLowerCase()}-audio.json`);
    return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : [];
  }),
);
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
if (!pin) require("./scripts/build-web.cjs");
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".png": "image/png",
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
    if (pathname === "/api/sync/lan" && !pin) {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      try {
        if (req.method === "GET") {
          const u = new URL(req.url, "http://localhost");
          const sinceParam = u.searchParams.get("since");
          const since = sinceParam != null ? Number(sinceParam) : NaN;
          res.writeHead(200).end(JSON.stringify(lanSync.status(since)));
          return;
        }
        if (req.method === "POST") {
          const body = await readJsonBody(req);
          if (body.action === "stop") {
            res.writeHead(200).end(JSON.stringify(await lanSync.stop()));
            return;
          }
          if (body.action === "start") {
            const info = await lanSync.start({
              progressRaw: body.progressRaw,
              studyTimes: body.studyTimes,
            });
            res.writeHead(200).end(JSON.stringify(info));
            return;
          }
          res.writeHead(400).end(JSON.stringify({ error: "未知同步指令" }));
          return;
        }
        res.writeHead(405).end("{}");
      } catch (error) {
        res
          .writeHead(error?.statusCode || 500)
          .end(JSON.stringify({ error: error?.message || "同步服务异常" }));
      }
      return;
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
    const isViteBundle = name === "index.html" || /^app\/[\w.-]+$/.test(name);
    if (
      !isViteBundle &&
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
    let file = isViteBundle
      ? path.join(__dirname, "dist-web", name)
      : path.join(__dirname, name);
    if (name.startsWith("assets/voices/")) {
      const actor = name.split("/")[2],
        clip = path.basename(name, ".mp3");
      const sbvOverride = path.join(__dirname, ".sbv2/cache", actor, clip + ".mp3");
      if (fs.existsSync(sbvOverride)) {
        file = sbvOverride;
      } else {
        const target = cacheClip(clip);
        const dir = path.join(__dirname, ".voicevox/cache", actor);
        const cached = path.join(dir, target + ".mp3");
        if (!fs.existsSync(file) || (target.endsWith("_rise1") && !bundled.has(name))) {
          if (!fs.existsSync(cached)) await prepareWord(name);
          if (fs.existsSync(cached)) file = cached;
          else if (!fs.existsSync(file)) file = path.join(dir, clip + ".mp3");
        }
      }
    }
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
      if (name.startsWith("assets/voices/")) {
        headers["Cache-Control"] = "no-store";
      }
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
