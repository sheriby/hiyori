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
const state = vm.runInNewContext(source+"\n({PLAN,N5_GRAMMAR,STORIES,N5_LESSONS,N5_AUDIO,N5_CUES,N5_THEMES})");
assert.equal(state.N5_GRAMMAR.length,81);
assert.equal(state.STORIES.length,144);
for(const [i,groups] of state.PLAN.entries())for(const [words,grammar] of groups){
  assert.ok(words.length, "空词卡项 "+i);
  for(const g of grammar)assert.equal(g<81,i<24);
}
// Verify N5_CUES have real zero-beginner hints without bare backticks or empty cross-reference stubs
for (const [idx, cue] of state.N5_CUES.entries()) {
  assert.ok(cue[2] && cue[2].length >= 10, `N5_CUES[${idx}] 过短`);
  assert.ok(!cue[2].includes("`"), `N5_CUES[${idx}] 含裸反引号`);
  assert.ok(!/^（对照\s*专题/.test(cue[2]), `N5_CUES[${idx}] 为空壳专题跳转`);
}
// Verify P0-3 fix: no broken 17{日|ひ} or standalone は・へ・を theme clips
const themesJson = JSON.stringify(state.N5_THEMES);
assert.ok(!/1[79]\{日\|ひ\}|2[79]\{日\|ひ\}/.test(themesJson), "T02 日期不应错标为 {日|ひ}");
assert.ok(!themesJson.includes('"jp":"は・へ・を"'), "T01 不应将孤立 は・へ・を 作为 TTS 朗读词条");
// Every generated topic audioMap clip must be reachable in rendered topic HTML.
vm.runInThisContext(source, { filename: "n5-runtime-globals.js" });
const { renderTopicBlocks } = require("../src/utils/studyPackFormat.ts");
const fmt = {
  esc: (s) => String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c])),
  mixedText: (s) => String(s || ""),
  passageText: (s) => String(s || ""),
  ruby: (s) => String(s || ""),
  aud: (id, l) => `<button data-do="audio:${id}">${l}</button>`,
  icon: (k) => `<i class="ico-${k}"></i>`,
};
const { N5_THEMES } = state;
for (let ti = 0; ti < N5_THEMES.length; ti++) {
  for (let pi = 0; pi < N5_THEMES[ti].pages.length; pi++) {
    const html = renderTopicBlocks(N5_THEMES[ti].pages[pi], fmt);
    for (const [key, id] of Object.entries(N5_THEMES[ti].pages[pi].audioMap || {})) {
      assert.ok(html.includes(`data-do="audio:${id}"`), `专题 T0${ti + 1} P${pi + 1} 音频未接入前端: ${key} (${id})`);
    }
  }
}
