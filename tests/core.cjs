const assert = require("node:assert/strict");
const { resumeSection } = require("../core/sections.ts");
assert.equal(resumeSection(6), 0);
const group = { active: 5, passed: [0], sessions: { 1: { pos: 2 }, 5: { flip: true } } };
assert.equal(resumeSection(6, group), 1);
group.sessions[5].phase = "read";
assert.equal(resumeSection(6, group), 5);
assert.equal(resumeSection(3, group), 1);
assert.equal(resumeSection(1, group), -1);

const { openProgress, migrateV2ToV3 } = require("../core/progress.ts");
const disk = new Map();
let quota = false;
const open = () => openProgress(() => ({
  getItem: k => disk.get(k) ?? null,
  setItem(k, v) { if (quota) throw Error("quota"); disk.set(k, v); }
}), "test");
disk.set("test", JSON.stringify({version:1, stars:["w0"]}));
const a = open(), stale = open();
assert.equal(a.state.version, 2);
assert.equal(a.save(), true);
assert.equal(JSON.parse(disk.get("test")).catalogue,2);
assert.equal(stale.save(), false);
assert.equal(stale.conflict, true);
a.state.stars.push("g1");
quota = true;
assert.equal(a.save(), false);
quota = false;
assert.deepEqual(open().state.stars, ["w0"]);
assert.equal(a.save(), true);
assert.equal(JSON.parse(disk.get("test")).catalogue,2);
assert.equal(a.backup(), true);
disk.set("test", disk.get("test").replace("w0", "w1"));
const broken = open();
assert.equal(broken.readOnly, true);
assert.equal(broken.save(), false);
assert.equal(broken.restore("manual"), true);
assert.deepEqual(open().state.stars, ["w0", "g1"]);
disk.set("test", "{");
assert.equal(open().restore("previous"), true);
assert.deepEqual(open().state.stars, ["w0"]);
disk.set("test", '{"version":99}');
assert.equal(open().restore("manual"), false);
assert.equal(disk.get("test"), '{"version":99}');
for (const bad of [{stars:["w42"]}, {history:{0:{i:7}}}, {review:{100:{}}}, {groups:{0:{sessions:{0:{quiz:{}}},passed:[]}}}]) {
  disk.set("test", JSON.stringify(bad));
  assert.equal(openProgress(() => ({getItem: k => disk.get(k)}), "test",
    { w:1, g:1, l:1, sections:[1], lines:[2] }).readOnly, true);
}
disk.set("test", JSON.stringify({stars:["p0-0","l0-0","s0-0"]}));
assert.equal(openProgress(() => ({getItem: k => disk.get(k)}), "test",
  {w:1,g:1,l:1,sections:[1],lines:{s:[1],p:[1],l:[1]}}).readOnly, false);

// Progress v2 -> v3 migration preserves word/grammar/kana progress while isolating N5 v2 lessons.
const mDisk = new Map();
const mStore = () => ({ getItem: k => mDisk.get(k) ?? null, setItem: (k, v) => mDisk.set(k, v) });
const v2 = openProgress(mStore, "p2");
v2.state.stars.push("w5", "g3", "s0-0", "l1", "l24");
v2.state.done.push(0, 1, 24);
v2.state.heard.push("k0-0");
v2.state.groups[0] = { passed: [0, 1], sessions: {} };
v2.state.groups[24] = { passed: [0], sessions: {} };
v2.save();
assert.equal(migrateV2ToV3(mStore, "p2", "p3"), true);
const v3 = openProgress(mStore, "p3");
assert.deepEqual(v3.state.stars, ["w5", "g3", "l24"]);
assert.deepEqual(v3.state.done, [24]);
assert.deepEqual(v3.state.heard, ["k0-0"]);
assert.ok(!v3.state.groups[0] && v3.state.groups[24]);
assert.deepEqual(v3.state.topics, []);
