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

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(Object.assign(Error("请求体积过大"), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(Object.assign(Error("无效的 JSON 数据"), { statusCode: 400 }));
      }
    });
    req.on("error", reject);
  });
}

function lanAddresses() {
  const ips = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const net of list || []) {
      if (net.family === "IPv4" && !net.internal) ips.push(net.address);
    }
  }
  return ips;
}

function createLanSync() {
  let server = null;
  let idleTimer = null;
  let session = null;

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
    if (closing) {
      await new Promise((resolve) => closing.close(() => resolve()));
    }
    return { active: false };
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

    if (server && session) {
      const merged = mergeProgress(session.progress, decoded);
      const mergedTimes = mergeStudyTimes(session.studyTimes, cleanTimes);
      const mergedRaw = encodeProgress(merged);
      session.progress = merged;
      session.progressRaw = mergedRaw;
      session.studyTimes = mergedTimes;
      resetIdleTimer();
      return status();
    }

    const pin = String(crypto.randomInt(10000000, 100000000));
    session = {
      pin,
      port,
      progress: decoded,
      progressRaw: encoded,
      studyTimes: cleanTimes,
      revision: 1,
      syncedAt: null,
      syncedCount: 0,
    };

    const nextServer = http.createServer(async (req, res) => {
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
      let pathname = "";
      try {
        pathname = decodeURIComponent(
          new URL(req.url, "http://localhost").pathname,
        );
      } catch {
        res.writeHead(400).end();
        return;
      }
      if (!session || pathname !== "/" + session.pin + "/api/sync") {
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
          res.writeHead(400).end(JSON.stringify({ error: "进度数据校验失败" }));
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
        res
          .writeHead(err?.statusCode || 500)
          .end(JSON.stringify({ error: err?.message || "同步失败" }));
      }
    });

    await new Promise((resolve, reject) => {
      nextServer.once("error", (err) => {
        session = null;
        if (err && err.code === "EADDRINUSE") {
          reject(
            Object.assign(
              Error(
                `端口 ${port} 已被占用，请先关闭离线音频共享窗口后再试`,
              ),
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
      session.port = bound.port;
    }
    server = nextServer;
    resetIdleTimer();
    return status();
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

module.exports = { createLanSync, readJsonBody };
