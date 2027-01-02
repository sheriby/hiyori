// Single cross-platform verify gate for Hiyori (`npm run verify`).
// Stages: tests -> build -> real-run (ephemeral port) -> mechanical rules.
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const MAX_SCAN_BYTES = 2 * 1024 * 1024;
const CREDENTIAL_RE = new RegExp(
  [
    "gh[pousr]_[A-Za-z0-9]{36}",
    "github_pat_[A-Za-z0-9_]{20,}",
    "-----BEGIN [A-Z ]*PRIVATE KEY-----",
    "AKIA[0-9A-Z]{16}",
    "xox[abprs]-[A-Za-z0-9-]{10,}",
  ].join("|"),
);
const MD_LINK_RE = /\[[^\]]+\]\(([^)]+)\)/g;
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
  if (npmExecPath && fs.existsSync(npmExecPath)) {
    execFileSync(process.execPath, [npmExecPath, ...args], {
      cwd: ROOT,
      stdio: "inherit",
    });
    return;
  }
  const cmd = process.platform === "win32" ? "npm.cmd" : "npm";
  execFileSync(cmd, args, { cwd: ROOT, stdio: "inherit" });
}

function listRepoFiles(rootDir = ROOT) {
  const out = execFileSync(
    "git",
    ["ls-files", "-co", "--exclude-standard", "-z"],
    { cwd: rootDir, encoding: "utf8" },
  );
  return out
    .split("\0")
    .filter((rel) => rel && !rel.startsWith(".worktrees/"));
}

function findBrokenDocLinks(markdown, baseDir) {
  const broken = [];
  for (const match of markdown.matchAll(MD_LINK_RE)) {
    const rawTarget = match[1].trim();
    if (
      !rawTarget ||
      rawTarget.startsWith("http://") ||
      rawTarget.startsWith("https://") ||
      rawTarget.startsWith("#") ||
      rawTarget.startsWith("mailto:")
    ) {
      continue;
    }
    const cleanRel = rawTarget.split("#")[0].split("?")[0];
    if (!cleanRel) continue;
    const resolved = path.resolve(baseDir, cleanRel);
    if (!fs.existsSync(resolved)) {
      broken.push(rawTarget);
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
  const match = CREDENTIAL_RE.exec(buf.toString("utf8"));
  return match ? match[0].slice(0, 12) + "..." : null;
}

function scanRepoCredentials(rootDir = ROOT, files = listRepoFiles(rootDir)) {
  const hits = [];
  for (const rel of files) {
    if (rel.startsWith(".worktrees/")) continue;
    const full = path.join(rootDir, rel);
    let stat;
    try {
      stat = fs.lstatSync(full);
    } catch {
      continue;
    }
    if (!stat.isFile() || stat.size > MAX_SCAN_BYTES) continue;
    const hit = scanBufferForCredentials(fs.readFileSync(full));
    if (hit) hits.push(`${rel} (${hit})`);
  }
  return hits;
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
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });

  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === "object" && addr.port > 0, "verify real-run: failed to bind ephemeral port");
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
    assert.equal(typeof JSON.parse(lan.body), "object", "verify real-run: /api/sync/lan must return JSON object");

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
  } finally {
    await lanSync.stop().catch(() => {});
    if (typeof server.closeAllConnections === "function") {
      server.closeAllConnections();
    }
    await new Promise((resolve) => server.close(resolve));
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
    gitattributes.includes("* text=auto eol=lf"),
    "verify mechanical: .gitattributes must contain `* text=auto eol=lf`",
  );

  const gitignore = fs.readFileSync(path.join(rootDir, ".gitignore"), "utf8");
  assert.ok(
    gitignore.includes(".worktrees/"),
    "verify mechanical: .gitignore must ignore `.worktrees/`",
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
      ["tests", () => runNpm(["test"])],
      ["build", () => runNpm(["run", "build:web"])],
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
