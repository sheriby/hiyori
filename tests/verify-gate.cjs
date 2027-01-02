// Unit tests for scripts/verify.cjs mechanical rules (doc-link sync & secret scanning).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  findBrokenDocLinks,
  scanBufferForCredentials,
  scanRepoCredentials,
} = require("../scripts/verify.cjs");

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hiyori-verify-test-"));
try {
  fs.mkdirSync(path.join(tmp, "docs"), { recursive: true });
  fs.writeFileSync(path.join(tmp, "docs", "exists.md"), "# ok\n", "utf8");

  const sampleDoc = [
    "[ok](docs/exists.md)",
    "[anchor](docs/exists.md#section)",
    "[ext](https://example.com/path)",
    "[local-hash](#heading)",
    "[missing](docs/nope.md)",
  ].join("\n");
  assert.deepEqual(findBrokenDocLinks(sampleDoc, tmp), ["docs/nope.md"]);

  const fakeGh = "ghp_" + "A1b2C3".repeat(6);
  const fakeAws = "AKIA" + "0123456789ABCDEF";
  const fakePem = "-----BEGIN " + "RSA PRIVATE KEY-----";
  assert.ok(scanBufferForCredentials(Buffer.from(`token=${fakeGh}`)));
  assert.ok(scanBufferForCredentials(Buffer.from(`key=${fakeAws}`)));
  assert.ok(scanBufferForCredentials(Buffer.from(fakePem)));
  assert.equal(scanBufferForCredentials(Buffer.from("plain text without secrets")), null);

  // Binary buffer containing NUL byte is skipped.
  assert.equal(scanBufferForCredentials(Buffer.from(`\0${fakeGh}`)), null);

  // `.worktrees/` entries must be ignored even if passed in the file list.
  fs.mkdirSync(path.join(tmp, ".worktrees", "dev1"), { recursive: true });
  fs.writeFileSync(path.join(tmp, ".worktrees", "dev1", "leak.txt"), fakeGh, "utf8");
  fs.writeFileSync(path.join(tmp, "clean.txt"), "hello", "utf8");
  assert.deepEqual(
    scanRepoCredentials(tmp, [".worktrees/dev1/leak.txt", "clean.txt"]),
    [],
  );

  // Non-worktree leaked file must be caught.
  fs.writeFileSync(path.join(tmp, "bad.txt"), fakeAws, "utf8");
  const hits = scanRepoCredentials(tmp, ["clean.txt", "bad.txt"]);
  assert.equal(hits.length, 1);
  assert.ok(hits[0].startsWith("bad.txt ("));

  console.log("Verify gate mechanical rules OK");
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
