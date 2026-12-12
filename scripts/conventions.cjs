const fs = require("node:fs");
const { execFileSync } = require("node:child_process");

function validCommit(message) {
  const title = message.split(/\r?\n/, 1)[0];
  const parts = /^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(?:\([a-z0-9._/-]+\))?(!?): (\S.*)$/.exec(title);
  if (!parts || [...title].length > 72 || /[。.\s]$/.test(title)) return false;
  if (/^(wip|fix bug|update code|修改|提交)$/i.test(parts[3])) return false;
  return !!parts[2] === /^BREAKING CHANGE: \S/m.test(message);
}

function validRelease({ tag, version, lockVersion, android, notes, changelog }) {
  return /^v\d+\.\d+\.\d+(?:-beta\.[1-9]\d*)?$/.test(tag)
    && tag === "v" + version && version === lockVersion
    && android.match(/^\s*versionName\s+"([^"]+)"/m)?.[1] === version
    && notes.trimStart().split(/\r?\n/)[0] === "# " + tag
    && /^## 下载$/m.test(notes) && /^## 破坏性变更$/m.test(notes)
    && changelog.split(/\r?\n/).some(line => line.startsWith("## [" + version + "] - "));
}

module.exports = { validCommit, validRelease };
if (require.main === module) {
  const [mode, value] = process.argv.slice(2);
  const read = file => fs.readFileSync(file, "utf8");
  if (mode === "release") {
    if (!/^v[\d.]+(?:-beta\.\d+)?$/.test(value)) throw Error("无效版本标签");
    const lock = require("../package-lock.json");
    const valid = validRelease({
      tag: value, version: require("../package.json").version,
      lockVersion: lock.version === lock.packages[""].version ? lock.version : "",
      android: read("android/app/build.gradle"),
      notes: read("docs/releases/" + value + ".md"),
      changelog: read("CHANGELOG.md"),
    });
    if (!valid) throw Error("请检查版本、发布说明和更新日志");
  } else if (mode === "commits") {
    const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
    const range = value || "HEAD";
    if (!/^(HEAD|[a-f0-9]{7,40})(?:\.\.(?:HEAD|[a-f0-9]{7,40}))?$/.test(range))
      throw Error("请传入提交 SHA 或 base..head");
    const commits = range.includes("..") ? git("rev-list", "--no-merges", range).split("\n").filter(Boolean) : [range];
    for (const sha of commits) {
      const message = git("show", "-s", "--format=%B", sha);
      if (!validCommit(message)) throw Error(sha + " 提交信息不符合规范，请查阅 CONTRIBUTING.md");
    }
  } else throw Error("Use commits or release");
}
