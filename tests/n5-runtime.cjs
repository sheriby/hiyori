// Check the same N5 source the application loads, independently of the authoring preview.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "..");
const index = fs.readFileSync(path.join(root, "index.html"), "utf8");
const files = Array.from(index.matchAll(/src="data\/(.+?)\.js"/g), m => m[1]);
const read = name => fs.readFileSync(path.join(root, "data", name + ".js"), "utf8");
const source = files.slice(files.indexOf("words"),files.indexOf("passages")).map(read).join("\n");
const count = vm.runInNewContext(source + "\nN5_LESSONS.length");
assert.equal(count,24,"N5 正式课程应包含 24 课");
const state = vm.runInNewContext(source+"\n({PLAN,N5_GRAMMAR,STORIES,N5_LESSONS})");
assert.equal(state.N5_GRAMMAR.length,108);
assert.equal(state.STORIES.length,144);
for(const [i,groups] of state.PLAN.entries())for(const [words,grammar] of groups){
  assert.ok(words.length && grammar.length, "空学习项 "+i);
  for(const g of grammar)assert.equal(g<108,i<24);
}
