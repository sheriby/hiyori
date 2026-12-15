const { createHash } = require("node:crypto");
const { compile, annotate } = require("./n5-manuscripts.cjs");
const { voiceKeyFor } = require("../data/course-meta.js");

// Logical IDs follow the lesson/theme. Physical IDs follow the annotated text.
// Identical sentences share files across exercises.
function recordings({ themes, lessons, reviews } = compile()) {
  const map = {};
  const clips = new Map();
  function add(id, text, role) {
    const voice = role ? voiceKeyFor(role) : "reader";
    if (voice == null) throw Error("Unknown speaker: " + role);
    const jp = annotate(text);
    const hash = createHash("sha256").update(jp).digest("hex");
    const key = "s" + parseInt(hash.slice(0, 10), 16) + "-" + parseInt(hash.slice(10, 16), 16);
    if (clips.has(key) && clips.get(key) !== jp) throw Error("Hash collision: " + key);
    clips.set(key, jp);
    map[id] = [key, voice];
  }
  function questions(i, n, paper) {
    paper.questions.forEach((q, k) =>
      q.turns?.forEach(({ jp, role }, j) => add("t" + ((6 * i + n) * 20 + k) + "-" + j, jp, role)),
    );
  }
  (themes || []).forEach((theme, t) => {
    theme.pages.forEach((page, p) => {
      (page.clips || []).forEach(([jp], k) => add(`th${t}-${p}-${k}`, jp));
      (page.audioItems || []).forEach(([, kana], k) => add(`th${t}-${p}-a${k}`, kana));
    });
  });
  lessons.forEach((lesson, i) => {
    lesson.dialogues.forEach((d, n) => {
      const c = i * 6 + n;
      d.lines.forEach(([role, jp], j) => add("s" + c + "-" + j, jp, role));
      d.rules.forEach((r, k) => r.examples.forEach(([jp], j) => add("e" + c + "-" + k + "-" + j, jp)));
      questions(i, n, d);
    });
    lesson.reading.blocks
      .flatMap((b) => b.lines)
      .forEach((jp, j) => add("s" + (6 * i + 4) + "-" + j, jp));
    lesson.speaking.turns.forEach((t, j) => {
      add("s" + (6 * i + 5) + "-" + 2 * j, t.ask, t.role);
      add("s" + (6 * i + 5) + "-" + (2 * j + 1), t.answerText, t.role === "心羽" ? "柚叶" : "心羽");
    });
    questions(i, 4, lesson.exam);
  });
  reviews.forEach((r, i) => questions(i, 5, r));
  return { map, clips };
}

module.exports = { recordings };
