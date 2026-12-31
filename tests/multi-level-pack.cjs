// End-to-end integration test proving that any standalone level (e.g. Stage 1 / N4)
// with its own manifest.json + canonical Markdown files compiles, annotates cumulatively,
// builds isolated prefixed recordings/audio manifests, and coexists cleanly with N5
// inside COURSE_PACKS + universal StudyPack UI.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const { compileLevel } = require("../scripts/course-compiler.cjs");
const { createAnnotator } = require("../scripts/ruby-annotator.cjs");
const { recordingsForLevel } = require("../scripts/level-recordings.cjs");
const { emitLevelRuntime } = require("../scripts/level-runtime.cjs");
const { requiredBundledFiles } = require("../scripts/build-audio.cjs");
const { lookup } = require("../scripts/voice-data.cjs");
const n5Recordings = recordingsForLevel(
  compileLevel({ dir: path.join(root, "docs/n5/v4") }),
  { prefix: "", annotate: createAnnotator({ level: "N5" }).annotate },
);

const fixtureDir = fs.mkdtempSync(path.join(os.tmpdir(), "hiyori-n4-pack-"));

try {
  // 1. Write standalone N4 fixture following the canonical Markdown + manifest.json contract
  const manifest = {
    level: "N4",
    stage: 1,
    version: "v2",
    prefix: "n4-",
    title: "星川二年级",
    lessonCount: 1,
    reviewCount: 1,
    themeCount: 1,
    wordBase: { file: "data/n4.js", var: "N4_WORDS" },
    extraSeed: null,
    grammarSeed: { baseCount: 0, supplements: null },
    units: ["新学期与动画企划"],
    lessonTitles: ["动画企划书"],
    covers: {
      sheets: ["n5-v3-01-09.jpg"],
      lessons: [0],
      topic: 24,
      review: 25,
      emblem: 26,
    },
    wordOverrides: {},
    rubyOverrides: {},
    sceneIntros: {
      "01.1": "新学期开始，心羽与柚叶商量短片企划。",
      "01.2": "七濑学姐查看排期与截止日。",
      "01.3": "三人在部室分配背景与音乐任务。",
      "01.4": "放学前确认明天的准备事项。",
    },
  };
  fs.writeFileSync(path.join(fixtureDir, "manifest.json"), JSON.stringify(manifest, null, 2));

  fs.writeFileSync(
    path.join(fixtureDir, "themes.md"),
    `# N4 专题

## 专题 01 明细：可能形速览（第 1 单元前）

> 本专题系统梳理一类、二类、三类动词的可能形规则，为第 01 单元动画短片企划打好基础。

### 1. 可能形变形总表

| 动词原形 | 可能形 | 意思 |
|---|---|---|
| 書く（かく） | 書ける（かける） | 能写 |
| 見る（みる） | 見られる（みられる） | 能看 |
| 読む（よむ） | 読める（よめる） | 能读 |

### 专题 01 即时速练

| 题号 | 题目 | A | B | C | D |
|---|---|---|---|---|---|
| 01 | 「書く」的可能形是？ | \`書ける\` | \`書かれる\` | \`書きる\` | \`書こう\` |
| 02 | 「見る」的标准可能形是？ | \`見れる\` | \`見られる\` | \`見せる\` | \`見て\` |
| 03 | 「読む」的可能形是？ | \`読まれる\` | \`読みる\` | \`読める\` | \`読もう\` |
| 04 | 「する」的可能形是？ | \`できる\` | \`される\` | \`させる\` | \`しよう\` |
| 05 | 「来る」的标准可能形是？ | \`来れる\` | \`来られる\` | \`来させる\` | \`来よう\` |
| 06 | 「漢字が（　）」表示能读汉字？ | \`読みます\` | \`読めました\` | \`読めます\` | \`読まれました\` |

#### 速练答案与解析

1. **A（書ける）**：一类动词词尾う段变え段加る，書く→書ける。
2. **B（見られる）**：二类动词去る加られる，見る→見られる。
3. **C（読める）**：一类动词読む→読める。
4. **A（できる）**：三类动词する的可能形固定为できる。
5. **B（来られる）**：三类动词来る的标准可能形为来られる（こられる）。
6. **C（読めます）**：可能形礼貌体用読めます。
`,
  );

  fs.writeFileSync(
    path.join(fixtureDir, "words.md"),
    `# N4 词汇与语法矩阵

| 课节 | 场景 | 正式词卡 | 随句听懂 | 语法编号 |
|---|---|---|---|---|
| **01.1** | 企划会议 | W000、W001、X001 | — | G001 |
| **01.2** | 确认台本 | W002、X002 | — | G002 |
| **01.3** | 分工安排 | W003 | — | G003 |
| **01.4** | 放学确认 | W004 | — | G004 |

## 新增词表

| 编号 | 首次课节 | 日语 | 假名 | 中文 |
|---|---|---|---|---|
| \`X001\` | 01.1 | 締切 | しめきり | 截止日期 |
| \`X002\` | 01.2 | 台本 | だいほん | 剧本、台本 |
`,
  );

  fs.writeFileSync(
    path.join(fixtureDir, "01.md"),
    `# 第 01 课　动画企划书

## 01.1　企划会议

> 午休时间，心羽和柚叶在动漫社部室讨论新短片。

| 人物 | 日语课文 | 中文译文 |
|---|---|---|
| 心羽 | 明日の学校で、新しいアニメの準備ができますか。 | 明天在学校能准备新动画吗？ |
| 柚叶 | はい、できますよ。締切は来週の金曜日ですね。 | 嗯，可以哦。截止日期是下周五对吧。 |

### 精讲

1. **可能表达「〜ができます」**
- 表示有能力或条件完成某事。
- 日本語の歌が歌えます。／会唱日语歌。

---

## 01.2　确认台本

> 七濑学姐拿来写好的台本草稿。

| 人物 | 日语课文 | 中文译文 |
|---|---|---|
| 七濑学姐 | 台本はもう読めますよ。 | 台本已经可以看啦。 |
| 心羽 | ありがとうございます！今日、全部読みます。 | 谢谢！今天全部看完。 |

### 精讲

1. **一类动词可能形「読める」**
- 词尾う段改为え段加る。
- 漢字が読めます。／能读懂汉字。

---

## 01.3　分工安排

> 三人在白板前写下各自负责的内容。

| 人物 | 日语课文 | 中文译文 |
|---|---|---|
| 柚叶 | 約束の時間までに絵を描きます。 | 在约定时间前画好图。 |
| 七濑学姐 | ありがとう、助かります。 | 谢谢，帮大忙了。 |

### 精讲

1. **截止时间「までに」**
- 表示动作最晚完成的期限。
- 五時までに帰ります。／五点前回去。

---

## 01.4　放学确认

> 放学前再次核对明天的准备清单。

| 人物 | 日语课文 | 中文译文 |
|---|---|---|
| 心羽 | 明日の予定は分かりました。 | 明天的计划明白了。 |
| 柚叶 | じゃあ、また明日ね。 | 那明天见。 |

### 精讲

1. **确认进度「分かりました」**
- 表示已经理解或确认完毕。
- 時間は分かりました。／时间清楚了。

---

## 01.5　企划公告

### 阅读课文

**通知 A：アニメ部スケジュール**
> 来週の金曜日が締切です。
> 水曜日までに台本を確認してください。

**通知 B：七瀬先輩のメモ**
> 水曜日は部室が使えません。
> 台本は火曜日に確認しましょう。

> 随文注：メモ＝便条

### 阅读理解

| 题号 | 题目 | A | B | C | D |
|---|---|---|---|---|---|
| 01 | 締切はいつですか。 | \`火曜日\` | \`水曜日\` | \`金曜日\` | \`木曜日\` |
| 02 | 水曜日に部室は使えますか。 | \`はい、使えます\` | \`いいえ、使えません\` | \`午前だけ使えます\` | \`分かりません\` |
| 03 | 台本はいつ確認しますか。 | \`火曜日\` | \`水曜日\` | \`木曜日\` | \`金曜日\` |

### 阅读精讲

1. **C（金曜日）**
- **证据与拆解**：通知 A 第一句明确写「来週の金曜日が締切です」。
- **排错**：火曜日和木曜日不是截止日。

2. **B（いいえ、使えません）**
- **证据与拆解**：通知 B 明确说明「水曜日は部室が使えません」。
- **排错**：A 与原文相反，C/D 原文未提。

3. **A（火曜日）**
- **证据与拆解**：因周三部室不可用，通知 B 提出「火曜日に確認しましょう」。
- **排错**：水曜日部室不可用，金曜日是最终截止日。

> **解锁译文**：通知 A：下周五是截止日，请在周三前确认台本。通知 B：周三不能用部室，台本改在周二确认吧。

---

## 01.6　开口接话

### 第 1 轮
- **对方（七濑学姐）**：\`締切はいつですか。\`
- **事实与任务**：截止日期是下周五，直接回答时间。
- **选项**：A \`来週の金曜日です。\`　B \`先週の金曜日です。\`　C \`昨日の夕方です。\`

### 第 2 轮
- **对方（柚叶）**：\`台本はもう読めますか。\`
- **事实与任务**：已经可以看台本了，给出肯定答复。
- **选项**：A \`いいえ、読めません。\`　B \`はい、もう読めますよ。\`　C \`いいえ、書きません。\`

### 第 3 轮
- **对方（心羽）**：\`いつまでに終わりますか。\`
- **事实与任务**：五点前结束，准确使用截止助词。
- **选项**：A \`五時までです。\`　B \`五時からです。\`　C \`五時までに終わります。\`

### 选后精讲

1. **正解 A**（等价：\`金曜日が締切です。\`）
- **要点**：询问截止日期直接用未来时间「来週の金曜日」回答。
- **换词练**：换成「下周三」怎么说？

2. **正解 B**（等价：\`はい、読めます。\`）
- **要点**：肯定可能形问句用「はい、読めます」。
- **换词练**：换成「还不能读」怎么说？

3. **正解 C**（等价：\`五時までにできます。\`）
- **要点**：问「いつまでに」需用「までに」回答截止点。
- **换词练**：换成「周二前」怎么说？

> **换词练参考**：1. \`来週の水曜日です。\` ｜ 2. \`いいえ、まだ読めません。\` ｜ 3. \`火曜日までに終わります。\`
`,
  );

  // Build canonical 01-quiz.md (4x8 section quizzes + 20-question exam + teacher page)
  const makeSecTable = (sec) => {
    const rows = Array.from({ length: 8 }, (_, k) => {
      const no = String(k + 1).padStart(2, "0");
      const ask = no === "07" ? "听录音，选择正确安排。" : `${sec} 第 ${no} 题练习。`;
      return `| ${no} | ${ask} | \`火曜日\` | \`水曜日\` | \`金曜日\` |`;
    }).join("\n");
    return `## ${sec} 小测\n\n| 题号 | 题目 | A | B | C |\n|---|---|---|---|---|\n${rows}\n`;
  };
  const examRows = Array.from({ length: 20 }, (_, k) => {
    const no = String(k + 1).padStart(2, "0");
    const ask =
      k >= 12 && k <= 15
        ? `听录音，选择第 ${no} 题正确信息。`
        : `整课第 ${no} 题综合练习。`;
    return `| ${no} | ${ask} | \`火曜日\` | \`水曜日\` | \`木曜日\` | \`金曜日\` |`;
  }).join("\n");
  const secAnsRows = Array.from({ length: 8 }, (_, k) => {
    const no = String(k + 1).padStart(2, "0");
    return `| ${no} | **C** 金曜日正确 | **A** 火曜日正确 | **B** 水曜日正确 | **C** 金曜日正确 |`;
  }).join("\n");
  const examAnsRows = Array.from({ length: 20 }, (_, k) => {
    const no = String(k + 1).padStart(2, "0");
    return `| ${no} | **A** | 根据正文与材料，火曜日成立。 |`;
  }).join("\n");

  fs.writeFileSync(
    path.join(fixtureDir, "01-quiz.md"),
    `# 第 01 课测验

${makeSecTable("01.1")}
${makeSecTable("01.2")}
${makeSecTable("01.3")}
${makeSecTable("01.4")}
## 整课测验

### 10～12 阅读材料

**部室メモ**
> 台本は火曜日に確認します。
> 締切は金曜日です。

### 13～16 听力理解

| 题号 | 题目 | A | B | C | D |
|---|---|---|---|---|---|
${examRows}

## 教师页

### 代读脚本
- **01.1-07**　心羽「締切は金曜日ですよ。」
- **01.2-07**　七濑学姐「火曜日に台本を確認しましょう。」
- **01.3-07**　柚叶「水曜日は部室が使えません。」
- **01.4-07**　心羽「金曜日の放課後に集まります。」
- **整课 13**　心羽「台本は火曜日に確認します。」
- **整课 14**　柚叶「明日は学校で準備ができます。」
- **整课 15**　七濑学姐「五時までに終わりますよ。」
- **整课 16**　心羽「じゃあ、火曜日に会いましょう。」

### 分节小测

| 题号 | 01.1 | 01.2 | 01.3 | 01.4 |
|---|---|---|---|---|
${secAnsRows}

### 整课测验

| 题号 | 答案 | 解析 |
|---|---|---|
${examAnsRows}
`,
  );

  // Build canonical R1.md (12 questions + reading material + 2 audio scripts + teacher page)
  const r1Rows = Array.from({ length: 12 }, (_, k) => {
    const no = String(k + 1).padStart(2, "0");
    const ask =
      no === "09" || no === "10"
        ? `听录音，选择第 ${no} 题正确结论。`
        : `单元复习第 ${no} 题。`;
    return `| ${no} | ${ask} | \`火曜日\` | \`水曜日\` | \`木曜日\` | \`金曜日\` |`;
  }).join("\n");
  const r1AnsRows = Array.from({ length: 12 }, (_, k) => {
    const no = String(k + 1).padStart(2, "0");
    return `| ${no} | **B** | 根据材料与听力，水曜日成立。 |`;
  }).join("\n");

  fs.writeFileSync(
    path.join(fixtureDir, "R1.md"),
    `# R1　第 01 单元综合复习

### 资料

**部室のお知らせ**
> 水曜日の放課後に新しいアニメの会議をします。

| 题号 | 题目 | A | B | C | D |
|---|---|---|---|---|---|
${r1Rows}

## 教师页

### 代读脚本
- **代读 09**　柚叶「会議は水曜日の放課後ですよ。」
- **代读 10**　心羽「台本は水曜日までに確認します。」

### 答案与解析

| 题号 | 答案 | 解析 |
|---|---|---|
${r1AnsRows}
`,
  );

  // 2. Compile N4 fixture
  const pkg = compileLevel({ dir: fixtureDir });
  assert.equal(pkg.themes.length, 1, "N4 fixture should compile 1 theme");
  assert.equal(pkg.lessons.length, 1, "N4 fixture should compile 1 lesson");
  assert.equal(pkg.reviews.length, 1, "N4 fixture should compile 1 review");
  assert.equal(pkg.extra.length, 2, "N4 fixture should extract 2 standalone X words");
  assert.deepEqual(
    pkg.extra.map((e) => e.id),
    ["X001", "X002"],
  );

  // 3. Cumulative ruby annotator (N5 + N4 + standalone X words)
  const { annotate } = createAnnotator({ level: "N4", extraWords: pkg.extra });
  const annotatedLine = annotate("明日の学校で、締切までに台本と準備を確認します。");
  assert.ok(annotatedLine.includes("{学校|がっこう}"), "N4 annotator should know N5 kanji 学校");
  assert.ok(annotatedLine.includes("{締切|しめきり}"), "N4 annotator should know standalone X001 締切");
  assert.ok(annotatedLine.includes("{台本|だいほん}"), "N4 annotator should know standalone X002 台本");
  assert.ok(annotatedLine.includes("{準備|じゅんび}"), "N4 annotator should know N4 word 準備");

  // 4. Prefixed recordings & zero collision with N5
  const n4Rec = recordingsForLevel(pkg, { prefix: "n4-", annotate });
  const n4Keys = Object.keys(n4Rec.map);
  assert.ok(n4Keys.length > 10, "N4 fixture should generate recording entries");
  assert.ok(
    n4Keys.every((k) => k.startsWith("n4-")),
    "Every N4 recording key must carry n4- prefix",
  );
  const collisions = n4Keys.filter((k) => Object.prototype.hasOwnProperty.call(n5Recordings.map, k));
  assert.equal(collisions.length, 0, "N4 recording keys must never collide with N5");

  // 5. Audio builder manifest & lookup + server.cjs whitelist compatibility
  const { files, localClips } = requiredBundledFiles(fixtureDir);
  assert.ok(files.length > 10, "requiredBundledFiles should list N4 audio files");
  const serverWhitelistRe =
    /^assets\/voices\/\d{1,3}\/(?:demo|sample|[wdgx]\d+|[lkps]\d+-\d+)\.mp3$/;
  for (const rel of files) {
    assert.match(rel, serverWhitelistRe, `Audio file ${rel} must satisfy server.cjs whitelist`);
    const clip = path.basename(rel, ".mp3");
    const pair = localClips.get(clip) || lookup(clip);
    assert.ok(pair && pair[0] && pair[1], `Audio clip ${clip} (${rel}) must resolve text + kana`);
  }

  // 6. Emit runtime bundle & mount BOTH COURSE_PACKS[0] (N5) and COURSE_PACKS[1] (N4) in VM
  const n4RuntimeCode = emitLevelRuntime(fixtureDir);
  const indexHtml = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const scriptFiles = Array.from(indexHtml.matchAll(/src="data\/(.+?)\.js"/g), (m) => m[1]);
  const readData = (name) => fs.readFileSync(path.join(root, "data", name + ".js"), "utf8");
  const baseScripts = [
    ...scriptFiles.slice(scriptFiles.indexOf("words"), scriptFiles.indexOf("voices")),
    "n5-content",
  ];

  const sandbox = {
    route: "topic",
    part: 0,
    showRuby: true,
    db: { topics: [] },
    location: { hash: "#topic/n4/0" },
    HIYORI_META: require("../data/course-meta.js"),
    console,
    esc: (s) =>
      String(s ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;"),
    pad: (n) => String(n).padStart(2, "0"),
    link: (t, h, c) => `<a href="#${h}" class="${c || ""}">${t}</a>`,
    btn: (t, a, c) => `<button data-do="${a}" class="${c || ""}">${t}</button>`,
    icon: (k) => `<i class="ico-${k}"></i>`,
    aud: (id, l) => `<button data-do="audio:${id}">${l}</button>`,
    mixedText: (s) => String(s || ""),
    passageText: (s) => String(s || "").replace(/\{([^|{}]+)\|[^{}]+\}/g, "$1"),
    ruby: (s) => String(s || "").replace(/\{([^|{}]+)\|[^{}]+\}/g, "$1"),
    star: () => "",
    coverStyle: () => "",
    stepUrl: () => "",
    episodes: (i) => {
      const p = sandbox.COURSE_PACKS[sandbox.stageOf(i)];
      const loc = sandbox.packLocalLesson(i);
      return p ? p.stories.slice(loc * 6, loc * 6 + 6) : [];
    },
    stopSound: () => {},
    render: () => {},
    toast: () => {},
    activity: () => {},
    save: () => {},
    STAGE_OFFSETS: [0, 24, 42, 60],
    stageOf: (i) => (i < 24 ? 0 : i < 42 ? 1 : i < 60 ? 2 : 3),
    packLocalLesson: (i) => (i < 24 ? i : i - 24),
  };
  vm.createContext(sandbox);

  for (const name of baseScripts) {
    vm.runInContext(readData(name), sandbox, { filename: `data/${name}.js` });
  }
  vm.runInContext(n4RuntimeCode, sandbox, { filename: "n4-pack.js" });

  const { COURSE_PACKS } = sandbox;

  // Populate globalThis course data so real studyPackFormat.ts + courseStore.js execute cleanly
  globalThis.HIYORI_META = require("../data/course-meta.js");
  for (const name of baseScripts) {
    vm.runInThisContext(readData(name), { filename: `data/${name}.js` });
  }
  const {
    buildTopicsListModel,
    cleanPageTitle,
    renderTopicBlocks,
    resolvePackTheme,
    renderMaterials,
  } = require("../src/utils/studyPackFormat.ts");
  const fmt = {
    esc: sandbox.esc,
    mixedText: sandbox.mixedText,
    passageText: sandbox.passageText,
    ruby: sandbox.ruby,
    aud: sandbox.aud,
    icon: sandbox.icon,
  };

  // Verify dual-level coexistence
  assert.equal(COURSE_PACKS[0].level, "N5");
  assert.equal(COURSE_PACKS[1].level, "N4");
  assert.equal(COURSE_PACKS[0].themes.length, 7);
  assert.equal(COURSE_PACKS[1].themes.length, 1);
  assert.equal(COURSE_PACKS[0].themes[0].storageId, "T01");
  assert.equal(COURSE_PACKS[1].themes[0].storageId, "N4:T01");

  // Build TopicsListModel for both Stage 0 (N5) and Stage 1 (N4)
  const n5Topics = buildTopicsListModel(COURSE_PACKS[0], ["T01"]);
  const n4Topics = buildTopicsListModel(COURSE_PACKS[1]);
  assert.equal(n5Topics.title, "N5 单元前置专题", "Stage 0 topicsList renders N5 header");
  assert.equal(n5Topics.totalCount, 7, "Stage 0 topicsList exposes totalCount");
  assert.equal(n5Topics.doneCount, 1, "Stage 0 topicsList counts completed topics");
  assert.ok(
    n5Topics.items.some((it) => it.unitLabel.includes("初遇星川与图书室")),
    "Stage 0 topicsList renders N5 units",
  );
  assert.equal(n4Topics.title, "N4 单元前置专题", "Stage 1 topicsList renders N4 header");
  assert.equal(n4Topics.totalCount, 1, "Stage 1 topicsList exposes totalCount");
  assert.equal(n4Topics.doneCount, 0, "Stage 1 topicsList counts zero done by default");
  assert.ok(
    n4Topics.items.some((it) => it.title.includes("可能形速览")),
    "Stage 1 topicsList renders N4 themes",
  );
  assert.ok(
    n4Topics.items.every((it) => !it.unitLabel.includes("初遇星川与图书室")),
    "Stage 1 topicsList must not leak N5 units",
  );

  // Render Stage 1 topic page title & blocks and verify audio buttons
  const n4Page0 = COURSE_PACKS[1].themes[0].pages[0];
  assert.equal(
    cleanPageTitle(n4Page0.title),
    "可能形变形总表",
    "Stage 1 topic page title renders N4 table heading",
  );
  const n4TopicHtml = renderTopicBlocks(n4Page0, fmt);
  assert.ok(
    n4TopicHtml.includes("書ける") && n4TopicHtml.includes("見られる") && n4TopicHtml.includes("読める"),
    "Stage 1 topic page renders N4 table rows",
  );
  const audioHits = [...n4TopicHtml.matchAll(/data-do="audio:([^"]+)"/g)].map((m) => m[1]);
  assert.ok(audioHits.length >= 3, "N4 topic table should generate clickable audio buttons");
  for (const clipId of audioHits) {
    assert.ok(clipId.startsWith("n4-th0-"), `N4 topic audio button ${clipId} must use n4- prefix`);
    assert.ok(
      COURSE_PACKS[1].audio[clipId],
      `N4 topic audio button ${clipId} must exist in COURSE_PACKS[1].audio`,
    );
  }

  // Verify Stage 1 4-option topic quiz data has 4 valid A/B/C/D options (no undefined)
  const n4Quiz = COURSE_PACKS[1].themes[0].quiz;
  assert.ok(Array.isArray(n4Quiz) && n4Quiz.length === 6, "Stage 1 topic quiz has 6 questions");
  for (const q of n4Quiz) {
    assert.equal(q.options.length, 4, "Stage 1 4-option topic quiz must have 4 options (A/B/C/D)");
    for (let k = 0; k < q.options.length; k++) {
      assert.ok("ABCD"[k], "Option label A/B/C/D must never be undefined");
      assert.ok(typeof q.options[k] === "string" && q.options[k].length > 0, `Option ${k} must be non-empty`);
    }
    assert.ok(q.answer >= 0 && q.answer < 4, "Answer index must be within A..D");
  }

  // Verify Stage 1 grammar backlink, warmup isolation, grammar rule & example clips
  const n4Backlink = resolvePackTheme(COURSE_PACKS[1], 0);
  assert.ok(n4Backlink, "Stage 1 lesson 1 must resolve theme backlink");
  assert.equal(n4Backlink.href, "#topic/N4/0", "Stage 1 grammar backlink must route to #topic/N4/0");
  assert.equal(COURSE_PACKS[1].stage, 1, "Stage 1 pack has non-zero stage (no N5 kana warmup)");
  assert.ok(
    !JSON.stringify(COURSE_PACKS[1].warmup || []).includes("发音入门速查"),
    "Stage 1 lesson 1 must not show N5 kana warmup summary",
  );
  const n4Rule = COURSE_PACKS[1].stories[0].rules[0];
  assert.ok(n4Rule.tab.includes("可能表达"), "Stage 1 lesson 1 grammar rule contains 可能表达");
  assert.ok(n4Rule.examples.length >= 1, "Stage 1 grammar rule has at least one example");
  const n4GrammarAudio = n4Rule.examples.map((_, j) => `${COURSE_PACKS[1].prefix}e0-0-${j}`);
  assert.ok(
    n4GrammarAudio.some((id) => id.startsWith("n4-e0-0-") && COURSE_PACKS[1].audio[id]),
    "Stage 1 grammar examples must bind n4-e* clips",
  );

  // Verify Stage 1 reading (stories[4]) via renderMaterials & speaking (stories[5])
  const n4ReadStory = COURSE_PACKS[1].stories[4];
  const n4ReadBlocks = (n4ReadStory.sources || []).map(({ start, headings }, j) => ({
    headings,
    lines: n4ReadStory.lines
      .slice(start, n4ReadStory.sources[j + 1]?.start)
      .map((row) => row[0]),
  }));
  const n4ReadPassageHtml = renderMaterials(n4ReadBlocks, true, n4ReadStory.gloss, fmt);
  assert.ok(
    n4ReadPassageHtml.includes("来週の金曜日が締切です"),
    "Stage 1 reading passage renders cleanly",
  );
  assert.ok(
    n4ReadStory.tasks[0].ask.includes("締切はいつですか"),
    "Stage 1 reading Q1 renders cleanly",
  );

  const n4SpeakStory = COURSE_PACKS[1].stories[5];
  const n4SpeakClipId = `${COURSE_PACKS[1].prefix}s5-0`;
  assert.equal(n4SpeakClipId, "n4-s5-0", "Stage 1 speaking prompt audio must use n4-s5-0 prefix");
  assert.ok(
    COURSE_PACKS[1].audio[n4SpeakClipId],
    "Stage 1 speaking prompt clip n4-s5-0 must exist in COURSE_PACKS[1].audio",
  );
  assert.ok(
    n4SpeakStory.tasks[0].options.some((opt) => opt.includes("来週の金曜日です")),
    "Stage 1 speaking options include expected choice",
  );

  console.log(
    `Multi-level pack E2E OK: N5 (7 themes, 24 lessons) + N4 fixture (1 theme, 1 lesson, ${files.length} audio clips) coexist cleanly`,
  );
} finally {
  fs.rmSync(fixtureDir, { recursive: true, force: true });
}
