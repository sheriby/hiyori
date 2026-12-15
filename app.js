"use strict";
const paths = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  library: '<path d="M3 4h4v16H3zM10 4h4v16h-4zM16 5l4-1 3 15-4 1z"/>',
  pen: '<path d="m14 5 5 5M3 21l5-1L21 7a2 2 0 0 0-4-4L4 16z"/>',
  bookmark: '<path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4z"/>',
  calendar:
    '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  headphones:
    '<path d="M3 15v-3a9 9 0 0 1 18 0v3"/><rect x="3" y="12" width="4" height="8" rx="2"/><rect x="17" y="12" width="4" height="8" rx="2"/>',
  stop: '<rect x="4" y="4" width="16" height="16" rx="2.5" fill="currentColor" stroke="none"/>',
  play: '<path fill="currentColor" stroke="none" d="M6 3.9a1 1 0 0 1 1.5-.9L21 11.1a1 1 0 0 1 0 1.8L7.5 21a1 1 0 0 1-1.5-.9z"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  appearance: '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18Z" fill="currentColor"/>',
  keyboard: '<rect x="2" y="5" width="20" height="14" rx="2.5"/><path d="M6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M9 15h6"/>',
  spacebar: '<path d="M3 10v5h18v-5"/>',
  collapseKeyboard: '<path d="m5 9 7 7 7-7"/>',
  chev: '<path d="m9 5 7 7-7 7"/>',
  cards:
    '<rect x="7" y="7" width="14" height="14" rx="2.5"/><path d="M4 16H3V4a1 1 0 0 1 1-1h12v1m-6 9h8m-8 4h5"/>',
  book: '<path d="M12 6c-3-2-6-2-10-1v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1zm0 0v14"/>',
  grammar:
    '<path d="M12 8v4m-7 4v-3h14v3"/><rect x="8.5" y="2" width="7" height="6" rx="1.5"/><rect x="2" y="16" width="6" height="5" rx="1.5"/><rect x="16" y="16" width="6" height="5" rx="1.5"/>',
  test: '<path d="M12 3H6a2 2 0 0 0-2 2v15h15v-7M8 8h3m-3 5h2m3-2 7-7 2 2-7 7-3 1z"/>',
  speaker:
    '<path d="M3 9h4l5-4v14l-5-4H3zm13-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  close: '<path d="M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  route:
    '<circle cx="5" cy="5" r="2"/><circle cx="19" cy="19" r="2"/><path d="M8 5h7a4 4 0 0 1 0 8H9a3 3 0 0 0 0 6h7"/>',
};
const icon = (k) =>
  '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">' +
  (paths[k] || "") +
  "</svg>";
const $ = (s) => document.querySelector(s),
  app = $("#app"),
  esc = (v) =>
    String(v).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
const plain = (s) => s.replace(/\{([^|{}]+)\|[^{}]+\}/g, "$1"),
  ruby = (s) =>
    esc(s).replace(/\{([^|{}]+)\|([^{}]+)\}/g, "<ruby>$1<rt>$2</rt></ruby>");
const pad = (n) => String(n).padStart(2, "0"),
  day = (d) =>
    [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-"),
  today = () => day(new Date()),
  indexDay = () => Math.floor(Date.parse(today() + "T00:00:00Z") / 86400000);
const range = (n) => Array.from({ length: n }, (_, i) => i),
  shuffled = (a, r = Math.random) => {
    let b = [...a];
    for (let i = b.length - 1; i > 0; i--) {
      let j = Math.floor(r() * (i + 1));
      [b[i], b[j]] = [b[j], b[i]];
    }
    return b;
  };
// Stable, cumulative indexes keep earlier bookmarks and lesson numbers intact.
const STAGES = ["N5", "N4", "N3", "N2"];
const loadedLevels = new Set([0]);
const packMounted = new Set();
function coursePacks() {
  return typeof COURSE_PACKS !== "undefined" ? COURSE_PACKS : {};
}
function packForStage(s) {
  return coursePacks()[s] || null;
}
const spellings = N5_WORDS.map(row => row[0]);
const lessonLengths = N5_LESSONS.map(row => row[3].length);
const offsets = [{ w: 0, g: 0, l: 0, c: 0, voice: 0 }];
const tables = {
  w: [...N5_WORDS], g: [...N5_GRAMMAR], l: [...N5_LESSONS],
  c: [...N5_CLOZE], cues: [...N5_CUES], listen: [...N5_LISTEN],
};
const owners = {};
for (const key of ["w", "g", "l", "c"])
  owners[key] = Array(tables[key].length).fill(0);
for (const [index, level] of levelData.entries()) {
  const s = index + 1;
  const off = { voice: [1000, 2000, 5000][index] };
  offsets.push(off);
  const pack = packForStage(s);
  const authored = !!(pack && pack.catalog);
  if (authored) packMounted.add(s);
  spellings.push(...level.spellings);
  lessonLengths.push(...(authored ? pack.catalog.map(row => row[3].length) : level.lines));
  const sizes = {
    w: level.spellings.length,
    g: level.grammar,
    l: authored ? pack.catalog.length : level.lines.length,
    c: level.gaps,
  };
  for (const [key, size] of Object.entries(sizes)) {
    off[key] = tables[key].length;
    owners[key].push(...Array(size).fill(s));
    if (authored && key === "l") {
      tables.l.push(...pack.catalog.map(([zh, jp, gi, ...rest]) => [zh, jp, off.g + gi, ...rest]));
    } else {
      tables[key].push(...Array(size).fill(null));
    }
  }
  if (authored) {
    tables.cues.push(...pack.cues);
    tables.listen.push(...pack.listen);
  } else {
    for (const key of ["cues", "listen"]) tables[key].push(...Array(sizes.l).fill(null));
  }
}
function loadLevel(s) {
  const level = levelData[s - 1];
  const [words, grammar, lessons, gaps, cues, listen] = level.read();
  const off = offsets[s];
  const fill = (key, start, rows) => {
    for (let i = 0; i < rows.length; i++) tables[key][start + i] = rows[i];
  };
  fill("w", off.w, words.map((row, i) => [level.spellings[i], ...row]));
  fill("g", off.g, grammar);
  fill("c", off.c, gaps.map(([stem, opts, gi]) => [stem, opts, gi + off.g]));
  if (!packMounted.has(s)) {
    fill("l", off.l, lessons.map(([zh, jp, gi, ...rest]) => [zh, jp, off.g + gi, ...rest]));
    fill("cues", off.l, cues);
    fill("listen", off.l, listen);
  }
  loadedLevels.add(s);
}
function releaseLevels(current) {
  for (const s of loadedLevels) {
    if (s === 0 || s === current) continue;
    const level = levelData[s - 1];
    const off = offsets[s];
    tables.w.fill(null, off.w, off.w + level.spellings.length);
    tables.g.fill(null, off.g, off.g + level.grammar);
    tables.c.fill(null, off.c, off.c + level.gaps);
    if (!packMounted.has(s)) {
      for (const key of ["l", "cues", "listen"])
        tables[key].fill(null, off.l, off.l + level.lines.length);
    }
    loadedLevels.delete(s);
  }
}
// A saved card or direct link may address any level, regardless of the selected tab.
function courseTable(key, owner = key) {
  return new Proxy(tables[key], {
    get(rows, id) {
      if (rows[id] === null) loadLevel(owners[owner][id]);
      return rows[id];
    },
  });
}
const WORDS = courseTable("w"), GRAMMAR = courseTable("g"),
  LESSONS = courseTable("l"), CLOZE = courseTable("c"),
  CUES = courseTable("cues", "l"), LISTEN = courseTable("listen", "l");
const extraVoices = new Map();
const extraIds = ADDITIONS.map(([s, w, r, zh], i) => {
  if (s < 0) return null;
  const id = WORDS.length;
  spellings.push(w);
  WORDS.push([w, r, zh]);
  owners.w.push(s);
  extraVoices.set(id, 8000 + i);
  return id;
});
for (const s of packMounted) {
  const pack = packForStage(s);
  const off = offsets[s];
  const oldLen = levelData[s - 1].lines.length;
  const baseW = pack.baseWordCount ?? levelData[s - 1].spellings.length;
  const packExtraIds = (pack.extraWords || []).map(({ slot, row }) => {
    const id = WORDS.length;
    spellings.push(row[0]);
    WORDS.push(row);
    owners.w.push(s);
    extraVoices.set(id, slot);
    return id;
  });
  const toGlobalW = (w) => (w < baseW ? off.w + w : packExtraIds[w - baseW]);
  const toGlobalG = (g) => (g == null ? null : off.g + g);
  pack.contextual = (pack.contextual || []).map(toGlobalW);
  if (pack.glossLesson) {
    pack.glossLesson = Object.fromEntries(
      Object.entries(pack.glossLesson).map(([k, v]) => [toGlobalW(+k), off.l + v]),
    );
  }
  for (const story of pack.stories || []) {
    for (const line of story.lines || []) {
      if (line[2] && Object.keys(line[2]).length) {
        line[2] = Object.fromEntries(
          Object.entries(line[2]).map(([k, v]) => [toGlobalW(+k), v]),
        );
      }
    }
    if (story.grammar) story.grammar = story.grammar.map(toGlobalG);
    for (const rule of story.rules || []) {
      if (rule.g != null) rule.g = toGlobalG(rule.g);
    }
  }
  if (pack.plan) {
    const mappedPlan = pack.plan.map((groups) =>
      groups.map(([ws, gs]) => [ws.map(toGlobalW), gs.map(toGlobalG)]),
    );
    PLAN.splice(off.l, oldLen, ...mappedPlan);
    const delta = mappedPlan.length - oldLen;
    for (const rows of [
      typeof FOCUS !== "undefined" ? FOCUS : null,
      typeof PAIRS !== "undefined" ? PAIRS : null,
      typeof RECALL !== "undefined" ? RECALL : null,
    ]) {
      if (rows) rows.splice(off.l, oldLen, ...Array(mappedPlan.length).fill(null));
    }
    if (delta && typeof RECALL !== "undefined") {
      for (const row of RECALL) {
        if (row && row[0] >= off.l + oldLen) row[0] += delta;
      }
    }
  }
}
const ACTIVE_STAGES = typeof HIYORI_META !== "undefined" ? HIYORI_META.activeStages : ["N5"];
const stages = typeof HIYORI_META !== "undefined" ? HIYORI_META.stageTitles : ["星川动漫社", "放学后三分钟", "校园短片", "动画工作室"];
function packForLesson(i) {
  const s = owners.l[i];
  return s == null ? null : packForStage(s);
}
function packLocalLesson(i) {
  const s = owners.l[i];
  return s == null ? i : i - (offsets[s]?.l || 0);
}
const chapters = [
  packForStage(0)?.units || N5_UNITS,
  packForStage(1)?.units || [
    "身边的变化",
    "与朋友相约",
    "日常的心意",
    "新生活",
    "活动与消费",
    "听懂与表达",
  ],
  packForStage(2)?.units || ["夏日企划", "寻找镜头", "拍摄现场", "声音与剪辑", "完成作品", "放映之夜"],
  packForStage(3)?.units || ["走进工作室", "从原作到动画", "制作难题", "团队协作", "听见观众", "再出发"],
];
const localId = (k, i) => i - offsets[owners[k][i]][k];
const levelOf = (k, i) => STAGES[owners[k][i]];
const unitName = (i) =>
  levelOf("l", i) + " · 第 " + pad(localId("l", i) + 1) + " 课";
const progressKey = "hiyori-progress-3";
const platform = HiyoriCore.createPlatform(window);
const updateNavigation = HiyoriCore.navigation($("#nav"), icon);
function stored(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function readJSON(k) {
  try {
    return JSON.parse(stored(k));
  } catch {
    return null;
  }
}
const kindOf = {
  word: "w",
  point: "g",
  grammar: "c",
  read: "l",
  listen: "l",
  line: "l",
  focus: "l",
};
const storyLines = { s: STORIES.map(scene => scene.lines.length) };
for (const p of Object.values(coursePacks())) {
  if (p?.prefix && p.stories?.length)
    storyLines[p.prefix + "s"] = p.stories.map(scene => scene.lines.length);
}
const progressLimits = {
  w: WORDS.length, g: GRAMMAR.length, l: LESSONS.length,
  sections: PLAN.map((rows, i) => Math.max(rows.length, episodes(i).length)),
  lines: {
    ...storyLines,
    p: PASSAGES.map(rows => rows.length),
    l: lessonLengths,
  },
};
HiyoriCore.migrateV2ToV3(() => window.studyStorage ?? localStorage, "hiyori-progress-2", progressKey, progressLimits);
const progress = HiyoriCore.openProgress(() => window.studyStorage ?? localStorage, progressKey, progressLimits);
const db = progress.state;
const requestedStage = new URL(location.href).searchParams.get("stage");
const requestedIndex = STAGES.indexOf(requestedStage || stored("hiyori-level") || ACTIVE_STAGES[0]);
let stage = ACTIVE_STAGES.includes(STAGES[requestedIndex]) ? requestedIndex : STAGES.indexOf(ACTIVE_STAGES[0]);
let filter = STAGES[stage];
function rememberLevel() {
  try {
    localStorage.setItem("hiyori-level", STAGES[stage]);
  } catch {}
  const btnEl = $("#course");
  btnEl.innerHTML = STAGES[stage] + (ACTIVE_STAGES.length > 1 ? icon("chev") : "");
  btnEl.hidden = ACTIVE_STAGES.length <= 1;
}
function selectStage(s) {
  stage = s;
  filter = STAGES[stage];
  rememberLevel();
  const u = new URL(location.href);
  u.searchParams.set("stage", STAGES[s]);
  history.replaceState(null, "", u.href);
}
const stageIds = new Map();
function inStage(k, s) {
  const key = k + s;
  if (!stageIds.has(key)) {
    const ctx = packForStage(s)?.contextual || (s === 0 ? N5_CONTEXTUAL : []);
    stageIds.set(key, range(owners[k].length).filter(i => owners[k][i] === s && (k !== "w" || !ctx.includes(i))));
  }
  return stageIds.get(key);
}
const dueWords = () => Review.due(db.review);
const dueCards = () => {
  const when = (id) =>
    typeof id === "string"
      ? Lexicon.extraQueue()[id.slice(1)].due
      : db.review[id].due;
  return [...dueWords(), ...Lexicon.due()].sort((a, b) => when(a) - when(b));
};
const cardClip = (id) => (typeof id === "string" ? id : "w" + id);
// PLAN indexes word lists and recorded passages. Application sections use scene audio.
const sections = PLAN.map((groups, i) => {
  const scenes = episodes(i);
  const rows = groups.map(([words, grammar], j) => ({
    label: scenes[j]?.label ?? j + 1, words, grammar,
  }));
  for (const scene of scenes.slice(groups.length))
    rows.push({ label: scene.label, words: [], grammar: [], scene });
  return rows;
});
const dueGrammar = () => Review.due(db.grammarReview);
const passed = (i) => db.groups[i]?.passed || [];
const studied = (i) => passed(i).length === sections[i].length;
const finished = (i) => studied(i) && db.done.includes(i);
const courseWords = (i) => PLAN[i].flatMap((row) => row[0]);
const courseGrammar = (i) => [...new Set(PLAN[i].flatMap((row) => row[1]))];
// Browsing a section or previewing its text must not move the study bookmark.
let browsingSection = null, previewReading = false;
const { hasSectionWork, resumeSection } = HiyoriCore;
function nextGroup(i) {
  return browsingSection?.i === i ? browsingSection.n : resumeSection(sections[i].length, db.groups[i]);
}
function groupSession(i) {
  const b = (db.groups[i] ??= { passed: [], sessions: {} });
  const n = nextGroup(i);
  if (n < 0) return null;
  return (b.sessions[n] ??= { pos: 0, flip: false });
}
function rememberSection(i) {
  const n = nextGroup(i);
  if (n < 0 || passed(i).includes(n)) return;
  db.groups[i].active = n;
  const s = owners.l[i];
  db.history[s] = { i, step: 0 };
  if (stage !== s) selectStage(s);
}
function groupHead(i, n, tools = "") {
  return (
    '<div class="narrow lesson-tools"><div class="groupbar">' +
    sections[i]
      .map(
        (row, j) =>
          '<button data-do="group:' +
          j +
          '" class="' +
          (j === n ? "chosen" : "") +
          '" aria-label="第 ' +
          (j + 1) +
          ' 节" aria-pressed="' +
          (j === n) +
          '">' +
          (passed(i).includes(j) ? "✓ " : "") +
          row.label +
          "</button>",
      )
      .join("") +
    '</div><button class="index-btn" data-do="open-index" aria-haspopup="dialog">目录</button>' +
    tools +
    "</div>"
  );
}
const stagePassageBase = [0];
for (let s = 1; s < STAGES.length; s++) {
  const prevLessons = s === 1 ? N5_LESSONS.length : levelData[s - 2].lines.length;
  const prevGroups = [4, 4, 6, 7][s - 1];
  stagePassageBase[s] = stagePassageBase[s - 1] + prevLessons * prevGroups;
}
const passageId = (i, n) => {
  const s = owners.l[i];
  const groups = [4, 4, 6, 7][s];
  return stagePassageBase[s] + localId("l", i) * groups + n;
};
const passageClips = (k) => PASSAGES[k].map((_, j) => "p" + k + "-" + j);
const isDialogue = (k) => PASSAGES[k].every(([jp]) => jp.startsWith("「"));
const extensionWords = new Map(STORIES.flatMap(s => (s.extensions || []).map(w => [w.id,w])));
function extensionFor(id, lesson) {
  const entry = extensionWords.get(id);
  if (entry && (lesson == null || episodes(lesson).some(s => s.extensions?.includes(entry)))) return entry;
}
function extensionExample(entry) {
  const [jp,zh] = entry.example;
  return `<div class="usage extension-example">
    <div lang="ja">${passageText(jp,[WORDS[entry.id][0]])}${aud("extra-"+entry.id,"播放用例")}</div>
    <small>${esc(zh)}</small><p>${mixedText(entry.usage)}</p></div>`;
}
function sectionExample(i, n, id) {
  const scenes = episodes(i);
  if (scenes.length) {
    const scene = scenes[n];
    const j = scene?.lines?.findIndex((row) => row[2]?.[id]) ?? -1;
    if (j >= 0) {
      const [jp, zh] = scene.lines[j];
      return (
        '<div class="usage"><div lang="ja">' +
        passageText(jp) +
        aud(storyClipId(6 * i + n, j), "重听原句") +
        "</div><small>" +
        esc(zh) +
        "</small></div>"
      );
    }
    return storyExample(id);
  }
  return passageExample(passageId(i, n), id);
}
function passageExample(k, id) {
  const entry = MAIN_SCENES[k]?.extensions?.find(w => w.id === id);
  if (entry) return extensionExample(entry);
  const j = PASSAGES[k].findIndex((row) => row[2][id]);
  if (j < 0 && MAIN_SCENES[k]) return storyExample(id);
  if (j < 0) return "";
  const [jp, zh] = PASSAGES[k][j];
  return (
    '<div class="usage"><div lang="ja">' +
    passageText(jp) +
    aud("p" + k + "-" + j, "重听原句") +
    "</div><small>" +
    esc(zh) +
    "</small></div>"
  );
}
function passageToolbar(i, n, b) {
  if (previewReading || b.pos >= PLAN[i][n][0].length)
    return "";
  return (
    '<div class="narrow section-tools"><span>第 ' +
    (n + 1) +
    " 节</span>" +
    btn(icon("book") + " 本节课文", "open-reading") +
    autoButton() +
    "</div>"
  );
}
const studyTokens = Hiyori.createTokenizer(N5_INDEX, (text) =>
  vocabMap.has(text),
);
function passageText(jp, terms = [], withRuby = true, sceneTokens) {
  if (!jp) return "";
  const text = plain(jp);
  const tokens = sceneTokens ?? studyTokens(text);
  const ranges = terms
    .map((t) => [text.indexOf(t), t.length])
    .filter(([i]) => i >= 0);
  // Keep a continuous highlight across word boundaries, while preserving
  // the lookup target when a grammar pattern covers only part of a word.
  const marked = ({ offset, text }) =>
    ranges.some(([at, len]) => offset < at + len && offset + text.length > at);
  let out = "",
    active = false;
  for (const { index, query, pieces } of Hiyori.readingWords(jp, tokens)) {
    const show =
      typeof withRuby === "function" ? withRuby(tokens[index]) : withRuby;
    const whole = pieces.every(marked);
    if (whole !== active) out += whole ? "<mark>" : "</mark>";
    active = whole;
    if (query)
      out += `<span ${sceneTokens ? 'data-token="' + index + '" ' : ""}data-word="${esc(query)}">`;
    let partial = false;
    for (const piece of pieces) {
      const selected = !whole && marked(piece);
      if (selected !== partial) out += selected ? "<mark>" : "</mark>";
      partial = selected;
      out += show ? ruby(piece.src) : esc(piece.text);
    }
    if (partial) out += "</mark>";
    if (query) out += "</span>";
  }
  return out + (active ? "</mark>" : "");
}
// Keep Chinese instructions and translations outside the Japanese lookup targets.
function mixedText(text) {
  const clean = String(text)
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "\u0001$1\u0002")
    .replace(/(^|[\s（(「])\*([^*\s][^*]*?)\*(?=[\s）)」。，、；：]|$)/g, "$1$2");
  return clean
    .split(/(\u0001[^\u0002]+\u0002)/g)
    .map((part) => {
      const bold = part.startsWith("\u0001") && part.endsWith("\u0002");
      const inner = bold ? part.slice(1, -1) : part;
      const html = inner
        .split(/([\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}ー々]+)/u)
        .map((s, i) =>
          i % 2 && (/[ぁ-ヿ]/u.test(s) || vocabMap.has(s))
            ? passageText(s)
            : esc(s),
        )
        .join("");
      return bold ? "<strong>" + html + "</strong>" : html;
    })
    .join("");
}
// Explicit labels preserve dictionary readings and conjugation bases. Also
// pick up kana in Chinese notes and dynamic dialogs without touching inputs.
function wordLabel(label, word = label, reading = "", entry = "") {
  if (!label) return "";
  return `<bdi data-word="${esc(word)}"${reading ? ' data-reading="' + esc(reading) + '"' : ""}${entry ? ' data-entry="' + esc(entry) + '"' : ""}>${esc(label)}</bdi>`;
}
function annotateJapanese(root) {
  if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.TEXT_NODE)
    return;
  const skip =
    "script,style,svg,textarea,input,select,option,[contenteditable],ruby,[data-word],[data-no-lookup]";
  if (
    !root.isConnected ||
    (root.nodeType === 3 ? root.parentElement : root)?.closest(skip)
  )
    return;
  const nodes = [];
  if (root.nodeType === 3) nodes.push(root);
  else {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) nodes.push(walker.currentNode);
  }
  for (const node of nodes) {
    if (!/[ぁ-ゖァ-ヶ]/u.test(node.data) || node.parentElement.closest(skip))
      continue;
    const html = mixedText(node.data);
    if (!html.includes("data-word=")) continue;
    const fragment = document.createElement("template");
    fragment.innerHTML = html;
    node.replaceWith(fragment.content);
  }
}

function passagePage(i, n, b) {
  const [ws, gs] = PLAN[i][n],
    k = passageId(i, n),
    lines = PASSAGES[k],
    dialog = isDialogue(k);
  const ids = ws.filter((id) => lines.some((row) => row[2][id]));
  const action = previewReading
    ? btn("返回学习", "close-reading", "primary")
    : btn("语法精讲" + icon("arrow"), "section-grammar", "primary");
  if (episodes(i).length) return storyReader(i * 6 + n, action);
  return (
    '<div class="narrow reader wide-study"><div class="reading-desk"><section class="panel story-panel" data-book="section-' +
    k +
    '"><div class="panel-head"><h2>' +
    (dialog ? "情景对话" : "短文精读") +
    '</h2><span class="en">' +
    gs.map((g) => esc(GRAMMAR[g][0])).join("　") +
    '</span></div><div class="actions">' +
    btn(icon("play") + " 连播", "passage:" + k, "primary") +
    btn("慢速", "passage-slow:" + k) +
    btn(showTrans ? "隐藏译文" : "显示译文", "trans") +
    btn(showRuby ? "隐藏假名" : "显示假名", "ruby") +
    '</div><div class="scene-lines">' +
    lines
      .map(
        ([jp, zh], j) =>
          '<div class="dialogline"><span class="speaker">' +
          (dialog ? "AB"[j % 2] : pad(j + 1)) +
          '</span><div><div class="jp" lang="ja">' +
          passageText(jp, PASSAGE_FOCUS[k], showRuby) +
          "</div>" +
          (showTrans ? '<div class="hint">' + esc(zh) + "</div>" : "") +
          "</div>" +
          aud("p" + k + "-" + j, "播放本句") +
          "</div>",
      )
      .join("") +
    '</div><div class="story-foot">' +
    action +
    "</div></section>" +
    glossary(
      "section-" + k,
      ids,
      lines,
      [],
      gs
        .map(
          (g) =>
            `<div class="gloss-grammar"><b>${mixedText(GRAMMAR[g][0])}</b> ${mixedText(GRAMMAR[g][1])}</div>`,
        )
        .join(""),
    ) +
    "</div></div>"
  );
}
function passageQuestions(i, n) {
  const k = passageId(i, n),
    lines = PASSAGES[k],
    [ws] = PLAN[i][n];
  const targets = lines.flatMap(([jp, zh, matches], j) =>
    Object.entries(matches).map(([w, text]) => ({ j, w: +w, text })),
  );
  const exact = targets.filter(
    ({ w, text }) => WORDS[w][0] === text && text.length > 1,
  );
  const { j, w, text } = pickOne(exact.length ? exact : targets);
  const [jp, zh] = lines[j],
    other = (j + 1) % lines.length;
  const candidates = shuffled([
    ...new Set(
      ws
        .filter((id) => id !== w)
        .map((id) => WORDS[id][0])
        .filter((t) => t !== text && !plain(jp).includes(t)),
    ),
  ]);
  if (candidates.length < 2) {
    for (const id of ws) {
      const choice = WORDS[id][0];
      if (choice !== text && !candidates.includes(choice))
        candidates.push(choice);
    }
  }
  const options = shuffled([text, ...candidates.slice(0, 2)]);
  const otherTranslations = shuffled(
    [
      ...new Set(
        PLAN[i].flatMap((_, a) =>
          PASSAGES[passageId(i, a)].map((row) => row[1]),
        ),
      ),
    ].filter((t) => t !== lines[other][1]),
  );
  return [
    {
      id: "dictation-" + k,
      type: "dictation",
      i,
      media: null,
      clip: "p" + k + "-" + j,
      stem: plain(jp).replace(text, "（　）"),
      opts: options,
      ans: text,
      why: plain(jp) + "　" + zh,
      reading: "",
    },
    {
      id: "meaning-" + k,
      type: "meaning",
      i,
      media: null,
      clip: "p" + k + "-" + other,
      stem: "结合课文，哪一项符合这句话的意思？",
      opts: shuffled([lines[other][1], ...otherTranslations.slice(0, 2)]),
      ans: lines[other][1],
      why: plain(lines[other][0]) + "　" + lines[other][1],
      reading: ruby(lines[other][0]),
    },
  ];
}

const applicationTitle = scene => scene.taskTitle || (scene.reading ? "长句拆解" : "口语精讲");
function applicationPage(i, n, session, scene) {
  const s = i * 6 + n;
  if (session.phase === "listen") return listeningPlayer(i, n, session);
  if (session.phase === "reply") {
    return `<div class="narrow panel studybox role-play"><h2>接话练习</h2>
      ${replyPractice(s)}
      <div class="actions">${btn("回到盲听", "section-listen")}${btn("接话挑战", "start-section", "primary")}</div></div>`;
  }
  if (session.phase !== "grammar")
    return storyReader(s, btn(applicationTitle(scene) + icon("arrow"), "section-grammar", "primary"));
  const action = scene.reading
    ? btn("阅读理解", "start-section", "primary")
    : btn("本节盲听", "section-listen", "primary");
  return applicationExplanation(s, scene, {
    tabs: "",
    actions: btn("回到课文", "section-reading") + action,
  });
}

function applicationExplanation(s, scene, nav) {
  const j = scene.reading ? scene.split[0] : scene.reply[0];
  const indices = scene.reading ? [j] : [j, j + 1];
  const focus = scene.reading
    ? `<p class="chunked" lang="ja">${scene.split[1].split("/").map(t => "<span>" + passageText(t) + "</span>").join("")}</p>`
    : `<p>${esc(scene.cue)}</p>`;
  return `<div class="narrow wide-study grammar-desk application">
    <div class="rule-column">${nav.tabs}<section class="panel rule"><h2>${nav.tabs ? esc(scene.label) : applicationTitle(scene)}</h2>
      ${focus}<div class="contrast">${mixedText(scene.explanation || scene.speech)}</div></section>
      <div class="actions story-next">${nav.actions}</div></div>
    <section class="panel examples"><h3>${scene.reading ? "原句" : "对话原声"}</h3>
      <div class="example-deck">${indices.map(k => {
        const [jp, zh] = scene.lines[k];
        return `<article><div><div class="jp" lang="ja"><span>${passageText(jp)}</span>${aud("s" + s + "-" + k, "朗读")}</div><p>${esc(zh)}</p></div></article>`;
      }).join("")}</div></section></div>`;
}

function applicationQuestions(i, n, scene) {
  const s = i * 6 + n, lines = scene.lines;
  function question(j, stem, choices, reading, why) {
    return {
      id: "application-" + s + "-" + j, type: "story", i,
      source: [s, j], kind: scene.reading ? "阅读" : "口语",
      stem, reading, why, media: null, opts: shuffled([...choices]), ans: choices[0],
    };
  }
  const alternatives = (j, col) => {
    const values = lines.map(row => col ? row[col] : plain(row[col]));
    const other = [...new Set(values)].filter(t => t !== values[j]);
    return [values[j], ...shuffled(other).slice(0, 2)];
  };
  if (scene.reading) {
    const [j, stem, ...choices] = scene.comprehension;
    const [k] = scene.split;
    return [
      question(j, stem, choices, "", "原文第 " + (j + 1) + " 句"),
      question(k, "这句话是什么意思？", alternatives(k, 1), ruby(lines[k][0]), scene.explanation),
    ];
  }
  const [j] = scene.reply;
  return [question(j + 1, scene.cue, alternatives(j + 1, 0), ruby(lines[j][0]), scene.speech)];
}

function groupPage(i) {
  const n = nextGroup(i),
    b = groupSession(i);
  if (!b) {
    quiz = null;
    const next =
      finished(i) && LESSONS[i + 1]
        ? link("下一课", stepUrl(i + 1, nextStep(i + 1)), "btn primary")
        : nextButton(i, nextStep(i));
    return (
      groupHead(i, n) +
      '<div class="panel narrow studybox"><h2>本课所有小节已完成</h2><p class="hint">' +
      courseWords(i).length +
      " 个词 · " +
      courseGrammar(i).length +
      " 项语法</p>" +
      next +
      "</div>"
    );
  }
  const { words: ids, grammar: gs, scene } = sections[i][n], total = ids.length;
  const header = groupHead(i, n, b.quiz || scene ? "" : passageToolbar(i, n, b));
  quiz = b.quiz || null;
  if (episodes(i).length) {
    if (scene) {
      quiz = null;
      return header + N5Study.exercise(i,n,b);
    }
    if (!quiz && b.phase==="grammar") return header + N5Study.grammar(i,n,b);
  }
  if (quiz) return header + quizPage();
  if (scene) return header + applicationPage(i, n, b, scene);
  if (previewReading) return header + passagePage(i, n, b);
  if (b.pos >= total) {
    if (b.phase === "grammar")
      return header + (i === 0 ? firstGrammar(n) : episodeGrammar(i, n));
    if (b.phase === "listen") return header + listeningPlayer(i, n, b);
    return header + passagePage(i, n, b);
  }
  const label =
    '<div class="narrow"><div class="progresslabel"><span>' +
    total +
    " 词 · " +
    gs.length +
    " 项语法</span><span>" +
    (b.pos + 1) +
    " / " +
    total +
    '</span></div><div class="progressbar"><i style="width:' +
    (100 * b.pos) / total +
    '%"></i></div><div class="panel above">';
  const id = ids[b.pos];
  return header + label + wordCard(id, b.flip, "learn", () =>
    sectionExample(i, n, id) || wordScene(id, i) || exampleFor(id, gs),
    episodes(i)[n]?.extensions?.find(w => w.id === id),
  ) + "</div></div>";
}
const wordExamples = new Map();
function groupIndex(i) {
  return (
    '<div class="voice-title"><h2>本课目录 · ' +
    passed(i).length +
    " / " +
    sections[i].length +
    ' 节</h2><button type="button" class="voice-close" data-do="close-index" aria-label="关闭">' + icon("close") + '</button></div><div class="index-list">' +
    sections[i]
      .map(
        ({ words: ws, grammar: gs, scene }, j) =>
          '<div class="related"><strong>第 ' +
          (j + 1) +
          " 节 " +
          (episodes(i).length ? episodes(i)[j].label + " " : "") +
          (passed(i).includes(j) ? "✓" : "") +
          '</strong><p lang="ja">' +
          (scene ? passageText(scene.title) : ws
            .map((w) => wordLabel(WORDS[w][0], WORDS[w][0], WORDS[w][1]))
            .join("　")) +
          "</p>" +
          gs
            .map(
              (g) =>
                '<p lang="ja">' +
                passageText(GRAMMAR[g][0]) +
                "　<small>" +
                esc(GRAMMAR[g][1]) +
                "</small></p>",
            )
            .join("") +
          btn(passed(i).includes(j) ? "再练一次" : "进入本节", "group:" + j) +
          "</div>",
      )
      .join("") +
    "</div>"
  );
}
function exampleFor(id, gs) {
  if (lessonWords.some((row) => row.includes(id))) return "";
  const w = WORDS[id][0];
  if (w.length === 1 && !/[一-龯]/.test(w)) return "";
  if (!wordExamples.has(id)) {
    const g = [...gs, ...inStage("g", owners.w[id])].find((g) =>
      plain(GRAMMAR[g][3]).includes(w),
    );
    wordExamples.set(id, g);
  }
  const g = wordExamples.get(id);
  if (g === undefined) return "";
  return (
    '<div class="usage"><div lang="ja">' +
    passageText(GRAMMAR[g][3]) +
    aud("g" + g) +
    "</div><small>" +
    esc(GRAMMAR[g][2]) +
    "</small></div>"
  );
}
function packQuestions(i, n) {
  const pack = packForLesson(i);
  const local = packLocalLesson(i);
  const unit = n === 5, exam = n === 4, id = unit ? Math.floor(local / 3) : local;
  const paper = unit ? pack?.reviews?.[id] : exam ? pack?.papers?.[id] : null;
  const tasks = paper ? paper.questions : episodes(i)[n].tasks;
  const from = unit ? 6 : 9;
  const prefix = pack?.prefix || "";
  const idPrefix = (pack?.level || "n5").toLowerCase();
  return tasks.map((q, k) => {
    const code = (id * 6 + n) * 20 + k;
    const reading = paper && k >= from && k < from + (unit ? 2 : 3);
    const oral = unit ? k === 10 : exam ? k >= 16 && k <= 18 : k === 7;
    const kind = q.turns ? "听力" : reading ? "阅读理解" : oral ? "口语接话" : paper && k === tasks.length - 1 ? "专题" : k < (exam ? 4 : 3) ? "词汇" : "语法";
    return {
      id: idPrefix + "-" + code,
      type: "story",
      i,
      kind,
      media: null,
      clip: q.turns?.map((_, j) => prefix + "t" + code + "-" + j).join(",") || null,
      stem: q.ask,
      askZh: q.askZh,
      opts: shuffled(q.options),
      original: q.options,
      ans: q.options[q.answer],
      why: q.why,
      blocks: reading ? paper.blocks : null,
      oral,
      transcript: q.turns?.map(({ jp }) => [jp, ""]) || [],
    };
  });
}
const n5Questions = packQuestions;
function answerExplanation(q) {
  const why=q.why || "";
  return q.original ? why.replace(/[A-D]/g,c=>{
    const j=q.opts.indexOf(q.original[c.charCodeAt(0)-65]);
    return j===-1?c:"ABCD"[j];
  }) : why;
}
function groupTest(i, n) {
  if (episodes(i).length) return {type:"group",qs:n5Questions(i,n),idx:0,answers:[]};
  const { scene } = sections[i][n];
  if (scene)
    return { type: "group", qs: applicationQuestions(i, n, scene), idx: 0, answers: [] };
  const [ids, gs] = PLAN[i][n];
  const qs = ids.map((w) => {
    const q = mkQ("word", w, Math.random, false, i);
    const alternatives = [
      ...new Set(
        ids
          .filter((id) => WORDS[id][0] !== WORDS[w][0])
          .map((id) => WORDS[id][2])
          .filter((t) => t !== q.ans),
      ),
    ];
    if (alternatives.length >= 2)
      q.opts = shuffled([q.ans, ...shuffled(alternatives).slice(0, 2)]);
    q.passage = passageId(i, n);
    const entry = MAIN_SCENES[q.passage]?.extensions?.find(item => item.id === w);
    if (entry) {
      q.stem = entry.prompt;
      q.opts = shuffled(entry.choices);
      q.ans = WORDS[w][0];
      q.why = entry.scene;
    }
    return q;
  });
  for (const g of gs) {
    const gap = CLOZE.findIndex((row) => row[2] === g);
    qs.push(gap < 0 ? mkQ("point", g) : mkQ("grammar", gap));
  }
  return {
    type: "group",
    qs: [...passageQuestions(i, n), ...shuffled(qs)],
    idx: 0,
    answers: [],
  };
}
function learnNext(i, ok) {
  const n = nextGroup(i),
    b = groupSession(i);
  const ids = sections[i][n].words;
  if (b.pos >= ids.length) return;
  rememberSection(i);
  trackWord(ids[b.pos], ok);
  scheduleWord(ids[b.pos], ok);
  b.pos++;
  lastSpeak = "";
  b.flip = false;
  stopSound();
  activity();
  render(false);
}
function afterGroupAnswer(i) {
  const n = nextGroup(i),
    q = quiz.qs[quiz.idx];
  rememberSection(i);
  if (quiz.answers[quiz.idx] !== q.ans) {
    quiz.qs.push({ ...q, opts: shuffled(q.opts) });
  }
  quiz.idx++;
  lastSpeak = "";
  if (quiz.idx === quiz.qs.length) finishSection(i,n);
  stopSound();
  activity();
  render(false);
}
function finishSection(i,n) {
  const b = db.groups[i];
  const review = b.passed.includes(n);
  if (!review) b.passed.push(n);
  delete b.sessions[n];
  browsingSection = null;
  if (b.active === n) delete b.active;
  if (!review && studied(i)) {
    db.history[owners.l[i]] = { i, step: 4 };
    if (finished(i)) advanceCourse(i);
  }
  toast("第 " + (n + 1) + " 节已完成");
}
function advanceCourse(i) {
  if (db.history[owners.l[i]]?.i === i) delete db.history[owners.l[i]];
  if (LESSONS[i + 1] && !finished(i + 1)) {
    const s = owners.l[i + 1];
    if (!db.history[s]) db.history[s] = { i: i + 1, step: 0 };
    selectStage(s);
  }
}

function nextUnit(s = stage) {
  const saved = db.history[s];
  // Legacy history also stored the last resource opened. Prefer real section work.
  const pending = inStage("l", s).filter(i => !finished(i));
  const hasWork = i => passed(i).length ||
    Object.values(db.groups[i]?.sessions || {}).some(hasSectionWork);
  const current = saved && pending.includes(saved.i) ? saved.i : null;
  if (current != null && hasWork(current)) return current;
  return pending.find(hasWork) ?? (saved?.step === 0 ? current : null) ?? pending[0] ?? offsets[s].l;
}
function nextStep(i) {
  if (finished(i)) return 1;
  return studied(i) ? 4 : 0;
}
const flowLabels = ["分节学", "课文", "精讲", "盲听", "测验"];
function stepUrl(i, step = 0) {
  return [
    "flash/lesson/" + i,
    "lesson/" + i,
    "point/" + LESSONS[i][2] + "/" + i,
    "listen/" + i,
    "quiz/read/" + i,
  ][step];
}
function flowState() {
  const i =
    (route === "flash" && arg === "lesson") ||
    (route === "quiz" && arg === "read") ||
    route === "point"
      ? part
      : ["lesson", "listen"].includes(route)
        ? arg
        : "";
  if (!/^\d+$/.test(i) || !LESSONS[i]) return null;
  const step = ["flash", "lesson", "point", "listen", "quiz"].indexOf(route);
  if (step < 0 || (step === 2 && +arg !== LESSONS[i][2])) return null;
  return { i: +i, step };
}
function visited(i, step) {
  if (step === 4) return db.done.includes(i);
  if (step === 0) return studied(i);
  return false;
}
function flowHeader(i, step) {
  const lessonPage = episodes(i).length;
  const local = lessonPage && (step===1 || step===2 || step===3) ? N5Study.section() : 0;
  const destination = j => {
    if (!lessonPage || !local) return stepUrl(i,j);
    if (j===2) return local<4 ? N5Study.pointUrl(i,local) : "lesson/"+i+"/"+local;
    if (j===1 || j===3) return stepUrl(i,j)+"/"+local;
    return stepUrl(i,j);
  };
  return (
    '<div class="flowhead narrow"><div class="panel-head">' +
    link(icon("arrow") + unitName(i), "lessons", "back") +
    "<strong>" +
    LESSONS[i][0] +
    "</strong>" +
    '<button class="linkbtn" data-lookup="" title="查词 · ⌘ K" aria-label="查词">' +
    icon("search") +
    "</button>" +
    star("l" + i) +
    '</div><div class="flowtabs">' +
    flowLabels
      .map((label, j) =>
        link(
          "<b>" + (visited(i, j) && j !== step ? "✓" : j + 1) + "</b>" + label,
          destination(j),
          j === step ? "chosen" : "",
        ),
      )
      .join("") +
    "</div></div>"
  );
}
const nextButton = (i, step) =>
  link(
    flowLabels[step] + icon("arrow"),
    stepUrl(i, step),
    "btn primary",
  );
function stageBar() {
  return (
    '<div class="stages">' +
    ACTIVE_STAGES.map((name) => {
      const s = STAGES.indexOf(name);
      const num = inStage("l", s).filter(finished).length;
      return (
        '<button data-do="stage:' +
        s +
        '" aria-pressed="' +
        (stage === s) +
        '"><b>' +
        name +
        "</b><span>" +
        stages[s] +
        "</span><small>" +
        num +
        '/' + inStage("l", s).length + '</small><i style="width:' +
        (100 * num) / inStage("l",s).length +
        '%"></i></button>'
      );
    }).join("") +
    "</div>"
  );
}
function routeList(s, visible) {
  const active = nextUnit(s);
  const doneTopics = new Set(db.topics || []);
  return chapters[s]
    .map((name, n) => {
      const ids = inStage("l", s).slice(n * 3, n * 3 + 3).filter(i => visible.has(i));
      if (!ids.length) return "";
      const pack = packForStage(s);
      const themeIdx = pack?.themes ? pack.themes.findIndex((t) => t.unit === n) : -1;
      const theme = themeIdx >= 0 ? pack.themes[themeIdx] : null;
      const themeKey = theme ? theme.storageId || theme.id : "";
      const themeHref = s === 0 ? "topic/" + themeIdx : "topic/" + STAGES[s] + "/" + themeIdx;
      const themeCard = theme
        ? link(
            `<span>${doneTopics.has(themeKey) ? icon("check") : icon("book")}<span class="topic-entry-text">专题 ${pad(themeIdx + 1)}：${esc(theme.title)}</span></span><span class="push"></span>${doneTopics.has(themeKey) ? "<small>已学 · 回看</small>" : ""}${icon("chev")}`,
            themeHref,
            "unit-topic",
          )
        : "";
      return (
        '<section class="panel unitgroup"><h3><small>' +
        STAGES[s] +
        " · " +
        pad(n + 1) +
        '</small><span class="unit-title">' +
        esc(name) +
        "</span>" +
        link(
          "单元复习",
          "quiz/unit/" + (offsets[s].l + n * 3),
          "section-link unit-review",
        ) +
        "</h3>" +
        themeCard +
        ids.map(i => {
          const done = finished(i);
          const current = i === active && !done;
          return `<button type="button" class="route-item${current ? " current" : ""}" data-do="course-index:${i}" aria-haspopup="dialog">
            <span class="route-num">${done ? icon("check") : pad(localId("l", i) + 1)}</span>
            <span><strong>${esc(LESSONS[i][0])}</strong>
            <small>${passed(i).length}/${sections[i].length} 节 · ${courseWords(i).length} 词 · ${courseGrammar(i).length} 项语法</small></span>
            <span class="push"></span><span class="tiny">${done ? "复习" : current ? "当前" : ""}</span>${icon("chev")}</button>`;
        })
          .join("") +
        "</section>"
      );
    })
    .join("");
}
rememberLevel();

function save() {
  if (progress.save()) {
    progress.flush().catch(() => toast("进度写入失败，请检查存储空间"));
    return;
  }
  toast(progress.conflict ? "进度已变更，请刷新后继续" : progress.readOnly ? "原进度无法读取，已暂停保存" : "此浏览器无法保存学习进度");
}
const timeKey = "hiyori-study-time";
let studyTimes = readJSON(timeKey) || {};
const trackTime = Insights.clock((start, end) => {
  while (start < end) {
    const date = new Date(start);
    const key = day(date);
    const next = Math.min(end, date.setHours(24, 0, 0, 0));
    studyTimes[key] = (studyTimes[key] || 0) + next - start;
    start = next;
  }
  try {
    localStorage.setItem(timeKey, JSON.stringify(studyTimes));
  } catch {}
});
function studyVisible() {
  return (
    !document.hidden &&
    document.hasFocus() &&
    (app.classList.contains("study") || route === "kana")
  );
}
function syncTime() {
  trackTime(Date.now(), studyVisible());
}
let lastInteraction = 0;
function studyInteraction() {
  const now = Date.now();
  if (now - lastInteraction < 1000 || !studyVisible()) return;
  lastInteraction = now;
  trackTime(now, true, true);
}
for (const event of ["pointerdown", "keydown", "wheel", "input"])
  document.addEventListener(event, studyInteraction, {
    capture: true,
    passive: true,
  });
document.addEventListener("visibilitychange", syncTime);
window.addEventListener("focus", syncTime);
window.addEventListener("blur", () => trackTime(Date.now(), false));
window.addEventListener("pagehide", () => trackTime(Date.now(), false));
window.addEventListener("storage", (e) => {
  if (e.key === timeKey) studyTimes = readJSON(timeKey) || {};
});
setInterval(syncTime, 15000);

function topicOf(q) {
  if (q.type === "word") return "w" + q.i;
  const gi =
    q.grammar ??
    (q.type === "focus"
      ? LESSONS[q.i]?.[2]
      : q.type === "point"
        ? q.i
        : q.type === "grammar"
          ? CLOZE[q.i]?.[2]
          : null);
  return gi == null ? null : "g" + gi;
}
if (!db.weak) {
  db.weak = {};
  for (const q of Object.values(db.mistakes)) {
    const key = topicOf(q);
    if (key) Insights.track(db.weak, key, false);
  }
}
function trackWord(i, ok) {
  if (typeof i === "number") Insights.track(db.weak, "w" + i, ok);
}
function activity() {
  db.days[today()] = true;
  save();
}
let notifyTimer;
function toast(s) {
  const t = $("#toast");
  t.textContent = s;
  t.classList.add("show");
  clearTimeout(notifyTimer);
  notifyTimer = setTimeout(() => t.classList.remove("show"), 1900);
}
const btn = (label, act, kind = "") =>
    '<button class="btn ' +
    kind +
    '" data-do="' +
    act +
    '">' +
    label +
    "</button>",
  link = (label, url, cls = "btn") =>
    '<a class="' + cls + '" href="#' + url + '">' + label + "</a>";
const head = (name, en, right = "") =>
  '<div class="titleline"><div class="heading"><h1>' +
  name +
  '</h1><span class="en">' +
  en +
  "</span></div>" +
  right +
  "</div>";
const back = (label, route) => link(icon("arrow") + label, route, "back"),
  go = (url) => {
    if (location.hash === "#" + url) render();
    else location.hash = url;
  };
const star = (id, round = false) =>
  '<button class="' +
  (round ? "round" : "linkbtn") +
  (db.stars.includes(id) ? " on" : "") +
  '" data-do="star:' +
  id +
  '" aria-label="' +
  (db.stars.includes(id) ? "取消收藏" : "收藏") +
  '" aria-pressed="' +
  db.stars.includes(id) +
  '">' +
  icon("bookmark") +
  "</button>";
const aud = (id, label = "播放发音") =>
  '<button class="linkbtn" data-do="audio:' +
  id +
  '" aria-label="' +
  label +
  '">' +
  icon("speaker") +
  "</button>";
const sourceUrl = "https://www.irodori.jpf.go.jp";
const ext = (label, url) =>
  '<a href="' +
  url +
  '" target="_blank" rel="noopener noreferrer">' +
  label +
  " ↗</a>";
const kana = KANA_GROUPS.map(([name, chs, rom], i) =>
  (i === 2 ? chs.split(" ") : [...chs.replaceAll(" ", "")]).map((h, j) => ({
    h,
    k: [...h].map((c) => String.fromCharCode(c.charCodeAt(0) + 96)).join(""),
    r: rom.split(" ")[j],
    id: "k" + i + "-" + j,
  })),
);
const cast = VOICE_STYLES;
const voiceDefaults = typeof HIYORI_META !== "undefined"
  ? { ...HIYORI_META.voiceDefaults }
  : { reader: 2, a: 8, b: 10, speed: 1, volume: 100 };
const speeds = [0.85, 0.9, 1, 1.1, 1.2];
function preferences() {
  const prefs = { ...voiceDefaults };
  const saved = readJSON("hiyori-voices");
  for (const role of ["reader", "a", "b"]) {
    if (cast.some((actor) => actor.id === saved?.[role]))
      prefs[role] = saved[role];
  }
  if (speeds.includes(saved?.speed)) prefs.speed = saved.speed;
  if (
    Number.isInteger(saved?.volume) &&
    saved.volume >= 0 &&
    saved.volume <= 100
  )
    prefs.volume = saved.volume;
  return prefs;
}
let voices = preferences();
window.addEventListener("storage", (event) => {
  if (event.key !== "hiyori-voices" || voiceDialog.open) return;
  voices = preferences();
  audio.volume = voices.volume / 100;
  prepareChapter();
});
const voiceDialog = $("#voice-dialog");
const voiceButton = $("#voice-button");
$("#backup-button").onclick = () => HiyoriCore.showBackups($("#backup-dialog"), progress, toast);
const themeButton = $("#theme-button");
themeButton.innerHTML = icon("appearance");
themeButton.onclick = () => {
  const dialog = $("#theme-dialog");
  dialog.innerHTML = '<div class="voice-title"><h2>外观</h2><button class="voice-close" aria-label="关闭">' + icon("close") + '</button></div>';
  dialog.querySelector("button").onclick = () => dialog.close();
  for (const choice of HiyoriCore.theme.choices()) {
    const button = document.createElement("button");
    button.setAttribute("aria-pressed", String(choice.selected));
    button.textContent = choice.name;
    if (choice.selected) button.insertAdjacentHTML("beforeend", icon("check"));
    button.onclick = () => {
      choice.choose();
      dialog.close();
    };
    dialog.append(button);
  }
  dialog.showModal();
};
voiceButton.innerHTML = icon("headphones");
function speakerRole(lesson, line) {
  // These replies span two consecutive lines spoken by the same person.
  if (owners.l[lesson] === 0 && line === 2 && [3, 6, 8, 17].includes(lesson))
    return "b";
  return line % 2 === 0 ? "a" : "b";
}
function packRecording(clip) {
  const match = /^([pl])(\d+)-(\d+)$/.exec(clip);
  if (match) {
    const [, type, k, j] = match;
    if (type === "p" && MAIN_SCENES[k]) clip = "s" + (Math.floor(k / 4) * 6 + (k % 4)) + "-" + j;
    if (type === "l") {
      const lp = packForLesson(+k);
      if (lp) clip = (lp.prefix || "") + "s" + (packLocalLesson(+k) * 6) + "-" + j;
    }
  }
  for (const p of Object.values(coursePacks())) {
    if (p?.audio?.[clip]) return p.audio[clip];
  }
  return typeof N5_AUDIO !== "undefined" ? N5_AUDIO[clip] : undefined;
}
const n5Recording = packRecording;
function voiceFor(clip, prefs = voices) {
  const recording = n5Recording(clip);
  if(recording) return prefs[recording[1]] ?? recording[1];
  if (clip.startsWith("p")) {
    const [k, j] = clip.slice(1).split("-").map(Number);
    return isDialogue(k) ? prefs[j % 2 ? "b" : "a"] : prefs.reader;
  }
  if (!clip.startsWith("l")) return prefs.reader;
  const [lesson, line] = clip.slice(1).split("-").map(Number);
  return prefs[speakerRole(lesson, line)];
}
function voiceSource(clip, actor) {
  // The 104 textbook recordings share one bundled directory across readers.
  if (clip.startsWith("k")) actor = 0;
  const recording = n5Recording(clip);
  // Higher-level bundled passages start at p72.
  clip = recording ? recording[0] : clip.replace(/^p(\d+)-/, (_,k)=>"p"+(+k-MAIN_SCENES.length+72)+"-");
  clip = clip.replace(/^([glw])(\d+)/, (_, k, i) => {
    if (k === "w" && extraVoices.has(+i)) return "w" + extraVoices.get(+i);
    const off = offsets[owners[k][i]];
    return k + (Number(i) - off[k] + off.voice);
  });
  return (
    "assets/voices/" +
    actor +
    "/" +
    clip +
    ".mp3" +
    (/^[sgpld]/.test(clip) ? "?intonation=1" : "")
  );
}
function choices(name, label, options, format) {
  return (
    "<fieldset><legend>" +
    label +
    '</legend><div class="speeds">' +
    options
      .map(
        (value) =>
          '<label><input type="radio" name="' +
          name +
          '" value="' +
          value +
          '" ' +
          (voices[name] === value ? "checked" : "") +
          "><span>" +
          format(value) +
          "</span></label>",
      )
      .join("") +
    "</div></fieldset>"
  );
}
const toneNames = {
  ノーマル: "标准",
  あまあま: "甜美",
  ツンツン: "傲娇",
  セクシー: "性感",
  ささやき: "耳语",
  ヒソヒソ: "低语",
};
const roles = { reader: "领读", a: "对话 A", b: "对话 B" };
const styleById = new Map(cast.map((v) => [v.id, v]));
const castGroups = new Map();
for (const style of cast) {
  if (!castGroups.has(style.name)) castGroups.set(style.name, []);
  castGroups.get(style.name).push(style);
}
const toneLabel = (v) => toneNames[v.tone] || v.tone;
let draftCast;
function showVoices() {
  if (voiceDialog.open) return;
  stopSound();
  draftCast = { reader: voices.reader, a: voices.a, b: voices.b };
  let role = "reader";
  const picks = new Map();
  function selectCast() {
    picks.clear();
    for (const id of Object.values(draftCast).reverse())
      picks.set(styleById.get(id).name, id);
  }
  selectCast();
  voiceDialog.innerHTML = `<form id="voice-form">
    <div class="voice-title"><div><span>VOICEVOX</span><h2>声线试听</h2></div>
    <button type="button" class="voice-close" data-do="close-voices" aria-label="关闭">${icon("close")}</button></div>
    <div class="voice-roles">${Object.entries(roles)
      .map(
        ([key, label]) => `
      <button type="button" data-role="${key}"><small>${label}</small><strong></strong><span></span></button>`,
      )
      .join("")}</div>
    <div class="voice-tools">
      <button type="button" class="reset-voices">恢复默认声线</button>
      <button type="button" aria-expanded="false">播放设置</button>
    </div>
    <div class="voice-options" hidden>
      ${choices("speed", "常用语速", speeds, (value) => value + "×")}
    </div>
    <div class="voice-grid"></div>
    <div class="volume-row">
      <label for="voice-volume">音量</label>
      <button type="button" class="volume-mute" aria-label="静音">${icon("speaker")}</button>
      <input id="voice-volume" type="range" min="0" max="100" value="${voices.volume}">
      <output for="voice-volume"></output>
    </div>
    <div class="voice-actions"><button type="button" class="section-link" data-do="preview:dialog">${icon("headphones")}试听对话</button>
      <button class="btn primary" type="submit">保存设置</button></div>
  </form>`;
  const grid = $(".voice-grid");
  const groups = [...castGroups.entries()];
  grid.innerHTML = groups
    .map(
      ([name, variants], index) => `
    <section><div><strong lang="ja">${wordLabel(name)}</strong><button type="button" data-use="${index}"></button></div>
    <div class="voice-tones">${variants.map((v) => `<button type="button" data-do="audition:${v.id}" title="${esc(name + " · " + v.tone)}" aria-label="试听 ${esc(name + " " + toneLabel(v))}"><i>${icon("play")}</i>${esc(toneLabel(v))}</button>`).join("")}</div></section>`,
    )
    .join("");
  $(".reset-voices").onclick = () => {
    stopSound();
    for (const key of Object.keys(roles)) draftCast[key] = voiceDefaults[key];
    selectCast();
    refreshRoles();
  };
  $(".voice-tools [aria-expanded]").onclick = (e) => {
    const options = $(".voice-options");
    options.hidden = !options.hidden;
    e.currentTarget.setAttribute("aria-expanded", String(!options.hidden));
    grid.hidden = !options.hidden;
    e.currentTarget.textContent = options.hidden ? "播放设置" : "返回试听";
  };
  function refreshRoles() {
    for (const button of voiceDialog.querySelectorAll("[data-role]")) {
      const key = button.dataset.role,
        v = styleById.get(draftCast[key]);
      button.setAttribute("aria-pressed", String(role === key));
      button.title = v.name + " · " + toneLabel(v);
      button.querySelector("strong").innerHTML = wordLabel(v.name);
      button.querySelector(":scope > span").textContent = toneLabel(v);
    }
    groups.forEach(([name, variants], index) => {
      const id = picks.get(name) ?? variants[0].id;
      const card = grid.children[index],
        use = card.querySelector("[data-use]");
      const assigned = draftCast[role] === id;
      use.textContent = assigned ? "已选用" : "选用";
      use.disabled = assigned;
      use.setAttribute(
        "aria-label",
        use.textContent +
          " " +
          name +
          " " +
          toneLabel(styleById.get(id)) +
          " · " +
          roles[role],
      );
      for (const button of card.querySelectorAll("[data-do]"))
        button.classList.toggle(
          "chosen",
          button.dataset.do === "audition:" + id,
        );
    });
  }
  voiceDialog.querySelector(".voice-roles").onclick = (e) => {
    const button = e.target.closest("[data-role]");
    if (!button) return;
    role = button.dataset.role;
    const v = styleById.get(draftCast[role]);
    picks.set(v.name, v.id);
    refreshRoles();
  };
  grid.onclick = (e) => {
    const button = e.target.closest("button");
    if (!button) return;
    if (button.dataset.do) {
      const v = styleById.get(Number(button.dataset.do.split(":")[1]));
      picks.set(v.name, v.id);
    } else {
      const [name, variants] = groups[button.dataset.use];
      draftCast[role] = picks.get(name) ?? variants[0].id;
      if (activePreview === "dialog") stopSound();
    }
    refreshRoles();
  };
  refreshRoles();
  const slider = $("#voice-volume");
  const mute = $(".volume-mute");
  let previous = voices.volume || 100;
  function adjustVolume() {
    const value = slider.valueAsNumber;
    if (value) previous = value;
    audio.volume = value / 100;
    slider.style.setProperty("--level", value + "%");
    slider.setAttribute("aria-valuetext", value + "%");
    $(".volume-row output").value = value + "%";
    mute.setAttribute("aria-pressed", String(value === 0));
    mute.title = value ? "静音" : "恢复音量";
  }
  slider.addEventListener("input", adjustVolume);
  mute.addEventListener("click", () => {
    slider.value = slider.valueAsNumber ? 0 : previous;
    adjustVolume();
  });
  adjustVolume();
  voiceDialog.showModal();
  $(".voice-roles button").focus({ preventScroll: true });
}
function draftVoices() {
  return {
    volume: $("#voice-volume").valueAsNumber,
    ...draftCast,
    speed: +$('#voice-form [name="speed"]:checked').value,
  };
}
voiceDialog.addEventListener("submit", (e) => {
  e.preventDefault();
  voices = draftVoices();
  try {
    localStorage.setItem("hiyori-voices", JSON.stringify(voices));
  } catch {}
  voiceDialog.close();
  render(false);
  toast("声线设置已保存");
});
voiceDialog.addEventListener("close", () => {
  if (activePreview) stopSound();
  if (location.hash === "#voices") history.replaceState(null, "", "#home");
  audio.volume = voices.volume / 100;
  voiceDialog.replaceChildren();
});
voiceDialog.addEventListener("change", (e) => {
  if (e.target.type === "radio") stopSound();
});
voiceDialog.addEventListener("click", (e) => {
  if (e.target === voiceDialog) voiceDialog.close();
});
let autoRead = stored("hiyori-auto") !== "off",
  lastSpeak = "",
  blocked = false;
function autoButton() {
  return (
    '<button class="btn autoread" title="自动朗读" data-do="auto-read" aria-pressed="' +
    autoRead +
    '">' +
    icon("speaker") +
    (blocked && autoRead ? "开启声音" : autoRead ? "自动朗读" : "自动朗读关") +
    "</button>"
  );
}
function playCurrent(force = false) {
  const key = app.querySelector("[data-speak]")?.dataset.speak || "";
  const changed = key !== lastSpeak;
  lastSpeak = key;
  if (!autoRead || document.hidden || !key || (!changed && !force)) return;
  if (blocked && !force && !navigator.userActivation?.hasBeenActive) return;
  toggleAudio(key.split(","), voices.speed, "", true);
}
function blockedAudio() {
  blocked = true;
  app
    .querySelectorAll(".autoread")
    .forEach((b) => (b.innerHTML = icon("speaker") + " 开启声音"));
  toast("浏览器需要一次点击才能开启声音");
}

const audio = new Audio();
audio.volume = voices.volume / 100;
let activeAudio = "",
  activeRate = 1,
  playToken = 0,
  activeClip = "",
  activePreview = "";
function updatePlayback() {
  document.querySelectorAll("[data-do]").forEach((button) => {
    const [action, id] = button.dataset.do.split(":");
    let playing = false;
    if (action === "audition") {
      playing = activePreview === "style-" + id;
      if (playing !== button.classList.contains("playing"))
        button.querySelector("i").innerHTML = playing ? "■" : icon("play");
    } else if (action === "preview") {
      playing = activePreview === id;
      button.innerHTML = playing
        ? "■ 停止试听"
        : icon("headphones") + "试听对话";
    } else if (action === "passage" || action === "passage-slow") {
      playing =
        activeAudio === passageClips(+id).join(",") &&
        activeRate === (action === "passage" ? voices.speed : 0.75);
    } else if (action === "story" || action === "story-slow") {
      playing =
        activeAudio === storyClips(+id).join(",") &&
        activeRate === (action === "story" ? voices.speed : 0.75);
    } else if (action === "scene-audio")
      playing = !activePreview && activeAudio === previewClips(scene).join(",");
    else if (action === "dialog" || action === "slow")
      playing =
        !activePreview &&
        activeAudio === sceneIds(+id).join(",") &&
        activeRate === (action === "slow" ? 0.75 : voices.speed);
    else if (action === "audio" || action === "kana")
      playing = !activePreview && (activeClip === id || activeAudio === id);
    else return;
    button.classList.toggle("playing", playing);
    button.setAttribute("aria-pressed", String(playing));
    if (
      [
        "dialog",
        "slow",
        "passage",
        "passage-slow",
        "story",
        "story-slow",
      ].includes(action)
    ) {
      if (platform.mobile && action === "story") {
        button.innerHTML = playing ? icon("stop") + "停止连播" : icon("play") + "连播";
        return;
      }
      button.dataset.idle ||= button.innerHTML;
      button.innerHTML = playing
        ? action.startsWith("story")
          ? "■ 停止"
          : "■ 停止播放"
        : button.dataset.idle;
    }
  });
  document.querySelectorAll(".dialogline").forEach((line) => {
    line.classList.toggle(
      "current",
      !activePreview &&
        !!activeClip &&
        !!line.querySelector('[data-do="audio:' + activeClip + '"]'),
    );
  });
  const box = app.querySelector(".scene-lines");
  const active = box?.querySelector(".current");
  for (const entry of app.querySelectorAll(".gloss-list [data-line]"))
    entry.classList.toggle(
      "linked",
      !!active && box.children[+entry.dataset.line] === active,
    );
  if (active) followLine(box, active, activeAudio.includes(","));
  syncListening();
}
// One speculative request at a time so a tap never waits behind a whole chapter.
const prepared = new Set();
let warmQueue = [],
  warming = false;
async function warmClips(ids) {
  if (platform.mobile) return;
  if (location.protocol === "file:") return;
  warmQueue = ids
    .map((id) => voiceSource(id, voiceFor(id)))
    .filter((src) => !prepared.has(src));
  if (warming) return;
  warming = true;
  try {
    while (warmQueue.length && !document.hidden) {
      const src = warmQueue.shift();
      if (prepared.has(src)) continue;
      const result = await fetch(src, { method: "HEAD", priority: "low" });
      if (!result.ok) break;
      prepared.add(src);
    }
  } catch {
  } finally {
    warming = false;
  }
}
let warmTimer;
function prepareChapter() {
  clearTimeout(warmTimer);
  warmQueue = [];
  const story = app.querySelector("[data-do^='story:']");
  const ids = story
    ? storyClips(+story.dataset.do.split(":")[1])
    : listening
      ? listening.ids
      : route === "lesson"
        ? sceneIds(+arg)
        : route === "flash" &&
            arg === "lesson" &&
            app.querySelector(".word-card") &&
            episodes(+part).length
          ? storyClips(6 * +part + nextGroup(+part))
          : null;
  if (ids)
    warmTimer = setTimeout(
      () => warmClips(ids.slice(listening?.index || 0)),
      350,
    );
}

let loadingAudio, gapTimer;
function stopSound() {
  if (typeof draftAudio !== "undefined") draftAudio.stop();
  clearTimeout(gapTimer);
  clearTimeout(loadingAudio);
  audio.onplaying = null;
  playToken++;
  audio.onended = audio.onerror = null;
  audio.pause();
  activeAudio = activeClip = activePreview = "";
  updatePlayback();
}
function toggleAudio(
  ids,
  rate = voices.speed,
  preview = "",
  automatic = false,
  gap = 0,
) {
  const key = ids.join(",");
  platform.stop();
  // A tap on a short pronunciation always replays it, including during
  // automatic loading.
  const replay = ids.length === 1 && /^[wkx]/.test(key);
  if (!replay && activeAudio === key && activeRate === rate && activePreview === preview) {
    stopSound();
    return;
  }
  stopSound();
  const token = playToken;
  const prefs = preview ? draftVoices() : voices;
  activePreview = preview;
  activeRate = rate;
  activeAudio = key;
  let index = 0;
  async function next() {
    if (token !== playToken) return;
    if (index >= ids.length) {
      stopSound();
      return;
    }
    const id = ids[index++];
    activeClip = id;
    updatePlayback();
    const speaker =
      id === "demo" ? Number(preview.slice(6)) : voiceFor(id, prefs);
    function fail(e) {
      if (token !== playToken || activeClip !== id) return;
      stopSound();
      if (automatic && e?.name === "NotAllowedError") {
        blockedAudio();
        return;
      }
      toast(
        location.protocol === "file:"
          ? "请从本地网站打开扩展词库音频"
          : "播放失败，请重新点击试听",
      );
    }
    audio.onended = () => {
      if (token !== playToken) return;
      if (gap && index < ids.length) gapTimer = setTimeout(next, gap * 1000);
      else next();
    };
    audio.onerror = fail;
    loadingAudio = setTimeout(() => {
      if (token === playToken && activeClip === id) toast("正在准备发音…");
    }, 1100);
    audio.onplaying = () => {
      if (!preview) studyInteraction();
      clearTimeout(loadingAudio);
      if (blocked) {
        blocked = false;
        app
          .querySelectorAll(".autoread")
          .forEach(
            (b) =>
              (b.innerHTML =
                icon("speaker") + (autoRead ? "自动朗读" : "自动朗读关")),
          );
      }
    };
    if (typeof draftAudio !== "undefined" && draftAudio.play(id, rate, audio)) return;
    const url = voiceSource(id, speaker);
    let src = platform.source(url);
    if (src instanceof Promise) {
      try { src = await src; } catch (error) { return fail(error); }
      if (token !== playToken) return;
    }
    if (!src) {
      stopSound();
      if (!automatic) toast(id.startsWith("x") ? "词典扩展发音需在电脑播放" : "请先下载当前声线的课程音频");
      return;
    }
    audio.src = src;
    const position =
      resumeClip?.id === id && resumeClip.actor === speaker
        ? resumeClip.at
        : 0;
    if (!preview) resumeClip = null;
    if (position > 0) audio.currentTime = position;
    audio.playbackRate = rate;
    audio.play().catch(fail);
    if (!preview && /^[pls]/.test(id)) {
      clearTimeout(warmTimer);
      let track = ids;
      if (listening) track = listening.ids;
      else if (ids.length === 1) {
        const sm = /^((?:n\d+-)?)s(\d+)-/.exec(id);
        if (sm) {
          const p = Object.values(coursePacks()).find((pk) => (pk.prefix || "") === sm[1]);
          const st = p?.stories?.[+sm[2]];
          if (st) track = st.lines.map((_, j) => sm[1] + "s" + sm[2] + "-" + j);
        }
      }
      const pos = track?.indexOf(id) ?? -1;
      if (pos >= 0 && track.length > 1) warmClips(track.slice(pos + 1));
    }
  }
  next();
}
let scene = nextUnit();
const previewClips = (i) =>
  episodes(i).length ? storyClips(i * 6) : sceneIds(i);
const sceneIds = (i) => LESSONS[i][3].map((_, j) => "l" + i + "-" + j);
const lessonWords = [
  ...N5_LESSONS.map((_,i)=>courseWords(i)),
  ...(packMounted.has(1)
    ? inStage("l", 1).map((i) => courseWords(i))
    : n4LessonMeta.map(([, ids]) => ids.map((id) => id + offsets[1].w))),
  ...LINKED.map((ids) => ids.map((i) => (i >= 4741 ? extraIds[i - 4741] : i))),
];
const firstWords = [...new Set(lessonWords.flat())];

let route = "",
  arg = "",
  part = "",
  query = "",
  pages,
  kType = 0,
  kGroup = 0,
  showTrans = false,
  showRuby = true,
  listening = null,
  showScript = false,
  flash = null,
  quiz = null;
function homeReview() {
  const words = dueCards().length,
    grammar = dueGrammar().length,
    skills = skillsDue().length,
    wrong = Object.keys(db.mistakes).length;
  const tasks = [
    [
      "cards",
      "词汇复习",
      words ? words + " 个到期" : "背一组新词",
      words ? "flash/due" : "flash",
    ],
    [
      "grammar",
      "语法复习",
      grammar ? grammar + " 项到期" : "语法练习",
      grammar ? "quiz/revisit" : "quiz/grammar",
    ],
    ...(skills || stage === 0
      ? [
          [
            "headphones",
            "听写与回忆",
            skills ? skills + " 项到期" : "听写练习",
            skills ? "train/due" : "train/hear",
          ],
        ]
      : [["headphones", "听力练习", "听音选义", "quiz/listen"]]),
    ...(wrong
      ? [["bookmark", "错题重练", wrong + " 道待练", "quiz/wrong"]]
      : []),
    [
      "pen",
      "每日巩固",
      db.daily[today()]?.completed ? "已完成" : "5 道题",
      "quiz/daily",
    ],
  ];
  return `<section class="panel home-review">
    <div class="home-heading"><h2>今日复习</h2>${link("全部练习" + icon("chev"), "practice", "section-link")}</div>
    ${tasks.map(([ic, name, count, url]) => link(`<span class="task-icon ${ic}">${icon(ic)}</span><strong>${name}</strong><span>${count}</span>${icon("chev")}`, url, "home-task")).join("")}
    </section>`;
}
function homeActivity() {
  const now = new Date(),
    key = day(now),
    { cells, streak } = Insights.calendar(db.days, studyTimes, +now, day);
  const minutes = (ms) =>
    ms < 60000 ? "不足 1 分钟" : Math.floor(ms / 60000) + " 分钟";
  const stat = (title, value) =>
    `<div><dt>${title}</dt><dd>${value}</dd></div>`;
  const grid = cells
    .map(({ date, ms, level, future }) => {
      if (future) return "<i></i>";
      const title =
        date + " · " + (ms ? minutes(ms) : level ? "已学习" : "无记录");
      return `<i data-heat="${level}" title="${title}" aria-label="${title}" ${key === date ? 'aria-current="date"' : ""}></i>`;
    })
    .join("");
  return `<section class="panel home-activity">
    <div class="home-heading"><h2>学习记录</h2><span>近 16 周</span></div>
    <div class="activity-summary"><dl>
      ${stat("连续学习", streak + " 天")}
      ${stat("今日学习", studyTimes[key] ? minutes(studyTimes[key]) : "—")}
    </dl>
    <div class="heat-block"><div class="heatmap">${grid}</div>
    <div class="heat-key">少${range(5)
      .map((n) => `<i data-heat="${n}"></i>`)
      .join("")}多</div></div></div></section>`;
}
function homeProgress() {
  function row(name, url, counts, unit) {
    const { total, mastered, learning, touched } = counts;
    const values = [mastered, learning, touched];
    const detail = unit
      ? "已完成 " + mastered + " 课"
      : "已掌握 " + mastered + " · 学习中 " + learning + " · 已接触 " + touched;
    const bars = values
      .map((n) => `<i style="width:${(100 * n) / total}%"></i>`)
      .join("");
    return link(
      `<span title="${detail}">${name}</span><span class="stage-meter" title="${detail}" aria-label="${detail}">${bars}</span><span><b>${mastered}</b> / ${total}</span>`,
      url,
      "stage-row",
    );
  }
  const units = inStage("l", stage);
  return `<section class="panel home-progress">
    <div class="home-heading"><h2>${STAGES[stage]} 学习进度</h2>${link("全部课程" + icon("chev"), "lessons", "section-link")}</div>
    ${row("单词", "words", Insights.progress(inStage("w", stage), db.review))}
    ${row("语法", "grammar", Insights.progress(inStage("g", stage), db.grammarReview, new Set(db.points)))}
    ${row("课程", "lessons", { mastered: units.filter(finished).length, total: units.length, learning: 0, touched: 0 }, true)}
    <div class="meter-key"><span>已掌握</span><span>学习中</span><span>已接触</span></div></section>`;
}
function homeWeak() {
  const items = Object.entries(db.weak)
    .filter(([key]) => owners[key[0]]?.[+key.slice(1)] === stage)
    .sort((a, b) => b[1].misses - a[1].misses)
    .slice(0, 6);
  if (!items.length) return "";
  return `<section class="panel home-weak"><h2>重点巩固</h2>${items
    .map(([key, stat]) => {
      const id = +key.slice(1),
        word = key[0] === "w";
      const name = word
        ? wordLabel(WORDS[id][0], WORDS[id][0], WORDS[id][1])
        : mixedText(GRAMMAR[id][0]);
      return link(
        `${name}<small>${stat.misses} 次失误</small>${icon("chev")}`,
        "quiz/" + (word ? "word/" : "point/") + id,
        "weak-link",
      );
    })
    .join("")}</section>`;
}
function sectionLabel(i) {
  const n = nextGroup(i);
  const session = db.groups[i]?.sessions[n];
  const { words, scene } = sections[i][n];
  const phase = session?.phase === "comprehension" ? "阅读理解"
    : session?.quiz ? "测验"
    : session?.phase === "reply" ? "接话"
    : scene && session?.phase === "grammar" ? applicationTitle(scene)
    : session?.phase === "listen" ? "盲听"
    : session?.phase === "grammar" ? "精讲"
    : (scene || session?.pos >= words.length) ? "课文" : "单词";
  return "继续第 " + (n + 1) + " 节 · " + phase;
}
function home() {
  const i = nextUnit(),
    step = nextStep(i),
    unit = LESSONS[i],
    done = finished(i);
  const n = passed(i).length,
    total = sections[i].length;
  const label = done
    ? "重新学习"
    : step === 0
      ? db.history[stage]?.i === i || n || db.groups[i]?.active != null
        ? sectionLabel(i)
        : "开始学习"
      : "继续" + flowLabels[step];
  const di = indexDay() % (offsets[stage].g + inStage("g", stage).length),
    g = GRAMMAR[di];
  return `<div class="dashboard">
    <div class="home-main">
      <section class="hero"><div class="hero-copy">
        <div class="eyebrow"><span class="tag">${icon("book")}<span>${unitName(i)} · ${chapters[stage][Math.floor(localId("l", i) / 3)]}</span></span></div>
        <h1 lang="ja" class="${plain(unit[1]).length > 8 ? "long" : ""}">${passageText(unit[1])}</h1>
        <p class="hero-sub">${unit[0]}</p>
        <div class="lesson-completion"><span>已完成 ${n} / ${total} 节</span><div class="progressbar"><i style="width:${(n / total) * 100}%"></i></div></div>
        <div class="actions">${link(icon("play") + label, stepUrl(i, step), "btn primary")}${btn(icon("headphones") + " 试听", "scene-audio", "softplay")}</div>
      </div></section>
      ${homeReview()}
    </div>
    <section class="daily-phrase"><h2>每日一句</h2><div class="daily-copy">
      ${link(passageText(g[3]), "point/" + di, "quotejp")}<p>${esc(g[2])}</p></div>${aud("g" + di, "播放每日一句")}</section>
    <div class="home-stats">${homeActivity()}${homeProgress()}</div>
    ${homeWeak()}
  </div>`;
}
function courseIndex(i) {
  const current = nextGroup(i);
  const entries = sections[i].map((row, n) => {
    const name = typeof row.label === "string" ? row.label : "第 " + (n + 1) + " 节";
    const state = passed(i).includes(n) ? icon("check") : n === current ? "当前" : "";
    return link(`<span class="route-num">${pad(n+1)}</span><strong>${esc(name)}</strong>
      <span class="push"></span><small>${state}</small>${icon("chev")}`,
      stepUrl(i) + "/" + n, "route-item section-entry" + (n === current ? " current" : ""));
  }).join("");
  return `<div class="voice-title"><h2>${esc(LESSONS[i][0])}</h2>
    <button type="button" class="voice-close" data-do="close-index" aria-label="关闭">${icon("close")}</button></div>
    <div class="index-list course-index">
      <div class="course-shortcuts">${link("整课单词","flash/course/"+i)}
      ${link("课文",stepUrl(i,1))}${link("整课测验",stepUrl(i,4))}</div>
      ${entries}</div>`;
}

function tabs() {
  return (
    '<div class="tabbar">' +
    [
      ["lessons", "课程"],
      ["topics", "专题"],
      ["kana", "五十音"],
      ["words", "词汇"],
      ["grammar", "语法"],
    ]
      .map(([url, n]) => link(n, url, "tab " + (route === url ? "active" : "")))
      .join("") +
    "</div>"
  );
}
function search() {
  return (
    '<label class="searchbox">' +
    icon("search") +
    '<input id="query" type="search" value="' +
    esc(query) +
    '" placeholder="搜索日文或中文" aria-label="搜索日文或中文"></label>'
  );
}
function resourcePage() {
  return (
    '<div class="library-bar">' +
    tabs() +
    "</div>" +
    (route === "kana"
      ? kanaPage()
      : route === "topics"
        ? N5Study.topicsList(stage)
        : '<div id="results">' + catalog() + "</div>")
  );
}
function filters() {
  const scopes = ACTIVE_STAGES.length > 1 ? ["all", ...ACTIVE_STAGES] : ACTIVE_STAGES;
  return (
    '<div class="scopes' + (ACTIVE_STAGES.length <= 1 ? " single-stage" : "") + '">' +
    scopes
      .map(
        (t) =>
          '<button aria-pressed="' +
          (filter === t) +
          '" data-do="scope:' +
          t +
          '">' +
          (t === "all" ? "全部等级" : t) +
          "</button>",
      )
      .join("") +
    "</div>"
  );
}
function scoped(k, i) {
  if (k === "w") {
    const s = owners.w[i];
    const ctx = packForStage(s)?.contextual || (s === 0 ? N5_CONTEXTUAL : []);
    if (ctx.includes(i)) return false;
  }
  return filter === "all" || levelOf(k, i) === filter;
}
// Render during catalog creation so search results use the same numbering.
const lessonBadge = (title, number, done) =>
  `<span class="lesson-number" aria-label="${title}${done ? " 已完成" : ""}">
    ${number}${done ? icon("check") : ""}
  </span>`;

// Seamless 3x3 cover atlases driven by each level pack's covers config.
const n5Art = HIYORI_META.n5Covers.lessons;
function coverStyle(id, covers = HIYORI_META.n5Covers) {
  const cell = id % 9;
  const sheets = covers?.sheets || HIYORI_META.n5Covers.sheets;
  const sheet = sheets[Math.floor(id / 9)] || sheets[0];
  return `background-image:url(assets/${sheet});background-size:300% 300%;background-position:${(cell % 3) * 50}% ${Math.floor(cell / 3) * 50}%`;
}
function lessonCover(i) {
  if (platform.mobile) return "";
  const covers = packForLesson(i)?.covers;
  if (!covers) return "";
  const id = covers.lessons[packLocalLesson(i)];
  return id == null ? "" : `<i aria-hidden="true" class="lesson-cover" style="${coverStyle(id, covers)}"></i>`;
}
function mountPages() {
  if (pages) pages.append($("#results [data-pages]"));
}
function catalogIds(kind) {
  return filter === "all" ? range(owners[kind].length) : inStage(kind, STAGES.indexOf(filter));
}
function catalog(tools) {
  const levelTag = (kind, i) => filter === "all"
    ? `<span class="level-tag" data-level="${levelOf(kind, i)}">${levelOf(kind, i)}</span>`
    : "";
  let filtered = [],
    rows = "",
    due = 0,
    action = "";
  if (route === "words") {
    due = Object.values(db.review).filter((v) => v.due <= Date.now()).length;
    action = link(icon("cards") + "开始背词", "flash", "btn primary");
    filtered = catalogIds("w");
    if (query) filtered = filtered.filter(i => WORDS[i].join("").includes(query));
    rows = '<div class="panel word-list" data-pages></div>';
    if (filtered.length) pages = HiyoriCore.catalogPages(filtered, (i) =>
      '<div class="listrow"><div><div class="word" lang="ja">' +
      wordLabel(WORDS[i][0], WORDS[i][0], WORDS[i][1]) +
      '</div><span class="reading">' +
      wordLabel(WORDS[i][1], WORDS[i][0], WORDS[i][1]) +
      '</span>' + levelTag("w", i) + '</div><span class="gloss">' +
      esc(WORDS[i][2]) +
      '</span><span class="push"></span>' +
      aud("w" + i) +
      star("w" + i) +
      "</div>",
    );
  }
  if (route === "lessons") {
    filtered = catalogIds("l");
    if (query) filtered = filtered.filter((i) => {
      const [title, titleJa, , lines] = LESSONS[i];
      return (
        [
          title,
          titleJa,
          ...lines.flat(),
          ...(episodes(i).length
            ? episodes(i).flatMap((scene) => [
                scene.label,
                scene.title,
                ...scene.lines.flatMap(([jp, zh]) => [jp, zh]),
              ])
            : []),
        ].some((line) => plain(line).includes(query) || line.includes(query))
      );
    });
    const visible = new Set(filtered);
    const stages = filter === "all" ? range(STAGES.length) : [STAGES.indexOf(filter)];
    rows = '<div class="lessonmap">' + stages.map(s => routeList(s, visible)).join("") + "</div>";
  }
  if (route === "grammar") {
    action = link("练习填空", "quiz/grammar", "btn primary");
    filtered = catalogIds("g");
    if (query) filtered = filtered.filter(i => GRAMMAR[i].join("").includes(query));
    rows = '<div class="catalog" data-pages></div>';
    if (filtered.length) pages = HiyoriCore.catalogPages(filtered, (i) =>
      '<a class="tile" href="#point/' +
      i +
      '"><span class="chip">' +
      lessonBadge(levelOf("g", i) + " 语法", pad(localId("g", i) + 1)) +
      '</span><h3 lang="ja">' +
      passageText(GRAMMAR[i][0]) + levelTag("g", i) +
      "</h3><small>" +
      esc(GRAMMAR[i][1]) +
      "</small></a>",
    );
  }
  const count = route === "lessons"
    ? (query ? filtered.length + " 课" : filtered.filter(finished).length + " / " + filtered.length + " 课")
    : filtered.length + " 项" + (due ? " · 待复习 " + due : "");
  if (tools) tools.querySelector(".count").textContent = count;
  const toolbar = tools ? "" :
    '<div class="library-tools">' + filters() +
    '<span class="count">' + count + "</span>" + search() + action + "</div>";
  return (
    toolbar +
    (filtered.length ? rows : '<div class="empty">没有找到匹配的内容</div>') +
    (pages
      ? '<div class="actions center above">' +
        btn("加载更多", "more") +
        "</div>"
      : "")
  );
}
function kanaPage() {
  const card = (k, j) => {
    let pos = "";
    if (kGroup === 0) {
      const column = { 36: 1, 37: 3, 38: 5, 43: 1, 44: 5, 45: 1 }[j];
      if (column) pos = 'style="grid-column:' + column + '"';
    }
    return (
      "<button " +
      pos +
      ' class="kanacell ' +
      (db.heard.includes(k.id + "-" + kType) ? "heard" : "") +
      '" data-do="kana:' +
      k.id +
      '" lang="ja">' +
      wordLabel(kType ? k.k : k.h) +
      "<small>" +
      k.r +
      "</small></button>"
    );
  };
  return (
    '<div class="panel"><div class="library-bar"><div class="filters">' +
    ["平假名", "片假名"]
      .map(
        (n, i) =>
          '<button data-do="kt:' +
          i +
          '" class="tab ' +
          (kType === i ? "active" : "") +
          '">' +
          n +
          "</button>",
      )
      .join("") +
    "</div>" +
    link("认读测验", "quiz/kana/" + kGroup + "-" + kType, "btn primary") +
    '</div><div class="filters">' +
    KANA_GROUPS.map(
      ([n], i) =>
        '<button data-do="kg:' +
        i +
        '" class="tab ' +
        (kGroup === i ? "active" : "") +
        '">' +
        n +
        "</button>",
    ).join("") +
    '</div><div class="kanagrid ' +
    (kGroup === 2 ? "compound" : "") +
    '">' +
    kana[kGroup].map(card).join("") +
    '</div><details class="phonetics"><summary>长音和促音</summary><p>长音多占一拍。おばさん 是阿姨，おばあさん 是奶奶。片假名常用「ー」拉长，如 コーヒー。</p><div class="actions">' +
    btn("おばさん " + icon("speaker"), "audio:w125") +
    btn("おばあさん " + icon("speaker"), "audio:w124") +
    btn("コーヒー " + icon("speaker"), "audio:w233") +
    "</div><p>小写的「っ」表示促音，先停一拍再发下一个音。" +
    wordLabel("切手") +
    "（きって）读作 ki、停一拍、te。</p>" +
    btn("きって " + icon("speaker"), "audio:w185") +
    '</details><div class="source-links">' +
    ext(
      "日本国际交流基金 · 假名书写与发音",
      "https://a1.marugotoweb.jp/en/" +
        (kType ? "katakana" : "hiragana") +
        ".php",
    ) +
    "</div></div>"
  );
}
function listeningCue(i) {
  const [line, expression, hint] = CUES[i];
  return (
    '<details class="phonetics"><summary>口语拆解</summary><p><strong lang="ja">' +
    passageText(expression) +
    "</strong>" +
    aud("l" + i + "-" + line, "重听原句") +
    "</p><p>" +
    esc(hint) +
    "</p></details>"
  );
}
// Each authored level pack shares a single set of 6 episodes per lesson between study, listening and review.
function episodes(i) {
  const pack = packForLesson(i);
  if (!pack?.stories?.length) return [];
  const local = packLocalLesson(i);
  return pack.stories.slice(6 * local, 6 * local + 6);
}
function storyRef(n) {
  const i = Math.floor(n / 6), sec = n % 6;
  const pack = packForLesson(i);
  if (!pack?.stories?.length) return null;
  const local = packLocalLesson(i);
  const localStory = 6 * local + sec;
  const story = pack.stories[localStory];
  if (!story) return null;
  return { pack, i, sec, local, localStory, prefix: pack.prefix || "", story };
}
function storyClipId(n, j) {
  const ref = storyRef(n);
  return ref ? ref.prefix + "s" + ref.localStory + "-" + j : "s" + n + "-" + j;
}
function storyClips(n) {
  const ref = storyRef(n);
  return ref ? ref.story.lines.map((_, j) => ref.prefix + "s" + ref.localStory + "-" + j) : [];
}
const storyNames = ["心羽", "柚叶"];
function speakerLabel(story, j) {
  if (story.reading) return pad(j + 1);
  const name = story.roles?.[j] || storyNames[j % 2];
  const avatar = HIYORI_META.avatarFor(name);
  return avatar && !platform.mobile
    ? `<img src="${avatar}" alt="${esc(name)}" title="${esc(name)}">`
    : esc(name);
}
function storyNav(i, n, listening) {
  return (
    '<div class="story-tabs">' +
    episodes(i)
      .map(({ label }, j) =>
        link(
          label,
          (listening ? "listen" : "lesson") + "/" + i + "/" + j,
          j === n ? "chosen" : "",
        ),
      )
      .join("") +
    "</div>"
  );
}
// Measure full rows after layout: ruby, translations and wrapping all change their height.
const studyDialog = $("#study-dialog");
function pager() {
  return `<div class="page-turn"><button data-do="turn:-1" aria-label="上一页">${icon("chev")}</button>
    <span aria-live="polite"></span><button data-do="turn:1" aria-label="下一页">${icon("chev")}</button></div>`;
}
function displayPage(box, index) {
  const pages = box.pages;
  if (!pages?.length) return;
  box.page = Math.min(pages.length - 1, Math.max(0, index));
  const current = pages[box.page];
  const offset = [...box.children].indexOf(current[0]);
  const needed = box.heights
    .slice(offset, offset + current.length)
    .reduce((sum, h) => sum + h, 0);
  const extra = Math.max(
    0,
    (box.clientHeight - 1 - needed) / (2 * current.length),
  );
  box.style.setProperty(
    "--row-space",
    Math.min(12, Math.floor(extra * 2) / 2) + "px",
  );
  for (const row of box.children) row.hidden = !current.includes(row);
  const bar = box.closest("[data-book]").querySelector(".page-turn");
  bar.querySelector("span").textContent = box.page + 1 + " / " + pages.length;
  bar.hidden = pages.length === 1;
  bar.firstElementChild.disabled = box.page === 0;
  bar.lastElementChild.disabled = box.page === pages.length - 1;
  box.scrollTop = 0;
}
function layoutPages(box, anchor) {
  if (box?.closest(".gloss-sheet")) return;
  if (platform.mobile && box.matches(".grammar-desk .example-deck")) return;
  if (!box?.clientHeight) return;
  const rows = [...box.children];
  anchor ??= rows.findIndex((row) => !row.hidden);
  for (const row of rows) row.hidden = false;
  // Measure at the smallest readable padding; allow the page to breathe if space permits.
  box.style.removeProperty("--row-space");
  const heights = rows.map((row) => row.getBoundingClientRect().height);
  const height = box.clientHeight - 1;
  box.heights = heights;
  // Balance the last two pages without splitting a dialogue turn.
  const pages = [];
  let page = [],
    used = 0;
  for (const [i, row] of rows.entries()) {
    if (page.length && used + heights[i] > height) {
      pages.push(page);
      page = [];
      used = 0;
    }
    page.push(row);
    used += heights[i];
  }
  if (page.length) pages.push(page);
  if (pages.length > 1) {
    const last = pages.at(-1),
      prev = pages.at(-2);
    while (
      prev.length > last.length + 1 &&
      used + heights[rows.indexOf(prev.at(-1))] <= height
    ) {
      const moved = prev.pop();
      last.unshift(moved);
      used += heights[rows.indexOf(moved)];
    }
  }
  box.pages = pages;
  displayPage(
    box,
    pages.findIndex((group) => group.includes(rows[anchor])),
  );
}
const pageObserver = new ResizeObserver((entries) => {
  for (const { target } of entries) layoutPages(target);
});
function turnPage(direction, from) {
  const box =
    from?.closest("[data-book]")?.querySelector(".page-body") ||
    app.querySelector(".page-body");
  if (!box?.pages) return;
  const index = box.page + direction;
  if (!box.pages[index]) return;
  if (!box.classList.contains("gloss-list")) stopSound();
  displayPage(box, index);
}
function glossary(
  key,
  terms,
  lines,
  extras = [],
  footer = "",
  bookmarks = false,
) {
  const lexicon = terms.map((w) => [...WORDS[w], w]).concat(extras);
  return `<aside class="panel glossary" data-book="gloss-${key}">
    <div class="book-title"><h3>${icon("book")}词句速查 <small>${lexicon.length}</small></h3>${pager()}</div>
    <div class="page-body gloss-list">${lexicon
      .map(([jp, kana, zh, w, clip = w == null ? null : "w" + w]) => {
        const match = lines.findIndex(([, , hits]) => hits?.[w]);
        const line =
          match >= 0
            ? match
            : lines.findIndex(([text]) => plain(text).includes(jp));
        const label = `<span lang="ja"><b>${wordLabel(jp, jp, kana)}</b>${jp === kana ? "" : `<small>${wordLabel(kana, jp, kana)}</small>`}</span><span>${esc(zh)}</span>`;
        return `<div data-line="${line}">${line < 0 ? `<div>${label}</div>` : `<button title="定位原句" data-do="locate:${line}">${label}</button>`}${clip ? aud(clip, "朗读" + esc(jp)) : ""}${bookmarks ? star("w" + w) : ""}</div>`;
      })
      .join("")}</div>${footer}</aside>`;
}
function spokenPair(i) {
  const [s, j, formal, tip] = N5_SPOKEN[i];
  const [jp, zh] = STORIES[s].lines[j];
  return `<div class="scene-tips spoken-pair"><small>朋友之间 · ${STORIES[s].label}</small><p lang="ja">${passageText(jp)}${aud("s" + s + "-" + j, "听原句")}</p>
 <small>礼貌说法</small><p lang="ja">${passageText(formal)}${aud("s" + s + "-" + (90 + j), "听礼貌说法")}</p>
 <p>${esc(zh)}</p><div class="focus-note">${esc(tip)}</div></div>`;
}
function openStudyTool(tool, n) {
  stopSound();
  const scene = storyRef(n)?.story,
    title = { spoken: "口语对照", reply: "接话练习", tips: "学习提示" }[tool];
  const content =
    tool === "spoken"
      ? spokenPair(n)
      : tool === "reply"
        ? replyPractice(n)
        : `<div class="scene-tips"><p>${esc(scene.note)}</p><p>${esc(scene.tip)}</p>
      ${n === 0 ? '<div class="source-links">' + ext("《彩》问候练习", sourceUrl + "/assets/data/starter/pdf/X_L01.pdf") + ext("基金会原声", sourceUrl + "/starter/audio/lesson1.html") + "</div>" : ""}</div>`;
  studyDialog.innerHTML = `<div class="tool-window" data-book>
    <div class="voice-title"><h2 id="tool-name">${title}</h2><button class="voice-close" aria-label="关闭" data-do="dismiss-tool">${icon("close")}</button></div>
    ${content}</div>`;
  studyDialog.showModal();
}
studyDialog.addEventListener("close", () => {
  studyDialog.replaceChildren();
  stopSound();
});
studyDialog.onclick = (e) => {
  if (e.target === studyDialog) studyDialog.close();
};
function replyPractice(n) {
  const scene = storyRef(n)?.story;
  const prompt = scene?.reply;
  if (!prompt) return "";
  const display = (jp) => "<span>" + passageText(jp, [], showRuby) + "</span>";
  const [j, task] = prompt,
    lines = scene.lines;
  const role = scene.roles?.[j + 1] || storyNames[(j + 1) % 2];
  return `<div class="scene-reply">
    <p>${esc(scene.cue ? "你是" + role + "，" + scene.cue : task)}</p><p lang="ja">${display(lines[j][0])}${aud(storyClipId(n, j), "听对方说")}</p>
    <details><summary>参考回答</summary><p lang="ja">${display(lines[j + 1][0])}${aud(storyClipId(n, j + 1), "听参考回答")}</p><small>${esc(lines[j + 1][1])}</small></details></div>`;
}
let storyIndex;
function storyWords() {
  if (storyIndex) return storyIndex;
  storyIndex = new Map();
  for (const pack of Object.values(coursePacks())) {
    if (!pack?.stories?.length) continue;
    const baseS = (offsets[pack.stage]?.l || 0) * 6;
    pack.stories.forEach(({ lines }, localS) =>
      lines.forEach(([, , hits], j) => {
        for (const id of Object.keys(hits || {}))
          if (!storyIndex.has(+id)) storyIndex.set(+id, [baseS + localS, j]);
      }),
    );
  }
  return storyIndex;
}
function storyExample(id) {
  const source = storyWords().get(id);
  return source ? storyFeedback({ source }) : "";
}
function storyGloss(n) {
  const story = storyRef(n).story;
  const { lines } = story;
  const ids = new Set(
    lines.flatMap(([, , hits]) => Object.keys(hits || {}).map(Number)),
  );
  if (!story.tasks && n >= 6)
    for (const w of courseWords(Math.floor(n / 6))) {
      const word = WORDS[w][0];
      if (word.length >= 2 && lines.some(([jp]) => plain(jp).includes(word)))
        ids.add(w);
    }
  if (!story.tasks && n >= 6 && ids.size < 6) {
    for (const [w] of storyWords()) {
      const word = WORDS[w][0];
      if (word.length >= 2 && lines.some(([jp]) => plain(jp).includes(word)))
        ids.add(w);
      if (ids.size >= 10) break;
    }
  }
  const known = new Set([...ids].map((w) => WORDS[w][0]));
  const extras =
    FIRST_GLOSS[n] ??
    STORY_GLOSS.filter(
      ([term]) =>
        !known.has(term) && lines.some(([jp]) => plain(jp).includes(term)),
    );
  return glossary(n, [...ids], lines, extras);
}
function grammarNavigation(i, section) {
  if (section != null) return {
    tabs: "",
    actions: btn("回到课文", "section-reading") +
      btn("本节盲听" + icon("arrow"), "section-listen", "primary"),
  };
  const labels = sections[i].map(({ scene, label }) => scene ? applicationTitle(scene) : label);
  const n = patternIndex;
  const count = PLAN[i].length;
  const tab = (label, index, active) =>
    `<button class="btn${active ? " chosen" : ""}" data-do="pattern:${index}" aria-pressed="${active}">${esc(label)}</button>`;
  const types = [
    tab("情景讲解", n < count ? n : lastSceneIndex, n < count),
    tab(labels[count], count, n === count),
    tab(labels[count + 1], count + 1, n === count + 1),
  ];
  const topics = n < count
    ? `<div class="story-tabs pattern-tabs">${labels.slice(0, count).map((label, j) => tab(label, j, n === j)).join("")}</div>`
    : "";
  const next = n === labels.length - 1
    ? nextButton(i, 3)
    : btn(esc(labels[n + 1]) + icon("arrow"), "pattern:" + (n + 1), "primary");
  return {
    tabs: `<div class="explain-nav" role="group" aria-label="精讲"><div class="explain-types">${types.join("")}</div>${topics}</div>`,
    actions: link("回到课文", "lesson/" + i + "/" + n) + next,
  };
}
function episodeGrammar(i, section) {
  const n = section ?? patternIndex,
    story = episodes(i)[n],
    k = passageId(i, n),
    lines = story?.lines ?? PASSAGES[k],
    focus = story?.focus ?? PASSAGE_FOCUS[k];
  const nav = grammarNavigation(i, section);
  const gs = PLAN[i][n][1];
  const examples = gs.flatMap((g, index) => {
    const term = focus[index],
      j = lines.findIndex(([jp]) => plain(jp).includes(term));
    const [jp, zh] = lines[j];
    const clip = story ? storyClips(i * 6 + n)[j] : passageClips(k)[j];
    return [
      [jp, zh, clip, term],
      [GRAMMAR[g][3], GRAMMAR[g][2], "g" + g, ""],
    ];
  });
  return `<div class="narrow wide-study grammar-desk"><div class="rule-column">
 ${nav.tabs}
 <section class="panel rule">${gs.map((g) => `<div class="panel-head"><h2>${mixedText(GRAMMAR[g][0])}</h2>${star("g" + g)}</div><p>${mixedText(GRAMMAR[g][1])}</p>`).join("")}
 ${story?.tip ? `<div class="contrast">${mixedText(story.tip)}</div>` : ""}</section>
 <div class="actions story-next">${nav.actions}</div></div>
 <section class="panel examples" data-book="grammar-${i}-${n}"><div class="book-title"><h3>原句与例句</h3>${pager()}</div>
 <div class="page-body example-deck">${examples.map(([jp, zh, clip, term], j) => `<article><small>${pad(j + 1)}</small><div><div class="jp" lang="ja"><span>${passageText(jp, term ? [term] : [])}</span>${aud(clip, "朗读")}</div><p>${esc(zh)}</p></div></article>`).join("")}</div></section></div>`;
}

const vocabMap = new Map();
spellings.forEach((word, w) => {
  if (!vocabMap.has(word)) vocabMap.set(word, w);
});
let sectionIndex;
function wordSection(id) {
  if (!sectionIndex) {
    sectionIndex = [];
    PLAN.forEach((groups, i) =>
      groups.forEach(([ws], n) => ws.forEach(w => sectionIndex[w] = [i, n])),
    );
  }
  return sectionIndex[id];
}
const extrasMap = new Map(
  [...FIRST_GLOSS.flat(), ...STORY_GLOSS].map(([jp, , zh]) => [jp, zh]),
);
let chosenLine = null;
function parseLine(s, j) {
  const story = storyRef(s).story;
  const tokens = story.tasks || s >= N5_INDEX.lines.length
    ? studyTokens(plain(story.lines[j][0])).map(({t,b,p}) => [t,b,p])
    : N5_INDEX.lines[s][j].map((key) => N5_INDEX.tokens[key]);
  const hits = story.lines[j][2] || {};
  return tokens.map(([t, b, p], k) => {
    const note = Hiyori.explain(tokens, k);
    const id = Object.keys(hits).find((w) => hits[w] === t);
    const w =
      id !== undefined
        ? +id
        : ["助词", "助动", "标点", "前缀", "语气"].includes(p) ||
            Hiyori.speech[t] ||
            ["ミオ", "リン", "ソラ", "ちゃん", "さん"].includes(t)
          ? undefined
          : vocabMap.get(b);
    const [lesson, group] = wordSection(w) || [];
    const timing =
      lesson == null
        ? ""
        : lesson > Math.floor(s / 6) ||
            (lesson === Math.floor(s / 6) && group > s % 6)
          ? "预习"
          : lesson === Math.floor(s / 6) && group === s % 6
            ? "本节"
            : "回顾";
    const next = tokens[k + 1]?.[0] || "";
    const change =
      p === "意向"
        ? "意向形"
        : t === b
          ? ""
          : p === "动词" || p === "形容"
            ? /^([てで]|た|だ)/.test(next)
              ? "接续 " + next
              : /^ま/.test(next)
                ? "礼貌形词干"
                : /^な/.test(next)
                  ? "否定词干"
                  : "活用"
            : "";
    return {
      t,
      b,
      p,
      change,
      w,
      timing,
      lesson,
      note: note || extrasMap.get(b) || WORDS[w]?.[2] || p || "",
    };
  });
}
function sentenceHTML(s, j) {
  const story = storyRef(s).story;
  return passageText(
    story.lines[j][0],
    [story.focus || []].flat(),
    (token) =>
      readerSettings.mode !== 3 &&
      (readerSettings.mode !== 1 || (db.review[token.w]?.level || 0) < 2),
    parseLine(s, j),
  );
}
function chunkRubyHTML(jp, chunks) {
  const units = [...jp.matchAll(/\{([^|{}]+)\|([^{}]+)\}|./gu)].map(
    ([src, base, kana]) => ({ src, text: base ?? src, kana }),
  );
  let ui = 0,
    used = 0;
  return chunks.map((chunk) => {
    let need = chunk.text.length,
      out = "";
    while (need > 0 && ui < units.length) {
      const u = units[ui];
      const rem = u.text.length - used;
      if (used === 0 && rem <= need) {
        out +=
          u.kana && showRuby
            ? `<ruby>${esc(u.text)}<rt>${esc(u.kana)}</rt></ruby>`
            : esc(u.text);
        need -= rem;
        ui++;
      } else if (rem <= need) {
        out += esc(u.text.slice(used));
        need -= rem;
        ui++;
        used = 0;
      } else {
        out += esc(u.text.slice(used, used + need));
        used += need;
        need = 0;
      }
    }
    return out;
  });
}
function buildAuthoredChunks(authored, parsed) {
  const ranges = [];
  let pos = 0;
  for (let i = 0; i < parsed.length; i++) {
    const len = parsed[i].t.length;
    ranges.push([pos, pos + len, i]);
    pos += len;
  }
  let cur = 0;
  return authored.map(([text, role, label, note]) => {
    const cStart = cur;
    const cEnd = cur + text.length;
    cur = cEnd;
    const matched = ranges
      .filter(([s, e]) => e > cStart && s < cEnd)
      .map(([, , idx]) => ({ ...parsed[idx], idx }));
    const start = matched.length ? matched[0].idx : 0;
    const end = matched.length ? matched[matched.length - 1].idx : start;
    return { text, role, label, note, start, end, tokens: matched, authored: true };
  });
}
function inspectLine(j, k = -1) {
  const list = app.querySelector(".scene-lines[data-scene]");
  if (!list?.children[j]) return;
  const s = +list.dataset.scene,
    story = storyRef(s).story,
    line = list.children[j],
    panel = app.querySelector(".detail-pane"),
    gloss = app.querySelector(".glossary");
  const parsed = parseLine(s, j);
  const chunks = Array.isArray(story.chunks?.[j])
    ? buildAuthoredChunks(story.chunks[j], parsed)
    : Hiyori.chunkTokens(parsed);
  let activeIdx = k >= 0 ? chunks.findIndex((c) => k >= c.start && k <= c.end) : 0;
  if (activeIdx < 0) activeIdx = 0;
  chosenLine = { s, j, k: k >= 0 ? k : chunks[activeIdx]?.start ?? -1 };
  gloss.hidden = true;
  panel.hidden = false;
  list
    .querySelectorAll(".selected,.picked")
    .forEach((x) => x.classList.remove("selected", "picked"));
  line.classList.add("selected");
  const pickedChunk = chunks[activeIdx];
  if (pickedChunk) {
    for (let idx = pickedChunk.start; idx <= pickedChunk.end; idx++) {
      line
        .querySelectorAll('[data-token="' + idx + '"]')
        .forEach((x) => x.classList.add("picked"));
    }
  }
  const [jp, zh] = story.lines[j],
    clip = storyClipId(s, j);
  const chunkHTML = chunkRubyHTML(jp, chunks);
  const flowHTML = chunks
    .map(
      (c, ci) =>
        `<button type="button" class="chunk role-${c.role}${ci === activeIdx ? " active" : ""}" data-chunk="${ci}" role="tab" aria-selected="${ci === activeIdx}"><span class="chunk-jp" lang="ja">${chunkHTML[ci]}</span><span class="chunk-bar" aria-hidden="true"></span><span class="chunk-tag">${esc(c.label)}</span></button>`,
    )
    .join("");
  const rawTokens = pickedChunk?.tokens || [];
  const activeTokens = pickedChunk?.authored
    ? rawTokens.filter(
        ({ p, w }) =>
          p !== "标点" &&
          (w != null || !["助词", "助动", "语气"].includes(p)),
      )
    : rawTokens;
  const rows = activeTokens
    .map(({ t, b, p, w, note, lesson, timing, change, idx }) => {
      if (p === "标点") return "";
      const meta =
        w != null && lesson != null && lesson >= 0 && owners.l[lesson] != null
          ? `<small class="term-meta">${timing} · ${levelOf("w", w)} 第 ${localId("l", lesson) + 1} 课</small>`
          : w != null && timing
            ? `<small class="term-meta">${timing} · ${levelOf("w", w)} 专题/拓展词</small>`
            : "";
      const desc = note && note !== p ? note : "";
      return `<div class="term" data-term="${idx}"><div class="term-head"><b lang="ja">${wordLabel(t, b)}</b>${p ? `<small class="term-pos">${esc(p)}</small>` : ""}<span class="term-actions"><button class="linkbtn" data-lookup="${esc(b)}" aria-label="查词 ${esc(b)}">${icon("search")}</button>${w != null ? aud("w" + w) + star("w" + w) : ""}</span></div>
 ${change ? `<small class="term-change">${wordLabel(b)} → ${wordLabel(t, b)} · ${esc(change)}</small>` : ""}
 ${desc ? `<p>${esc(desc)}</p>` : ""}${meta}</div>`;
    })
    .join("");
  const chunkNoteHTML = pickedChunk?.note
    ? `<p class="chunk-note">${esc(pickedChunk.note)}</p>`
    : "";
  const focus = [story.focus || []].flat().some((t) => plain(jp).includes(t));
  panel.innerHTML = `<div class="book-title"><h3>句子解析 <small>${pad(j + 1)} / ${story.lines.length}</small></h3><div class="detail-actions">${aud(clip, "朗读本句")}${star(clip)}<button type="button" class="detail-close" data-do="clear-line" aria-label="关闭句子解析"><span class="detail-close-text">词句速查</span><span class="detail-close-icon" aria-hidden="true">${icon("close")}</span></button></div></div>
 <div class="term-list"><div class="chunk-flow" role="tablist" aria-label="句子分段">${flowHTML}</div><div class="line-meaning">${esc(zh)}</div>${focus ? '<div class="focus-note">' + esc(story.tip) + "</div>" : ""}<div class="chunk-detail"><div class="chunk-detail-head"><span>分段详解 · ${esc(pickedChunk?.text || "")}</span></div>${chunkNoteHTML}${rows}</div></div>`;
  followLine(list, line);
}
function clearLine() {
  chosenLine = null;
  const pane = app.querySelector(".detail-pane");
  if (!pane) return;
  pane.hidden = true;
  app.querySelector(".glossary").hidden = false;
  app
    .querySelectorAll(".scene-lines .selected,.scene-lines .picked")
    .forEach((x) => x.classList.remove("selected", "picked"));
}
app.addEventListener("click", (e) => {
  const chunkBtn = e.target.closest(".detail-pane [data-chunk]");
  if (chunkBtn && chosenLine) {
    const ci = +chunkBtn.dataset.chunk;
    const story = storyRef(chosenLine.s).story;
    const parsed = parseLine(chosenLine.s, chosenLine.j);
    const chunks = Array.isArray(story.chunks?.[chosenLine.j])
      ? buildAuthoredChunks(story.chunks[chosenLine.j], parsed)
      : Hiyori.chunkTokens(parsed);
    if (chunks[ci]) inspectLine(chosenLine.j, chunks[ci].start);
    return;
  }
  const line = e.target.closest(".scene-lines[data-scene] .dialogline");
  if (!line || e.target.closest("button") || window.getSelection()?.toString())
    return;
  const k = e.target.closest("[data-token]")?.dataset.token;
  inspectLine(
    [...line.parentElement.children].indexOf(line),
    k == null ? -1 : +k,
  );
});

function storyReader(n, sectionAction = "") {
  const i = Math.floor(n / 6),
    local = n % 6;
  const story = storyRef(n).story,
    ids = storyClips(n);

  const nav = sectionAction ? "" : storyNav(i, local, false);
  const actions =
    sectionAction ||
    (local ? link("上一篇", route + "/" + i + "/" + (local - 1)) : "") +
      (local < 5
        ? link(
            "<span>" + esc(storyRef(n + 1).story.label) + "</span>" + icon("arrow"),
            route + "/" + i + "/" + (local + 1),
            "btn primary",
          )
        : nextButton(i, 2));
  const rows = story.lines
    .map(
      ([jp, zh], j) => `
    <div class="dialogline turn-${story.reading ? "read" : story.turns?.[j] ?? j % 2}">
      <span class="speaker">${speakerLabel(story, j)}</span>
      <div><div class="jp" lang="ja">${sentenceHTML(n, j)}</div>
      ${showTrans ? `<div class="hint">${esc(zh)}</div>` : ""}</div>
      ${aud(ids[j], "播放第" + (j + 1) + "句")}</div>`,
    )
    .join("");

  const toggle = (action, label, on) =>
    `<button data-do="${action}" title="${on ? "隐藏" : "显示"}${label}" aria-pressed="${on}">${label}</button>`;
  const tools = `<div class="reader-tools">


    ${story.reply ? `<button data-do="reply:${n}">接话练习</button>` : ""}
    ${story.tip ? `<button data-do="tips:${n}">提示</button>` : ""}</div>`;
  return `<div class="narrow reader wide-study">
    ${sectionAction ? "" : `<div class="chapter-bar">${nav}<div class="actions story-next">${actions}</div></div>`}
    <div class="reading-desk">
    <section class="panel story-panel" data-book="story-${n}">
      <div class="story-head">
        <h2 lang="ja">${passageText(story.title, [], showRuby)}</h2>
        <div class="read-controls">
          ${btn(icon("play") + "连播", "story:" + n, "primary")}${btn("慢速", "story-slow:" + n)}
          <div class="read-switches">${toggle("trans", "译文", showTrans)}${toggle("ruby", rubyModes[readerSettings.mode], readerSettings.mode !== 3)}</div>
        </div>
      </div>
      ${story.note ? `<p class="scene-intro">${esc(story.note)}</p>` : ""}
      <div class="scene-lines ${readerSettings.mode === 2 ? "hover-kana" : ""}" data-scene="${n}">${rows}</div>
      <div class="story-foot">${tools}${sectionAction}</div>
    </section>${storyGloss(n)}<aside class="panel detail-pane" hidden></aside></div></div>`;
}
let patternIndex = 0, lastSceneIndex = 0;
function selectPattern(n) {
  const i = flowState()?.i;
  if (!sections[i]?.[n] || n === patternIndex) return;
  if (!sections[i][n].scene) lastSceneIndex = n;
  patternIndex = n;
  stopSound();
  render(false);
}
function firstGrammar(section) {
  const n = section ?? patternIndex,
    point = FIRST_PATTERNS[n],
    g = PLAN[0][n][1][0];
  const nav = grammarNavigation(0, section);
  return `<div class="narrow wide-study grammar-desk">
    <div class="rule-column">
      ${nav.tabs}
      <section class="panel rule">
        <div class="panel-head"><h2>${point.title}</h2>${star("g" + g)}</div>
        <strong class="pattern-form">${mixedText(point.formula)}</strong><p>${mixedText(point.rule)}</p>
        <div class="contrast">${point.contrast
          .split("　")
          .map((part) => `<p>${mixedText(part)}</p>`)
          .join("")}</div>
      </section>
      <div class="actions story-next">${nav.actions}</div>
    </div>
    <section class="panel examples" data-book="rule-${n}">
      <div class="book-title"><h3>课文例句 <small>${point.examples.length}</small></h3>${pager()}</div>
      <div class="page-body example-deck">
          ${point.examples
            .map(([s, j, hit, why], idx) => {
              const [jp, zh] = STORIES[s].lines[j];
              return `<article><small>${pad(idx + 1)}</small><div><div class="jp" lang="ja"><span>${passageText(jp, [hit])}</span>${aud("s" + s + "-" + j, "播放例句")}</div>
              <p>${zh}</p><p class="hint">${mixedText(why)}</p></div></article>`;
            })
            .join("")}
      </div>
    </section></div>`;
}
function episodeQuiz(i) {
  const result = [],
    scenes = episodes(i);
  function add(n, j, kind, stem, options, reading = "", grammar = null) {
    const s = i * 6 + n;
    result.push({
      id: "episode-" + i + "-" + result.length,
      type: "story",
      i,
      kind,
      stem,
      opts: shuffled(options),
      ans: options[0],
      media: null,
      source: [s, j],
      reading,
      grammar,
      clip: kind === "听力" ? "s" + s + "-" + j : null,
      why: grammar == null ? scenes[n].label : scenes[n].tip,
    });
  }
  const mistakes = (rows, j, col) =>
    shuffled(
      [...new Set(rows.map((r) => r[col]))].filter((t) => t !== rows[j][col]),
    ).slice(0, 2);
  scenes.forEach(({ lines, check, focus }, n) => {
    if (check) {
      const [j, stem, ...opts] = check;
      add(
        n,
        j,
        "阅读",
        stem,
        opts,
        lines
          .slice(Math.max(0, j - 2), j + 1)
          .map(
            ([jp], a) =>
              (scenes[n].roles?.[Math.max(0, j - 2) + a] ||
                storyNames[(Math.max(0, j - 2) + a) % 2]) +
              "　" +
              ruby(jp),
          )
          .join("<br>"),
      );
      const hear = (j + 3) % lines.length;
      add(n, hear, "听力", "这句话是什么意思？", [
        lines[hear][1],
        ...mistakes(lines, hear, 1),
      ]);
      const a = lines.findIndex(([, , hits]) =>
        Object.values(hits).some((x) => x.length >= 2),
      );
      const [jp, zh, hits] = lines[a],
        key = Object.values(hits).find((t) => t.length >= 2);
      const distractors = shuffled(
        PLAN[i][n][0]
          .map((w) => WORDS[w][0])
          .filter(
            (t) =>
              !plain(jp).includes(t) &&
              !Object.keys(hits).some((w) => WORDS[w][0] === t),
          ),
      );
      add(
        n,
        a,
        "词汇",
        plain(jp).replace(key, "（　）"),
        [key, ...distractors.slice(0, 2)],
        esc(zh),
      );
      focus.forEach((term, k) => {
        const row = lines.findIndex(([jp]) => plain(jp).includes(term));
        add(
          n,
          row,
          "语法",
          plain(lines[row][0]).replace(term, "（　）"),
          [term, ...scenes[n].alternatives[k]],
          esc(lines[row][1]),
          PLAN[i][n][1][k],
        );
      });
    } else {
      const j = lines.length - 1;
      if (n === 5)
        add(
          n,
          j,
          "口语",
          "根据本篇对话，下一句是什么？",
          [plain(lines[j][0]), ...mistakes(lines, j, 0).map(plain)],
          ruby(lines[j - 1][0]),
        );
      else
        add(
          n,
          j,
          "阅读",
          "这句话是什么意思？",
          [lines[j][1], ...mistakes(lines, j, 1)],
          ruby(lines[j][0]),
        );
      const h = 2;
      add(n, h, "听力", "这句话是什么意思？", [
        lines[h][1],
        ...mistakes(lines, h, 1),
      ]);
    }
  });
  return result;
}

function firstQuiz() {
  return FIRST_CHECK.map(([kind, s, j, stem, options, why, grammar], idx) => {
    const [jp] = STORIES[s].lines[j];
    return {
      id: "first-day-" + idx,
      type: "story",
      kind,
      i: 0,
      media: null,
      grammar,
      stem,
      opts: shuffled(options),
      ans: options[0],
      why,
      clip: kind === "听力" ? "s" + s + "-" + j : null,
      reading: ["阅读", "口语"].includes(kind) ? ruby(jp) : "",
      source: [s, j],
    };
  });
}
function storyFeedback(q) {
  if (q.transcript) return q.transcript.map(([jp,zh]) =>
    `<div class="usage"><div lang="ja">${passageText(jp)}</div><small>${esc(zh)}</small></div>`).join("");
  const [s, j] = q.source,
    [jp, zh] = storyRef(s).story.lines[j];
  return `<div class="usage"><div lang="ja">${passageText(jp)}${aud(storyClipId(s, j), "重听原句")}</div><small>${zh}</small></div>`;
}

function listenExtras(panel, j) {
  const l = listening;
  if (!l.story) return;
  panel.querySelector(".sentence-save").innerHTML = star(l.ids[j]);
  const toggle = panel.querySelector('[data-do="loop-tools"]');
  toggle.setAttribute("aria-expanded", String(!!l.tools));
  const tray = panel.querySelector(".loop-settings");
  tray.hidden = !l.tools;
  const button = (key, txt, active) =>
    `<button data-do="${key}" aria-pressed="${active}">${txt}</button>`;
  tray.innerHTML = `<div>循环 ${[1, 2, 3, 5].map((n) => button("repeat:" + n, n + " 次", l.repeat === n)).join("")}</div>
 <div>留白 ${[0, 1, 2, 4].map((n) => button("pause-gap:" + n, n ? n + " 秒" : "无", l.gap === n)).join("")}</div>
 <div>选段 ${button("loop-a", "A · " + (l.from == null ? "起句" : l.from + 1), l.from != null)}${button("loop-b", "B · " + (l.to == null ? "末句" : l.to + 1), l.to != null)}${button("loop-clear", "清除", false)}</div>`;
  toggle.textContent =
    l.repeat > 1 || l.gap || l.from != null || l.to != null
      ? `${l.repeat} 次 · ${l.gap}s`
      : "精听";
  panel.querySelector('[data-do="chain"]').textContent = activeAudio.includes(
    ",",
  )
    ? "停止"
    : l.from != null || l.to != null
      ? "选段"
      : "连播";
  const target = panel.querySelector(".dictate");
  if (target.dataset.line !== String(j)) {
    target.dataset.line = j;
    target.innerHTML =
      '<form><input aria-label="听写本句" autocomplete="off" placeholder="听写本句，可用假名"><button class="btn">核对</button></form><p aria-live="polite"></p>';
  }
  target.hidden = !l.write;
  panel
    .querySelector('[data-do="write-line"]')
    .setAttribute("aria-pressed", String(!!l.write));
}
app.addEventListener("submit", (e) => {
  if (!e.target.closest(".dictate")) return;
  e.preventDefault();
  const l = listening,
    src = l.lines[l.index][0],
    input = e.target.querySelector("input").value;
  const ok = Drills.accepts(
    { answer: plain(src), also: [Drills.reading(src)] },
    input,
  );
  e.target.nextElementSibling.textContent = ok
    ? "正确，试着跟读一遍。"
    : "和原句有差异，可以重听或查看原文。";
  if (ok) activity();
});

function listeningPlayer(i, n, session) {
  const local = n;
  n += i * 6;
  const story = storyRef(n)?.story;
  const k = session && !story ? passageId(i, local) : null;
  const lines = story?.lines ?? (k != null ? PASSAGES[k] : LESSONS[i][3]);
  const start = session ? session.sentence : +location.hash.split("/")[3];
  if (!listening && session) showScript = showTrans = false;
  listening ??= {
    lines,
    ids: story ? storyClips(n) : k != null ? passageClips(k) : sceneIds(i),
    session,
    story: !!story,
    repeat: story ? readerSettings.repeat || 1 : 1,
    gap: story ? readerSettings.gap || 0 : 0,
    index: lines[start] ? start : 0,
    slow: false,
  };
  const reply = session && sections[i][local].scene?.reply;
  const next = session
    ? `<div class="actions section-next">${btn("回看精讲", "section-grammar")}${btn((reply ? "接话练习" : "本节测验") + icon("arrow"), reply ? "section-reply" : "start-section", "primary")}</div>`
    : story && local < 5
      ? link(
          "<span>" + esc(storyRef(n + 1).story.label) + "</span>" + icon("arrow"),
          "listen/" + i + "/" + (local + 1),
          "btn primary",
        )
      : nextButton(i, 4);
  return `<div class="narrow listening">
 ${story && !session ? `<div class="chapter-bar">${storyNav(i, local, true)}<div class="actions story-next">${next}</div></div>` : ""}
 <div class="player-space"><section class="panel ear">
 <div class="ear-heading">${lessonCover(i)}<h2 lang="ja">${passageText(story ? story.title : LESSONS[i][1])}</h2><div class="sentence-save"></div><span aria-live="polite"></span></div>
 <div class="segments">${lines.map((_, j) => `<button data-do="seek:${j}" aria-label="切换到第 ${j + 1} 句"></button>`).join("")}</div>
 <div class="transport">
 <button data-do="seek-prev" aria-label="上一句">${icon("chev")}</button>
 <button data-do="hear"></button>
 <button data-do="seek-next" aria-label="下一句">${icon("chev")}</button>
 </div>
 <div class="ear-controls">
 <button data-do="chain">连播</button><button data-do="pace">慢速</button>
 <button data-do="script">原文</button><button data-do="trans">译文</button>
 ${story ? '<button data-do="loop-tools">精听</button><button data-do="write-line">听写</button>' : ""}</div><div class="loop-settings" hidden></div><div class="dictate" hidden></div>
 ${platform.mobile ? '<button class="btn screen-listen">锁屏连播</button>' : ""}
 <div class="ear-line" aria-live="polite"></div>
 </section>${story && !session ? "" : next}</div></div>`;
}
function selectSentence(index) {
  if (listening.index === index) return;
  listening.index = index;
  if (listening.session) {
    listening.session.sentence = index;
    rememberSection(+part);
    save();
  }
  if (!activeClip) prepareChapter();
  showScript = showTrans = false;
}
function syncListening() {
  const panel = app.querySelector(".ear");
  if (!panel) return;
  const { ids, lines, slow } = listening;
  const playing = activePreview ? -1 : ids.indexOf(activeClip);
  if (playing >= 0) selectSentence(playing);
  const j = listening.index;
  const control = (name) => panel.querySelector('[data-do="' + name + '"]');
  panel.querySelector(".ear-heading > span").textContent =
    pad(j + 1) + " / " + pad(lines.length);
  panel.querySelectorAll(".segments button").forEach((b, k) => {
    b.classList.toggle("past", k < j);
    b.setAttribute("aria-current", String(k === j));
  });
  control("seek-prev").disabled = j === 0;
  control("seek-next").disabled = j === lines.length - 1;
  control("hear").innerHTML = playing >= 0 ? "■" : icon("play");
  control("hear").setAttribute(
    "aria-label",
    playing >= 0 ? "停止" : "播放本句",
  );
  const chain = playing >= 0 && activeAudio.includes(",");
  control("chain").textContent = chain ? "停止" : "连播";
  for (const [name, on] of Object.entries({
    chain,
    pace: slow,
    script: showScript,
    trans: showTrans,
  }))
    control(name).setAttribute("aria-pressed", String(on));
  listenExtras(panel, j);
  const [jp, zh] = lines[j];
  panel.querySelector(".ear-line").innerHTML =
    (showScript ? `<div lang="ja">${passageText(jp)}</div>` : "") +
    (showTrans ? `<div class="hint">${esc(zh)}</div>` : "");
}
function followLine(box, line, center = false) {
  const scroller =
    box.scrollHeight > box.clientHeight + 1
      ? box
      : box.closest(".story-panel") || box;
  const area = scroller.getBoundingClientRect(),
    row = line.getBoundingClientRect();
  if (center || row.top < area.top || row.bottom > area.bottom)
    scroller.scrollTop +=
      row.top - area.top - Math.max(0, (area.height - row.height) / 2);
}
function reader(i, blind) {
  const n = /^[0-5]$/.test(part) ? +part : 0;
  if (!blind && episodes(i).length && n>=4) return N5Study.exercise(i,n);
  if (blind) return listeningPlayer(i, n);
  if (episodes(i).length) return storyReader(6 * i + n);
  const [cn, jp, gi, lines] = LESSONS[i],
    num = pad(localId("l", i) + 1),
    ref = owners.l[i] === 1 ? n4LessonMeta[localId("l", i)][0] : i + 1,
    unit = pad(ref % 100),
    volume = Math.floor(ref / 100),
    series = ["starter", "elementary01", "elementary02"][volume],
    prefix = ["X", "Y", "Z"][volume];
  const sources =
    owners.l[i] < 2
      ? '<div class="source-links">' +
        ext(
          "《彩》配套教材",
          sourceUrl +
            "/assets/data/" +
            series +
            "/pdf/" +
            prefix +
            "_L" +
            unit +
            ".pdf",
        ) +
        ext(
          "基金会原声音频",
          sourceUrl + "/" + series + "/audio/lesson" + unit + ".html",
        ) +
        "</div>"
      : "";
  return (
    '<div class="narrow reader wide-study"><div class="reading-desk"><section class="panel story-panel" data-book="lesson-' +
    i +
    '"><div class="panel-head"><div><span class="en">LESSON ' +
    num +
    '</span><h2 lang="ja">' +
    passageText(jp) +
    "</h2></div>" +
    '</div><div class="actions">' +
    btn(icon("play") + "播放对话", "dialog:" + i, "primary") +
    btn("慢速 0.75×", "slow:" + i) +
    btn(showTrans ? "隐藏译文" : "显示译文", "trans") +
    btn(showRuby ? "隐藏假名" : "显示假名", "ruby") +
    '</div><div class="scene-lines">' +
    lines
      .map(
        ([s, t], j) =>
          '<div class="dialogline"><span class="speaker">' +
          speakerRole(i, j).toUpperCase() +
          "</span><div>" +
          '<div class="jp" lang="ja">' +
          passageText(s, [], showRuby) +
          "</div>" +
          (showTrans ? '<div class="hint">' + t + "</div>" : "") +
          "</div>" +
          aud("l" + i + "-" + j, "播放第" + (j + 1) + "句") +
          "</div>",
      )
      .join("") +
    '</div><div class="story-foot">' +
    link("本课词句", "flash/lesson/" + i) +
    nextButton(i, 2) +
    "</div></section>" +
    glossary(
      "lesson-" + i,
      lessonWords[i],
      lines,
      [],
      listeningCue(i) + sources,
      true,
    ) +
    "</div></div>"
  );
}
function wordScene(id, preferred) {
  const entry = extensionFor(id,preferred);
  if (entry) return extensionExample(entry);
  if (packForStage(owners.w[id])?.stories && storyWords().has(id)) return storyExample(id);
  const i = lessonWords[preferred]?.includes(id)
    ? preferred
    : lessonWords.findIndex((row) => row.includes(id));
  if (i < 0) return "";
  const lines = LESSONS[i][3],
    [word, reading] = WORDS[id];
  const variants = [word, reading, word.slice(0, -1), reading.slice(0, -1)];
  // 休み is a noun in 昼休み. The following line contains the verb 休む.
  if (preferred === 8 && word === "休む") variants.unshift("休みます");
  let j = -1;
  for (const v of variants) {
    if (!v) continue;
    j = lines.findIndex(([s]) => plain(s).includes(v));
    if (j >= 0) break;
  }
  if (j < 0) return "";
  const [jp, zh] = lines[j];
  return (
    '<div class="usage"><div lang="ja">' +
    passageText(jp) +
    aud("l" + i + "-" + j, "重听原句") +
    "</div><small>" +
    zh +
    "</small></div>"
  );
}
function recall(i) {
  if (!RECALL[i]) return "";
  const [previous, note, line = FOCUS[previous][0]] = RECALL[i];
  const g=RECALL[i][3];
  const [jp, zh] = g==null?LESSONS[previous][3][line]:[GRAMMAR[g][3],GRAMMAR[g][2]];
  return (
    '<details class="phonetics recall"><summary>回听 ' +
    unitName(previous) +
    " · " +
    LESSONS[previous][0] +
    '</summary><div class="usage"><div lang="ja">' +
    passageText(jp) +
    aud(g==null?"l" + previous + "-" + line:"g"+g, "回听旧课") +
    "</div><small>" +
    esc(zh) +
    "</small></div><p>" +
    esc(note) +
    "</p></details>"
  );
}
function bridge(i) {
  const pair = PAIRS[i];
  if (!pair) return "";
  const [title, a, b, note, links] = pair;
  return (
    '<div class="compare"><h3>' +
    title +
    '</h3><p lang="ja">' +
    passageText(a) +
    '</p><p lang="ja">' +
    passageText(b) +
    "</p><small>" +
    note +
    "</small></div>" +
    '<details class="phonetics"><summary>相关语法 · ' +
    links.length +
    "</summary>" +
    links
      .map((id) => {
        const g = offsets[owners.l[i]].g + id,
          [pat, desc, zh, jp] = GRAMMAR[g];
        return (
          '<div class="related"><strong>' +
          esc(pat) +
          "</strong><p>" +
          mixedText(desc) +
          '</p><div lang="ja">' +
          passageText(jp) +
          aud("g" + g) +
          "</div><small>" +
          zh +
          "</small></div>"
        );
      })
      .join("") +
    "</details>"
  );
}
function unitQuiz(i) {
  if(episodes(i).length)return n5Questions(i,5);
  const group = Math.floor(i / 3) * 3;
  const units = [group, group + 1, group + 2];
  const qs = units.flatMap((j) => [
    mkQ("focus", j),
    mkQ("word", pickOne(courseWords(j)), Math.random, false, j),
    mkQ("point", pickOne(courseGrammar(j))),
    mkQ("listen", j),
  ]);
  const links = units.map((j) => RECALL[j]?.[0]).filter((j) => j < group);
  const earlier = links.length ? links : db.done.filter((j) => j < group);
  if (earlier.length) qs.push(mkQ("focus", pickOne(earlier)));
  return shuffled(qs);
}
const pickOne = (a) => a[Math.floor(Math.random() * a.length)];

function explainFocus(i) {
  if (owners.l[i] === 1) return N4_FOCUS_NOTES[localId("l", i)];
  const [line, token] = FOCUS[i],
    [cueLine, cue, note] = CUES[i];
  if (line === cueLine && (cue.includes(token) || token.includes(cue)))
    return note;
  return GRAMMAR[LESSONS[i][2]][1];
}
function lessonGrammar(i) {
  if (episodes(i).length) {
    const n=N5Study.section();
    return N5Study.grammar(i,[0,1,2,3].includes(n)?n:0);
  }
  const scene = sections[i][patternIndex]?.scene;
  if (scene) return applicationExplanation(i * 6 + patternIndex, scene, grammarNavigation(i));
  if (i === 0) return firstGrammar();
  if (episodes(i).length) return episodeGrammar(i);
  const [j, expr] = FOCUS[i],
    [sentence, zh] = LESSONS[i][3][j],
    gi = LESSONS[i][2],
    g = GRAMMAR[gi];

  return (
    '<div class="narrow wide-study grammar-desk"><div class="rule-column"><section class="panel rule"><div class="panel-head"><h2 lang="ja">' +
    mixedText(g[0]) +
    "</h2>" +
    star("g" + gi) +
    '</div><div class="dialogline"><div><div class="jp" lang="ja">' +
    passageText(sentence, [expr], false) +
    '</div><p class="hint">' +
    zh +
    "</p></div>" +
    aud("l" + i + "-" + j) +
    "</div><p>" +
    mixedText(explainFocus(i)) +
    (explainFocus(i) === g[1] ? "" : "</p><p>" + esc(g[1])) +
    '</p></section><div class="actions story-next">' +
    btn("练习原句", "try-focus:" + i) +
    nextButton(i, 3) +
    '</div></div><section class="panel grammar-links">' +
    bridge(i) +
    recall(i) +
    '<details class="phonetics"><summary>再看一个例句</summary><p lang="ja">' +
    passageText(g[3]) +
    aud("g" + gi) +
    "</p><p>" +
    esc(g[2]) +
    "</p></details></section></div>"
  );
}

function verbGuide() {
  const forms = [
    ["買う", "買います", "買わない", "買って", "買った"],
    ["書く", "書きます", "書かない", "書いて", "書いた"],
    ["泳ぐ", "泳ぎます", "泳がない", "泳いで", "泳いだ"],
    ["話す", "話します", "話さない", "話して", "話した"],
    ["待つ", "待ちます", "待たない", "待って", "待った"],
    ["死ぬ", "死にます", "死なない", "死んで", "死んだ"],
    ["遊ぶ", "遊びます", "遊ばない", "遊んで", "遊んだ"],
    ["読む", "読みます", "読まない", "読んで", "読んだ"],
    ["帰る", "帰ります", "帰らない", "帰って", "帰った"],
    ["行く", "行きます", "行かない", "行って", "行った"],
    ["食べる", "食べます", "食べない", "食べて", "食べた"],
    ["見る", "見ます", "見ない", "見て", "見た"],
    ["する", "します", "しない", "して", "した"],
    ["来る", "来ます", "来ない", "来て", "来た"],
  ];
  return (
    '<details class="phonetics"><summary>动词变形速查</summary><p>一类动词按词尾变化。二类动词去掉最后的「る」再接词尾。三类动词「する、来る」要单独记。</p><div class="table-scroll"><table><thead><tr><th>辞书形</th><th>ます形</th><th>ない形</th><th>て形</th><th>た形</th></tr></thead><tbody>' +
    forms
      .map(
        (row, i) =>
          ([0, 10, 12].includes(i)
            ? '<tr><th colspan="5">' +
              (i === 0
                ? "一类 · 五段"
                : i === 10
                  ? "二类 · 一段"
                  : "三类 · 不规则") +
              "</th></tr>"
            : "") +
          "<tr>" +
          row
            .map((word) => '<td lang="ja">' + wordLabel(word, row[0]) + "</td>")
            .join("") +
          "</tr>",
      )
      .join("") +
    "</tbody></table></div><p>「行く」的て形是「行って」。来る读 くる，来ます读 きます，来ない读 こない。</p></details>"
  );
}
function point(i) {
  const [p, desc, zh, ex] = GRAMMAR[i];
  return (
    '<div class="narrow">' +
    back("语法手册", "grammar") +
    head("语法研习", levelOf("g", i) + " · " + pad(localId("g", i) + 1)) +
    '<div class="panel"><div class="panel-head"><h2>' +
    mixedText(p) +
    "</h2>" +
    star("g" + i, true) +
    "</div><p>" +
    mixedText(desc) +
    '</p><div class="dialogline"><div><div class="jp">' +
    passageText(ex) +
    '</div><p class="hint">' +
    esc(zh) +
    "</p></div>" +
    aud("g" + i) +
    "</div>" +
    (i >= 30 && i <= 56 ? verbGuide() : "") +
    '<div class="above">' +
    link("练习这个语法点" + icon("arrow"), "quiz/point/" + i, "btn primary") +
    "</div></div></div>"
  );
}

function startFlash(mode) {
  if (mode === "course" && /^\d+$/.test(part) && PLAN[+part]) {
    const ids = [...new Set(courseWords(+part))];
    flash = { ids, idx: 0, flip: false, again: [], mode, lesson: +part };
    return;
  }
  const s = filter === "all" ? stage : STAGES.indexOf(filter);
  const ids = [
    ...new Set([
      ...firstWords.filter((i) => owners.w[i] === s),
      ...inStage("w", s),
    ]),
  ];
  const due = dueCards(),
    fresh = ids.filter((i) => !db.review[i]);
  let queue =
    mode === "saved"
      ? db.stars
          .filter((k) => /^[wx]/.test(k))
          .map((k) => (k[0] === "x" ? k : +k.slice(1)))
      : mode === "due"
        ? due
        : [...due, ...fresh];
  const lesson = null;
  const idsToLearn = mode === "saved" ? queue : queue.slice(0, 12);
  flash = { ids: idsToLearn, idx: 0, flip: false, again: [], mode, lesson };
}
function flashPage() {
  if (!flash) {
    startFlash(arg);
  }
  let f = flash,
    i = f.ids[f.idx];
  const course = f.mode === "course";
  const returnUrl = course ? "lessons" : f.mode === "saved" ? "saved" : "words";
  const returnLabel = course ? "课程" : f.mode === "saved" ? "收藏" : "返回词库";
  const header = back(returnLabel, returnUrl) +
    head(course ? unitName(f.lesson) + " · 单词" : "单词记忆", "FLASHCARDS");
  if (i === undefined)
    return (
      '<div class="narrow">' + header +
      '<div class="panel studybox"><h2>' +
      (f.ids.length ? "本组复习完成" : "当前没有待学词卡") +
      '</h2><p class="hint">' +
      (f.ids.length
        ? "已根据回忆结果安排下次复习。"
        : "可以去词库浏览词条，或练习收藏的单词。") +
      '</p><div class="actions center">' +
      (f.again.length ? btn("再练不熟的词", "retry-flash", "primary") : "") +
      (!f.mode && f.ids.length ? btn("下一组", "new-flash") : "") +
      (course
        ? link("阅读课文", "lesson/" + f.lesson, "btn primary")
        : link(returnLabel, returnUrl)) +
      "</div></div></div>"
    );
  return (
    '<div class="narrow">' +
    header +
    '<div class="section-tools" data-speak="' +
    cardClip(i) +
    '"><span>词卡</span>' +
    autoButton() +
    "</div>" +
    '<div class="progresslabel"><span>本组进度</span><span>' +
    pad(f.idx + 1) +
    " / " +
    pad(f.ids.length) +
    '</span></div><div class="progressbar"><i style="width:' +
    (100 * f.idx) / f.ids.length +
    '%"></i></div><div class="panel above">' +
    wordCard(i, f.flip, "grade", () =>
      typeof i === "string" ? "" : wordScene(i, f.lesson),
      extensionFor(i, f.lesson),
    ) +
    "</div></div>"
  );
}
function wordCard(id, revealed, action, example, extension) {
  const clip = cardClip(id),
    external = clip.startsWith("x");
  const [word, reading, meaning] = external ? Lexicon.card(id) : WORDS[id];
  const left = revealed
    ? btn("还不熟", action + ":0")
    : btn("查看释义", action === "learn" ? "reveal" : "flip");
  return (
    '<div class="panel-head" data-speak="' +
    clip +
    '"><span class="en">' +
    (external ? "词典" : levelOf("w", id)) +
    " VOCABULARY</span>" +
    star(clip, true) +
    '</div><div class="studybox word-card' + (extension ? " extension-card" : "") + '"><div class="word-body"><div class="word-copy"><div class="big" lang="ja">' +
    wordLabel(word, word, reading, external ? clip.slice(1) : "") +
    '</div><div class="sub">' +
    (word === reading
      ? ""
      : wordLabel(reading, word, reading, external ? clip.slice(1) : "") +
        " ") +
    aud(clip) +
    "</div>" +
    (revealed
      ? (extension ? '<small class="extension-label">扩展词 · '+esc(extension.scene)+'</small>' : "") +
        '<div class="meaning">' +
        esc(meaning) +
        "</div>" +
        example() +
        (owners.w[id] === 0
          ? `<small class="skill-time">认词 ${Review.clock(db.review[id])}　听写 ${Review.clock(db.skills.hear[id])}　回忆 ${Review.clock(db.skills.recall[id])}</small>`
          : "")
      : "") +
    '</div></div><div class="actions center">' +
    left +
    btn(icon("check") + "记住了", action + ":1", "primary") +
    "</div></div>"
  );
}
function scheduleWord(i, ok) {
  if (typeof i === "string") schedule(Lexicon.extraQueue(), i.slice(1), ok);
  else schedule(db.review, i, ok);
}
function schedule(queue, i, ok) {
  queue[i] = Review.grade(queue[i], ok);
}
function grade(ok) {
  const i = flash.ids[flash.idx];
  trackWord(i, ok);
  scheduleWord(i, ok);
  if (!ok) flash.again.push(i);
  flash.idx++;

  flash.flip = false;
  activity();
  stopSound();
  render(false);
}
const quizNames = {
  story: "情景练习",
  revisit: "语法复习",
  dictation: "听音补词",
  meaning: "课文理解",
  unit: "单元复习",
  daily: "每日巩固",
  focus: "原句填空",
  line: "听懂原句",
  kana: "假名认读",
  word: "词义选择",
  grammar: "语法填空",
  read: "阅读理解",
  listen: "听力问答",
  point: "句意理解",
  wrong: "错题重练",
};
let drill;
function skillsDue() {
  return ["hear", "recall"]
    .flatMap((mode) => Review.due(db.skills[mode]).map((w) => ({ mode, w })))
    .sort((a, b) => db.skills[a.mode][a.w].due - db.skills[b.mode][b.w].due);
}
function drillWord({ mode, w }) {
  return HiyoriCore.wordQuestion(mode, w, WORDS[w]);
}
function arrangeFrame(q) {
  if (q.mode === "order") {
    q.tiles = shuffled(q.parts);
    if (q.tiles.join("") === q.answer) q.tiles.reverse();
  }
  return q;
}
function newDrill(mode) {
  const i = mode === "lesson" ? +part : nextUnit(0),
    deck = PLAN.slice(0, N5_LESSONS.length).flatMap((groups) => groups.flatMap(([ws]) => ws));
  const known = deck.filter((w) => db.review[w]),
    pool = [...new Set([...known, ...courseWords(i)])];
  let qs = [];
  if (mode === "lesson") {
    const words = shuffled(courseWords(i)).slice(0, 4);
    qs = words.map((w, j) => drillWord({ mode: j % 2 ? "recall" : "hear", w }));
    qs.splice(2, 0, Drills.frame(i, "particle"));
    qs.push(arrangeFrame(Drills.frame(i, "order")));
  } else if (mode === "due") qs = skillsDue().slice(0, 10).map(drillWord);
  else if (["hear", "recall"].includes(mode)) {
    const due = Review.due(db.skills[mode]);
    const ids = [
      ...new Set([
        ...due,
        ...shuffled(known.filter((w) => !db.skills[mode][w])),
        ...shuffled(pool.filter((w) => !db.skills[mode][w])),
        ...shuffled(pool),
      ]),
    ];
    qs = ids.slice(0, 10).map((w) => drillWord({ mode, w }));
  } else if (mode === "verb") {
    const forms = ["ます形", "ない形", "て形", "た形"];
    const learned = new Set(
      [...known, ...PLAN.slice(0, i + 1).flatMap((_, j) => courseWords(j))].map(
        (w) => WORDS[w][0],
      ),
    );
    const verbs = shuffled(Drills.verbs.filter(([v]) => learned.has(v)));
    const through = Math.max(i,...db.done.filter(id=>N5_LESSONS[id]));
    const available = [4,16,13,15].flatMap((lesson,k)=>lesson<=through+1?[k]:[]);
    const start = Math.floor(Math.random() * available.length);
    qs = range(Math.min(10, verbs.length * available.length)).map((j) => {
      const [v, ...xs] = verbs[j % verbs.length],
        k = available[(start + (j % verbs.length) + Math.floor(j / verbs.length)) % available.length],
        w = vocabMap.get(v),
        kana = WORDS[w]?.[1];
      const prefix = v.slice(0, -1);
      const read =
        v === "来る"
          ? ["きます", "こない", "きて", "きた"][k]
          : kana && xs[k].startsWith(prefix)
            ? kana.slice(0, -1) + xs[k].slice(prefix.length)
            : xs[k];
      return {
        mode,
        stem: v + " → " + forms[k],
        answer: xs[k],
        also: [read],
        why: available.map(index=>xs[index]).join("　"),
      };
    });
  } else {
    qs = Drills.practiceFrames(i, mode, shuffled(range(i))).map(arrangeFrame);
  }
  return { mode, qs, idx: 0, score: 0, used: [] };
}
const { isWordInput, usesKatakana } = HiyoriCore;
function drillPage() {
  const local = arg === "lesson" && /^\d+$/.test(part) && +part < N5_LESSONS.length;
  const mode = local
    ? "lesson"
    : Object.hasOwn(Drills.modes, arg)
      ? arg
      : "hear";
  drill ??= newDrill(mode);
  const title = local ? "本课巩固" : Drills.modes[mode],
    destination = local ? "lesson/" + part : "practice",
    label = local ? "回看课文" : "练习",
    header =
      back(label, destination) + head(title, local ? unitName(+part) : "N5");
  if(mode==="verb" && !drill.qs.length)
    return `<div class="narrow">${header}<div class="studybox"><h2>第 4 课开始学习动词变形</h2>
      <div class="actions center">${link("学习ます形","flash/lesson/3","btn primary")}</div></div></div>`;
  return HiyoriCore.renderDrill(drill, {
    header, label, destination, modes: Drills.modes,
    btn, link, aud, esc, passageText, mixedText, storyExample,
  });
}
function moveDrillTile(button, index, place) {
  if (!HiyoriCore.moveTile(drill, index, place)) return;
  const target = app.querySelector(place ? ".tiles.placed" : ".tiles:not(.placed)");
  const next = place ? null : Array.from(target.children).find(
    item => Number(item.dataset.do.split(":")[1]) > index,
  );
  button.dataset.do = (place ? "tile-out:" : "tile-in:") + index;
  target.insertBefore(button, next || null);
}
function checkDrill(skip) {
  const result = HiyoriCore.gradeDrill(
    drill, app.querySelector(".drill-input")?.value ?? "", skip, Romaji.convert, Drills.accepts,
  );
  if (result === "empty") toast("先输入答案");
  if (result !== "graded") return;
  const q = drill.qs[drill.idx];
  if (q.w != null) {
    trackWord(q.w, q.ok);
    schedule(db.skills[q.mode], q.w, q.ok);
  }
  activity();
  stopSound();
  render(false);
}
function drillLinks() {
  const due = skillsDue().length;
  const symbols = { hear: "headphones", recall: "cards", particle: "pen", order: "library", verb: "grammar" };
  return `<section class="panel above"><div class="panel-head"><h2>N5 专项练习</h2>${due ? link("到期训练 · " + due, "train/due", "section-link") : ""}</div><div class="actions">${Object.entries(
    Drills.modes,
  )
    .filter(([k]) => k !== "due")
    .map(([k, v]) => link(platform.mobile ? v : icon(symbols[k]) + v + icon("chev"), "train/" + k))
    .join("")}</div></section>`;
}

function practice() {
  const words = dueCards().length,
    grammar = dueGrammar().length,
    wrong = Object.keys(db.mistakes).length;
  const groups = [
    ["point", "book"],
    ["kana", "grid"],
    ["word", "cards"],
    ["grammar", "grammar"],
    ["read", "library"],
    ["listen", "headphones"],
  ];
  return `<section class="panel daily-drill">
    <h2>每日巩固</h2><span class="count">5 道题</span>
    <div class="actions">
    ${words ? link("到期词卡 · " + words, "flash/due") : ""}
    ${grammar ? link("到期语法 · " + grammar, "quiz/revisit") : ""}
    ${wrong ? link("错题重练 · " + wrong, "quiz/wrong") : ""}
    ${link(icon("play") + (db.daily[today()]?.completed ? "再次练习" : "开始练习"), "quiz/daily", "btn primary")}
    </div></section>
    ${drillLinks()}
    <section class="block">${filters()}<div class="catalog drill-grid">
    ${groups.map(([id, ic]) => link(icon(ic) + quizNames[id] + icon("chev"), "quiz/" + id, "tile")).join("")}
    </div></section>`;
}
function mkQ(type, i, r = Math.random, katakana = false, lesson = null) {
  if (["read","focus","listen"].includes(type) && episodes(i).length) {
    const pool=n5Questions(i,4).filter(q=>q.kind===({read:"阅读理解",focus:"语法",listen:"听力"})[type]);
    return pool[Math.floor(r()*pool.length)];
  }
  let stem,
    ans,
    opts,
    why,
    reading = "",
    media = null;
  if (type === "kana") {
    const k = kana.flat()[i];
    stem = "「" + (katakana ? k.k : k.h) + "」的罗马音是？";
    ans = k.r;
    opts = [
      ans,
      ...shuffled(
        [
          ...new Set(
            kana
              .flat()
              .map((x) => x.r)
              .filter((n) => n !== ans),
          ),
        ],
        r,
      ).slice(0, 2),
    ];
    why =
      k.h === "を"
        ? "を（ヲ）的罗马音在本表记作 wo，作助词时读 o。"
        : k.h + "（" + k.k + "）读作 " + ans + "。";
  }
  if (type === "word") {
    let w = WORDS[i];
    stem = "「" + w[0] + "」是什么意思？";
    ans = w[2];
    const meanings = new Set([ans]);
    const addFrom = (ids) => {
      for (const other of shuffled(ids, r)) {
        if (WORDS[other][0] !== w[0]) meanings.add(WORDS[other][2]);
        if (meanings.size === 3) break;
      }
    };
    if (lessonWords[lesson])
      addFrom(
        PLAN[lesson].find(([ws]) => ws.includes(i))?.[0] || lessonWords[lesson],
      );
    if (meanings.size < 3) addFrom(inStage("w", owners.w[i]));
    opts = [...meanings];
    why =
      w[0] +
      (w[0] === w[1] ? "" : "（" + w[1] + "）") +
      "的基础词义是“" +
      ans +
      "”。";
  }
  if (type === "focus") {
    const [j, token, others] = FOCUS[i],
      [jp, zh] = LESSONS[i][3][j];
    stem = plain(jp).replace(token, "（　）");
    reading = esc(zh);
    ans = token;
    opts = [ans, ...others];
    why = plain(jp) + "　" + explainFocus(i);
  }
  if (type === "grammar") {
    [stem, opts] = CLOZE[i];
    ans = opts[0];
    if (owners.c[i] >= 2) reading = esc(GRAMMAR[CLOZE[i][2]][2]);
    why = stem.replace("（　）", ans) + "  " + GRAMMAR[CLOZE[i][2]][1];
  }
  if (type === "read" || type === "listen") {
    let l = LESSONS[i];
    [stem, opts, why] = type === "listen" ? LISTEN[i] : l.slice(4);
    ans = opts[0];
    if (type === "read") reading = l[3].map((x) => ruby(x[0])).join("<br>");
    else media = i;
  }
  if (type === "point") {
    let g = GRAMMAR[i];
    stem = "这句日语表达了什么？";
    reading = ruby(g[3]);
    ans = g[2];
    opts = [
      ans,
      ...shuffled(
        [
          ...new Set(
            GRAMMAR.filter(
              (v, g) => owners.g[g] === owners.g[i] && v[2] !== ans,
            ).map((v) => v[2]),
          ),
        ],
        r,
      ).slice(0, 2),
    ];
    why = g[1];
  }
  return {
    lesson,
    id: type + "-" + i + (katakana ? "-kata" : ""),
    type,
    i,
    stem,
    opts: shuffled(opts, r),
    ans,
    why,
    reading,
    media,
  };
}
function startQuiz(type, specific) {
  const sizes = {
    kana: kana.flat().length,
    focus: LESSONS.length,
    word: WORDS.length,
    grammar: CLOZE.length,
    read: LESSONS.length,
    listen: LESSONS.length,
    point: GRAMMAR.length,
  };
  let qs = [];
  if (type === "read" && specific !== "" && episodes(+specific).length) {
    qs = n5Questions(+specific,4);
  } else if (type === "revisit") {
    qs = dueGrammar()
      .slice(0, 10)
      .map((g) => {
        const c = CLOZE.findIndex((row) => row[2] === g);
        return c >= 0 && db.grammarReview[g].level % 2 === 0
          ? mkQ("grammar", c)
          : mkQ("point", g);
      });
  } else if (type === "unit" && LESSONS[specific]) qs = unitQuiz(+specific);
  else if (type === "wrong")
    qs = shuffled(Object.values(db.mistakes))
      .slice(0, 10)
      .map((q) => ({ ...q, opts: shuffled(q.opts) }));
  else if (type === "daily") {
    let n = indexDay();
    const r = () =>
      (n = (Math.imul(1664525, n) + 1013904223) >>> 0) / 4294967296;
    let plan = db.daily[today()];
    if (!plan?.questions || (plan.stage !== stage && !plan.completed)) {
      const pick = (items) => items[Math.floor(r() * items.length)],
        cur = nextUnit();
      const pool = [...new Set([...db.done, cur])];
      const older = pool.filter((i) => i !== cur);
      const past = older.length ? pick(older) : cur;
      const due = dueWords();
      const familiar = passed(past).flatMap((n) => sections[past][n].words);
      const patterns = passed(past).flatMap((n) => sections[past][n].grammar);
      const words = due.length
        ? due
        : familiar.length
          ? familiar
          : PLAN[past][0][0];
      const questions = [
        mkQ("word", pick(words), r),
        mkQ("focus", cur, r),
        mkQ("point", pick(patterns.length ? patterns : PLAN[past][0][1]), r),
        mkQ("read", cur, r),
        mkQ("listen", past, r),
      ];
      const misses = Object.values(db.mistakes).filter(
        (m) => !questions.some((q) => q.id === m.id),
      );
      if (misses.length) questions[2] = pick(misses);
      plan = { stage, questions, completed: !!plan?.completed };
      db.daily[today()] = plan;
      save();
    }
    qs = plan.questions;
  } else if (type === "kana" && /^[012]-[01]$/.test(specific)) {
    const [group, script] = specific.split("-").map(Number);
    const offset = kana.slice(0, group).flat().length;
    const subset = kana[group]
      .map((item, j) => j)
      .filter((j) => db.heard.includes(kana[group][j].id + "-" + script));
    const ids = subset.length >= 5 ? subset : range(kana[group].length);
    qs = shuffled(ids)
      .slice(0, 5)
      .map((i) => mkQ("kana", offset + i, Math.random, script === 1));
  } else if (sizes[type]) {
    let ids =
      specific !== "" && specific !== undefined
        ? [Number(specific)]
        : shuffled(
            range(sizes[type]).filter(
              (i) => type === "kana" || scoped(kindOf[type], i),
            ),
          ).slice(0, 5);
    qs = ids
      .filter((i) => Number.isInteger(i) && i >= 0 && i < sizes[type])
      .map((i) => mkQ(type, i));
    if (type === "point" && specific !== "" && qs.length) {
      const gap = CLOZE.findIndex(([, , gi]) => gi === qs[0].i);
      if (gap !== -1) qs.push(mkQ("grammar", gap));
    }
    if (type === "read" && specific !== "" && qs.length) {
      const lesson = qs[0].i;
      qs = [
        mkQ("listen", lesson),
        ...shuffled(lessonWords[lesson])
          .slice(0, 2)
          .map((i) => mkQ("word", i, Math.random, false, lesson)),
        mkQ("focus", lesson),
        qs[0],
      ];
    }
  }
  quiz = { type, qs, idx: 0, answers: [], date: today() };
}
function quizPage() {
  if (!quiz) {
    if (
      arg === "read" &&
      part !== "" &&
      db.sessions["q" + part] &&
      (!episodes(+part).length ||
        db.sessions["q" + part].qs[0]?.type === "story")
    )
      quiz = db.sessions["q" + part];
    else startQuiz(arg, part);
  }
  let z = quiz,
    q = z.qs[z.idx],
    ans = z.answers[z.idx];
  if (!q) {
    let score = z.qs.filter((x, i) => x.ans === z.answers[i]).length;
    return (
      '<div class="narrow">' +
      back("练习", "practice") +
      head(quizNames[arg] || "练习", "RESULT") +
      '<div class="panel studybox"><span class="en">' +
      (z.qs.length ? "SESSION COMPLETE" : "REVIEW") +
      "</span><h2>" +
      (z.qs.length
        ? "本次练习完成"
        : arg === "revisit"
          ? "没有到期语法"
          : "当前没有待练习的错题") +
      "</h2>" +
      (z.qs.length
        ? '<div class="big">' +
          score +
          " / " +
          z.qs.length +
          '</div><p class="hint">答对题数</p>'
        : "") +
      '<div class="actions center">' +
      (arg === "revisit"
        ? dueGrammar().length
          ? btn("下一组", "more-review", "primary")
          : link(
              "继续学习",
              stepUrl(nextUnit(), nextStep(nextUnit())),
              "btn primary",
            )
        : "") +
      (Object.keys(db.mistakes).length
        ? btn("重练错题", "wrong", "primary")
        : "") +
      ((arg === "listen" || arg === "read") && part !== "" && LESSONS[+part]
        ? link("回看课文", "lesson/" + part)
        : "") +
      (arg === "read" && part !== "" && owners.l[part] === 0
        ? link("本课巩固", "train/lesson/" + part)
        : "") +
      (arg === "read" && part !== "" && LESSONS[part] && !studied(+part)
        ? link(
            "继续本课词句 · " +
              passed(+part).length +
              "/" +
              sections[part].length +
              " 节",
            stepUrl(+part),
            "btn primary",
          )
        : "") +
      (arg === "read" && part !== "" && studied(+part) && LESSONS[+part + 1]
        ? link(
            owners.l[+part + 1] === owners.l[part]
              ? "下一课"
              : "进入 " + levelOf("l", +part + 1),
            stepUrl(+part + 1, nextStep(+part + 1)),
            "btn primary",
          )
        : "") +
      (arg === "read" && part !== "" && Number(part) % 3 === 2
        ? link("单元复习", "quiz/unit/" + part)
        : "") +
      (arg === "unit"
        ? link(
            "继续学习",
            stepUrl(nextUnit(), nextStep(nextUnit())),
            "btn primary",
          )
        : "") +
      (arg === "read" && part !== "" ? link("回到课程", "lessons") : "") +
      (arg === "focus" && part !== ""
        ? link("继续盲听", stepUrl(+part, 3), "btn primary")
        : "") +
      (arg === "kana" ? link("去学第一课", stepUrl(0), "btn primary") : "") +
      (arg === "read" && part !== "" ? "" : link("返回练习", "practice")) +
      "</div></div></div>"
    );
  }
  return (
    '<div class="narrow">' +
    (flowState()
      ? ""
      : back("练习", "practice") + head(quizNames[arg], "PRACTICE")) +
    '<div class="progresslabel"><span>' +
    (kindOf[q.type] ? levelOf(kindOf[q.type], q.i) + " · " : "") +
    (z.type === "group" ? "第 " + (nextGroup(+part) + 1) + " 节 · " : "") +
    (q.kind || quizNames[q.type]) +
    "</span><span>" +
    pad(z.idx + 1) +
    " / " +
    pad(z.qs.length) +
    '</span></div><div class="progressbar"><i style="width:' +
    (100 * z.idx) / z.qs.length +
    '%"></i></div><div class="panel above">' +
    (q.clip
      ? '<div class="section-tools" data-speak="' +
        q.clip +
        '">' +
        btn(icon("speaker") + " 重听原句", "audio:" + q.clip) +
        autoButton() +
        "</div>"
      : "") +
    (q.media !== null
      ? '<div class="actions">' +
        btn(icon("headphones") + "播放对话", "dialog:" + q.media) +
        btn("慢速 0.75×", "slow:" + q.media) +
        "</div>"
      : "") +
    (q.blocks ? '<div class="lesson-sheet quiz-sources">'+N5Study.materials(q.blocks)+'</div>' : "") +
    (q.type !== "word" && q.reading
      ? '<div class="quiz-media" lang="ja">' + q.reading + "</div>"
      : "") +
    '<h2 class="quiz-stem">' +
    mixedText(q.stem) +
    '</h2>' + N5Study.translation(q) + (q.oral && ans===undefined ? '<details class="oral-options"><summary>先用日语回答，再查看选项</summary>' : '') + '<div class="options">' +
    q.opts
      .map(
        (o, j) =>
          '<button class="option ' +
          (ans !== undefined
            ? o === q.ans
              ? "good"
              : o === ans
                ? "bad"
                : ""
            : "") +
          '" data-do="answer:' +
          j +
          '" ' +
          (ans !== undefined ? 'aria-disabled="true"' : "") +
          "><b>" +
          String.fromCharCode(65 + j) +
          "</b>" +
          "<span>" +
          (["dictation", "focus", "grammar"].includes(q.type) ||
          ["词汇", "语法", "填空", "应答", "口语"].includes(q.kind)
            ? passageText(o)
            : mixedText(o)) +
          "</span></button>",
      )
      .join("") +
    "</div>" + (q.oral && ans===undefined ? "</details>" : "") +
    (ans !== undefined
      ? '<div class="feedback" data-correct="' + (ans === q.ans) + '"><b>' +
        (ans === q.ans
          ? "回答正确"
          : "正确答案为「" + mixedText(q.ans) + "」") +
        "</b><p>" +
        mixedText(q.reasons?.[ans] || answerExplanation(q)) +
        (q.type === "focus"
          ? aud("l" + q.i + "-" + FOCUS[q.i][0], "重听原句")
          : "") +
        "</p>" +
        (q.type === "story" ? storyFeedback(q) : "") +
        (q.type === "word"
          ? (q.passage != null && passageExample(q.passage, q.i)) ||
            wordScene(q.i, q.lesson)
          : "") +
        (q.media !== null
          ? "<details><summary>逐句对照</summary>" +
            LESSONS[q.media][3]
              .map(
                ([jp, zh], line) =>
                  '<p lang="ja">' +
                  passageText(jp) +
                  aud("l" + q.media + "-" + line, "重听原句") +
                  '</p><p class="hint">' +
                  zh +
                  "</p>",
              )
              .join("") +
            "</details>"
          : "") +
        "</div>" +
        btn(
          z.idx + 1 === z.qs.length
            ? z.type === "group"
              ? ans === q.ans
                ? "完成本节"
                : "再试一次"
              : "查看结果"
            : "下一题",
          "next",
          "primary",
        )
      : "") +
    "</div></div>"
  );
}
function recordAnswer(j) {
  const q = quiz.qs[quiz.idx];
  if (!q || quiz.answers[quiz.idx] !== undefined || q.opts[j] === undefined)
    return;
  const a = q.opts[j];
  if (quiz.type === "group") rememberSection(+part);
  quiz.answers.push(a);
  const topic = topicOf(q);
  if (topic) Insights.track(db.weak, topic, a === q.ans);
  if (arg === "read" && part !== "") db.sessions["q" + part] = quiz;
  if (topic?.startsWith("g")) {
    const gi = Number(topic.slice(1));
    if (!db.points.includes(gi)) db.points.push(gi);
    if (
      a !== q.ans ||
      !db.grammarReview[gi] ||
      db.grammarReview[gi].due <= Date.now()
    )
      schedule(db.grammarReview, gi, a === q.ans);
  }
  if (
    q.type === "word" &&
    (a !== q.ans || !db.review[q.i] || db.review[q.i].due <= Date.now())
  )
    scheduleWord(q.i, a === q.ans);
  if (a === q.ans) {
    delete db.mistakes[q.id];
  } else db.mistakes[q.id] = q;
  activity();
  render(false);
}
function savedPage() {
  const rows = db.stars
    .map((key) => {
      if (key.startsWith("x")) return Lexicon.savedRow(key);
      if (/^[lp]\d+-/.test(key)) {
        const [i, j] = key.slice(1).split("-").map(Number);
        const [jp, zh] = key[0] === "p" ? PASSAGES[i][j] : LESSONS[i][3][j];
        return `<div class="listrow"><div><strong>${passageText(jp)}</strong><small class="reading">${esc(zh)}</small></div><span class="push"></span>${aud(key)}${star(key)}</div>`;
      }
      const storyMatch = /^((?:n\d+-)?)s(\d+)-(\d+)$/.exec(key);
      if (storyMatch) {
        const [, pref, sStr, jStr] = storyMatch;
        const s = +sStr, j = +jStr;
        const pack = Object.values(coursePacks()).find((p) => (p.prefix || "") === pref);
        const st = pack?.stories?.[s];
        const item = st?.lines[j];
        if (!item) return "";
        const globalLesson = (offsets[pack.stage]?.l || 0) + Math.floor(s / 6);
        return `<div class="listrow">${link('<small class="tiny">' + pack.level + ' · ' + pad(Math.floor(s / 6) + 1) + " · " + st.label + "</small><strong>" + passageText(item[0], [], false) + '</strong><small class="reading">' + esc(item[1]) + "</small>", "listen/" + globalLesson + "/" + (s % 6) + "/" + j, "")}<span class="push"></span>${aud(key)}${star(key)}</div>`;
      }
      const t = key[0],
        i = Number(key.slice(1)),
        title =
          t === "w" ? WORDS[i][0] : t === "l" ? LESSONS[i][0] : GRAMMAR[i][0],
        sub =
          t === "w"
            ? WORDS[i][1] + " · " + WORDS[i][2]
            : t === "l"
              ? LESSONS[i][1]
              : GRAMMAR[i][1];
      const text =
        '<small class="tiny">' +
        levelOf(t, i) +
        " · </small><strong>" +
        (t === "w"
          ? wordLabel(title, title, WORDS[i][1])
          : t === "g"
            ? passageText(title)
            : esc(title)) +
        '</strong><small class="reading">' +
        (t === "w"
          ? wordLabel(WORDS[i][1], title, WORDS[i][1]) +
            " · " +
            esc(WORDS[i][2])
          : t === "l"
            ? passageText(sub)
            : mixedText(sub)) +
        "</small>";
      return (
        '<div class="listrow">' +
        (t === "w"
          ? "<div>" + text + "</div>"
          : link(text, (t === "l" ? "lesson/" : "point/") + i, "")) +
        '<span class="push"></span>' +
        (t === "w" ? aud(key) : "") +
        star(key) +
        "</div>"
      );
    })
    .join("");
  return (
    '<div class="panel"><div class="saved-tools">' +
    (rows ? '<span class="count">共 ' + db.stars.length + " 项</span>" : "") +
    '<div class="actions">' +
    (db.stars.some((s) => /^[wx]/.test(s))
      ? link("复习收藏词", "flash/saved", "btn")
      : "") +
    (Object.keys(db.mistakes).length
      ? link("错题本 · " + Object.keys(db.mistakes).length, "quiz/wrong", "btn")
      : "") +
    "</div></div>" +
    (rows || '<div class="empty"><img src="assets/saved-book.svg" width="96" height="88" alt="">暂无收藏</div>') +
    "</div>"
  );
}
function sources() {
  return (
    '<div class="narrow resources">' +
    back("首页", "home") +
    head("学习资料来源", "SOURCES") +
    '<div class="panel"><h2>词汇与语法</h2><p>' +
    "N5 至 N2 的 " +
    WORDS.length +
    " 个词条（含随课补充词）和 " +
    GRAMMAR.length +
    " 个语法点以 " +
    ext("OpenJLPT", "https://github.com/evanclan/OpenJLPT") +
    " 为基础。N3、N2 的中文释义参考 " +
    ext("Tomoshi", "https://github.com/tomoshi-app/tomoshi-dict-data") +
    "，本站补充讲解及译文。改编数据依 " +
    ext("CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0/") +
    ' 共享。分级采用社区整理的参考范围。</p><p>词表参考 Jonathan Waller 的 JLPT Resources 与 EDRDG 的 JMdict。日中词典的中文释义、用词辨析来自 Tomoshi © Y1Z，含模型辅助翻译，汉字资料来自 EDRDG 的 KANJIDIC2。完整上游署名见 <a href="data/NOTICE.md">数据来源说明</a>。</p><hr class="divider"><h2>课文与听力</h2><p>' +
    LESSONS.length +
    " 课涵盖原创校园动漫社故事（星川アニメ部）、日本国际交流基金《彩》初级主题与原创动画制作故事" +
    '。N4 附教材与原声链接。五十音采用 <a href="https://webjapanese.com/archives/6539">WEB JAPANESE BOOKS《Minimum Japanese》</a> 教材录音（CC BY-SA，已裁剪、调平并转码）。其他站内配音由 VOICEVOX 合成。</p><p lang="ja">' +
    [...castGroups.keys(),"冥鳴ひまり","玄野武宏"]
      .map((name) => "VOICEVOX:" + wordLabel(name))
      .join("<br>") +
    '</p><p><a href="https://voicevox.hiroshiba.jp/" target="_blank" rel="noopener noreferrer">VOICEVOX ↗</a></p><div class="source-links">' +
    ext("《彩》入门篇", sourceUrl + "/starter/pdf.html") +
    ext("《彩》初级 1", sourceUrl + "/elementary01/pdf.html") +
    ext("《彩》初级 2", sourceUrl + "/elementary02/pdf.html") +
    ext("艾琳学日语", "https://www.erin.jpf.go.jp/en/") +
    '</div><hr class="divider"><h2>假名与学习目标</h2><div class="source-links">' +
    ext("MARUGOTO+ 假名", "https://a1.marugotoweb.jp/en/hiragana.php") +
    ext("JLPT 等级说明", "https://www.jlpt.jp/about/levelsummary.html") +
    "</div></div></div>"
  );
}
const rubyModes = ["全部假名", "生词假名", "悬停假名", "隐藏假名"];
const rubyCycle = platform.mobile ? [0, 1, 3] : [0, 1, 2, 3];
const readerSettings = readJSON("hiyori-reading") || {
  mode: 0,
  translation: false,
};
if (!rubyCycle.includes(readerSettings.mode)) readerSettings.mode = 0;
function rememberReading() {
  try {
    localStorage.setItem("hiyori-reading", JSON.stringify(readerSettings));
  } catch {}
}
let lastLocation = readJSON("hiyori-desk"),
  resumeClip;
if (
  !location.hash &&
  lastLocation?.hash?.match(
    /^#(lesson|flash|listen|point|quiz|train)\/[\w/-]+$/,
  )
)
  history.replaceState(null, "", lastLocation.hash);
function checkpoint() {
  if (!app.classList.contains("study")) {
    try {
      localStorage.removeItem("hiyori-desk");
    } catch {}
    return;
  }
  const list = app.querySelector(".scene-lines");
  const clip = !activePreview && activeClip.startsWith("s") ? activeClip : null;
  if (clip)
    resumeClip = { id: clip, at: audio.currentTime, actor: voiceFor(clip), version: 2 };
  if (drill?.qs[drill.idx] && app.querySelector(".drill-input"))
    drill.qs[drill.idx].input = app.querySelector(".drill-input").value;
  const pos = {
    hash: location.hash,
    drill: route === "train" ? drill : null,
    line: chosenLine,
    scroll: list?.scrollTop,
    scene: list?.dataset.scene,
    index: listening?.index,
    slow: listening?.slow,
    pattern: patternIndex, lastSceneIndex,
    flash: route === "flash" && arg !== "lesson" ? flash : null,
    quiz:
      route === "quiz" && !flowState() && quiz && quiz.idx < quiz.qs.length
        ? quiz
        : null,
    audio: resumeClip,
  };
  try {
    localStorage.setItem("hiyori-desk", JSON.stringify(pos));
  } catch {}
}
window.addEventListener("pagehide", checkpoint);
function readerKeys(e) {
  if (
    route === "train" &&
    e.code === "Enter" &&
    e.keyCode !== 229 &&
    !e.isComposing &&
    !e.repeat &&
    !document.querySelector("dialog[open]") &&
    !e.target.closest("button,a")
  ) {
    e.preventDefault();
    app
      .querySelector('[data-do="drill-check"],[data-do="drill-next"]')
      ?.click();
    return;
  }
  if (
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    e.isComposing ||
    e.repeat ||
    e.target.closest("input,textarea,select,[contenteditable=true]") ||
    document.querySelector("dialog[open]") ||
    !app.classList.contains("study")
  )
    return;
  if (e.key === "?") {
    studyDialog.innerHTML =
      '<div class="tool-window"><div class="voice-title"><h2 id="tool-name">键盘快捷键</h2><button class="voice-close" data-do="dismiss-tool">' + icon("close") + '</button></div><div class="scene-tips"><p>空格　播放或停止　　　Enter　继续</p><p>← →　切换句子或词卡　　1–4　选择答案</p><p>F　释义或原文　　R　假名　　T　译文</p><p>S　收藏　　Esc　返回　　⌘ K　查词　　?　快捷键</p></div></div>';
    studyDialog.showModal();
    return;
  }
  const code = e.code,
    list = app.querySelector(".scene-lines[data-scene]");
  const index =
    chosenLine?.j ??
    (list
      ? [...list.children].findIndex(
          (row) =>
            row.getBoundingClientRect().bottom >
            list.getBoundingClientRect().top + 8,
        )
      : 0);
  const find = (sel) => app.querySelector(sel),
    act = (id) => find('[data-do="' + id + '"]');
  let target;
  if (code === "Escape") {
    if (chosenLine) clearLine();
    else if (act("close-reading")) act("close-reading").click();
    else if (find(".flowhead .back")) find(".flowhead .back").click();
    else return;
  } else if (code === "KeyS")
    target =
      find(
        ".sentence-save button,.detail-pane:not([hidden]) .detail-actions [data-do^='star:']",
      ) ||
      (find(".word-card")
        ? find('.round[data-do^="star:w"]')
        : find('.flowhead [data-do^="star:"]'));
  else if (code === "KeyF")
    target = act("flip") || act("reveal") || act("script");
  else if (code === "KeyR") target = act("ruby");
  else if (code === "KeyT") target = act("trans");
  else if (code === "Space") {
    if (activeAudio) stopSound();
    else if (list)
      target = list.children[Math.max(0, index)]?.querySelector(
        '[data-do^="audio:"]',
      );
    else
      target =
        act("hear") ||
        find('.word-card [data-do^="audio:"],.panel [data-do^="audio:"]');
  } else if (code === "Enter") {
    if (
      e.target.closest("a,button,summary") &&
      e.target.matches(":focus-visible")
    )
      return;
    target =
      act("next") ||
      act("learn:1") ||
      act("grade:1") ||
      act("start-section") ||
      act("section-listen") ||
      act("section-reply") ||
      act("section-grammar") ||
      act("hear") ||
      find(".story-next .primary");
  } else if (/^Digit[1-4]$/.test(code))
    target = act("answer:" + (+code.slice(-1) - 1));
  else if (["ArrowLeft", "ArrowRight"].includes(code)) {
    const right = code === "ArrowRight";
    if (list && !e.target.closest(".glossary")) {
      stopSound();
      inspectLine(
        Math.max(
          0,
          Math.min(list.children.length - 1, index + (right ? 1 : -1)),
        ),
      );
    } else if (act("hear")) target = act(right ? "seek-next" : "seek-prev");
    else return;
  } else return;
  if (target) target.click();
  e.preventDefault();
}
document.addEventListener("keydown", readerKeys);

function render(reset = true) {
  pages?.disconnect();
  pages = null;
  syncTime();
  const old = route + "/" + arg + "/" + part;
  const previousFlow = platform.mobile && app.querySelector(":scope > .reader") ? flowState() : null;
  const previousLines = app.querySelector(".scene-lines");
  const previousScroll = previousLines?.scrollTop;
  const previousView = app.lastElementChild?.className;
  const anchors = new Map();
  for (const box of app.querySelectorAll(".page-body")) {
    if (!reset)
      anchors.set(
        box.closest("[data-book]").dataset.book,
        [...box.children].findIndex((row) => !row.hidden),
      );
    pageObserver.unobserve(box);
  }
  if (studyDialog.open) studyDialog.close();
  [route, arg = "", part = ""] = (location.hash.slice(1) || "home").split("/");
  if (route === "roadmap") route = "lessons";
  const restore = lastLocation?.hash === location.hash ? lastLocation : null;
  lastLocation = null;
  const openGallery = route === "voices";
  if (openGallery) route = "home";
  if (old !== route + "/" + arg + "/" + part) {
    N5Study.leave();
    stopSound();
    resumeClip = null;
    browsingSection = null;
    if (route === "flash" && arg === "lesson") {
      const section = Number(location.hash.split("/")[3]);
      if (Number.isInteger(section) && sections[+part]?.[section]) {
        browsingSection = { i: +part, n: section };
        history.replaceState(history.state, "", "#" + stepUrl(+part));
      }
    }
    previewReading = false;
    query = "";
    quiz = null;
    flash = null;
    drill = null;
    listening = null;
    showScript = false;
    patternIndex = lastSceneIndex = 0;
    showRuby = true;
    showTrans = false;
  }
  if (route === "lesson" || route === "flash") {
    showTrans = readerSettings.translation;
    if (episodes(route === "lesson" ? +arg : +part).length)
      showRuby = readerSettings.mode !== 3;
  }
  if (restore) {
    chosenLine = restore.line;
    // Older timestamps included one second of padding. Replay that sentence from its start.
    resumeClip = restore.audio?.version === 2 ? restore.audio : null;
    patternIndex = restore.pattern || 0;
    lastSceneIndex = restore.lastSceneIndex || 0;
    drill = restore.drill;
    flash = restore.flash;
    quiz = restore.quiz;
  }
  const flow = flowState();
  scene = nextUnit();
  updateNavigation(route, !!flow);
  let view;
  if (route === "home") filter = STAGES[stage];
  if (route === "dictionary") view = Lexicon.page();
  else if (route === "home") view = home();
  else if (["kana", "topics", "words", "lessons", "grammar"].includes(route))
    view = resourcePage();
  else if (route === "topic") {
    const explicitStage = STAGES.indexOf(arg);
    view = explicitStage >= 0 ? N5Study.topic(+part || 0, explicitStage) : N5Study.topic(+arg || 0, stage);
  }
  else if (route === "train") view = drillPage();
  else if (route === "practice") view = practice();
  else if (route === "quiz") view = quizPage();
  else if (route === "saved") view = savedPage();
  else if (route === "flash") view = flow ? groupPage(flow.i) : flashPage();
  else if (route === "sources") view = sources();
  else if (["lesson", "listen"].includes(route) && LESSONS[+arg])
    view = reader(+arg, route === "listen");
  else if (route === "point" && GRAMMAR[+arg])
    view = flow ? lessonGrammar(flow.i) : point(+arg);
  else view = home();
  app.classList.toggle(
    "study",
    ["flash", "lesson", "listen", "point", "quiz", "train", "topic"].includes(route),
  );
  syncTime();
  if (reset && $("#index-dialog").open) $("#index-dialog").close();
  const header = flow && !(quiz && quiz.idx === quiz.qs.length)
    ? flowHeader(flow.i, flow.step) : "";
  // Keep the mounted toolbar in place when moving between stories in one lesson.
  if (previousFlow && header && flow.i === previousFlow.i && flow.step === previousFlow.step) {
    const next = document.createElement("template");
    next.innerHTML = header + view;
    const head = app.querySelector(".flowhead");
    head.querySelector(".flowtabs").replaceWith(next.content.querySelector(".flowtabs"));
    next.content.firstElementChild.remove();
    while (head.nextSibling) head.nextSibling.remove();
    app.append(next.content);
  } else {
    app.innerHTML = header + view;
  }
  app.classList.toggle("desktop", !platform.mobile);
  mountPages();
  savedFilters(app);
  if (route === "quiz" || route === "train") {
    const progress = app.querySelector(".progresslabel span");
    if (!platform.mobile && progress && progress.textContent === app.querySelector("h1")?.textContent)
      progress.textContent = "";
    const result = app.querySelector(".panel.studybox");
    if (result) showResult(result, route === "train" ? drill : quiz, route === "train");
  }
  const media = app.querySelector(".quiz-media");
  if (media) {
    const lines = [""];
    for (const node of media.childNodes) {
      if (node.nodeName === "BR") lines.push("");
      else if (node.nodeName === "RUBY")
        lines[lines.length - 1] +=
          "{" +
          node.firstChild.textContent +
          "|" +
          node.querySelector("rt").textContent +
          "}";
      else lines[lines.length - 1] += node.textContent;
    }
    media.innerHTML = lines
      .map((line) =>
        line.includes("{") || /[ぁ-ヿ]/.test(line)
          ? passageText(line)
          : esc(line),
      )
      .join("<br>");
  }
  if (route === "dictionary")
    Lexicon.mount(
      app.querySelector(".lex"),
      new URLSearchParams("q=" + arg).get("q"),
      /^\d{7}$/.test(part) ? +part : undefined,
    );
  for (const box of app.querySelectorAll(".page-body")) {
    layoutPages(box, anchors.get(box.closest("[data-book]").dataset.book) ?? 0);
    pageObserver.observe(box);
  }
  const content = app.lastElementChild;
  if (restore && listening && !listening.session && listening.lines[restore.index]) {
    listening.index = restore.index;
    listening.slow = restore.slow;
  }
  if (
    restore?.scene &&
    restore.scene === app.querySelector(".scene-lines")?.dataset.scene
  )
    app.querySelector(".scene-lines").scrollTop = restore.scroll || 0;
  if (
    chosenLine &&
    chosenLine.s === Number(app.querySelector(".scene-lines")?.dataset.scene)
  )
    inspectLine(chosenLine.j, chosenLine.k);
  else chosenLine = null;
  if (!reset && previousScroll) {
    const lines = app.querySelector(".scene-lines");
    if (
      lines &&
      lines.closest("[data-book]").dataset.book ===
        previousLines.closest("[data-book]").dataset.book
    )
      lines.scrollTop = previousScroll;
  }
  if (
    previousView &&
    !(platform.mobile && content?.classList.contains("reader")) &&
    app.querySelector(".flowhead") &&
    content?.className !== previousView &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    content.animate(
      [
        { opacity: 0.45, transform: "translateY(5px)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 180, easing: "ease-out" },
    );
  updatePlayback();
  playCurrent();
  if (route === "train") {
    const q = drill.qs[drill.idx];
    if (q && q.ok == null) {
      const input = app.querySelector(".drill-input");
      if (input && isWordInput(q)) {
        Romaji.bind(input, usesKatakana(q));
        platform.setupRomajiPad(input);
      }
      input?.focus({ preventScroll: true });
      if (q.mode === "hear" && !activeClip) toggleAudio(["w" + q.w], voices.speed, "", true);
    }
  }
  prepareChapter();
  document.title =
    (flow
      ? unitName(flow.i) + " · " + LESSONS[flow.i][0]
      : app.querySelector("h1")?.textContent ||
        $("#nav .active")?.textContent ||
        "学习总览") + " · hiyori";
  platform.mount();
  if (openGallery && reset) showVoices();
  if (reset) {
    window.scrollTo(0, 0);
    app.scrollTop = 0;
  }
}
document.addEventListener("input", (e) => {
  if (e.target.id !== "query") return;
  query = e.target.value;
  refreshCatalog();
});
function refreshCatalog() {
  pages?.disconnect();
  pages = null;
  const tools = $("#results .library-tools");
  while (tools.nextElementSibling) tools.nextElementSibling.remove();
  tools.insertAdjacentHTML("afterend", catalog(tools));
  mountPages();
  updatePlayback();
}
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-do]");
  if (el?.getAttribute("aria-disabled") === "true") return;
  if (!el) return;
  const [action, id] = el.dataset.do.split(":"),
    n = Number(id);
  switch (action) {
    case "rule-page":
      N5Study.turnRule(n);
      break;
    case "sheet-ruby":
    case "sheet-reset":
    case "sheet-pick":
    case "sheet-speak":
    case "sheet-retry":
    case "sheet-next":
    case "sheet-back":
    case "sheet-done":
      N5Study.act(action, n);
      break;
    case "topic-page":
    case "topic-pick":
    case "topic-submit":
    case "topic-reset":
      N5Study.topicAct(action, id);
      break;
    case "tile-in":
    case "tile-out":
      moveDrillTile(el, n, action === "tile-in");
      break;
    case "drill-skip":
    case "drill-check":
      checkDrill(action === "drill-skip");
      break;
    case "drill-hint":
      toast(drill.qs[drill.idx].hint);
      break;
    case "drill-next":
      drill.idx++;
      drill.used = [];
      stopSound();
      render(false);
      break;
    case "drill-again":
      drill = null;
      render(false);
      break;
    case "drill-retry":
      drill = HiyoriCore.retryDrill(drill);
      render(false);
      break;
    case "voices":
      showVoices();
      break;
    case "audition":
      toggleAudio(["demo"], draftVoices().speed, "style-" + id);
      break;
    case "preview":
      toggleAudio(previewClips(scene).slice(0, 2), draftVoices().speed, id);
      break;
    case "close-voices":
      voiceDialog.close();
      break;
    case "stage":
      stopSound();
      selectStage(n);
      $("#stage-dialog").close();
      if (
        ![
          "home",
          "lessons",
          "topics",
          "grammar",
          "words",
          "practice",
        ].includes(route)
      )
        go("home");
      else {
        query = "";
        render();
      }
      break;
    case "scope":
      filter = id;
      if (!$("#results .library-tools")) render(false);
      else {
        const scopes = $("#results .scopes");
        for (const item of scopes.children)
          item.setAttribute("aria-pressed", String(item === el));
        const picker = $("#results .scope-picker");
        if (picker) picker.firstChild.textContent = el.textContent;
        refreshCatalog();
      }
      break;
    case "try-focus":
      go("quiz/focus/" + id);
      break;
    case "start-scene":
      go("listen/" + scene);
      break;
    case "audio":
      toggleAudio(id.split(","));
      break;
    case "scene-audio":
      toggleAudio(previewClips(scene));
      break;
    case "slow":
      toggleAudio(sceneIds(n), 0.75);
      break;
    case "dialog":
      toggleAudio(sceneIds(n));
      break;
    case "star": {
      let at = db.stars.indexOf(id);
      if (at < 0) db.stars.push(id);
      else db.stars.splice(at, 1);
      save();
      if (route === "saved") render(false);
      document
        .querySelectorAll('[data-do="star:' + id + '"]')
        .forEach((button) => {
          button.classList.toggle("on", at < 0);
          button.setAttribute("aria-pressed", String(at < 0));
          button.setAttribute("aria-label", at < 0 ? "取消收藏" : "收藏");
        });
      toast(at < 0 ? "已加入收藏" : "已取消收藏");
      break;
    }
    case "more":
      pages?.append($("#results [data-pages]"));
      break;
    case "kt":
      kType = n;
      render(false);
      break;
    case "kg":
      kGroup = n;
      render(false);
      break;
    case "kana": {
      const key = id + "-" + kType;
      if (!db.heard.includes(key)) db.heard.push(key);
      el.classList.add("heard");
      activity();
      toggleAudio([id]);
      break;
    }
    case "loop-tools":
      listening.tools = !listening.tools;
      syncListening();
      break;
    case "write-line":
      listening.write = !listening.write;
      syncListening();
      if (listening.write) app.querySelector(".dictate input").focus();
      break;
    case "repeat":
    case "pause-gap": {
      stopSound();
      const key = action === "repeat" ? "repeat" : "gap";
      readerSettings[key] = listening[key] = n;
      rememberReading();
      syncListening();
      break;
    }
    case "loop-a":
    case "loop-b":
    case "loop-clear": {
      stopSound();
      const l = listening;
      if (action === "loop-a") {
        l.from = l.index;
        if (l.to < l.index) l.to = null;
      }
      if (action === "loop-b") {
        l.to = l.index;
        if (l.from > l.index) l.from = null;
      }
      if (action === "loop-clear") l.from = l.to = null;
      syncListening();
      break;
    }
    case "seek":
    case "seek-prev":
    case "seek-next":
      stopSound();
      selectSentence(
        action === "seek"
          ? n
          : listening.index + (action === "seek-next" ? 1 : -1),
      );
      syncListening();
      break;
    case "pace":
      stopSound();
      listening.slow = !listening.slow;
      syncListening();
      break;
    case "hear":
    case "chain": {
      const { ids, index, slow, repeat, gap, from, to } = listening;
      if (ids.includes(activeClip)) stopSound();
      else {
        const section =
          action === "hear"
            ? [ids[index]]
            : ids.slice(
                from ?? (to == null ? index : 0),
                to == null ? ids.length : to + 1,
              );
        toggleAudio(
          Array(repeat).fill(section).flat(),
          slow ? 0.75 : voices.speed,
          "",
          false,
          gap,
        );
      }
      break;
    }
    case "script":
      showScript = !showScript;
      syncListening();
      break;
    case "trans":
      showTrans = !showTrans;
      if (listening) syncListening();
      else {
        readerSettings.translation = showTrans;
        rememberReading();
        render(false);
      }
      break;
    case "ruby":
      if (app.querySelector("[data-scene]")) {
        const next = rubyCycle.indexOf(readerSettings.mode) + 1;
        readerSettings.mode = rubyCycle[next % rubyCycle.length];
        rememberReading();
        showRuby = readerSettings.mode !== 3;
      } else showRuby = !showRuby;
      render(false);
      break;
    case "auto-read":
      autoRead = blocked || !autoRead;
      blocked = false;
      try {
        localStorage.setItem("hiyori-auto", autoRead ? "on" : "off");
      } catch {}
      stopSound();
      el.outerHTML = autoButton();
      playCurrent(true);
      break;
    case "clear-line":
      clearLine();
      break;
    case "locate": {
      const box = app.querySelector(".scene-lines");
      stopSound();
      const line = box.children[n];
      followLine(box, line);
      line.classList.add("current");
      el.parentElement.classList.add("linked");
      break;
    }
    case "spoken":
    case "reply":
    case "tips":
      openStudyTool(action, n);
      break;
    case "dismiss-tool":
      studyDialog.close();
      break;
    case "turn":
      turnPage(n, el);
      break;
    case "pattern":
      selectPattern(n);
      break;
    case "story":
    case "story-slow":
      toggleAudio(storyClips(n), action === "story" ? voices.speed : 0.75);
      break;
    case "passage":
    case "passage-slow":
      toggleAudio(passageClips(n), action === "passage" ? voices.speed : 0.75);
      break;
    case "open-reading":
    case "close-reading": {
      previewReading = action === "open-reading";
      stopSound();
      render(false);
      break;
    }
    case "section-reply":
    case "section-reading":
    case "section-grammar":
    case "section-listen":
    case "start-section": {
      const i = +part, section = nextGroup(i), b = groupSession(i);
      stopSound();
      if (listening) platform.stop();
      listening = null;
      rememberSection(i);
      if (action === "start-section") b.quiz = groupTest(i, section);
      else b.phase = action.slice("section-".length);
      if (action === "section-listen") {
        for (const g of sections[i][section].grammar)
          if (!db.points.includes(g)) db.points.push(g);
      }
      activity();
      render(false);
      app.scrollTop = 0;
      break;
    }
    case "course-index": {
      const dialog = $("#index-dialog");
      dialog.innerHTML = courseIndex(n);
      dialog.showModal();
      break;
    }
    case "open-index": {
      const d = $("#index-dialog");
      d.innerHTML = groupIndex(+part);
      d.showModal();
      d.querySelectorAll(".related")[nextGroup(+part)]?.scrollIntoView({
        block: "nearest",
      });
      break;
    }
    case "close-index":
      $("#index-dialog").close();
      break;
    case "group":
      $("#index-dialog").close();
      stopSound();
      if (listening) platform.stop();
      listening = null;
      browsingSection = { i: +part, n };
      previewReading = false;
      showTrans = false;
      showRuby = true;
      render(false);
      app.scrollTop = 0;
      break;
    case "reveal":
      groupSession(+part).flip = true;
      save();
      render(false);
      break;
    case "learn":
      learnNext(+part, n === 1);
      break;
    case "flip":
      flash.flip = true;
      render(false);
      break;
    case "grade":
      grade(n);
      break;
    case "new-flash":
      startFlash(arg);
      render(false);
      break;
    case "retry-flash":
      flash = {
        ...flash,
        ids: [...flash.again],
        idx: 0,
        flip: false,
        again: [],
      };
      render(false);
      break;
    case "answer":
      recordAnswer(n);
      app
        .querySelector('[data-do="next"]')
        ?.scrollIntoView({ block: "nearest" });
      break;
    case "next":
      if (quiz.answers[quiz.idx] !== undefined) {
        if (quiz.type === "group") {
          afterGroupAnswer(+part);
          break;
        }
        quiz.idx++;
        if (arg === "read" && part !== "" && LESSONS[part]) {
          const i = +part;
          if (quiz.idx === quiz.qs.length) {
            const completesMain = studied(i) && !finished(i) &&
              stage === owners.l[i] && nextUnit() === i;
            if ((!episodes(i).length || studied(i)) && !db.done.includes(i)) db.done.push(i);
            delete db.sessions["q" + part];
            delete db.sessions["f" + part];
            if (completesMain) advanceCourse(i);
          } else db.sessions["q" + part] = quiz;
          save();
        }
        stopSound();
        if (quiz.idx === quiz.qs.length && arg === "daily") {
          db.daily[quiz.date].completed = true;
          save();
        }
        render(false);
      }
      break;
    case "more-review":
      startQuiz("revisit");
      render();
      break;
    case "wrong":
      if (arg === "wrong") {
        startQuiz("wrong");
        render(false);
      } else go("quiz/wrong");
      break;
  }
});
document.addEventListener("keydown", (e) => {
  if (e.defaultPrevented || e.isComposing || e.target.closest("input,textarea"))
    return;
  if (
    ["ArrowLeft", "ArrowRight"].includes(e.code) &&
    !e.altKey &&
    !e.ctrlKey &&
    !e.metaKey &&
    !document.querySelector("dialog[open]") &&
    (app.querySelector(".example-deck") || e.target.closest(".glossary"))
  ) {
    e.preventDefault();
    turnPage(e.code === "ArrowLeft" ? -1 : 1, e.target);
    return;
  }
  if (
    route !== "flash" ||
    e.repeat ||
    e.altKey ||
    e.metaKey ||
    e.ctrlKey ||
    document.querySelector("dialog[open]") ||
    e.target.closest("input,textarea,summary")
  )
    return;
  const key = e.code;
  if (!["Space", "ArrowLeft", "ArrowRight"].includes(key)) return;
  if (key === "Space" && e.target.closest("button,a")) return;
  const target =
    key === "Space"
      ? app.querySelector('[data-do="reveal"],[data-do="flip"]')
      : app.querySelector(
          key === "ArrowRight"
            ? '[data-do="learn:1"],[data-do="grade:1"]'
            : '[data-do="learn:0"],[data-do="grade:0"]',
        );
  if (!target) return;
  e.preventDefault();
  target.click();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    checkpoint();
    clearTimeout(warmTimer);
    warmQueue = [];
    prepared.clear();
    wordExamples.clear();
    storyIndex = sectionIndex = null;
    releaseLevels(stage);
    stopSound();
  }
});
window.addEventListener("pageshow", (e) => {
  if (e.persisted) {
    rememberLevel();
    voices = preferences();
    audio.volume = voices.volume / 100;
    render(false);
  }
});
$("#course").addEventListener("click", () => {
  stopSound();
  const d = $("#stage-dialog");
  d.innerHTML =
    '<div class="voice-title"><h2>学习阶段</h2><button type="button" class="voice-close" aria-label="关闭">' + icon("close") + '</button></div>' +
    stageBar() +
    link("查看全部课程" + icon("chev"), "lessons", "section-link");
  d.querySelector(".voice-close").onclick = () => d.close();
  d.querySelector("a").onclick = () => d.close();
  d.showModal();
});
$("#stage-dialog").onclick = (e) => {
  if (e.target === $("#stage-dialog")) e.target.close();
};
$("#index-dialog").addEventListener("click", (e) => {
  if (e.target === e.currentTarget) e.currentTarget.close();
});
const japaneseObserver = new MutationObserver((records) => {
  for (const record of records) {
    if (record.type === "characterData") annotateJapanese(record.target);
    else for (const node of record.addedNodes) annotateJapanese(node);
  }
});
japaneseObserver.observe(document.body, {
  childList: true,
  subtree: true,
  characterData: true,
});
window.addEventListener("hashchange", () => {
  if (voiceDialog.open) voiceDialog.close();
  render();
});
Lexicon.setupSearch();
render();
if (progress.readOnly) toast("原进度无法读取，已暂停保存");
