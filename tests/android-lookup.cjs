// Forward the test WebView's devtools socket to localhost:19237 before running.
const assert = require("node:assert/strict");
const { query } = require("../scripts/search.cjs");
const words = require("node:vm").runInNewContext(
  require("node:fs").readFileSync("data/words.js", "utf8") + "\nN5_WORDS",
);
const params = [
  "看", "食べなかった", "taberu", "天気", "天气", "すげえ", "勉強しました",
  "わかんない", "何してんの", "は", "を", "へ", "〇〇不存在", "xyzzy",
  ...words.map(([word]) => word),
].map(q => new URLSearchParams({ q }).toString());
params.push("id=1358280", "id=2029090", "id=1050590", "id=0", "id=invalid");

async function main() {
  const response = await fetch("http://127.0.0.1:19237/json/list");
  const [target] = await response.json();
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  const timeout = setTimeout(() => socket.close(), 60000);
  try {
    await new Promise((resolve, reject) => {
      socket.onopen = resolve;
      socket.onerror = reject;
    });
    for (let i = 0; i < params.length; i += 8) {
      const batch = params.slice(i, i + 8);
      const expression = 'Capacitor.isPluginAvailable("OfflineDictionary") && Promise.all(' +
        JSON.stringify(batch) + '.map(p => window.offlineLookup(new URLSearchParams(p))))';
      const result = await new Promise((resolve, reject) => {
        socket.onclose = () => reject(Error("Test WebView disconnected"));
        socket.onmessage = ({ data }) => {
          const message = JSON.parse(data);
          if (message.id === 1) resolve(message.result.result);
        };
        socket.send(JSON.stringify({
          id: 1, method: "Runtime.evaluate",
          params: { expression, awaitPromise: true, returnByValue: true },
        }));
      });
      assert.ok(Array.isArray(result.value), result.description || "Native dictionary required");
      batch.forEach((value, index) => {
        const expected = query(new URL("https://localhost/?" + value));
        assert.deepEqual(result.value[index], JSON.parse(JSON.stringify(expected)), decodeURIComponent(value));
      });
    }
    console.log(params.length, "Android dictionary results match desktop");
  } finally {
    clearTimeout(timeout);
    socket.close();
  }
}
main();
