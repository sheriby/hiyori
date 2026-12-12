// Synthesize only course materials, never arbitrary request text.
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { createInterface } = require("node:readline");
const root = path.resolve(__dirname, "..");
const python = path.join(root, ".voicevox/bin/python");
const pending = new Map();
let reader, idle, vocabulary, passages;
function start() {
  const child = spawn(python, [path.join(__dirname, "word-voice.py")], {
    stdio: ["pipe", "pipe", "inherit"],
  });
  const cleanup = () => {
    if (reader !== child) return;
    reader = undefined;
    clearTimeout(idle);
    for (const job of pending.values()) job.resolve();
    pending.clear();
  };
  child.once("error", cleanup);
  child.once("exit", cleanup);
  child.stdin.on("error", cleanup);
  createInterface({ input: child.stdout }).on("line", (key) => {
    if (reader !== child) return;
    pending.get(key)?.resolve();
    pending.delete(key);
    if (!pending.size)
      idle = setTimeout(() => child.stdin.end(), 90000).unref();
  });
  return child;
}
module.exports = function cache(file) {
  const match = /^assets\/voices\/([238])\/(w\d{4}|p\d{1,3}-[0-3])\.mp3$/.exec(
    file,
  );
  if (!match || !fs.existsSync(python)) return;
  const actor = Number(match[1]),
    clip = match[2];
  const key = actor + "/" + clip;
  let word;
  if (clip.startsWith("p")) {
    if (!passages) {
      const source = fs.readFileSync(
        path.join(root, "data/passages.js"),
        "utf8",
      );
      passages = require("node:vm").runInNewContext(source + "\nPASSAGES");
    }
    const [id, line] = clip.slice(1).split("-").map(Number);
    const text = passages[id]?.[line]?.[0];
    if (!text) return;
    const jp = text
      .replace(/\{([^|{}]+)\|[^{}]+\}/g, "$1")
      .replace(/[「」]/g, "");
    word = [jp, jp];
  } else {
    const id = Number(clip.slice(1));
    const startId = id >= 5000 ? 5000 : 2000;
    if (!vocabulary) {
      const source = fs.readFileSync(
        path.join(root, "data/advanced.js"),
        "utf8",
      );
      vocabulary = require("node:vm").runInNewContext(
        source + "\n({2000:N3_WORDS,5000:N2_WORDS})",
      );
    }
    word = vocabulary[startId][id - startId];
    if (!word) return;
  }
  if (pending.has(key)) return pending.get(key).promise;
  if (pending.size >= 30) return;
  clearTimeout(idle);
  if (!reader || reader.stdin.writableEnded) reader = start();
  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  pending.set(key, { resolve, promise });
  reader.stdin.write(JSON.stringify([actor, clip, word[0], word[1]]) + "\n");
  return promise;
};
