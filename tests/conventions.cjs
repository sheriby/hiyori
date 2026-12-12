const assert = require("node:assert/strict");
const { validCommit, validRelease } = require("../scripts/conventions.cjs");

for (const message of [
  "fix(audio): 修复课文首句播放",
  "docs: 更新安装步骤",
  "feat(api)!: 删除旧接口\n\nBREAKING CHANGE: 请使用新版查询接口",
]) assert.ok(validCommit(message), message);
for (const message of [
  "修改", "WIP", "fix(ui): 修复。", "other: fix", "feat(audio): ",
  "fix: " + "词".repeat(68), "feat!: 改动接口", "chore: WIP",
]) assert.ok(!validCommit(message), message);
const release = {
  tag: "v1.2.3-beta.1", version: "1.2.3-beta.1", lockVersion: "1.2.3-beta.1",
  android: 'versionName "1.2.3-beta.1"', notes: "# v1.2.3-beta.1\n\n## 下载\n\n## 破坏性变更\n无",
  changelog: "## [1.2.3-beta.1] - 2026-12-13",
};
assert.ok(validRelease(release));
for (const key of Object.keys(release))
  assert.ok(!validRelease({ ...release, [key]: "" }), key);
console.log("Commit and release conventions OK");

const { readFileSync } = require("node:fs");
const manual = readFileSync(".github/workflows/android-apk.yml", "utf8");
assert.match(manual, /^  workflow_dispatch:/m);
assert.match(manual, /github.ref == 'refs\/heads\/main'/);
assert.match(manual, /actions\/upload-artifact@[a-f0-9]{40} # v7\b/);
assert.doesNotMatch(manual, /contents: write|gh release|git tag|^  push:/m);
for (const workflow of [manual, readFileSync(".github/workflows/release.yml", "utf8")]) {
  assert.match(workflow, /bash scripts\/sign-apk.sh/);
}
const signing = readFileSync("scripts/sign-apk.sh", "utf8");
assert.match(signing, /build-tools\/36\.0\.0\/apksigner/);
assert.match(manual, /cache: gradle/);
