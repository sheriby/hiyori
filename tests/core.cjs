const assert = require("node:assert/strict");
const { resumeSection } = require("../core/sections.ts");
assert.equal(resumeSection(6), 0);
const group = { active: 5, passed: [0], sessions: { 1: { pos: 2 }, 5: { flip: true } } };
assert.equal(resumeSection(6, group), 1);
group.sessions[5].phase = "read";
assert.equal(resumeSection(6, group), 5);
assert.equal(resumeSection(3, group), 1);
assert.equal(resumeSection(1, group), -1);
