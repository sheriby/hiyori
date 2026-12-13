// Launch a separate QA build first. This exercises navigation and modifies QA progress.
const { execFileSync } = require("node:child_process");
const assert = require("node:assert/strict");
const cycle = require("./soak.cjs");
const adb = (...args) => execFileSync("adb", ["-e", ...args], { encoding: "utf8" }).trim();

async function run(port) {
  const [page] = await (await fetch("http://127.0.0.1:" + port + "/json/list")).json();
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0;
  async function call(method, params = {}) {
    return new Promise((resolve, reject) => {
      ws.onclose = () => reject(Error("QA WebView disconnected"));
      ws.onmessage = event => {
        const message = JSON.parse(event.data);
        if (message.id !== id) return;
        const error = message.error || message.result.exceptionDetails;
        if (error) reject(Error(JSON.stringify(error)));
        else resolve(message.result);
      };
      ws.send(JSON.stringify({ method, id: ++id, params }));
    });
  }
  try {
    await new Promise((resolve, reject) => {
      ws.onopen = resolve;
      ws.onerror = reject;
    });
    let initial;
    for (let n = 10; n <= Number(process.env.CYCLES || 100); n += 10) {
      await call("Runtime.evaluate", {
        expression: `(async () => {
          window.soakLookup = q => offlineLookup(new URLSearchParams({q}));
          for (let i = 0; i < 10; i++) await (${cycle})(i);
        })()`,
        awaitPromise: true,
      });
      await call("HeapProfiler.collectGarbage");
      const { usedSize } = await call("Runtime.getHeapUsage");
      const { nodes, jsEventListeners } = await call("Memory.getDOMCounters");
      console.log({ n, usedSize, nodes, jsEventListeners });
      initial ??= { usedSize, nodes, jsEventListeners };
      assert.ok(usedSize < initial.usedSize + 16 * 1048576);
      assert.ok(nodes < initial.nodes + 1000);
      assert.ok(jsEventListeners < initial.jsEventListeners + 100);
    }
  } finally {
    ws.close();
  }
}
const pid = adb("shell", "pidof", "app.hiyori.study.qa");
assert.match(pid, /^\d+$/);
const port = adb("forward", "tcp:0", "localabstract:webview_devtools_remote_" + pid);
run(port).finally(() => adb("forward", "--remove", "tcp:" + port));
