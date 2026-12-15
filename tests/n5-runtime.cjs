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
assert.equal(state.N5_GRAMMAR.length,108);
assert.equal(state.STORIES.length,144);
for(const [i,groups] of state.PLAN.entries())for(const [words,grammar] of groups){
  assert.ok(words.length && grammar.length, "空学习项 "+i);
  for(const g of grammar)assert.equal(g<108,i<24);
}
// Verify all 27 N5 supplement grammar points (A1..A27 -> g81..g107) have clean prose, complete sentence, and bundled audio
const meta = require("../data/course-meta.js");
for (let g = 81; g < 108; g++) {
  const [label, desc, zh, jp] = state.N5_GRAMMAR[g];
  assert.ok(label && desc.length >= 15, `g${g} 摘要过短或为空`);
  assert.ok(!desc.includes("`") && !zh.includes("`"), `g${g} 含裸反引号`);
  assert.ok(!/[ぁ-んァ-ヶ]/.test(zh), `g${g} 译文混入日语假名: ${zh}`);
  const plainJp = jp.replace(/\{([^|{}]+)\|[^{}]+\}/g, "$1");
  assert.ok(plainJp.length >= 6, `g${g} 例句残缺: ${plainJp}`);
  const rec = state.N5_AUDIO["g" + g];
  assert.ok(Array.isArray(rec) && rec.length === 2, `g${g} 缺少 N5_AUDIO 映射`);
  const actor = meta.voiceDefaults[rec[1]] ?? rec[1];
  const mp3 = path.join(root, `assets/voices/${actor}/${rec[0]}.mp3`);
  assert.ok(fs.existsSync(mp3), `g${g} 音频文件不存在: ${mp3}`);
}
// Verify N5_CUES have real zero-beginner hints without bare backticks or empty cross-reference stubs
for (const [idx, cue] of state.N5_CUES.entries()) {
  assert.ok(cue[2] && cue[2].length >= 15, `N5_CUES[${idx}] 过短`);
  assert.ok(!cue[2].includes("`"), `N5_CUES[${idx}] 含裸反引号`);
  assert.ok(!/^（对照\s*专题/.test(cue[2]), `N5_CUES[${idx}] 为空壳专题跳转`);
}
// Verify P0-1 fix: prose bullet lines with ／ are preserved in notes (e.g. 22.3 すぎる 接续规则)
const rule22_3 = state.STORIES[21 * 6 + 2].rules[0];
assert.ok(rule22_3.notes.some((n) => n.includes("接续规则") && n.includes("二类动词")), "22.3 すぎる 接续规则说明不应被吞掉");
// Verify P0-3 fix: no broken 17{日|ひ} or standalone は・へ・を theme clips
const themesJson = JSON.stringify(state.N5_THEMES);
assert.ok(!/1[79]\{日\|ひ\}|2[79]\{日\|ひ\}/.test(themesJson), "T02 日期不应错标为 {日|ひ}");
assert.ok(!themesJson.includes('"jp":"は・へ・を"'), "T01 不应将孤立 は・へ・を 作为 TTS 朗读词条");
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
