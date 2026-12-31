const { speechBytes } = require("./scripts/audio-bytes.cjs");
const { styles } = require("./scripts/voice-data.cjs");
const {
  createLanSync,
  readJsonBody,
  isAllowedLanPeer,
  timingSafeEqualStr,
} = require("./scripts/lan-sync.cjs");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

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

const AUDIO_PIN_WINDOW_MS = 60 * 1000;
const AUDIO_PIN_MAX_FAILURES = 20;

function isLoopbackAddress(remoteAddress) {
  if (!remoteAddress || typeof remoteAddress !== "string") return false;
  const raw = remoteAddress.trim().toLowerCase();
  return raw === "127.0.0.1" || raw === "::1" || raw === "::ffff:127.0.0.1";
}

function parseHostHeader(hostHeader) {
  if (!hostHeader || typeof hostHeader !== "string") return null;
  const trimmed = hostHeader.trim().toLowerCase();
  if (!trimmed || /[\s/@\\]/.test(trimmed)) return null;
  if (trimmed.startsWith("[")) {
    const close = trimmed.indexOf("]");
    if (close < 0) return null;
    const hostname = trimmed.slice(1, close);
    const rest = trimmed.slice(close + 1);
    const port = rest.startsWith(":") ? rest.slice(1) : "";
    if (port && !/^\d+$/.test(port)) return null;
    return { hostname, port };
  }
  const idx = trimmed.lastIndexOf(":");
  if (idx >= 0) {
    const hostname = trimmed.slice(0, idx);
    const port = trimmed.slice(idx + 1);
    if (!/^\d+$/.test(port)) return null;
    return { hostname, port };
  }
  return { hostname: trimmed, port: "" };
}

function isAllowedLocalHost(hostHeader, activePort) {
  const parsed = parseHostHeader(hostHeader);
  if (!parsed) return false;
  if (
    parsed.hostname !== "127.0.0.1" &&
    parsed.hostname !== "localhost" &&
    parsed.hostname !== "::1"
  ) {
    return false;
  }
  if (!parsed.port) return true;
  const allowedPorts = new Set(["5173"]);
  if (activePort) allowedPorts.add(String(activePort));
  return allowedPorts.has(parsed.port);
}

function isAllowedLocalOrigin(originHeader, activePort) {
  if (!originHeader || typeof originHeader !== "string") return false;
  try {
    const u = new URL(originHeader.trim());
    if (u.protocol !== "http:" && u.protocol !== "https:") return false;
    const hostname = u.hostname.replace(/^\[|\]$/g, "").toLowerCase();
    if (
      hostname !== "127.0.0.1" &&
      hostname !== "localhost" &&
      hostname !== "::1"
    ) {
      return false;
    }
    if (!u.port) return true;
    const allowedPorts = new Set(["5173"]);
    if (activePort) allowedPorts.add(String(activePort));
    return allowedPorts.has(u.port);
  } catch {
    return false;
  }
}

function hasJsonContentType(req) {
  const ct = req.headers?.["content-type"];
  if (typeof ct !== "string") return false;
  return /^application\/json(?:\s*;|$)/i.test(ct.trim());
}

function hasDotSegment(pathname) {
  return pathname.split("/").some((seg) => seg.startsWith("."));
}

function createDesktopServer({ pin = "", lanSync = createLanSync() } = {}) {
  const audioPinFailures = new Map();
  let boundPort = 0;

  const srv = http.createServer(async (req, res) => {
    const activePort = boundPort || srv.address()?.port || 0;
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
      const peer = req.socket?.remoteAddress || "";
      if (!isAllowedLanPeer(peer)) {
        res.writeHead(403).end();
        return;
      }
      const now = Date.now();
      const recent = (audioPinFailures.get(peer) || []).filter(
        (ts) => now - ts < AUDIO_PIN_WINDOW_MS,
      );
      if (recent.length >= AUDIO_PIN_MAX_FAILURES) {
        res.writeHead(429, { "Retry-After": "60" }).end();
        return;
      }
      const expectedPrefix = "/" + pin + "/assets/voices/";
      const actualPrefix = pathname.slice(0, expectedPrefix.length);
      if (
        req.method !== "GET" ||
        !timingSafeEqualStr(actualPrefix, expectedPrefix) ||
        pathname.includes("/x")
      ) {
        recent.push(now);
        audioPinFailures.set(peer, recent);
        res.writeHead(404).end();
        return;
      }
      pathname = pathname.slice(pin.length + 1);
    }

    if (pathname.startsWith("/api/") && !pin) {
      if (!isAllowedLocalHost(req.headers.host, activePort)) {
        res
          .writeHead(403, { "Content-Type": "application/json; charset=utf-8" })
          .end(JSON.stringify({ error: "禁止非法 Host 访问本地接口" }));
        return;
      }
      const fetchSite = String(req.headers["sec-fetch-site"] || "").toLowerCase();
      if (fetchSite === "cross-site") {
        res
          .writeHead(403, { "Content-Type": "application/json; charset=utf-8" })
          .end(JSON.stringify({ error: "禁止跨站访问本地接口" }));
        return;
      }
    }

    if (pathname === "/api/sync/lan" && !pin) {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      if (!isLoopbackAddress(req.socket?.remoteAddress)) {
        res.writeHead(403).end(JSON.stringify({ error: "仅允许本机访问同步控制接口" }));
        return;
      }
      if (
        req.headers.origin &&
        !isAllowedLocalOrigin(req.headers.origin, activePort)
      ) {
        res.writeHead(403).end(JSON.stringify({ error: "禁止跨源控制局域网同步" }));
        return;
      }
      try {
        if (req.method === "GET") {
          const u = new URL(req.url, "http://localhost");
          const sinceParam = u.searchParams.get("since");
          const since = sinceParam != null ? Number(sinceParam) : NaN;
          res.writeHead(200).end(JSON.stringify(lanSync.status(since)));
          return;
        }
        if (req.method === "POST") {
          if (!hasJsonContentType(req)) {
            res
              .writeHead(403)
              .end(JSON.stringify({ error: "请求必须使用 application/json" }));
            return;
          }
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
        const statusCode = error?.statusCode || 500;
        const headers = statusCode === 413 ? { Connection: "close" } : {};
        res
          .writeHead(statusCode, headers)
          .end(JSON.stringify({ error: error?.message || "同步服务异常" }), () => {
            if (statusCode === 413) req.socket?.destroy();
          });
      }
      return;
    }

    if (pathname === "/api/sync/webdav" && !pin) {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      if (!isLoopbackAddress(req.socket?.remoteAddress)) {
        res.writeHead(403).end(JSON.stringify({ error: "仅允许本机访问云同步接口" }));
        return;
      }
      if (
        req.headers.origin &&
        !isAllowedLocalOrigin(req.headers.origin, activePort)
      ) {
        res.writeHead(403).end(JSON.stringify({ error: "禁止跨源调用 WebDAV 代理" }));
        return;
      }
      if (req.method !== "POST" || !hasJsonContentType(req)) {
        res.writeHead(405).end(JSON.stringify({ error: "仅支持 POST application/json" }));
        return;
      }
      try {
        const body = await readJsonBody(req);
        const method = String(body.method || "").toUpperCase();
        if (!["PROPFIND", "OPTIONS", "MKCOL", "GET", "PUT"].includes(method)) {
          res.writeHead(400).end(JSON.stringify({ error: "不支持的 WebDAV 方法" }));
          return;
        }
        let target;
        try {
          target = new URL(String(body.url || ""));
        } catch {
          res.writeHead(400).end(JSON.stringify({ error: "无效的 WebDAV 目标地址" }));
          return;
        }
        const host = target.hostname.replace(/^\[|\]$/g, "").toLowerCase();
        const isPrivate =
          host === "localhost" ||
          host === "127.0.0.1" ||
          host === "::1" ||
          host.endsWith(".local") ||
          isAllowedLanPeer(host);
        if (
          (target.protocol !== "https:" && !(target.protocol === "http:" && isPrivate)) ||
          target.username ||
          target.password
        ) {
          res.writeHead(400).end(JSON.stringify({ error: "仅允许 HTTPS 或局域网 HTTP WebDAV 地址" }));
          return;
        }
        const reqHeaders = {};
        if (body.headers && typeof body.headers === "object") {
          for (const k of ["Authorization", "Content-Type", "Depth"]) {
            if (typeof body.headers[k] === "string") reqHeaders[k] = body.headers[k];
          }
        }
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 15000);
        try {
          const upstream = await fetch(target.href, {
            method,
            headers: reqHeaders,
            body: typeof body.body === "string" ? body.body : undefined,
            redirect: "manual",
            signal: ctrl.signal,
          });
          const text = await upstream.text();
          if (Buffer.byteLength(text, "utf8") > 4 * 1024 * 1024) {
            res.writeHead(413).end(JSON.stringify({ error: "云端同步文件超出 4 MB 限制" }));
            return;
          }
          res.writeHead(200).end(JSON.stringify({ status: upstream.status, text }));
        } finally {
          clearTimeout(timer);
        }
      } catch (error) {
        const msg =
          error?.name === "AbortError"
            ? "WebDAV 连接超时"
            : error?.message || "WebDAV 代理请求失败";
        res.writeHead(502).end(JSON.stringify({ error: msg }));
      }
      return;
    }

    if (pathname === "/api/lexicon" && !pin) {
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

    if (hasDotSegment(pathname)) {
      res.writeHead(404).end();
      return;
    }

    const name = pathname === "/" ? "index.html" : pathname.slice(1);
    const isViteBundle = name === "index.html" || /^app\/[\w.-]+$/.test(name);
    if (
      !isViteBundle &&
      !/^(assets|data)\/[\w.-]+$/.test(name) &&
      !(
        styles.has(name.split("/")[2]) &&
        /^assets\/voices\/\d{1,3}\/(?:demo|sample|[wdgx]\d+|[lkpsg]\d+-\d+)\.mp3$/.test(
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
      const sbvOverride = path.join(
        __dirname,
        ".sbv2/cache",
        actor,
        clip + ".mp3",
      );
      if (
        fs.existsSync(sbvOverride) &&
        (process.env.HIYORI_SBV2_CACHE === "1" || !fs.existsSync(file))
      ) {
        file = sbvOverride;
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
      if (size === 0 && !range) {
        headers["Content-Length"] = 0;
        res.writeHead(200, headers).end();
        return;
      }
      const start = range ? Number(range[1]) : 0,
        end =
          range && range[2]
            ? Math.min(+range[2], size - 1)
            : size - 1;
      if (size === 0 || start > end || start >= size) {
        res.writeHead(416, { "Content-Range": "bytes */" + size }).end();
        return;
      }
      if (range)
        headers["Content-Range"] =
          "bytes " + start + "-" + end + "/" + size;
      headers["Content-Length"] = end - start + 1;
      res.writeHead(range ? 206 : 200, headers);
      if (req.method === "HEAD") {
        res.end();
      } else if (audio) {
        res.end(audio.subarray(start, end + 1));
      } else {
        const stream = fs.createReadStream(file, { start, end });
        stream.on("error", () => {
          if (!res.headersSent) res.writeHead(500);
          res.end();
        });
        res.on("close", () => stream.destroy());
        stream.pipe(res);
      }
    }
    if (name.startsWith("assets/voices/")) fs.readFile(file, send);
    else fs.stat(file, send);
  });

  srv.on("listening", () => {
    boundPort = srv.address()?.port || 0;
  });

  return { server: srv, lanSync };
}

if (require.main === module) {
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
    ? String(crypto.randomInt(10000000, 100000000))
    : "";
  if (!pin) require("./scripts/build-web.cjs");
  const { server } = createDesktopServer({ pin });
  server.listen(port, host, () => {
    if (!pin) return console.log("Hiyori http://" + host + ":" + port);
    for (const net of Object.values(
      require("node:os").networkInterfaces(),
    ).flat()) {
      if (net.family === "IPv4" && !net.internal)
        console.log("手机离线课程  " + net.address + "  配对码 " + pin);
    }
    console.log("Ctrl+C 结束共享");
  });
}

module.exports = {
  createDesktopServer,
  isLoopbackAddress,
  isAllowedLocalHost,
  isAllowedLocalOrigin,
  hasJsonContentType,
  hasDotSegment,
};
