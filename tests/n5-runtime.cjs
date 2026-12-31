// Check the same N5 source the application loads, independently of the authoring preview.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "..");
const index = fs.readFileSync(path.join(root, "index.html"), "utf8");
const files = Array.from(index.matchAll(/src="data\/(.+?)\.js"/g), m => m[1]);
const read = name => fs.readFileSync(path.join(root, "data", name + ".js"), "utf8");
const bootFiles = files.slice(files.indexOf("words"), files.indexOf("voices"));
const source = [...bootFiles, "n5-content"].map(read).join("\n");
const count = vm.runInNewContext(source + "\nN5_LESSONS.length");
assert.equal(count,24,"N5 正式课程应包含 24 课");
const state = vm.runInNewContext(source+"\n({PLAN,N5_GRAMMAR,STORIES,N5_LESSONS,N5_AUDIO,N5_CUES,N5_THEMES,N5_PAPERS,N5_REVIEWS})");
assert.equal(state.N5_GRAMMAR.length,81);
assert.equal(state.STORIES.length,144);
assert.equal(state.N5_PAPERS.length,24);
assert.equal(state.N5_REVIEWS.length,8);
for (const [i, paper] of state.N5_PAPERS.entries()) {
  assert.deepEqual(Array.from(paper.readingRange || []), [6, 8], `N5_PAPERS[${i}] readingRange`);
  assert.ok(Array.isArray(paper.blocks) && paper.blocks.length >= 1, `N5_PAPERS[${i}] blocks`);
  for (let k = 6; k <= 8; k++) assert.ok(!paper.questions[k]?.turns, `N5_PAPERS[${i}] Q${k+1} should be reading, not audio`);
  for (let k = 9; k <= 12; k++) assert.ok(paper.questions[k]?.turns?.length, `N5_PAPERS[${i}] Q${k+1} should be audio`);
}
for (const [i, rev] of state.N5_REVIEWS.entries()) {
  assert.deepEqual(Array.from(rev.readingRange || []), [0, 3], `N5_REVIEWS[${i}] readingRange`);
  assert.ok(Array.isArray(rev.blocks) && rev.blocks.length >= 1, `N5_REVIEWS[${i}] blocks`);
  for (let k = 0; k <= 3; k++) assert.ok(!rev.questions[k]?.turns, `N5_REVIEWS[${i}] Q${k+1} should be reading, not audio`);
  for (let k = 4; k <= 7; k++) assert.ok(rev.questions[k]?.turns?.length, `N5_REVIEWS[${i}] Q${k+1} should be audio`);
}
// Forbid duplicate inline kana ruby parens or leaked Chinese gloss parens in compiled N5 v4 text
const badKanaParenRe = /[（(][ぁ-んァ-ヴー]+[）)]/;
const badCnParenRe = /[（(](?:酒店|留言板|公寓|服务台|展区|大厅|拖鞋|海报|拉杆|\{酒\|さけ\}\{店\|みせ\})[）)]|[（(][^）)]*[们这那为对欢进关开闭长说听读买卖问请谢馆车书电门习场实动时气间][^）)]*[）)]/;
const checkNoDirtyParens = (where, text) => {
  if (!text) return;
  assert.ok(!badKanaParenRe.test(text), `${where} contains inline kana paren: ${text}`);
  assert.ok(!badCnParenRe.test(text), `${where} contains Chinese gloss paren: ${text}`);
};
for (const [si, st] of state.STORIES.entries()) {
  (st.lines || []).forEach(([jp], li) => checkNoDirtyParens(`STORIES[${si}].lines[${li}]`, jp));
  (st.sources || []).forEach((src, bi) => (src.headings || []).forEach((h, hi) => checkNoDirtyParens(`STORIES[${si}].sources[${bi}].h${hi}`, h)));
  (st.tasks || []).forEach((q, qi) => (q.turns || []).forEach((t, ti) => checkNoDirtyParens(`STORIES[${si}].tasks[${qi}].t${ti}`, t.jp)));
}
for (const [pi, p] of state.N5_PAPERS.entries()) {
  (p.blocks || []).forEach((b, bi) => {
    (b.headings || []).forEach((h, hi) => checkNoDirtyParens(`N5_PAPERS[${pi}].b${bi}.h${hi}`, h));
    (b.lines || []).forEach((l, li) => checkNoDirtyParens(`N5_PAPERS[${pi}].b${bi}.l${li}`, l));
  });
  (p.questions || []).forEach((q, qi) => (q.turns || []).forEach((t, ti) => checkNoDirtyParens(`N5_PAPERS[${pi}].q${qi}.t${ti}`, t.jp)));
}
for (const [ri, r] of state.N5_REVIEWS.entries()) {
  (r.blocks || []).forEach((b, bi) => {
    (b.headings || []).forEach((h, hi) => checkNoDirtyParens(`N5_REVIEWS[${ri}].b${bi}.h${hi}`, h));
    (b.lines || []).forEach((l, li) => checkNoDirtyParens(`N5_REVIEWS[${ri}].b${bi}.l${li}`, l));
  });
  (r.questions || []).forEach((q, qi) => (q.turns || []).forEach((t, ti) => checkNoDirtyParens(`N5_REVIEWS[${ri}].q${qi}.t${ti}`, t.jp)));
}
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
