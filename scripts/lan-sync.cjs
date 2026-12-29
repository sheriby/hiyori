const http = require("node:http");
const os = require("node:os");
const crypto = require("node:crypto");
const {
  encodeProgress,
  decodeProgress,
  mergeProgress,
  mergeStudyTimes,
} = require("../core/progress.ts");

const MAX_BODY_BYTES = 4 * 1024 * 1024;
const IDLE_TIMEOUT_MS = 15 * 60 * 1000;
const PER_IP_WINDOW_MS = 60 * 1000;
const PER_IP_MAX_FAILURES = 5;
const GLOBAL_MAX_FAILURES = 20;

function timingSafeEqualStr(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function parseIpv4Octets(ip) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (!m) return null;
  const parts = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  return parts.every((n) => n >= 0 && n <= 255) ? parts : null;
}

function isPrivateIpv4(ip) {
  const o = parseIpv4Octets(ip);
  if (!o) return false;
  if (o[0] === 10) return true;
  if (o[0] === 172 && o[1] >= 16 && o[1] <= 31) return true;
  if (o[0] === 192 && o[1] === 168) return true;
  return false;
}

// Cross-platform LAN peer allowlist (aligned with Rust lan_sync.rs, Android
// CourseAudio/StudyProgress, and BackupDialog.vue):
// - Allows RFC1918 private IPv4 (10/8, 172.16/12, 192.168/16) and loopback (127/8).
// - Allows IPv6 loopback (::1), ULA (fc00::/7), and IPv4-mapped RFC1918/loopback.
// - Explicitly rejects carrier-grade NAT (100.64/10), APIPA link-local (169.254/16),
//   proxy TUN (198.18/15), and public routable addresses.
function isAllowedLanPeer(remoteAddress) {
  if (!remoteAddress || typeof remoteAddress !== "string") return false;
  const raw = remoteAddress.trim().toLowerCase();
  if (raw === "::1") return true;
  const ip = raw.startsWith("::ffff:") ? raw.slice(7) : raw;
  const o = parseIpv4Octets(ip);
  if (o) {
    if (isPrivateIpv4(ip)) return true;
    if (o[0] === 127) return true;
    return false;
  }
  // IPv6 ULA (fc00::/7)
  return /^(fc|fd)[0-9a-f]{2}:/i.test(ip);
}

function isAllowedLanOrigin(origin) {
  if (!origin || typeof origin !== "string") return false;
  const lower = origin.trim().toLowerCase();
  if (
    lower === "tauri://localhost" ||
    lower === "http://tauri.localhost" ||
    lower === "https://tauri.localhost" ||
    lower === "capacitor://localhost"
  ) {
    return true;
  }
  try {
    const u = new URL(lower);
    if (u.protocol !== "http:" && u.protocol !== "https:") return false;
    const host = u.hostname.replace(/^\[|\]$/g, "");
    if (host === "localhost") return true;
    return isAllowedLanPeer(host);
  } catch {
    return false;
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const contentLength = Number(req.headers?.["content-length"]);
    if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
      reject(Object.assign(Error("请求体积过大"), { statusCode: 413 }));
      req.resume();
      return;
    }
    const chunks = [];
    let total = 0;
    let settled = false;
    req.on("data", (chunk) => {
      if (settled) return;
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        settled = true;
        reject(Object.assign(Error("请求体积过大"), { statusCode: 413 }));
        req.resume();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (settled) return;
      settled = true;
      try {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(Object.assign(Error("无效的 JSON 数据"), { statusCode: 400 }));
      }
    });
    req.on("error", (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

function lanRank(ip) {
  if (ip.startsWith("192.168.")) return 0;
  if (ip.startsWith("10.")) return 1;
  if (ip === "172.17.0.1") return 3;
  return 2;
}

function lanAddresses() {
  const ips = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const net of list || []) {
      if (
        net.family === "IPv4" &&
        !net.internal &&
        isPrivateIpv4(net.address) &&
        !ips.includes(net.address)
      ) {
        ips.push(net.address);
      }
    }
  }
  ips.sort((a, b) => lanRank(a) - lanRank(b) || a.localeCompare(b));
  return ips;
}

function createLanSync() {
  let server = null;
  let idleTimer = null;
  let session = null;
  let startingPromise = null;
  let failuresByIp = new Map();
  let globalFailures = 0;

  function resetRateLimiter() {
    failuresByIp = new Map();
    globalFailures = 0;
  }

  function pruneIpFailures(ip, now) {
    const list = failuresByIp.get(ip);
    if (!list) return 0;
    const recent = list.filter((ts) => now - ts < PER_IP_WINDOW_MS);
    if (recent.length) failuresByIp.set(ip, recent);
    else failuresByIp.delete(ip);
    return recent.length;
  }

  function isIpRateLimited(ip) {
    return pruneIpFailures(ip, Date.now()) >= PER_IP_MAX_FAILURES;
  }

  function recordPinFailure(ip) {
    const now = Date.now();
    globalFailures += 1;
    const list = (failuresByIp.get(ip) || []).filter(
      (ts) => now - ts < PER_IP_WINDOW_MS,
    );
    list.push(now);
    failuresByIp.set(ip, list);
    if (globalFailures >= GLOBAL_MAX_FAILURES) return "lockout";
    if (list.length > PER_IP_MAX_FAILURES) return "ip-limit";
    return "404";
  }

  function resetIdleTimer() {
    clearTimeout(idleTimer);
    if (!server) return;
    idleTimer = setTimeout(() => {
      stop().catch(() => {});
    }, IDLE_TIMEOUT_MS);
    if (idleTimer.unref) idleTimer.unref();
  }

  async function stop() {
    clearTimeout(idleTimer);
    idleTimer = null;
    const closing = server;
    server = null;
    session = null;
    resetRateLimiter();
    if (closing) {
      if (typeof closing.closeAllConnections === "function") {
        closing.closeAllConnections();
      }
      await new Promise((resolve) => closing.close(() => resolve()));
    }
    return { active: false };
  }

  function mergeIntoActiveSession(decoded, cleanTimes) {
    const prevRaw = session.progressRaw;
    const prevTimesJson = JSON.stringify(session.studyTimes);
    const merged = mergeProgress(session.progress, decoded);
    const mergedTimes = mergeStudyTimes(session.studyTimes, cleanTimes);
    const mergedRaw = encodeProgress(merged);
    session.progress = merged;
    session.progressRaw = mergedRaw;
    session.studyTimes = mergedTimes;
    if (mergedRaw !== prevRaw || JSON.stringify(mergedTimes) !== prevTimesJson) {
      session.revision += 1;
    }
    resetIdleTimer();
    return status(session.syncedCount > 0 ? 0 : undefined);
  }

  async function start({
    progressRaw,
    studyTimes = {},
    port = 5287,
    host = "0.0.0.0",
  } = {}) {
    const decoded =
      typeof progressRaw === "string" ? decodeProgress(progressRaw) : null;
    if (!decoded) {
      throw Object.assign(Error("当前学习进度格式无效，无法开启同步"), {
        statusCode: 400,
      });
    }
    const cleanTimes = mergeStudyTimes(studyTimes, {});
    const encoded = encodeProgress(decoded);

    while (startingPromise) {
      await startingPromise.catch(() => {});
    }

    if (server && session) {
      return mergeIntoActiveSession(decoded, cleanTimes);
    }

    const doStart = (async () => {
      const pin = String(crypto.randomInt(10000000, 100000000));
      const nextSession = {
        pin,
        port,
        progress: decoded,
        progressRaw: encoded,
        studyTimes: cleanTimes,
        revision: 1,
        syncedAt: null,
        syncedCount: 0,
      };
      resetRateLimiter();

      const nextServer = http.createServer(async (req, res) => {
        const peer = req.socket?.remoteAddress || "";
        if (!isAllowedLanPeer(peer)) {
          res
            .writeHead(403, {
              "Content-Type": "application/json; charset=utf-8",
            })
            .end(JSON.stringify({ error: "仅允许局域网设备访问" }));
          return;
        }

        const origin = req.headers.origin;
        if (origin) {
          if (!isAllowedLanOrigin(origin)) {
            res
              .writeHead(403, {
                "Content-Type": "application/json; charset=utf-8",
              })
              .end(JSON.stringify({ error: "禁止跨站访问局域网同步" }));
            return;
          }
          res.setHeader("Access-Control-Allow-Origin", origin);
          res.setHeader("Vary", "Origin");
          res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
          res.setHeader("Access-Control-Allow-Headers", "Content-Type");
        }

        let pathname = "";
        try {
          pathname = decodeURIComponent(
            new URL(req.url, "http://localhost").pathname,
          );
        } catch {
          res.writeHead(400).end();
          return;
        }

        if (!session) {
          res.writeHead(404).end();
          return;
        }

        if (isIpRateLimited(peer)) {
          res
            .writeHead(429, {
              "Content-Type": "application/json; charset=utf-8",
              "Retry-After": "60",
            })
            .end(JSON.stringify({ error: "配对码尝试过于频繁，请稍后再试" }));
          return;
        }

        const expectedPath = "/" + session.pin + "/api/sync";
        if (!timingSafeEqualStr(pathname, expectedPath)) {
          const outcome = recordPinFailure(peer);
          if (outcome === "lockout") {
            res
              .writeHead(429, {
                "Content-Type": "application/json; charset=utf-8",
                "Retry-After": "60",
              })
              .end(
                JSON.stringify({ error: "配对码错误次数过多，已自动关闭同步" }),
              );
            stop().catch(() => {});
            return;
          }
          if (outcome === "ip-limit") {
            res
              .writeHead(429, {
                "Content-Type": "application/json; charset=utf-8",
                "Retry-After": "60",
              })
              .end(JSON.stringify({ error: "配对码尝试过于频繁，请稍后再试" }));
            return;
          }
          res.writeHead(404).end();
          return;
        }

        if (req.method === "OPTIONS") {
          res.writeHead(204).end();
          return;
        }
        if (req.method !== "POST") {
          res.writeHead(405).end();
          return;
        }
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        try {
          const body = await readJsonBody(req);
          const incoming =
            typeof body.progressRaw === "string"
              ? decodeProgress(body.progressRaw)
              : null;
          if (!incoming) {
            res
              .writeHead(400)
              .end(JSON.stringify({ error: "进度数据校验失败" }));
            return;
          }
          const merged = mergeProgress(session.progress, incoming);
          const mergedTimes = mergeStudyTimes(
            session.studyTimes,
            body.studyTimes,
          );
          const mergedRaw = encodeProgress(merged);
          session.progress = merged;
          session.progressRaw = mergedRaw;
          session.studyTimes = mergedTimes;
          session.revision += 1;
          session.syncedAt = Date.now();
          session.syncedCount += 1;
          resetIdleTimer();
          res.writeHead(200).end(
            JSON.stringify({
              progressRaw: mergedRaw,
              studyTimes: mergedTimes,
              revision: session.revision,
              syncedAt: session.syncedAt,
            }),
          );
        } catch (err) {
          const statusCode = err?.statusCode || 500;
          const headers = statusCode === 413 ? { Connection: "close" } : {};
          res
            .writeHead(statusCode, headers)
            .end(JSON.stringify({ error: err?.message || "同步失败" }), () => {
              if (statusCode === 413) req.socket?.destroy();
            });
        }
      });

      nextServer.requestTimeout = 15000;
      nextServer.headersTimeout = 10000;
      nextServer.keepAliveTimeout = 5000;

      await new Promise((resolve, reject) => {
        nextServer.once("error", (err) => {
          if (err && err.code === "EADDRINUSE") {
            reject(
              Object.assign(
                Error(`端口 ${port} 已被占用，请先关闭离线音频共享窗口后再试`),
                { statusCode: 409 },
              ),
            );
          } else {
            reject(err);
          }
        });
        nextServer.listen(port, host, () => resolve());
      });

      const bound = nextServer.address();
      if (bound && typeof bound === "object") {
        nextSession.port = bound.port;
      }
      session = nextSession;
      server = nextServer;
      resetIdleTimer();
      return status();
    })();

    startingPromise = doStart;
    try {
      return await doStart;
    } finally {
      if (startingPromise === doStart) startingPromise = null;
    }
  }

  function status(sinceRevision) {
    if (!server || !session) {
      return { active: false };
    }
    const info = {
      active: true,
      hosts: lanAddresses(),
      port: session.port,
      pin: session.pin,
      revision: session.revision,
      syncedAt: session.syncedAt,
      syncedCount: session.syncedCount,
    };
    if (
      Number.isFinite(sinceRevision) &&
      session.revision > sinceRevision
    ) {
      info.snapshot = {
        progressRaw: session.progressRaw,
        studyTimes: session.studyTimes,
      };
    }
    return info;
  }

  return { start, stop, status, readJsonBody };
}

module.exports = {
  createLanSync,
  readJsonBody,
  isAllowedLanPeer,
  isAllowedLanOrigin,
  timingSafeEqualStr,
};
