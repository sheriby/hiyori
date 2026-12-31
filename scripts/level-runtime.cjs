// Generic level runtime builder: compiles any level directory containing manifest.json
// into a canonical COURSE_PACKS[stage] runtime payload (and N5 backward-compat globals for stage 0).
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const { compileLevel, loadManifest } = require("./course-compiler.cjs");
const { createAnnotator } = require("./ruby-annotator.cjs");
const { recordingsForLevel } = require("./level-recordings.cjs");

const root = path.resolve(__dirname, "..");
const readData = (id) => fs.readFileSync(path.join(root, "data", id + ".js"), "utf8");

function buildLevelPack(dir) {
  const absDir = path.isAbsolute(dir) ? dir : path.join(root, dir);
  const manifest = loadManifest(absDir);
  if (!manifest) throw new Error(`Missing manifest.json in ${absDir}`);

  const { themes, lessons, reviews, extra } = compileLevel({ dir: absDir, manifest });
  const { annotate } = createAnnotator({
    level: manifest.level,
    extraWords: extra,
    overrides: manifest.rubyOverrides || {},
  });

  const prefix = manifest.prefix || "";
  const stage = manifest.stage ?? 0;
  const wordFile = manifest.wordBase?.file || "data/words.js";
  const wordVar = manifest.wordBase?.var || `${manifest.level}_WORDS`;
  const words = vm.runInNewContext(fs.readFileSync(path.join(root, wordFile), "utf8") + ";" + wordVar);

  const wordOverrides = manifest.wordOverrides || {};
  for (const [id, row] of Object.entries(wordOverrides)) {
    words[Number(id)] = row;
  }

  // Compute global word index mapping: for N5 (stage 0) keep legacy base + ADDITIONS offset;
  // for standalone higher levels map W000.. relative to level base and X001.. to extra slot base.
  let wordOffset = 0;
  let extraStart = words.length;
  if (stage === 0) {
    const [additions, base] = vm.runInNewContext(
      readData("words") +
        readData("context") +
        require("./level-data.cjs")() +
        ";[ADDITIONS,N5_WORDS.length+levelData.reduce((n,l)=>n+l.spellings.length,0)]",
    );
    extraStart = base + additions.filter((row) => row[0] >= 0).length;
  }
  const idx = (id) =>
    id.startsWith("W")
      ? wordOffset + Number(id.slice(1))
      : extraStart + Number(id.slice(1)) - 1;

  const lexicon = Object.fromEntries(words.map((w, i) => [wordOffset + i, w]));
  const extras = [];
  for (const { id, jp, kana, zh } of extra) {
    const row = [jp, kana, zh];
    lexicon[idx(id)] = row;
    extras[idx(id) - extraStart] = [stage, ...row];
  }

  const recordings = recordingsForLevel({ themes, lessons, reviews }, { prefix, annotate }).map;
  const supplements = [];
  const labels = new Map();
  const supplementMetaByNum = new Map();
  const baseGrammarCount = manifest.grammarSeed?.baseCount ?? 0;
  if (manifest.grammarSeed?.supplements) {
    const gPath = path.join(root, manifest.grammarSeed.supplements);
    if (fs.existsSync(gPath)) {
      const grammarDoc = fs.readFileSync(gPath, "utf8").replace(/\r\n?/g, "\n");
      for (const m of grammarDoc.matchAll(/^\| A(\d+) \| (.+?) \| \d+\./gm)) {
        labels.set(+m[1], m[2]);
      }
    }
  }
  if (manifest.grammarSeed?.supplementMeta) {
    const metaPath = path.join(root, manifest.grammarSeed.supplementMeta);
    if (fs.existsSync(metaPath)) {
      for (const entry of JSON.parse(fs.readFileSync(metaPath, "utf8"))) {
        const num = Number(String(entry.id || "").replace(/^A/, ""));
        if (num > 0) supplementMetaByNum.set(num, entry);
      }
    }
  }
  const grammarId = (g) => {
    if (g == null) return null;
    return Number(g.slice(1)) + (g.startsWith("A") ? Math.max(0, baseGrammarCount - 1) : 0);
  };

  const introduced = new Set();
  const stories = [];
  const plan = [];
  const catalog = [];
  const cues = [];
  const listen = [];
  const sceneIntros = manifest.sceneIntros || {};
  const first = (q) => [
    q.ask,
    [q.options[q.answer], ...q.options.filter((_, j) => j !== q.answer)],
    q.why,
  ];

  // Annotate themes & bind level-prefixed clip IDs
  const compiledThemes = themes.map((theme, t) => ({
    ...theme,
    stage,
    storageId: stage === 0 ? theme.id : `${manifest.level}:${theme.id}`,
    pages: theme.pages.map((page, p) => ({
      title: page.title,
      blocks: page.blocks,
      clips: (page.clips || []).map(([jp, zh], k) => ({
        id: `${prefix}th${t}-${p}-${k}`,
        jp: annotate(jp),
        zh,
      })),
      audioMap: Object.fromEntries(
        (page.audioItems || []).map(([key], k) => [key, `${prefix}th${t}-${p}-a${k}`]),
      ),
    })),
  }));

  for (const [i, l] of lessons.entries()) {
    const padNum = String(i + 1).padStart(2, "0");
    const bdFile = path.join(absDir, "breakdowns", `${padNum}.json`);
    const lessonBreakdowns = fs.existsSync(bdFile)
      ? JSON.parse(fs.readFileSync(bdFile, "utf8"))
      : null;
    const groups = [];
    for (const s of l.dialogues) {
      const items = s.words.map(idx);
      const grammar = s.grammar.map(grammarId);
      groups.push([items, grammar]);
      const candidates = new Set([
        ...items,
        ...s.gloss.map(idx),
        ...[...introduced].filter((w) => lexicon[w]?.[0]?.length >= 2),
      ]);
      items.forEach((w) => introduced.add(w));
      const lines = s.lines.map(([, jp, zh]) => {
        const hits = {};
        for (const id of candidates) {
          const term = lexicon[id]?.[0];
          if (term && jp.includes(term)) hits[id] = term;
        }
        return [annotate(jp), zh, hits];
      });
      const roles = s.lines.map(([role]) => role);
      const rules = s.rules.map((rule, k) => {
        const g = grammarId(s.grammar[k] ?? (k >= s.grammar.length ? s.grammar.at(-1) : null));
        const examples = rule.examples.map(([jp, zh]) => [annotate(jp), zh]);
        const phrases = [
          ...String(rule.tab || "")
            .split(/[・／＋\s（()）〜]+/)
            .filter((t) => t.length >= 2 && /[ぁ-んァ-ヶ一-龯]/.test(t) && !/^(?:さん|です|ます)$/.test(t)),
          ...Array.from(rule.notes.join(" ").matchAll(/「([^」]+)」/g), (m) =>
            m[1].replace(/[。？！]$/, ""),
          ).filter((t) => t.length >= 2 && !/^(?:さん|くん|ちゃん)$/.test(t)),
          ...rule.examples.flatMap(([jp]) =>
            String(jp || "")
              .replace(/[。？！]/g, "")
              .split(/[、，　\s]+/)
              .filter((t) => t.length >= 2),
          ),
        ];
        const phrase = phrases.find(
          (t) => t?.length > 1 && s.lines.some(([, jp]) => jp.includes(t)),
        );
        const source = phrase ? s.lines.findIndex(([, jp]) => jp.includes(phrase)) : -1;
        return { ...rule, g, examples, source, phrase };
      });
      if (baseGrammarCount) {
        const pickRuleForSupplement = (label, fallbackIdx) => {
          if (label) {
            const tokens = label
              .split(/[＋／（）()・\s与的]+|敬体转/)
              .map((t) => t.replace(/^〜/, "").trim())
              .filter((t) => t.length >= 2);
            let bestIdx = -1;
            let bestScore = 0;
            for (let rIdx = 0; rIdx < rules.length; rIdx++) {
              const tab = rules[rIdx].tab || "";
              const score = tokens.reduce((acc, tok) => acc + (tab.includes(tok) ? tok.length : 0), 0);
              if (score > bestScore) {
                bestScore = score;
                bestIdx = rIdx;
              }
            }
            if (bestIdx >= 0) return bestIdx;
          }
          return fallbackIdx < rules.length ? fallbackIdx : 0;
        };
        for (let gIdx = 0; gIdx < grammar.length; gIdx++) {
          const g = grammar[gIdx];
          const supNum = g - baseGrammarCount + 1;
          if (g >= baseGrammarCount && !supplements[g - baseGrammarCount]) {
            const explicit = supplementMetaByNum.get(supNum);
            if (explicit) {
              const curScene = `${String(i + 1).padStart(2, "0")}.${groups.length}`;
              if (explicit.scene && explicit.scene !== curScene) {
                throw new Error(`Supplement ${explicit.id} scene mismatch: expected ${explicit.scene}, got ${curScene}`);
              }
              const targetLine = s.lines[explicit.line] || s.lines[0];
              const jp = explicit.jp || targetLine[1];
              const zh = explicit.zh || targetLine[2];
              recordings["g" + g] = recordings[prefix + "s" + stories.length + "-" + explicit.line];
              supplements[g - baseGrammarCount] = [
                explicit.label || labels.get(supNum),
                explicit.desc,
                zh,
                annotate(jp),
              ];
              continue;
            }
            const label = labels.get(supNum);
            const rIdx = pickRuleForSupplement(label, gIdx);
            const matchedRule = rules[rIdx] || rules[0];
            recordings["g" + g] ??= recordings[prefix + "e" + stories.length + "-" + rIdx + "-0"];
            const exZh =
              matchedRule.examples[0]?.[1] ||
              s.lines.find(
                ([, dJp]) =>
                  matchedRule.examples[0]?.[0] &&
                  dJp.includes(matchedRule.examples[0][0].replace(/\{([^|]+)\|[^}]+\}/g, "$1")),
              )?.[2] ||
              s.lines[0][2];
            const summaryNote =
              matchedRule.notes.find((n) => n.replace(/[（()）]/g, "").trim().length > 16) ||
              matchedRule.notes[0] ||
              matchedRule.tab;
            supplements[g - baseGrammarCount] = [
              label || matchedRule.tab,
              summaryNote,
              exZh,
              matchedRule.examples[0]?.[0] || annotate(s.lines[0][1]),
            ];
          }
        }
      }
      const sceneKey = `${String(i + 1).padStart(2, "0")}.${groups.length}`;
      const shortIntro = sceneIntros[sceneKey] || s.sceneNote;
      const hasProtagonist = roles.some((name) => name.includes("心羽"));
      const sceneChunks = lessonBreakdowns?.[sceneKey];
      stories.push({
        title: annotate(s.title),
        label: s.title,
        lines,
        ...(Array.isArray(sceneChunks) && sceneChunks.length === lines.length
          ? { chunks: sceneChunks }
          : {}),
        roles,
        turns: hasProtagonist
          ? roles.map((name) => (name.includes("心羽") ? 1 : 0))
          : roles.map((name) => (name === roles[0] ? 0 : 1)),
        focus: [...new Set(rules.map((r) => r.phrase).filter(Boolean))],
        tip: shortIntro,
        note: shortIntro,
        sceneNote: s.sceneNote,
        themeRef: s.themeRef,
        rules,
        topics: s.topics,
        goal: s.goal,
        grammar,
        tasks: s.questions,
      });
    }

    // Section 5: Reading
    const readingWordIds = (l.reading.words || []).map(idx);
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
      words: readingWordIds,
      gloss: l.reading.gloss,
      translation: l.reading.translation,
      focus: [],
      tasks: l.reading.questions,
    });

    // Section 6: 3-step speaking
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
      manifest.lessonTitles?.[i] || l.title,
      l.title,
      groups.flatMap((row) => row[1])[0] ?? 0,
      opening.lines.map(([jp, zh]) => [jp, zh]),
      ...first(l.reading.questions[0]),
    ]);
    const cueNote =
      opening.rules[0].notes.find((n) => n.replace(/[（()）]/g, "").trim().length > 16) ||
      opening.rules[0].notes[0] ||
      opening.rules[0].tab;
    cues.push([
      0,
      opening.rules[0].tab.replace(/`/g, ""),
      cueNote.replace(/`/g, "").replace(/[：:]\s*$/, "。"),
    ]);
    const listenIdx = manifest.examAudioRange?.[0] ? manifest.examAudioRange[0] - 1 : 12;
    listen.push(first(l.exam.questions[Math.min(listenIdx, l.exam.questions.length - 1)]));
  }

  const annotatedReviews = reviews.map((r) => ({
    ...r,
    blocks: r.blocks.map((b) => ({ ...b, lines: b.lines.map((line) => annotate(line)) })),
  }));
  const annotatedPapers = lessons.map((l) => ({
    ...l.exam,
    blocks: l.exam.blocks.map((b) => ({ ...b, lines: b.lines.map((line) => annotate(line)) })),
  }));

  const contextual = [
    ...words.map((_, i) => wordOffset + i),
    ...extra.map((e) => idx(e.id)),
  ].filter((w) => !introduced.has(w));

  const glossLesson = Object.fromEntries(
    lessons.flatMap((l, i) => [
      ...l.dialogues.flatMap((d) => d.gloss.map((w) => [idx(w), i])),
      ...(l.reading.words || []).map((w) => [idx(w), i]),
      ...(l.reading.extraGloss || []).map((w) => [idx(w), i]),
    ]),
  );
  const warmup = themes[0]?.pages[0]?.blocks.find((b) => b.type === "table")?.rows.slice(1) || [];

  const extraBase = 10000 + stage * 1000;
  const packExtraWords = extra.map(({ id, jp, kana, zh }) => ({
    slot: extraBase + Number(id.slice(1)) - 1,
    row: [jp, kana, zh],
  }));

  const pack = {
    level: manifest.level,
    stage,
    version: manifest.version || "v1",
    prefix,
    title: manifest.title || manifest.level,
    lessonCount: lessons.length,
    units: manifest.units || [],
    lessonTitles: manifest.lessonTitles || lessons.map((l) => l.title),
    covers: manifest.covers || null,
    themes: compiledThemes,
    stories,
    papers: annotatedPapers,
    reviews: annotatedReviews,
    audio: recordings,
    contextual,
    glossLesson,
    warmup,
    ...(stage > 0
      ? {
          baseWordCount: words.length,
          extraWords: packExtraWords,
          plan,
          catalog,
          cues,
          listen,
        }
      : {}),
  };

  return {
    manifest,
    pack,
    plan,
    catalog,
    cues,
    listen,
    supplements,
    extras,
    wordOverrides,
  };
}

function emitLevelRuntime(dir) {
  const { manifest, pack, plan, catalog, cues, listen, supplements, extras, wordOverrides } =
    buildLevelPack(dir);

  if (manifest.stage === 0) {
    // Stage 0 (N5): emit backward-compatible N5 globals + universal COURSE_PACKS[0]
    const common = readData("lessons");
    const wordOverridesCode = Object.entries(wordOverrides)
      .map(([id, row]) => `N5_WORDS[${id}]=${JSON.stringify(row)};`)
      .join("");
    const assignments = {
      N5_GLOSS_LESSON: pack.glossLesson,
      N5_CONTEXTUAL: pack.contextual,
      N5_AUDIO: pack.audio,
      N5_THEMES: pack.themes,
      N5_UNITS: pack.units,
      N5_LESSONS: catalog,
      STORIES: pack.stories,
      N5_SPOKEN: [],
      FIRST_GLOSS: pack.stories.map(() => []),
      STORY_GLOSS: [],
      N5_PAPERS: pack.papers,
      N5_REVIEWS: pack.reviews,
      N5_WARMUP: pack.warmup,
    };
    const registerPack =
      `var COURSE_PACKS = typeof COURSE_PACKS !== "undefined" ? COURSE_PACKS : {};\n` +
      `COURSE_PACKS[0] = {` +
      `level:${JSON.stringify(pack.level)},stage:0,version:${JSON.stringify(pack.version)},prefix:${JSON.stringify(pack.prefix)},` +
      `title:${JSON.stringify(pack.title)},lessonCount:${pack.lessonCount},units:N5_UNITS,lessonTitles:${JSON.stringify(pack.lessonTitles)},` +
      `covers:${JSON.stringify(pack.covers)},themes:N5_THEMES,stories:STORIES,papers:N5_PAPERS,reviews:N5_REVIEWS,` +
      `audio:N5_AUDIO,contextual:N5_CONTEXTUAL,glossLesson:N5_GLOSS_LESSON,warmup:N5_WARMUP` +
      `};`;

    return [
      common,
      wordOverridesCode,
      ...Object.entries(assignments).map(([key, value]) => "const " + key + "=" + JSON.stringify(value) + ";"),
      registerPack,
      "N5_GRAMMAR.push(..." + JSON.stringify(supplements) + ");",
      "for (const groups of PLAN.slice(18)) for (const row of groups) row[1]=row[1].map(g=>g+" + supplements.length + ");",
      "ADDITIONS.push(..." + JSON.stringify(extras) + ");",
      ...Object.entries({ PLAN: plan, N5_CUES: cues, N5_LISTEN: listen }).map(
        ([key, rows]) => key + ".splice(0,18,..." + JSON.stringify(rows) + ");",
      ),
      "for(const rows of [FOCUS,PAIRS,RECALL]) rows.splice(0,18,...Array(24).fill(null));",
      "for(const [i,row] of RECALL.entries()) if(row){" +
        "if(row[0]>=18) row[0]+=6; else {" +
        "const g=[57,62,78,3,42,57,42,30,42,32,43,38,15,19,32,39,48,39][i-24]??39;" +
        "row[0]=PLAN.findIndex(groups=>groups.some(([,gs])=>gs.includes(g))); row[2]=0; row[3]=g; }};",
    ].join("\n");
  }

  // Stage > 0 (N4 / N3 / N2): clean self-registering pack bundle
  return (
    `var COURSE_PACKS = typeof COURSE_PACKS !== "undefined" ? COURSE_PACKS : {};\n` +
    `COURSE_PACKS[${manifest.stage}] = ${JSON.stringify(pack)};\n`
  );
}

function readPassageLengths() {
  const vm = require("node:vm");
  const passagesPath = path.resolve(__dirname, "..", "data/passages.js");
  if (!fs.existsSync(passagesPath)) return [];
  const src = fs.readFileSync(passagesPath, "utf8");
  const arr = vm.runInNewContext("const STORIES=[];\n" + src + "\nPASSAGES;");
  return Array.isArray(arr) ? arr.map((rows) => (Array.isArray(rows) ? rows.length : 0)) : [];
}

function emitN5Split(dir) {
  const { pack, plan, catalog, cues, listen, supplements, extras, wordOverrides } =
    buildLevelPack(dir);
  const common = readData("lessons");
  const wordOverridesCode = Object.entries(wordOverrides)
    .map(([id, row]) => `N5_WORDS[${id}]=${JSON.stringify(row)};`)
    .join("");
  const themeStubs = (pack.themes || []).map(({ pages, ...rest }) => {
    const clipIds = [];
    for (const page of pages || []) {
      for (const clip of page.clips || []) if (clip?.id) clipIds.push(clip.id);
      for (const id of Object.values(page.audioMap || {})) if (id) clipIds.push(id);
    }
    return {
      ...rest,
      clipIds,
      pages: [],
    };
  });
  const storyStubs = (pack.stories || []).map((s) => ({
    label: s.label,
    lesson: s.lesson,
    section: s.section,
    ...(s.reading ? { reading: true } : {}),
    ...(s.speaking ? { speaking: true } : {}),
    grammar: s.grammar,
    linesCount: Array.isArray(s.lines) ? s.lines.length : 0,
    lines: [],
    rules: [],
    tasks: [],
    sources: [],
    extensions: [],
  }));
  const reviewStubs = (pack.reviews || []).map((r) => ({
    unit: r.unit,
    title: r.title,
    questionCount: Array.isArray(r.questions) ? r.questions.length : 0,
    questions: [],
  }));
  const metaAssignments = {
    N5_GLOSS_LESSON: pack.glossLesson,
    N5_CONTEXTUAL: pack.contextual,
    N5_AUDIO: pack.audio,
    N5_THEMES: themeStubs,
    N5_UNITS: pack.units,
    N5_LESSONS: catalog,
    STORIES: storyStubs,
    N5_SPOKEN: [],
    FIRST_GLOSS: pack.stories.map(() => []),
    STORY_GLOSS: [],
    N5_PAPERS: [],
    N5_REVIEWS: reviewStubs,
    N5_WARMUP: pack.warmup,
    PASSAGE_LENGTHS: readPassageLengths(),
  };
  const registerPack =
    `var COURSE_PACKS = typeof COURSE_PACKS !== "undefined" ? COURSE_PACKS : {};\n` +
    `COURSE_PACKS[0] = {` +
    `level:${JSON.stringify(pack.level)},stage:0,version:${JSON.stringify(pack.version)},prefix:${JSON.stringify(pack.prefix)},` +
    `title:${JSON.stringify(pack.title)},lessonCount:${pack.lessonCount},units:N5_UNITS,lessonTitles:${JSON.stringify(pack.lessonTitles)},` +
    `covers:${JSON.stringify(pack.covers)},themes:N5_THEMES,stories:STORIES,papers:N5_PAPERS,reviews:N5_REVIEWS,` +
    `audio:N5_AUDIO,contextual:N5_CONTEXTUAL,glossLesson:N5_GLOSS_LESSON,warmup:N5_WARMUP,__contentLoaded:false` +
    `};`;

  const meta = [
    common,
    wordOverridesCode,
    ...Object.entries(metaAssignments).map(
      ([key, value]) => "const " + key + "=" + JSON.stringify(value) + ";",
    ),
    registerPack,
    "N5_GRAMMAR.push(..." + JSON.stringify(supplements) + ");",
    "for (const groups of PLAN.slice(18)) for (const row of groups) row[1]=row[1].map(g=>g+" + supplements.length + ");",
    "ADDITIONS.push(..." + JSON.stringify(extras) + ");",
    ...Object.entries({ PLAN: plan, N5_CUES: cues, N5_LISTEN: listen }).map(
      ([key, rows]) => key + ".splice(0,18,..." + JSON.stringify(rows) + ");",
    ),
    "for(const rows of [FOCUS,PAIRS,RECALL]) rows.splice(0,18,...Array(24).fill(null));",
    "for(const [i,row] of RECALL.entries()) if(row){" +
      "if(row[0]>=18) row[0]+=6; else {" +
      "const g=[57,62,78,3,42,57,42,30,42,32,43,38,15,19,32,39,48,39][i-24]??39;" +
      "row[0]=PLAN.findIndex(groups=>groups.some(([,gs])=>gs.includes(g))); row[2]=0; row[3]=g; }};",
  ].join("\n");

  const contentPayload = {
    stories: pack.stories,
    themes: pack.themes,
    papers: pack.papers,
    reviews: pack.reviews,
  };
  const content =
    `(function(full){\n` +
    `  if (typeof STORIES !== "undefined") {\n` +
    `    for (var i = 0; i < full.stories.length; i++) {\n` +
    `      if (STORIES[i]) Object.assign(STORIES[i], full.stories[i]);\n` +
    `      else STORIES[i] = full.stories[i];\n` +
    `    }\n` +
    `  }\n` +
    `  if (typeof N5_THEMES !== "undefined") {\n` +
    `    for (var j = 0; j < full.themes.length; j++) {\n` +
    `      if (N5_THEMES[j]) Object.assign(N5_THEMES[j], full.themes[j]);\n` +
    `      else N5_THEMES[j] = full.themes[j];\n` +
    `    }\n` +
    `  }\n` +
    `  if (typeof N5_PAPERS !== "undefined") N5_PAPERS.splice(0, N5_PAPERS.length, ...full.papers);\n` +
    `  if (typeof N5_REVIEWS !== "undefined") N5_REVIEWS.splice(0, N5_REVIEWS.length, ...full.reviews);\n` +
    `  if (typeof COURSE_PACKS !== "undefined" && COURSE_PACKS[0]) {\n` +
    `    COURSE_PACKS[0].__contentLoaded = true;\n` +
    `  }\n` +
    `})(${JSON.stringify(contentPayload)});\n`;

  return { meta, content };
}

module.exports = { buildLevelPack, emitLevelRuntime, emitN5Split };
