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
// Every generated topic audioMap clip must be reachable in rendered topic HTML.
const sandbox = {
  route: "topic", part: 0, showRuby: true, db: { topics: [] }, location: { hash: "#topic/0" },
  HIYORI_META: require("../data/course-meta.js"),
  esc: (s) => String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c])),
  pad: (n) => String(n).padStart(2, "0"),
  link: (t, h, c) => `<a href="#${h}" class="${c || ""}">${t}</a>`,
  btn: (t, a, c) => `<button data-do="${a}" class="${c || ""}">${t}</button>`,
  icon: (k) => `<i class="ico-${k}"></i>`,
  aud: (id, l) => `<button data-do="audio:${id}">${l}</button>`,
  mixedText: (s) => String(s || ""), passageText: (s) => String(s || ""), ruby: (s) => String(s || ""),
  star: () => "", coverStyle: () => "", stepUrl: () => "", episodes: () => [],
  stopSound: () => {}, render: () => {}, toast: () => {}, activity: () => {}, save: () => {},
};
vm.runInNewContext(source + "\n" + read("n5-study") + "\n;globalThis.__check = { N5_THEMES, N5Study };", sandbox);
const { N5_THEMES, N5Study } = sandbox.__check;
for (let ti = 0; ti < N5_THEMES.length; ti++) {
  for (let pi = 0; pi < N5_THEMES[ti].pages.length; pi++) {
    N5Study.topic(ti);
    N5Study.topicAct("topic-page", pi);
    const html = N5Study.topic(ti);
    for (const [key, id] of Object.entries(N5_THEMES[ti].pages[pi].audioMap || {})) {
      assert.ok(html.includes(`data-do="audio:${id}"`), `专题 T0${ti + 1} P${pi + 1} 音频未接入前端: ${key} (${id})`);
    }
  }
}
