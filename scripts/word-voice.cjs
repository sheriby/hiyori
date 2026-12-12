// Synthesize only course materials, never arbitrary request text.
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { createInterface } = require("node:readline");
const root = path.resolve(__dirname, "..");
const python = path.join(root, ".voicevox/bin/python");
const pending = new Map();
const { styles, lookup, cacheClip } = require("./voice-data.cjs");
let reader, idle;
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
  const match = /^assets\/voices\/(\d+)\/(\w+(?:-\d+)?)\.mp3$/.exec(file);
  if (!match || !styles.has(match[1]) || !fs.existsSync(python)) return;
  const [, actor, clip] = match;
  const target = cacheClip(clip);
  const key = actor + "/" + target;
  const word = lookup(clip);
  if (!word) return;
  if (pending.has(key)) return pending.get(key).promise;
  if (pending.size >= 30) return;
  clearTimeout(idle);
  if (!reader || reader.stdin.writableEnded) reader = start();
  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  pending.set(key, { resolve, promise });
  reader.stdin.write(
    JSON.stringify([Number(actor), target, ...word, styles.get(actor)]) + "\n",
  );
  return promise;
};
