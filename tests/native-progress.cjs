const assert = require("node:assert/strict");
const { nativeProgress } = require("../mobile/progress.ts");
(async () => {
  const writes = [];
  const key = "hiyori-progress-2";
  const legacy = {getItem: () => "old"};
  const store = await nativeProgress({
    load: async () => ({[key]:"new"}),
    write: async patch => {writes.push(patch);},
  }, legacy);
  assert.equal(store.getItem(key), "new");
  assert.equal(store.getItem(key+"-manual"), "old");
  store.setItem(key+"-previous", "new");
  store.setItem(key, "updated");
  await store.flush();
  assert.deepEqual(writes, [{[key+"-previous"]:"new", [key]:"updated"}]);
  const failed = await nativeProgress({
    load: async () => ({}),
    write: async () => {throw Error("disk full");},
  }, legacy);
  failed.setItem(key, "unwritten");
  await assert.rejects(failed.flush(), /disk full/);
  assert.throws(() => failed.setItem(key, "another"), /disk full/);
})();
