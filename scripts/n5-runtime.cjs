const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const { compile, annotate } = require("./n5-manuscripts.cjs");
const meta = require("../data/course-meta.js");

const data = (id) => fs.readFileSync(path.join(__dirname, "../data", id + ".js"), "utf8");

function buildRuntime() {
  const { themes, lessons, reviews, extra } = compile();
  const [words, additions, base] = vm.runInNewContext(
    data("words") +
      data("context") +
      require("./level-data.cjs")() +
      ";[N5_WORDS,ADDITIONS,N5_WORDS.length+levelData.reduce((n,l)=>n+l.spellings.length,0)]",
  );
  // Apply v3 spelling/reading overrides cleanly without shifting W IDs.
  for (const [id, row] of Object.entries(meta.n5WordOverrides)) {
    words[Number(id)] = row;
  }

  const start = base + additions.filter((row) => row[0] >= 0).length;
  const idx = (id) => (id.startsWith("W") ? Number(id.slice(1)) : start + Number(id.slice(1)) - 1);
  const lexicon = Object.fromEntries(words.map((w, i) => [i, w]));
  const extras = [];
  for (const { id, jp, kana, zh } of extra) {
    const row = [jp, kana, zh];
    lexicon[idx(id)] = row;
    extras[idx(id) - start] = [0, ...row];
  }

  const recordings = require("./n5-recordings.cjs").recordings({ themes, lessons, reviews }).map;
  const supplements = [];
  const grammarDoc = fs.readFileSync(path.join(__dirname, "../docs/n5/v2/grammar.md"), "utf8");
  const labels = new Map([...grammarDoc.matchAll(/^\| A(\d+) \| (.+?) \| \d+\./gm)].map((m) => [+m[1], m[2]]));
  const grammarId = (g) => (g == null ? null : Number(g.slice(1)) + (g.startsWith("A") ? 80 : 0));

  const introduced = new Set();
  const stories = [];
  const plan = [];
  const catalog = [];
  const cues = [];
  const listen = [];
  const first = (q) => [
    q.ask,
    [q.options[q.answer], ...q.options.filter((_, j) => j !== q.answer)],
    q.why,
  ];

  // Annotate themes & bind clip IDs
  const compiledThemes = themes.map((theme, t) => ({
    ...theme,
    pages: theme.pages.map((page, p) => ({
      title: page.title,
      blocks: page.blocks,
      clips: (page.clips || []).map(([jp, zh], k) => ({
        id: `th${t}-${p}-${k}`,
        jp: annotate(jp),
        zh,
      })),
    })),
  }));

  for (const [i, l] of lessons.entries()) {
    const groups = [];
    for (const s of l.dialogues) {
      const items = s.words.map(idx);
      const grammar = s.grammar.map(grammarId);
      groups.push([items, grammar]);
      const candidates = new Set([
        ...items,
        ...s.gloss.map(idx),
        ...[...introduced].filter((w) => lexicon[w][0].length >= 2),
      ]);
      items.forEach((w) => introduced.add(w));
      const lines = s.lines.map(([, jp, zh]) => {
        const hits = {};
        for (const id of candidates) {
          const term = lexicon[id][0];
          if (jp.includes(term)) hits[id] = term;
        }
        return [annotate(jp), zh, hits];
      });
      const roles = s.lines.map(([role]) => role);
      const rules = s.rules.map((rule, k) => {
        const g = grammarId(s.grammar[k] ?? (k >= s.grammar.length ? s.grammar.at(-1) : null));
        const examples = rule.examples.map(([jp, zh]) => [annotate(jp), zh]);
        if (g >= 81) {
          recordings["g" + g] ??= recordings["e" + stories.length + "-" + k + "-0"];
          const exZh = examples[0]?.[1] || s.lines.find(([, dJp]) => examples[0]?.[0] && dJp.includes(examples[0][0].replace(/\{([^|]+)\|[^}]+\}/g, "$1")))?.[2] || s.lines[0][2];
          supplements[g - 81] ??= [
            labels.get(g - 80),
            rule.notes[0] || rule.tab,
            exZh,
            examples[0]?.[0] || annotate(s.lines[0][1]),
          ];
        }
        const phrases = Array.from(rule.notes.join(" ").matchAll(/「([^」]+)」/g), (m) =>
          m[1].replace(/[。？！]$/, ""),
        );
        const phrase = phrases.find(
          (t) => t?.length > 1 && s.lines.some(([, jp]) => jp.includes(t)),
        );
        const source = phrase ? s.lines.findIndex(([, jp]) => jp.includes(phrase)) : -1;
        return { ...rule, g, examples, source, phrase };
      });
      // Ensure every supplement grammar item in this section gets registered even if rules.length < grammar.length
      for (const g of grammar) {
        if (g >= 81 && !supplements[g - 81]) {
          const fallbackRule = rules[0];
          recordings["g" + g] ??= recordings["e" + stories.length + "-0-0"];
          supplements[g - 81] = [
            labels.get(g - 80),
            fallbackRule.notes[0] || fallbackRule.tab,
            fallbackRule.examples[0]?.[1] || s.lines[0][2],
            fallbackRule.examples[0]?.[0] || annotate(s.lines[0][1]),
          ];
        }
      }
      const hasProtagonist = roles.some((name) => name.includes("心羽"));
      stories.push({
        title: annotate(s.title),
        label: s.title,
        lines,
        roles,
        turns: hasProtagonist
          ? roles.map((name) => (name.includes("心羽") ? 1 : 0))
          : roles.map((name) => (name === roles[0] ? 0 : 1)),
        focus: [...new Set(rules.map((r) => r.phrase).filter(Boolean))],
        tip: s.goal,
        note: s.sceneNote,
        sceneNote: s.sceneNote,
        themeRef: s.themeRef,
        rules,
        topics: s.topics,
        goal: s.goal,
        grammar,
        tasks: s.questions,
      });
    }

    // Section 5: Reading + unlocked translation + gloss
    const lines = [];
    const sources = [];
    for (const block of l.reading.blocks) {
      sources.push({ start: lines.length, headings: block.headings });
      for (const sentence of block.lines) lines.push([annotate(sentence), "", {}]);
    }
    stories.push({
      title: annotate(l.reading.title),
      label: l.reading.title,
      reading: true,
      taskTitle: "阅读理解",
      lines,
      sources,
      gloss: l.reading.gloss,
      translation: l.reading.translation,
      focus: [],
      tasks: l.reading.questions,
    });

    // Section 6: 3-step speaking (speak -> 3-choice discrimination -> explanation + drill)
    const prompts = l.speaking.turns.flatMap((t) => [
      [annotate(t.ask), "", {}],
      [annotate(t.answerText), t.alt || t.tip || "", {}],
    ]);
    stories.push({
      title: annotate(l.speaking.title),
      label: l.speaking.title,
      taskTitle: "口语接话",
      focus: [],
      lines: prompts,
      roles: l.speaking.turns.flatMap((t) => [t.role, t.role === "心羽" ? "柚叶" : "心羽"]),
      tasks: l.speaking.turns.map((t) => ({
        ...t,
        optionsAnnotated: t.options.map((o) => annotate(o)),
        drillAnswerAnnotated: t.drillAnswer ? annotate(t.drillAnswer) : "",
      })),
    });

    const opening = stories[6 * i];
    plan.push(groups);
    catalog.push([
      meta.n5LessonTitles[i],
      l.title,
      groups.flatMap((row) => row[1])[0],
      opening.lines.map(([jp, zh]) => [jp, zh]),
      ...first(l.reading.questions[0]),
    ]);
    cues.push([0, opening.rules[0].tab, opening.rules[0].notes[0] || opening.rules[0].tab]);
    listen.push(first(l.exam.questions[12]));
  }

  for (const paper of [...reviews, ...lessons.map((l) => l.exam)]) {
    for (const block of paper.blocks) block.lines = block.lines.map((line) => annotate(line));
  }

  // Every N5 word (W000..W673 + X001..X152) not assigned to PLAN goes into N5_CONTEXTUAL
  const contextual = [
    ...words.map((_, i) => i),
    ...extra.map((e) => idx(e.id)),
  ].filter((w) => !introduced.has(w));

  const assignments = {
    N5_GLOSS_LESSON: Object.fromEntries(
      lessons.flatMap((l, i) => l.dialogues.flatMap((d) => d.gloss.map((w) => [idx(w), i]))),
    ),
    N5_CONTEXTUAL: contextual,
    N5_AUDIO: recordings,
    N5_THEMES: compiledThemes,
    N5_UNITS: meta.n5Units,
    N5_LESSONS: catalog,
    STORIES: stories,
    N5_SPOKEN: [],
    FIRST_GLOSS: stories.map(() => []),
    STORY_GLOSS: [],
    N5_PAPERS: lessons.map((l) => l.exam),
    N5_REVIEWS: reviews,
    N5_WARMUP: themes[0]?.pages[0]?.blocks.find((b) => b.type === "table")?.rows.slice(1) || [],
  };

  const common = data("lessons");
  const wordOverridesCode = Object.entries(meta.n5WordOverrides)
    .map(([id, row]) => `N5_WORDS[${id}]=${JSON.stringify(row)};`)
    .join("");

  return [
    common,
    wordOverridesCode,
    ...Object.entries(assignments).map(([key, value]) => "const " + key + "=" + JSON.stringify(value) + ";"),
    "N5_GRAMMAR.push(..." + JSON.stringify(supplements) + ");",
    "for (const groups of PLAN.slice(18)) for (const row of groups) row[1]=row[1].map(g=>g+" + supplements.length + ");",
    "ADDITIONS.push(..." + JSON.stringify(extras) + ");",
    ...Object.entries({ PLAN: plan, N5_CUES: cues, N5_LISTEN: listen }).map(
      ([key, rows]) => key + ".splice(0,18,..." + JSON.stringify(rows) + ");",
    ),
    "for(const rows of [FOCUS,PAIRS,RECALL]) rows.splice(0,18,...Array(24).fill(null));",
    // The N4 bridges are keyed by the target grammar, not the old N5 order.
    "for(const [i,row] of RECALL.entries()) if(row){" +
      "if(row[0]>=18) row[0]+=6; else {" +
      "const g=[57,62,78,3,42,57,42,30,42,32,43,38,15,19,32,39,48,39][i-24]??39;" +
      "row[0]=PLAN.findIndex(groups=>groups.some(([,gs])=>gs.includes(g))); row[2]=0; row[3]=g; }};",
  ].join("\n");
}

module.exports = buildRuntime;
