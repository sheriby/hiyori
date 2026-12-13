const assert = require("node:assert/strict");
const { audioIndex } = require("../mobile/audio-index.ts");
(async () => {
  let calls = 0;
  const index = audioIndex(["local"], async () => {
    if (++calls === 1) throw Error("offline storage");
    return { lesson: "/files/lesson" };
  }, path => "device:" + path);
  assert.equal(index.source("local"), "local");
  assert.equal(calls, 0);
  await assert.rejects(index.source("lesson"), /offline storage/);
  assert.deepEqual(await Promise.all([index.source("lesson"), index.source("unknown")]),
    ["device:/files/lesson", null]);
  assert.equal(calls, 2);
  assert.equal(index.source("lesson"), "device:/files/lesson");
  index.clear();
  assert.equal(await index.source("lesson"), "device:/files/lesson");
  assert.equal(calls, 3);
})();
