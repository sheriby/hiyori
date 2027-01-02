// Unit tests for scripts/verify.cjs mechanical rules (doc-link sync, secret scanning, and runMechanical).
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  listRepoFiles,
  findBrokenDocLinks,
  scanBufferForCredentials,
  scanRepoCredentials,
  runMechanical,
} = require("../scripts/verify.cjs");

function makeRepoFixture(dir) {
  execFileSync("git", ["init", "-q"], { cwd: dir });
  fs.mkdirSync(path.join(dir, "docs"), { recursive: true });
  fs.writeFileSync(path.join(dir, "docs", "exists.md"), "# ok\n", "utf8");
  fs.writeFileSync(path.join(dir, "docs", "with space.md"), "# space\n", "utf8");
  fs.writeFileSync(path.join(dir, ".gitattributes"), "* text=auto eol=lf\n", "utf8");
  fs.writeFileSync(path.join(dir, ".gitignore"), ".worktrees/\n", "utf8");
  for (const name of ["COPY.md", "GRILL.md", "LEAD.md", "REVIEW.md", "MISSIONS.md"]) {
    fs.writeFileSync(path.join(dir, name), `# ${name}\n`, "utf8");
  }
  fs.writeFileSync(
    path.join(dir, "AGENTS.md"),
    [
      "# AGENTS",
      "[ok](docs/exists.md)",
      '[titled](docs/exists.md "Guide Title")',
      "[spaced](<docs/with space.md>)",
      "[anchor](docs/exists.md#section)",
      "[ext](https://example.com/path)",
      "[local-hash](#heading)",
      "Inline code `[not-a-link](docs/missing-inline.md)` must be ignored.",
      "```md",
      "[not-a-link-fence](docs/missing-fence.md)",
      "```",
    ].join("\n"),
    "utf8",
  );
  execFileSync("git", ["add", "-A"], { cwd: dir });
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hiyori-verify-test-"));
try {
  // 1. Markdown link parsing: ignores fenced/inline code, supports angle brackets & titles, catches broken links.
  makeRepoFixture(tmp);
  assert.deepEqual(
    findBrokenDocLinks(fs.readFileSync(path.join(tmp, "AGENTS.md"), "utf8"), tmp),
    [],
  );
  assert.deepEqual(
    findBrokenDocLinks(
      '[ok](docs/exists.md "Title")\n[bad](docs/nope.md "Title")\n[bad-space](<docs/no file.md>)',
      tmp,
    ),
    ["docs/nope.md", "docs/no file.md"],
  );

  // 2. Credential scanner returns rule name only (never echoes secret prefix) and skips binary data.
  const fakeGh = "ghp_" + "A1b2C3".repeat(6);
  const fakeAws = "AKIA" + "0123456789ABCDEF";
  const fakePem = "-----BEGIN " + "RSA PRIVATE KEY-----";
  assert.equal(scanBufferForCredentials(Buffer.from(`token=${fakeGh}`)), "github-token");
  assert.equal(scanBufferForCredentials(Buffer.from(`key=${fakeAws}`)), "aws-access-key");
  assert.equal(scanBufferForCredentials(Buffer.from(fakePem)), "private-key");
  assert.equal(scanBufferForCredentials(Buffer.from("plain text without secrets")), null);
  assert.equal(scanBufferForCredentials(Buffer.from(`\0${fakeGh}`)), null);

  // 3. Full runMechanical() + real `git ls-files` path passes on clean repo and skips `.worktrees/`.
  fs.mkdirSync(path.join(tmp, ".worktrees", "dev1"), { recursive: true });
  fs.writeFileSync(path.join(tmp, ".worktrees", "dev1", "leak.txt"), fakeGh, "utf8");
  const listed = listRepoFiles(tmp);
  assert.ok(listed.includes("AGENTS.md"), "listRepoFiles must include tracked AGENTS.md");
  assert.ok(!listed.some((f) => f.startsWith(".worktrees/")), "listRepoFiles must exclude .worktrees/");
  assert.deepEqual(
    scanRepoCredentials(tmp, [".worktrees\\dev1\\leak.txt", "AGENTS.md"]),
    [],
  );
  runMechanical(tmp);

  // 4. Non-worktree credential leak is caught via real listRepoFiles and never echoes secret bytes.
  const leakPath = path.join(tmp, "bad.txt");
  fs.writeFileSync(leakPath, fakeAws, "utf8");
  const hits = scanRepoCredentials(tmp);
  assert.deepEqual(hits, ["bad.txt [aws-access-key]"]);
  assert.ok(!hits[0].includes("AKIA"), "credential report must never echo secret characters");
  assert.throws(() => runMechanical(tmp), /potential credential/);
  fs.unlinkSync(leakPath);

  // 5. Missing workflow file fails runMechanical.
  fs.unlinkSync(path.join(tmp, "REVIEW.md"));
  assert.throws(() => runMechanical(tmp), /missing required workflow file REVIEW\.md/);
  fs.writeFileSync(path.join(tmp, "REVIEW.md"), "# REVIEW.md\n", "utf8");

  // 6. Commented-out .gitattributes / .gitignore lines must fail runMechanical.
  fs.writeFileSync(path.join(tmp, ".gitattributes"), "# * text=auto eol=lf\n", "utf8");
  assert.throws(() => runMechanical(tmp), /\.gitattributes/);
  fs.writeFileSync(path.join(tmp, ".gitattributes"), "* text=auto eol=lf\n", "utf8");

  fs.writeFileSync(path.join(tmp, ".gitignore"), "# .worktrees/\n", "utf8");
  assert.throws(() => runMechanical(tmp), /\.gitignore/);
  fs.writeFileSync(path.join(tmp, ".gitignore"), ".worktrees/\n", "utf8");

  // 7. Broken link in AGENTS.md fails runMechanical.
  fs.appendFileSync(path.join(tmp, "AGENTS.md"), "\n[broken](docs/does-not-exist.md)\n", "utf8");
  assert.throws(() => runMechanical(tmp), /broken relative link/);

  // 8. Deleted-on-disk indexed file (ENOENT) is tolerated without crashing.
  assert.deepEqual(scanRepoCredentials(tmp, ["deleted-file.txt"]), []);

  console.log("Verify gate mechanical rules OK");
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
