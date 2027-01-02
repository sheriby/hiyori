// Single cross-platform verify gate for Hiyori (`npm run verify`).
// Stages: build -> tests -> real-run (ephemeral port) -> mechanical rules.
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const MAX_SCAN_BYTES = 2 * 1024 * 1024;
const GIT_MAX_BUFFER = 16 * 1024 * 1024;
const CREDENTIAL_RULES = [
  ["github-token", /gh[pousr]_[A-Za-z0-9]{36}/],
  ["github-pat", /github_pat_[A-Za-z0-9_]{20,}/],
  ["private-key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["aws-access-key", /AKIA[0-9A-Z]{16}/],
  ["slack-token", /xox[abprs]-[A-Za-z0-9-]{10,}/],
];
const MD_LINK_RE = /\[[^\]]+\]\(([^)\n]+)\)/g;
const REQUIRED_WORKFLOW_FILES = [
  "AGENTS.md",
  "COPY.md",
  "GRILL.md",
  "LEAD.md",
  "REVIEW.md",
  "MISSIONS.md",
];

function runNpm(args) {
  const npmExecPath = process.env.npm_execpath;
  if (
    npmExecPath &&
    /\.(?:c|m)?js$/i.test(npmExecPath) &&
    fs.existsSync(npmExecPath)
  ) {
    execFileSync(process.execPath, [npmExecPath, ...args], {
      cwd: ROOT,
      stdio: "inherit",
    });
    return;
  }
  if (process.platform === "win32") {
    const comspec = process.env.ComSpec || "cmd.exe";
    execFileSync(comspec, ["/d", "/s", "/c", "npm", ...args], {
      cwd: ROOT,
      stdio: "inherit",
    });
    return;
  }
  execFileSync("npm", args, { cwd: ROOT, stdio: "inherit" });
}

function listRepoFiles(rootDir = ROOT) {
  const out = execFileSync(
    "git",
    ["ls-files", "-co", "--exclude-standard", "-z"],
    { cwd: rootDir, encoding: "utf8", maxBuffer: GIT_MAX_BUFFER },
  );
  return out
    .split("\0")
    .map((rel) => rel.replace(/\\/g, "/"))
    .filter((rel) => rel && !rel.startsWith(".worktrees/"));
}

function stripMarkdownCode(markdown) {
  const out = [];
  let fence = null;
  for (const rawLine of markdown.split(/\r?\n/)) {
    const trimmed = rawLine.trimStart();
    if (!fence) {
      const open = /^(`{3,}|~{3,})/.exec(trimmed);
      if (open) {
        fence = { char: open[1][0], len: open[1].length };
        continue;
      }
      out.push(rawLine.replace(/`[^`\n]+`/g, ""));
    } else {
      const close = new RegExp(`^${fence.char}{${fence.len},}\\s*$`);
      if (close.test(trimmed)) fence = null;
    }
  }
  return out.join("\n");
}

function parseLinkDestination(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("<")) {
    const close = trimmed.indexOf(">");
    if (close > 1) return trimmed.slice(1, close).trim();
  }
  return trimmed.split(/\s+/, 1)[0];
}

function findBrokenDocLinks(markdown, baseDir) {
  const broken = [];
  const cleaned = stripMarkdownCode(markdown);
  for (const match of cleaned.matchAll(MD_LINK_RE)) {
    const dest = parseLinkDestination(match[1]);
    if (
      !dest ||
      dest.startsWith("http://") ||
      dest.startsWith("https://") ||
      dest.startsWith("#") ||
      dest.startsWith("mailto:")
    ) {
      continue;
    }
    const cleanRel = dest.split("#")[0].split("?")[0];
    if (!cleanRel) continue;
    const resolved = path.resolve(baseDir, cleanRel);
    if (!fs.existsSync(resolved)) {
      broken.push(dest);
    }
  }
  return broken;
}

function scanBufferForCredentials(buf) {
  if (!Buffer.isBuffer(buf) || buf.length === 0 || buf.length > MAX_SCAN_BYTES) {
    return null;
  }
  const probe = buf.subarray(0, Math.min(buf.length, 8192));
  if (probe.includes(0)) return null;
  const text = buf.toString("utf8");
  for (const [ruleName, re] of CREDENTIAL_RULES) {
    if (re.test(text)) return ruleName;
  }
  return null;
}

function scanRepoCredentials(rootDir = ROOT, files = listRepoFiles(rootDir)) {
  const hits = [];
  for (const rawRel of files) {
    const rel = rawRel.replace(/\\/g, "/");
    if (rel.startsWith(".worktrees/")) continue;
    const full = path.join(rootDir, rel);
    let stat;
    try {
      stat = fs.lstatSync(full);
    } catch (err) {
      if (err && err.code === "ENOENT") continue;
      throw new Error(`verify mechanical: failed to stat ${rel}: ${err.message}`);
    }
    if (!stat.isFile() || stat.size > MAX_SCAN_BYTES) continue;
    const ruleName = scanBufferForCredentials(fs.readFileSync(full));
    if (ruleName) hits.push(`${rel} [${ruleName}]`);
  }
  return hits;
}

function hasActiveLine(content, predicate) {
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    if (predicate(line)) return true;
  }
  return false;
}

function httpGet(port, reqPath, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port,
        path: reqPath,
        method: "GET",
        headers: { Host: `127.0.0.1:${port}`, ...headers },
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("error", reject);
        res.on("end", () => {
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks).toString("utf8"),
          });
        });
      },
    );
    req.setTimeout(10000, () => {
      req.destroy(new Error(`verify real-run: GET ${reqPath} timed out`));
    });
    req.on("error", reject);
    req.end();
  });
}

async function runRealRun() {
  const distIndex = path.join(ROOT, "dist-web", "index.html");
  assert.ok(
    fs.existsSync(distIndex),
    "verify real-run: dist-web/index.html missing (run `npm run build:web` first)",
  );

  const { createDesktopServer } = require("../server.cjs");
  const { server, lanSync } = createDesktopServer();

  await new Promise((resolve, reject) => {
    const onListenError = (err) => reject(err);
    server.once("error", onListenError);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", onListenError);
      resolve();
    });
  });

  let runtimeError = null;
  const onRuntimeError = (err) => {
    if (!runtimeError) runtimeError = err;
  };
  server.on("error", onRuntimeError);

  let primaryError = null;
  try {
    const addr = server.address();
    assert.ok(
      addr && typeof addr === "object" && addr.port > 0,
      "verify real-run: failed to bind ephemeral port",
    );
    const port = addr.port;

    const home = await httpGet(port, "/");
    assert.equal(home.status, 200, `verify real-run: GET / returned ${home.status}`);
    assert.match(
      String(home.headers["content-type"] || ""),
      /text\/html/i,
      "verify real-run: GET / must serve text/html",
    );
    const entryMatch = home.body.match(/src=["'](?:\.\/)?(app\/[\w.-]+\.js)["']/);
    assert.ok(entryMatch, "verify real-run: index.html missing built app/*.js module entry");

    const entryAsset = await httpGet(port, "/" + entryMatch[1]);
    assert.equal(
      entryAsset.status,
      200,
      `verify real-run: GET /${entryMatch[1]} returned ${entryAsset.status}`,
    );
    assert.ok(entryAsset.body.length > 0, "verify real-run: built JS entry is empty");

    const lex = await httpGet(port, "/api/lexicon?q=" + encodeURIComponent("食べる"));
    assert.equal(lex.status, 200, `verify real-run: GET /api/lexicon returned ${lex.status}`);
    const lexJson = JSON.parse(lex.body);
    assert.ok(
      Array.isArray(lexJson.items) && lexJson.items.some((item) => item.word === "食べる"),
      "verify real-run: /api/lexicon?q=食べる did not return expected entry",
    );

    const lan = await httpGet(port, "/api/sync/lan");
    assert.equal(lan.status, 200, `verify real-run: GET /api/sync/lan returned ${lan.status}`);
    const lanJson = JSON.parse(lan.body);
    assert.ok(
      lanJson !== null && typeof lanJson === "object" && !Array.isArray(lanJson),
      "verify real-run: /api/sync/lan must return a JSON object",
    );
    assert.equal(lanJson.active, false, "verify real-run: fresh LAN sync should start inactive");

    const crossSite = await httpGet(port, "/api/lexicon?q=test", {
      "Sec-Fetch-Site": "cross-site",
    });
    assert.equal(
      crossSite.status,
      403,
      `verify real-run: cross-site /api/lexicon must be blocked with 403, got ${crossSite.status}`,
    );

    console.log(
      `verify real-run OK: port=${port}, entry=/${entryMatch[1]}, lexicon_hits=${lexJson.items.length}, cross_site=403`,
    );
  } catch (err) {
    primaryError = err;
  } finally {
    server.off("error", onRuntimeError);
    const cleanupErrors = [];
    if (runtimeError) {
      cleanupErrors.push(`server runtime error: ${runtimeError.message}`);
    }
    try {
      await lanSync.stop();
    } catch (err) {
      cleanupErrors.push(`lanSync.stop failed: ${err?.message || err}`);
    }
    if (typeof server.closeAllConnections === "function") {
      server.closeAllConnections();
    }
    try {
      await new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    } catch (err) {
      cleanupErrors.push(`server.close failed: ${err?.message || err}`);
    }
    if (primaryError) {
      if (cleanupErrors.length) {
        console.error(`verify real-run cleanup errors: ${cleanupErrors.join("; ")}`);
      }
      throw primaryError;
    }
    if (cleanupErrors.length) {
      throw new Error(`verify real-run shutdown failed: ${cleanupErrors.join("; ")}`);
    }
  }
}

function runMechanical(rootDir = ROOT) {
  for (const name of REQUIRED_WORKFLOW_FILES) {
    assert.ok(
      fs.existsSync(path.join(rootDir, name)),
      `verify mechanical: missing required workflow file ${name}`,
    );
  }

  const gitattributes = fs.readFileSync(path.join(rootDir, ".gitattributes"), "utf8");
  assert.ok(
    hasActiveLine(gitattributes, (line) => line === "* text=auto eol=lf"),
    "verify mechanical: .gitattributes must contain active `* text=auto eol=lf` line",
  );

  const gitignore = fs.readFileSync(path.join(rootDir, ".gitignore"), "utf8");
  assert.ok(
    hasActiveLine(gitignore, (line) => line === ".worktrees/" || line === ".worktrees"),
    "verify mechanical: .gitignore must contain active `.worktrees/` rule",
  );

  const agentsPath = path.join(rootDir, "AGENTS.md");
  const brokenLinks = findBrokenDocLinks(fs.readFileSync(agentsPath, "utf8"), rootDir);
  assert.deepEqual(
    brokenLinks,
    [],
    `verify mechanical: broken relative link(s) in AGENTS.md: ${brokenLinks.join(", ")}`,
  );

  const credHits = scanRepoCredentials(rootDir);
  assert.deepEqual(
    credHits,
    [],
    `verify mechanical: potential credential(s) found: ${credHits.join(", ")}`,
  );

  console.log("verify mechanical OK: workflow files, git hygiene, AGENTS.md links, 0 leaked credentials");
}

async function main() {
  const args = process.argv.slice(2);
  let stages;
  if (args.length === 0) {
    stages = [
      ["build", () => runNpm(["run", "build:web"])],
      ["tests", () => runNpm(["test"])],
      ["real-run", () => runRealRun()],
      ["mechanical", () => runMechanical()],
    ];
  } else if (args.length === 1 && args[0] === "--real-run") {
    stages = [["real-run", () => runRealRun()]];
  } else if (args.length === 1 && args[0] === "--mechanical") {
    stages = [["mechanical", () => runMechanical()]];
  } else {
    throw new Error("verify: usage: node scripts/verify.cjs [--real-run | --mechanical]");
  }

  for (const [name, fn] of stages) {
    console.log(`== verify: ${name}`);
    await fn();
  }
  if (stages.length > 1) {
    console.log("verify: every stage passed");
  }
}

module.exports = {
  listRepoFiles,
  findBrokenDocLinks,
  scanBufferForCredentials,
  scanRepoCredentials,
  runRealRun,
  runMechanical,
};

if (require.main === module) {
  main().catch((err) => {
    console.error(`verify: failed: ${err?.message || err}`);
    process.exit(1);
  });
}
