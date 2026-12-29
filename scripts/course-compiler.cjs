// Generic level manuscript compiler (themes, 6-section lessons, quizzes, unit reviews, word matrix).
// Designed for N5 v3 and reusable for future N4/N3/N2 re-authored courses.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

const clean = (text) =>
  String(text || "")
    .replace(/\*\*/g, "")
    .replace(/\\$/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .trim();

const stripTicks = (text) =>
  String(text || "")
    .trim()
    .replace(/^`+|`+$/g, "")
    .replace(/`/g, "")
    .trim();

const cleanJp = (text) =>
  clean(text)
    // Convert "*(※ ...)*" Japanese footnotes to clean "※..."
    .replace(/^\*\(\s*(※[^)]+)\)\*$/g, "$1")
    // Strip inline Chinese stage directions like "*(坐下开动)* " from spoken Japanese
    .replace(/\*\([^)]*\)\*\s*/g, "")
    // Strip inline Chinese gloss parens inside Japanese lines
    .replace(/（[^）]*＝[^）]*）/g, "")
    .replace(/（(?:展区|装在[^）]*|怎么|在找什么|大厅|拖鞋|海报|拉杆)）/g, "")
    // Replace ASCII spaces with full-width Japanese spaces so MeCab token offsets align 1:1
    .replace(/ +/g, "　")
    .trim();

const readLf = (filePath) =>
  fs.readFileSync(filePath, "utf8").replace(/\r\n?/g, "\n");

const parseTableRows = (text) =>
  text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .filter((line) => /^\|.*\|$/.test(line.trim()))
    .filter((line) => !/^\|[\s:|-]+\|$/.test(line.trim()))
    .map((line) =>
      line
        .trim()
        .split("|")
        .slice(1, -1)
        .map((cell) => cell.trim()),
    );

function parseMaterials(text) {
  const blocks = [];
  let headings = [];
  let lines = [];
  const gloss = [];
  const finish = () => {
    if (!lines.length) return;
    blocks.push({ headings, lines });
    headings = [];
    lines = [];
  };
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (/^#{2,4}\s+/.test(line) || line === "---" || /^\|.*\|$/.test(line)) {
      finish();
      continue;
    }
    if (/^>?\s*\*?(?:阅读辅助注|随文注)\*?[:：]/.test(line)) {
      finish();
      gloss.push(
        clean(line.replace(/^>\s*/, "").replace(/^\*?(?:阅读辅助注|随文注)\*?[:：]\s*/, "")),
      );
      continue;
    }
    if (/^\*\*(.+)\*\*$/.test(line)) {
      finish();
      headings.push(clean(line));
    } else if (line.startsWith("> ")) {
      const body = line.slice(2).replace(/\\$/, "").trim();
      if (!body) {
        finish();
        continue;
      }
      if (/^\*\(?(?:※|阅读辅助注|随文注)/.test(body)) {
        if (/^\*\(?(?:阅读辅助注|随文注)/.test(body)) {
          gloss.push(clean(body.replace(/^\*\(?/, "").replace(/\)?\*$/, "").replace(/^(?:阅读辅助注|随文注)[:：]\s*/, "")));
        } else {
          lines.push(cleanJp(body));
        }
        continue;
      }
      if (body.startsWith("**") && !body.startsWith("**・")) {
        const m = body.match(/^\*\*(.+?)\*\*(.*)$/);
        if (m && !m[2].trim()) {
          finish();
          headings.push(clean(m[1]));
          continue;
        }
      }
      const jpLine = cleanJp(body);
      if (jpLine) lines.push(jpLine);
    } else if (line === ">") {
      finish();
    }
  }
  finish();
  return { blocks, gloss };
}

function parseDialogueLines(body) {
  const lines = [];
  let inTable = false;
  for (const raw of body.split("\n")) {
    const line = raw.trim();
    if (/^\|\s*人物\s*\|\s*(?:日语)?课文\s*\|/.test(line)) {
      inTable = true;
      continue;
    }
    if (inTable && !line.startsWith("|")) {
      inTable = false;
      continue;
    }
    if (!inTable || /^\|[\s:|-]+\|$/.test(line)) continue;
    const cols = line
      .split("|")
      .slice(1, -1)
      .map((s) => s.trim());
    const [role, jpRaw, zh] = cols;
    const jp = cleanJp(jpRaw);
    // Skip non-spoken stage-direction rows like "*(六分後)* | — | —"
    if (!jp || jp === "—" || /^\*\(/.test(role)) continue;
    lines.push([role.replace(/（[^）]*）/g, "").trim(), jp, zh || ""]);
  }
  return lines;
}

function extractRuleExamples(text, dialogueLines) {
  const examples = [];
  const cleanEx = (s) =>
    clean(stripTicks(s))
      .replace(/^\*?[^：:]*[：:]\s*/, "")
      .replace(/（[^）]*）/g, "")
      .replace(/^\*|\*$/g, "")
      .trim();
  const validJp = (s) =>
    s.length >= 3 &&
    /[ぁ-んァ-ヶ]/.test(s) &&
    !/[＋〜→↔／]|^[ぁ-んァ-ヶ]+形$|^[A-Z]/.test(s) &&
    !/[的是在有和了把被将给让请时刻词形类句组选对语动称处项单双与变铁律须]/.test(s);

  const isWarnLine = (line) => /(?:不说|误用|错误|不能|不可|别说|不读|不可用|忌说)/.test(line);

  const parseSlashExample = (rawLine) => {
    const line = rawLine.trim();
    if (isWarnLine(line)) return null;
    const normalized = line.replace(/（／[^）]+）/g, "");
    const m = normalized.match(/^-\s+(.+?)／(.+)$/);
    if (!m) return null;
    const leftRaw = m[1].trim();
    const rightRaw = m[2].trim();
    // Skip prose bullet headings (e.g. "- **接续规则**..." / "- **接受邀请**...")
    // and multi-phrase Japanese lists whose right side still contains Japanese kana.
    if (/^\*\*/.test(leftRaw)) return null;
    if (/[：:]/.test(leftRaw) && !/^\*扩展例句\*[：:]/.test(leftRaw)) return null;
    if (/[ぁ-んァ-ヶ]/.test(rightRaw.replace(/（[^）]*）/g, ""))) return null;
    const jp = cleanEx(leftRaw);
    if (!validJp(jp)) return null;
    return [jp, clean(rightRaw)];
  };

  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (isWarnLine(line)) continue;
    const slashEx = parseSlashExample(line);
    if (slashEx) {
      examples.push(slashEx);
      continue;
    }
    const normalized = line.replace(/（／[^）]+）/g, "");
    const pm = normalized.match(/^-\s+\*\*(.+?[。？！])\*\*（([^）]+)）$/);
    if (pm) {
      const jp = cleanEx(pm[1]);
      if (validJp(jp)) examples.push([jp, clean(pm[2])]);
    }
  }
  if (!examples.length) {
    // Extract embedded complete Japanese sentences from backticks or quotes (excluding negative/warning lines).
    const safeText = text
      .split("\n")
      .filter((line) => !isWarnLine(line))
      .join("\n");
    for (const m of safeText.matchAll(/(?:`([^`]+)`|「([^」]+)」)(?:（([^）]+)）)?/g)) {
      const jp = cleanEx(m[1] || m[2] || "");
      const hasSentenceMark = /[。？！]$/.test(jp);
      const matchLine = dialogueLines.find(([, dJp]) => dJp === jp || (jp.length >= 8 && dJp.includes(jp)));
      if (validJp(jp) && (hasSentenceMark || matchLine)) {
        const zh = m[3] && /[一-龯]/.test(m[3]) ? clean(m[3]) : matchLine ? matchLine[2] : "";
        if (!examples.some(([e]) => e === jp)) examples.push([jp, zh]);
        if (examples.length >= 2) break;
      }
    }
  }
  if (!examples.length && dialogueLines.length) {
    examples.push([dialogueLines[0][1], dialogueLines[0][2]]);
  }
  return examples;
}

function isExplicitSlashExampleLine(rawLine) {
  const line = rawLine.trim();
  if (/(?:不说|误用|错误|不能|不可|别说|不读|不可用|忌说)/.test(line)) return false;
  const normalized = line.replace(/（／[^）]+）/g, "");
  const m = normalized.match(/^-\s+(.+?)／(.+)$/);
  if (!m) return false;
  const leftRaw = m[1].trim();
  const rightRaw = m[2].trim();
  if (/^\*\*/.test(leftRaw)) return false;
  if (/[：:]/.test(leftRaw) && !/^\*扩展例句\*[：:]/.test(leftRaw)) return false;
  if (/[ぁ-んァ-ヶ]/.test(rightRaw.replace(/（[^）]*）/g, ""))) return false;
  const jp = clean(stripTicks(leftRaw))
    .replace(/^\*?[^：:]*[：:]\s*/, "")
    .replace(/（[^）]*）/g, "")
    .replace(/^\*|\*$/g, "")
    .trim();
  return (
    jp.length >= 3 &&
    /[ぁ-んァ-ヶ]/.test(jp) &&
    !/[＋〜→↔／]|^[ぁ-んァ-ヶ]+形$|^[A-Z]/.test(jp) &&
    !/[的是在有和了把被将给让请时刻词形类句组选对语动称处项单双与变铁律须]/.test(jp)
  );
}

function parseRulePage(tabRaw, bodyText, dialogueLines) {
  const cleanedBody = bodyText
    .replace(/^盲听时[\s\S]*$/m, "")
    .replace(/^完成\s*\[.+$/gm, "")
    .trim();
  const examples = extractRuleExamples(cleanedBody, dialogueLines);
  const table = parseTableRows(cleanedBody);
  const notes = [];
  for (const raw of cleanedBody.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("|") || line === "---") continue;
    if (isExplicitSlashExampleLine(line)) continue;
    const text = clean(line.replace(/^-\s+/, "").replace(/^>\s*/, ""));
    if (text) notes.push(text);
  }
  return { tab: clean(tabRaw), notes, examples, table };
}

function parseRules(part, dialogueLines) {
  if (/^### 精讲\s*$/m.test(part)) {
    const block = part.split(/^### 精讲\s*$/m)[1].split(/^### 盲听/m)[0].trim();
    const items = block.split(/^(?=\d+\.\s+\*\*)/m).filter((s) => s.trim());
    return items.map((item) => {
      const [head, ...rest] = item.trim().split("\n");
      const titleMatch = head.match(/^\d+\.\s+\*\*(.+?)\*\*(.*)$/);
      const tab = titleMatch ? titleMatch[1] : head.replace(/^\d+\.\s+/, "");
      const leadTail = titleMatch && titleMatch[2].trim() ? clean(titleMatch[2]) : "";
      const body = (leadTail ? leadTail + "\n" : "") + rest.join("\n");
      return parseRulePage(tab, body, dialogueLines);
    });
  }
  const pages = part.split(/^### /m).slice(1);
  return pages.map((page) => {
    const [tab, ...rest] = page.trim().split("\n");
    return parseRulePage(tab, rest.join("\n"), dialogueLines);
  });
}

function parseReading(readingPart, lessonId) {
  const title = readingPart.split("\n")[0].trim();
  const [, articleAndRest] = readingPart.split(/^### 阅读课文\s*$/m);
  assert(articleAndRest, `${lessonId}.5 缺少阅读课文`);
  const [articleRaw, qAndK] = articleAndRest.split(/^### 阅读理解\s*$/m);
  assert(qAndK, `${lessonId}.5 缺少阅读理解`);
  const [qsRaw, keysRaw] = qAndK.split(/^### 阅读精讲[^\n]*\n/m);
  assert(keysRaw, `${lessonId}.5 缺少阅读精讲`);

  const { blocks, gloss } = parseMaterials(articleRaw);
  assert(blocks.length > 0, `${lessonId}.5 阅读材料为空`);

  const tableRows = parseTableRows(qsRaw).filter(([no]) => /^0?\d$/.test(no));
  const qMatches = tableRows.length === 3 ? null : [...qsRaw.matchAll(/^(\d)\.\s+(.+)$/gm)];
  assert(
    tableRows.length === 3 || (qMatches && qMatches.length === 3),
    `${lessonId}.5 阅读题数量应为 3`,
  );

  const kBlocks = keysRaw
    .split(/^> \*\*解锁译文/m)[0]
    .trim()
    .split(/^(?=\d\.\s+\*\*)/m)
    .filter((s) => s.trim());
  assert.equal(kBlocks.length, 3, `${lessonId}.5 阅读精讲数量应为 3`);

  const transMatch = keysRaw.match(/^> \*\*解锁译文[^：]*\*\*：(.+)$/m);
  const translation = transMatch ? clean(transMatch[1]) : "";

  const parsedQs = tableRows.length === 3
    ? tableRows.map(([, ask, ...opts]) => ({
        promptRaw: ask.trim(),
        options: opts.map(stripTicks).filter(Boolean),
      }))
    : qMatches.map((m) => {
        const line = m[2].trim();
        const parts = line.split(/[　 ]+(?=[ABCD] )/);
        return {
          promptRaw: parts[0].trim(),
          options: parts.slice(1).map((opt) => stripTicks(opt.replace(/^[ABCD]\s+/, ""))),
        };
      });

  const questions = parsedQs.map(({ promptRaw, options }, idx) => {
    assert(options.length >= 3 && options.length <= 4, `${lessonId}.5 Q${idx + 1} 选项数异常`);

    const kb = kBlocks[idx];
    const ansMatch = kb.match(/^\d\.\s+\*\*([ABCD])（([\s\S]*?)）\*\*/);
    assert(ansMatch, `${lessonId}.5 精讲 ${idx + 1} 缺少正解`);
    const answer = "ABCD".indexOf(ansMatch[1]);
    assert(answer >= 0 && answer < options.length, `${lessonId}.5 精讲 ${idx + 1} 正解越界`);

    const evMatch = kb.match(/-\s+\*\*证据与拆解\*\*[：:](.+)/);
    const errMatch = kb.match(/-\s+\*\*排错\*\*[：:](.+)/);
    const breakdown = evMatch ? clean(evMatch[1]) : "";
    const distractors = errMatch ? clean(errMatch[1]) : "";
    const why = [breakdown, distractors].filter(Boolean).join(" ");

    return {
      ask: clean(promptRaw),
      options,
      answer,
      why,
      breakdown,
      distractors,
    };
  });

  return { title, blocks, gloss, questions, translation };
}

function parseSpeaking(speakingPart, lessonId) {
  const title = speakingPart.split("\n")[0].trim();
  const [turnsRaw, keysRaw] = speakingPart.split(/^### 选后精讲[^\n]*\n/m);
  assert(keysRaw, `${lessonId}.6 缺少选后精讲`);

  const turnBlocks = turnsRaw.split(/^### 第 \d 轮\s*$/m).slice(1);
  assert.equal(turnBlocks.length, 3, `${lessonId}.6 接话轮数应为 3`);

  const keyBlocks = keysRaw
    .split(/^> \*\*换词练参考/m)[0]
    .trim()
    .split(/^(?=\d\.\s+\*\*正解)/m)
    .filter((s) => s.trim());
  assert.equal(keyBlocks.length, 3, `${lessonId}.6 选后精讲轮数应为 3`);

  const drillRefMatch = keysRaw.match(/^> \*\*换词练参考[^：]*\*\*：(.+)$/m);
  const drillAnswers = drillRefMatch
    ? drillRefMatch[1]
        .split(/\s*[｜|]\s*/)
        .map((s) => stripTicks(s.replace(/^\d+\.\s*/, "")))
    : [];

  const turns = turnBlocks.map((tb, idx) => {
    const oppMatch = tb.match(/-\s+\*\*对方（([^）]+)）\*\*[：:](.+)/);
    const taskMatch = tb.match(/-\s+\*\*事实与任务\*\*[：:](.+)/);
    const optMatch = tb.match(/-\s+\*\*选项\*\*[：:](.+)/);
    assert(oppMatch && taskMatch && optMatch, `${lessonId}.6 第 ${idx + 1} 轮结构不完整`);

    const role = oppMatch[1].trim();
    const ask = cleanJp(stripTicks(oppMatch[2]));
    const task = clean(taskMatch[1]);
    const options = optMatch[1]
      .trim()
      .split(/[　 ]+(?=[ABC] )/)
      .map((s) => cleanJp(stripTicks(s.replace(/^[ABC]\s+/, ""))));
    assert.equal(options.length, 3, `${lessonId}.6 第 ${idx + 1} 轮应有 3 个选项`);

    const kb = keyBlocks[idx];
    const ansMatch = kb.match(/^\d\.\s+\*\*正解 ([ABC])\*\*(?:（等价[：:](.+?)）)?/);
    assert(ansMatch, `${lessonId}.6 精讲 ${idx + 1} 缺少正解`);
    const answer = "ABC".indexOf(ansMatch[1]);
    const alt = ansMatch[2] ? clean(ansMatch[2]) : "";
    const tipMatch = kb.match(/-\s+\*\*要点\*\*[：:](.+)/);
    const drillMatch = kb.match(/-\s+\*\*换词练\*\*[：:](.+)/);

    return {
      role,
      ask,
      task,
      options,
      answer,
      answerText: options[answer],
      alt,
      tip: tipMatch ? clean(tipMatch[1]) : "",
      drill: drillMatch ? clean(drillMatch[1]) : "",
      drillAnswer: drillAnswers[idx] || "",
    };
  });

  return { title, turns };
}

function parseAudioTurns(script, label) {
  const cleaned = script.trim();
  const turns = [];
  let i = 0;
  while (i < cleaned.length) {
    while (i < cleaned.length && /\s/.test(cleaned[i])) i++;
    if (i >= cleaned.length) break;
    const open = cleaned.indexOf("「", i);
    assert(open > i, `${label} 音频脚本缺少说话人: ${cleaned.slice(i)}`);
    const role = cleaned.slice(i, open).trim();
    let depth = 1;
    let j = open + 1;
    while (j < cleaned.length && depth > 0) {
      if (cleaned[j] === "「") depth++;
      else if (cleaned[j] === "」") depth--;
      j++;
    }
    assert.equal(depth, 0, `${label} 音频脚本引号未闭合: ${cleaned}`);
    const jp = cleaned.slice(open + 1, j - 1).trim();
    assert(jp, `${label} 音频脚本空台词`);
    turns.push({ role, jp });
    i = j;
  }
  assert(turns.length > 0, `${label} 音频脚本解析失败: ${cleaned}`);
  return turns;
}

const VOCAB_Q_RE = /怎么读|读音|对应的汉字|意思是|词义/;

function parseQuiz(lessonId, quizText, opts = {}) {
  const sectionQuizCount = opts.sectionQuizCount ?? 8;
  const sectionAudioSlot = String(opts.sectionAudioSlot ?? 7).padStart(2, "0");
  const examCount = opts.examCount ?? 20;
  const [readStart, readEnd] = opts.examReadingRange ?? [10, 12];
  const [audioStart, audioEnd] = opts.examAudioRange ?? [13, 16];
  const level = opts.level || "";
  const [student, teacher] = quizText.split(/^## 教师页[^\n]*\n/m);
  assert(teacher, `${lessonId}-quiz 缺少教师页`);

  // 1. Parse all 8 audio scripts (4 section + 4 exam)
  const audioMap = new Map();
  for (const m of teacher.matchAll(/^- \*\*([^*]+)\*\*[　 ]+(.+)$/gm)) {
    const key = m[1].trim();
    audioMap.set(key, parseAudioTurns(m[2], `${lessonId} ${key}`));
  }

  // 2. Parse section answer matrix (sectionQuizCount rows x 4 sections)
  const secAnsBlock = teacher.split(/^### 分节小测/m)[1].split(/^### 整课测验/m)[0];
  const secAnsRows = parseTableRows(secAnsBlock).filter(([no]) => /^\d\d$/.test(no));
  assert.equal(secAnsRows.length, sectionQuizCount, `${lessonId}-quiz 分节答案矩阵应为 ${sectionQuizCount} 行`);

  const sectionSets = [];
  for (let s = 1; s <= 4; s++) {
    const secKey = `${lessonId}.${s}`;
    const secRe = new RegExp(`^## ${lessonId}\\.${s} 小测([\\s\\S]*?)(?=^## )`, "m");
    const m = student.match(secRe);
    assert(m, `${lessonId}-quiz 缺少 ${secKey} 小测`);
    const qRows = parseTableRows(m[1]).filter(([no]) => /^\d\d$/.test(no));
    assert.equal(qRows.length, sectionQuizCount, `${secKey} 应有 ${sectionQuizCount} 题`);

    const questions = qRows.map(([no, ask, ...opts], idx) => {
      const options = opts.map(stripTicks);
      const cell = secAnsRows[idx][s];
      const am = cell.match(/^\*\*([ABCD])\*\*\s*(.+)$/);
      assert(am, `${secKey}-${no} 答案解析格式错误: ${cell}`);
      const answer = "ABCD".indexOf(am[1]);
      assert(answer >= 0 && answer < options.length, `${secKey}-${no} 正解越界`);
      const turns = no === sectionAudioSlot ? audioMap.get(`${secKey}-${sectionAudioSlot}`) : undefined;
      if (no === sectionAudioSlot) assert(turns, `${secKey}-${sectionAudioSlot} 缺少听力脚本`);
      const askText = clean(ask);
      let kind, oral = false;
      if (turns) {
        kind = "听力";
      } else if (sectionQuizCount === 5) {
        kind = idx === 4 ? "情景应答" : idx === 0 || VOCAB_Q_RE.test(askText) ? "词汇" : "语法";
      } else if (idx === 7) {
        kind = "口语接话";
        oral = true;
      } else {
        kind = VOCAB_Q_RE.test(askText) || idx < (level === "N4" ? 3 : 4) ? "词汇" : "语法";
      }
      return { ask: askText, options, answer, why: clean(am[2]), turns, kind, hasBlocks: false, oral };
    });
    sectionSets.push({ questions });
  }

  // 3. Parse exam (examCount questions + reading material blocks)
  const examPart = student.split(/^## 整课测验[^\n]*\n/m)[1];
  assert(examPart, `${lessonId}-quiz 缺少整课测验`);
  const pad2 = (n) => String(n).padStart(2, "0");
  const audioRe = new RegExp(`^### ${pad2(audioStart)}～${pad2(audioEnd)}`, "m");
  const readRe = new RegExp(`^### ${pad2(readStart)}～${pad2(readEnd)}`, "m");
  const beforeAudio = examPart.split(audioRe)[0];
  const readingStart = beforeAudio.search(readRe);
  const examBlocksRaw = readingStart >= 0 ? beforeAudio.slice(readingStart) : beforeAudio;
  const { blocks: rawBlocks, gloss } = parseMaterials(examBlocksRaw);
  const isChineseIntro = (b) =>
    b.headings.length === 0 &&
    b.lines.every((l) => /^(?:共[\s　]*\d+[\s　]*题|范围[：:]|说明[：:]|标题中的|先遮住)/.test(l));
  const blocks = rawBlocks.filter((b) => !isChineseIntro(b));
  assert(blocks.length > 0, `${lessonId}-quiz 整课测验缺少阅读材料`);

  const examRows = parseTableRows(examPart).filter(([no]) => /^\d\d$/.test(no));
  assert.equal(examRows.length, examCount, `${lessonId}-quiz 整课测验应为 ${examCount} 题`);

  const examAnsBlock = teacher.split(/^### 整课测验/m)[1];
  const examAnsRows = parseTableRows(examAnsBlock).filter(([no]) => /^\d\d$/.test(no));
  assert.equal(examAnsRows.length, examCount, `${lessonId}-quiz 整课答案应为 ${examCount} 行`);

  const examQuestions = examRows.map(([no, ask, ...opts], idx) => {
    const options = opts.map(stripTicks);
    const [, ansCell, whyCell] = examAnsRows[idx];
    const am = ansCell.match(/^\*\*([ABCD])\*\*/);
    assert(am, `${lessonId} 整课 ${no} 答案格式错误: ${ansCell}`);
    const answer = "ABCD".indexOf(am[1]);
    assert(answer >= 0 && answer < options.length, `${lessonId} 整课 ${no} 正解越界`);
    const isAudio = +no >= audioStart && +no <= audioEnd;
    const turns = isAudio ? audioMap.get(`整课 ${no}`) : undefined;
    if (isAudio) assert(turns, `${lessonId} 整课 ${no} 缺少听力脚本`);
    const askText = clean(ask);
    const isReading = !isAudio && +no >= readStart && +no <= readEnd;
    let kind, oral = false;
    if (isAudio) {
      kind = "听力";
    } else if (isReading) {
      kind = "阅读理解";
    } else if (examCount === 15) {
      kind = idx >= 13 ? "情景应答" : idx < 2 || VOCAB_Q_RE.test(askText) ? "词汇" : "语法";
    } else if (level === "N4") {
      if (idx >= 16 && idx <= 18) {
        kind = "口语接话";
        oral = true;
      } else if (idx === 19) {
        kind = "专题";
      } else {
        kind = idx < 4 || VOCAB_Q_RE.test(askText) ? "词汇" : "语法";
      }
    } else {
      kind = idx < 3 || VOCAB_Q_RE.test(askText) ? "词汇" : "语法";
    }
    return { ask: askText, options, answer, why: clean(whyCell), turns, kind, hasBlocks: isReading, oral };
  });

  return {
    sections: sectionSets,
    exam: {
      blocks,
      gloss,
      readingRange: [readStart - 1, readEnd - 1],
      questions: examQuestions,
    },
  };
}

function parseReview(id, reviewText, opts = {}) {
  const level = opts.level || "";
  const title = reviewText.split("\n")[0].replace(/^#\s*R\d+[　 ]+/, "").trim();
  const [student, teacher] = reviewText.split(/^## 教师页[^\n]*\n/m);
  assert(teacher, `${id} 缺少教师页`);

  // Reading material blocks: start strictly from the reading material heading (### 资料 / ## 07～08 / ## 一、综合阅读)
  const matStart = student.search(/^(?:### 资料|## 07～08|## 一、综合阅读)/m);
  const matSection = matStart >= 0 ? student.slice(matStart) : student;
  const { blocks: rawBlocks, gloss } = parseMaterials(matSection);
  const blocks = rawBlocks.filter(
    (b) =>
      !(
        b.headings.length === 0 &&
        b.lines.every((l) =>
          /^(?:范围[：:]|说明[：:]|复习目标[：:]|标题中的|你是|周六你要|周末同好|先遮住|共[\s　]*\d+[\s　]*题)/.test(l),
        )
      ),
  );
  assert(blocks.length > 0, `${id} 缺少阅读材料`);

  // Audio scripts: v3 ("代读 09/10") or v4 ("R1-05".."R1-08")
  const audioMap = new Map();
  let v4Audio = false;
  for (const m of teacher.matchAll(/^- \*\*代读 (\d\d)\*\*[　 ]+(.+)$/gm)) {
    audioMap.set(m[1], parseAudioTurns(m[2], `${id} 代读 ${m[1]}`));
  }
  for (const m of teacher.matchAll(/^- \*\*R\d+-(\d\d)\*\*[　 ]+(.+)$/gm)) {
    v4Audio = true;
    audioMap.set(m[1], parseAudioTurns(m[2], `${id}-${m[1]}`));
  }

  // Answers (01..N, >= 12): support both table rows (v3) and bullet list (v4)
  const tableAnsRows = parseTableRows(teacher).filter(([no]) => /^\d\d$/.test(no));
  const ansMap = new Map();
  if (tableAnsRows.length >= 12) {
    for (const [no, ansCell, why] of tableAnsRows) {
      const am = ansCell.match(/^\*\*([ABCD])\*\*/);
      assert(am, `${id}-${no} 答案格式错误`);
      ansMap.set(no, { answer: "ABCD".indexOf(am[1]), why: clean(why) });
    }
  } else {
    for (const m of teacher.matchAll(/^- \*\*(\d\d)\s+([ABCD])\*\*[：:]\s*(.+)$/gm)) {
      ansMap.set(m[1], { answer: "ABCD".indexOf(m[2]), why: clean(m[3]) });
    }
  }
  assert(ansMap.size >= 12, `${id} 答案应至少 12 行，实际 ${ansMap.size}`);

  // Questions: table rows + optional block-formatted Q11 (R7/R8)
  const qMap = new Map();
  for (const [no, ask, ...opts] of parseTableRows(student).filter(([no]) => /^\d\d$/.test(no))) {
    qMap.set(no, { ask: clean(ask), options: opts.map(stripTicks) });
  }
  if (!qMap.has("11")) {
    const q11Match = student.match(/^## 11[　 ][^\n]*\n([\s\S]*?)(?=^---|\n## 12)/m);
    assert(q11Match, `${id} 缺少第 11 题`);
    const q11 = q11Match[1];
    const opp = q11.match(/-\s+\*\*对方（([^）]+)）\*\*[：:](.+)/);
    const task = q11.match(/-\s+\*\*事实与任务\*\*[：:](.+)/);
    const opts = [...q11.matchAll(/^\s*-\s+[ABC]\s+(.+)$/gm)].map((m) => stripTicks(m[1]));
    assert(opp && task && opts.length === 3, `${id} 第 11 题块格式不完整`);
    qMap.set("11", {
      ask: `${opp[1].trim()}问「${clean(opp[2])}」。${clean(task[1])}`,
      options: opts,
    });
  }

  const readRangeMatch =
    student.match(/^## 一、综合阅读（(\d+)～(\d+)\s*题）/m) ||
    student.match(/^## (\d+)～(\d+)[　 ]+[^\n]*阅读/m);
  const reviewReadStart = readRangeMatch ? Number(readRangeMatch[1]) : 7;
  const reviewReadEnd = readRangeMatch ? Number(readRangeMatch[2]) : 8;

  const questions = Array.from({ length: ansMap.size }, (_, idx) => {
    const no = String(idx + 1).padStart(2, "0");
    const q = qMap.get(no);
    const a = ansMap.get(no);
    assert(q && a, `${id} 缺少第 ${no} 题或答案`);
    assert(a.answer >= 0 && a.answer < q.options.length, `${id}-${no} 正解越界`);
    const turns = audioMap.get(no);
    if (!v4Audio && (no === "09" || no === "10")) assert(turns, `${id}-${no} 缺少听力脚本`);
    if (v4Audio && +no >= 5 && +no <= 8) assert(turns, `${id}-${no} 缺少听力脚本`);
    const isReading = !turns && +no >= reviewReadStart && +no <= reviewReadEnd;
    let kind, oral = false;
    if (turns) {
      kind = "听力";
    } else if (isReading) {
      kind = "阅读理解";
    } else if (v4Audio || reviewReadStart === 1) {
      kind = VOCAB_Q_RE.test(q.ask) ? "词汇" : "综合运用";
    } else if (idx === 10) {
      kind = "口语接话";
      oral = true;
    } else if (idx === 11 && level === "N4") {
      kind = "专题";
    } else {
      kind = idx < 2 || VOCAB_Q_RE.test(q.ask) ? "词汇" : "语法";
    }
    return { ask: q.ask, options: q.options, answer: a.answer, why: a.why, turns, kind, hasBlocks: isReading, oral };
  });

  return {
    title,
    blocks,
    gloss,
    readingRange: [reviewReadStart - 1, reviewReadEnd - 1],
    questions,
  };
}

function parseThemeBlocks(text) {
  const blocks = [];
  let tableRows = [];
  let listItems = [];
  const flushTable = () => {
    if (tableRows.length) {
      blocks.push({ type: "table", rows: tableRows });
      tableRows = [];
    }
  };
  const flushList = () => {
    if (listItems.length) {
      blocks.push({ type: "list", items: listItems });
      listItems = [];
    }
  };
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line || line === "---") {
      flushTable();
      flushList();
      continue;
    }
    if (/^\|.*\|$/.test(line)) {
      flushList();
      if (!/^\|[\s:|-]+\|$/.test(line)) {
        tableRows.push(
          line
            .split("|")
            .slice(1, -1)
            .map((c) => clean(c)),
        );
      }
      continue;
    }
    flushTable();
    if (/^####\s+/.test(line)) {
      flushList();
      blocks.push({ type: "heading", text: clean(line.replace(/^####\s+/, "")) });
    } else if (line.startsWith("- ")) {
      listItems.push(clean(line.slice(2)));
    } else if (line.startsWith("> ")) {
      flushList();
      blocks.push({ type: "callout", text: clean(line.slice(2)) });
    } else {
      flushList();
      blocks.push({ type: "note", text: clean(line) });
    }
  }
  flushTable();
  flushList();
  return blocks;
}

function extractThemeClips(blocks) {
  const clips = [];
  const seen = new Set();
  const push = (jp, zh = "") => {
    const t = jp.replace(/<br>/g, " ").replace(/\*+/g, "").trim();
    if (!t || seen.has(t) || !/[ぁ-んァ-ヶ一-龯]/.test(t)) return;
    if (/[的是在有和了把被将给让请]/.test(t)) return;
    if (/^[〜→・\s]+$|^[一-龯ぁ-ん]+形$|^[0-9\s]+$/.test(t)) return;
    seen.add(t);
    clips.push([t, zh.replace(/<br>/g, " ").trim()]);
  };
  for (const b of blocks) {
    if (b.type !== "table" || b.rows.length < 2) continue;
    const header = b.rows[0];
    // Horizontal kana tables (e.g., 月曜日..日曜日 / 一月..六月 / 一歳..二十歳 / 一つ..五つ / 一杯..五杯)
    if (header.every((h) => /[ぁ-んァ-ヶ一-龯]/.test(h)) && b.rows.length === 2 && b.rows[1].every((c) => /^[ぁ-んー]+$/.test(c))) {
      header.forEach((h, i) => push(h.replace(/（[^）]*）/g, "").trim(), b.rows[1][i]));
      continue;
    }
    const exCol = header.findIndex((h) => /^示例$/.test(h));
    if (exCol >= 0) {
      for (const row of b.rows.slice(1)) {
        const raw = row[exCol]
          .split(/<br>/)[0]
          .replace(/（[^）]*）/g, "")
          .split(/／/)[0]
          .replace(/\*[^*]*\*/g, "")
          .trim();
        if (raw && /[ぁ-んァ-ヶ]/.test(raw) && !/[〜→]/.test(raw)) push(raw, row[1] || "");
      }
      continue;
    }
    if (/^(?:日语|例子|时刻|分钟)$/.test(header[0])) {
      const paired = /^(?:时刻|分钟)$/.test(header[0]);
      for (const row of b.rows.slice(1)) {
        const cell = row[0].replace(/（[^）]*）/g, "").trim();
        // Skip isolated kana lists like "は・へ・を" (TTS pronounces standalone particles literally as ha/he/wo)
        if (/^[ぁ-ん](?:・[ぁ-ん])+$/.test(cell)) continue;
        if (cell && !/[／↔→〜]/.test(cell)) push(cell, paired ? row[1] || "" : row[2] || row[1] || "");
        if (clips.length >= 10) break;
      }
      continue;
    }
    if (header.some((h) => /自动词/.test(h))) {
      for (const row of b.rows.slice(1)) {
        for (const col of [1, 2]) {
          const m = (row[col] || "").match(/[　 ]([^\s（()）]+(?:ます|ています))/);
          if (m) push(m[1], row[0]);
        }
      }
    }
  }
  return clips.slice(0, 10);
}

function cleanKanaSpeech(raw) {
  const s = String(raw || "")
    .replace(/<br>/g, " ")
    .replace(/\*+/g, "")
    .replace(/`([^`]+)`/g, "$1")
    .trim();
  const head = s.split(/[／/]/)[0].replace(/[（(][^）)]*[）)]/g, "").trim();
  // If the text before parens is already pure kana (e.g. "ゼロ（れい）", "よじ（不读 よんじ）"), use it directly
  const leadKana = head.match(/^[ぁ-んァ-ヶー]+/);
  if (leadKana) return leadKana[0];
  // Otherwise use kana inside Japanese parentheses (e.g. "一昨日（おととい）" -> "おととい")
  const paren = s.match(/[（(]([ぁ-んァ-ヶー・]+)[）)]/);
  if (paren) return paren[1].replace(/・/g, "");
  return "";
}

function extractThemeAudioItems(blocks) {
  const items = [];
  const seen = new Set();
  const add = (key, kana) => {
    const k = String(key || "").replace(/<br>/g, " ").replace(/\*+/g, "").replace(/`([^`]+)`/g, "$1").trim();
    const sp = String(kana || "").trim();
    if (!k || !sp || seen.has(k) || !/^[ぁ-んァ-ヶー]+$/.test(sp)) return;
    if (/^(?:十几|几十|几十几|特例|い形特例|区分)$/.test(k) || /わたしに/.test(sp)) return;
    seen.add(k);
    items.push([k, sp]);
  };

  for (const b of blocks) {
    if (b.type === "note") {
      const raw = String(b.text || "").trim();
      if (raw.includes("·")) {
        const parts = raw.split(/\s*·\s*/).map((p) => p.replace(/^`|`$/g, "").trim());
        if (parts.length >= 4 && parts.every((p) => /^\d+\s+/.test(p))) {
          for (const p of parts) {
            const [, num, rest] = p.match(/^(\d+)\s+(.+)$/) || [];
            add(num, cleanKanaSpeech(rest));
          }
        }
      }
      continue;
    }

    if (b.type === "list") {
      for (const item of b.items || []) {
        const cleanItem = String(item).replace(/\*+/g, "").replace(/`([^`]+)`/g, "$1");
        // Pattern 1: "11 じゅういち、12 じゅうに..."
        for (const m of cleanItem.matchAll(/(?:^|[：:、，\s])(\d+)\s+([ぁ-んァ-ヶー]+)/g)) {
          add(m[1], m[2]);
        }
        // Pattern 2: "１年（いちねん）", "四時半（よじはん）", "一回（いっかい）", "四百五十円（よんひゃくごじゅうえん）"
        for (const m of cleanItem.matchAll(/([０-９0-9一-龯ぁ-んァ-ヶー]+)[（(]([ぁ-んァ-ヶー]+)[）)]/g)) {
          if (!/^[a-zA-Z]+$/.test(m[1])) add(m[1], m[2]);
        }
        // Pattern 3: "１年２組 ＝ いちねんにくみ"
        for (const m of cleanItem.matchAll(/([０-９0-9一-龯ぁ-んァ-ヶー]+)\s*[＝=]\s*([ぁ-んァ-ヶー]+)/g)) {
          add(m[1], m[2]);
        }
      }
      continue;
    }

    if (b.type !== "table" || b.rows.length < 2) continue;
    const hdr = b.rows[0].map((c) => String(c || "").trim());
    const body = b.rows.slice(1);
    const cols = hdr.length;

    // 1. Paired vocab tables (时刻 / 读音, 分钟 / 读音, 百位 / 读音)
    const pairCount = hdr.filter((h) => h === "读音").length;
    if (cols >= 4 && cols % 2 === 0 && pairCount >= 2) {
      for (let c = 0; c < cols; c += 2) {
        for (const r of body) {
          const main = String(r[c] || "").trim();
          const sub = String(r[c + 1] || "").trim();
          if (main && sub) add(main, cleanKanaSpeech(sub));
        }
      }
      continue;
    }

    // 2. Compact chip matrices (Weekdays, Months, Dates, Ages, Counters)
    const isMetaHeader = /^(例子|日语|数字|时刻|分钟|维度|关系|方位组|类别|百位|动词|含义|句型|助词|词类|场景)$/.test(
      hdr[0].replace(/（[^）]*）/g, "").trim(),
    );
    if (!isMetaHeader && cols >= 4 && body.length >= 1 && body.length <= 3) {
      if (body.length === 3) {
        for (const [topRow, subRow] of [
          [hdr, body[0]],
          [body[1], body[2]],
        ]) {
          for (let c = 0; c < cols; c++) {
            add(topRow[c], cleanKanaSpeech(subRow[c]));
          }
        }
      } else {
        for (let c = 0; c < cols; c++) {
          add(hdr[c], cleanKanaSpeech(body[0][c]));
        }
      }
      continue;
    }

    // 3. Greeting rows (日语 | 实际读音提示 | 意思 | 使用对象与场合)
    if (cols === 4 && hdr[0] === "日语") {
      for (const r of body) {
        const jp = String(r[0] || "").trim();
        if (jp && !jp.startsWith("〜")) add(jp, cleanKanaSpeech(r[1] || jp));
      }
      continue;
    }

    // 4. Relative timeline (维度 | 前两格 | 前一格 | 当前 | 后一格 | 后两格)
    if (hdr[0] === "维度" && cols >= 5) {
      for (const r of body) {
        for (let c = 1; c < cols; c++) {
          const cell = String(r[c] || "").trim();
          if (!cell || cell === "—") continue;
          const kana = cleanKanaSpeech(cell);
          if (kana) add(cell, kana);
        }
      }
      continue;
    }

    // 5. General cells with explicit kana in parentheses (e.g., 4/7/9 table, Family table, Spatial words)
    for (const r of body) {
      for (const cell of r) {
        const cleanCell = String(cell || "").replace(/<br>/g, " ").replace(/\*+/g, "").trim();
        for (const m of cleanCell.matchAll(/([０-９0-9一-龯ぁ-んァ-ヶー]+)[（(]([ぁ-んァ-ヶー]+)[）)]/g)) {
          add(m[1], m[2]);
        }
      }
    }
  }
  return items;
}

function parseThemePlacement(headLine, restText, fallbackNum) {
  let unit = fallbackNum - 1;
  let afterLesson = null;
  let title = headLine;

  const beforeUnit = headLine.match(/（第\s*(\d+)\s*单元前）/);
  const afterUnit = headLine.match(/（第\s*(\d+)\s*单元后）/);
  const afterLessonRange = headLine.match(/（第\s*(?:(\d+)\s*[～~-]\s*)?(\d+)\s*课后）/);
  const beforeLesson = headLine.match(/（第\s*(\d+)\s*课前）/);
  const genericUnit = headLine.match(/（第\s*(\d+)\s*单元[^）]*）/);

  if (beforeUnit) {
    unit = Math.max(0, Number(beforeUnit[1]) - 1);
    title = headLine.replace(beforeUnit[0], "").trim();
  } else if (afterUnit) {
    const uNum = Math.max(1, Number(afterUnit[1]));
    unit = uNum - 1;
    afterLesson = uNum * 3;
    title = headLine.replace(afterUnit[0], "").trim();
  } else if (afterLessonRange) {
    afterLesson = Math.max(1, Number(afterLessonRange[2]));
    unit = Math.max(0, Math.floor((afterLesson - 1) / 3));
    title = headLine.replace(afterLessonRange[0], "").trim();
  } else if (beforeLesson) {
    const lessonNum = Math.max(1, Number(beforeLesson[1]));
    afterLesson = Math.max(0, lessonNum - 1);
    unit = Math.max(0, Math.floor((lessonNum - 1) / 3));
    title = headLine.replace(beforeLesson[0], "").trim();
  } else if (genericUnit) {
    unit = Math.max(0, Number(genericUnit[1]) - 1);
    title = headLine.replace(genericUnit[0], "").trim();
  }

  const metaAfter = restText.match(/(?:<!--\s*afterLesson\s*:\s*(\d+)\s*-->|^\s*>\s*挂载[：:]\s*第\s*(\d+)\s*课后)/m);
  if (metaAfter && afterLesson == null) {
    afterLesson = Math.max(1, Number(metaAfter[1] || metaAfter[2]));
    unit = Math.max(0, Math.floor((afterLesson - 1) / 3));
  }

  return { unit, afterLesson, title: title.trim() };
}

function parseThemes(themesText, expectedCount = null, opts = {}) {
  if (!themesText || !themesText.trim()) return [];
  const themeQuizMin = opts.themeQuizMin ?? 1;
  const parts = themesText.split(/^## 专题 0?(\d+) 明细：/m).slice(1);
  if (expectedCount != null) {
    assert.equal(parts.length, expectedCount * 2, `themes.md 应包含 ${expectedCount} 个专题`);
  }
  const themes = [];
  for (let i = 0; i < parts.length; i += 2) {
    const num = Number(parts[i]);
    const body = parts[i + 1];
    const [headLine, ...rest] = body.split("\n");
    const restText = rest.join("\n");
    const { unit, afterLesson, title } = parseThemePlacement(headLine, restText, num);
    const [contentRaw, quizRaw] = restText.split(/^### (?:\d\. )?专题 0?\d+ 即时速练[^\n]*\n/m);
    if (!quizRaw && themeQuizMin > 0) {
      assert(quizRaw, `专题 0${num} 缺少即时速练`);
    }

    const introLines = [];
    const contentBody = contentRaw
      .split("\n")
      .filter((l) => {
        if (!introLines.closed && l.startsWith("> ")) {
          introLines.push(clean(l.slice(2)));
          return false;
        }
        if (l.startsWith("### ")) introLines.closed = true;
        return true;
      })
      .join("\n");

    const pageParts = contentBody.split(/^### /m).slice(1);
    const pages = pageParts.map((pp) => {
      const [pTitle, ...pRest] = pp.trim().split("\n");
      const blocks = parseThemeBlocks(pRest.join("\n"));
      const clips = extractThemeClips(blocks);
      const audioItems = extractThemeAudioItems(blocks);
      return { title: clean(pTitle), blocks, clips, audioItems };
    });

    let quiz = [];
    if (quizRaw) {
      const [qTableRaw, ansRaw = ""] = quizRaw.split(/^#### 速练答案[^\n]*\n/m);
      const qRows = parseTableRows(qTableRaw).filter(([no]) => /^0?\d+$/.test(no));
      const ansMatches = [...ansRaw.matchAll(/^0?(\d+)\.\s+\*\*([ABCD])（([^）]+)）\*\*[：:](.+)$/gm)];
      assert(
        qRows.length >= themeQuizMin,
        `专题 0${num} 速练至少应有 ${themeQuizMin} 题，实际 ${qRows.length}`,
      );
      assert.equal(
        ansMatches.length,
        qRows.length,
        `专题 0${num} 速练答案应为 ${qRows.length} 题，实际 ${ansMatches.length}`,
      );
      quiz = qRows.map(([, ask, ...optsRow], idx) => {
        const options = optsRow.map(stripTicks);
        const answer = "ABCD".indexOf(ansMatches[idx][2]);
        assert(answer >= 0 && answer < options.length, `专题 0${num} 速练 ${idx + 1} 正解越界`);
        return { ask: clean(ask), options, answer, why: clean(ansMatches[idx][4]) };
      });
    }

    const themeObj = {
      id: "T" + String(num).padStart(2, "0"),
      unit,
      title,
      summary: introLines.join(" "),
      pages,
      quiz,
    };
    if (afterLesson != null) themeObj.afterLesson = afterLesson;
    themes.push(themeObj);
  }
  return themes;
}

function parseWordsMatrix(wordsText, extraSeedText = null, expectedSections = 96) {
  wordsText = wordsText.replace(/\r\n?/g, "\n");
  if (extraSeedText) extraSeedText = extraSeedText.replace(/\r\n?/g, "\n");
  const extraMap = new Map();
  if (extraSeedText) {
    // Preserve immutable X001..X142 slots from legacy seed + append X143+ from words.md
    for (const row of parseTableRows(extraSeedText)) {
      if (/^X\d{3}$/.test(row[0])) {
        extraMap.set(row[0], { id: row[0], jp: row[2], kana: row[3], zh: row[4] });
      }
    }
    for (const m of wordsText.matchAll(
      /^\| `(X1[4-9]\d|X[2-9]\d{2})` \| ([^|]+) \| ([^|]+) \| ([^|]+) \| ([^|]+) \|/gm,
    )) {
      extraMap.set(m[1], { id: m[1], jp: m[3].trim(), kana: m[4].trim(), zh: m[5].trim() });
    }
  } else {
    // Standalone level (N4/N3/N2): read all X001..X999 directly from this level's words.md
    for (const m of wordsText.matchAll(
      /^\| `?((?:X)\d{3})`? \| ([^|]+) \| ([^|]+) \| ([^|]+) \| ([^|]+) \|/gm,
    )) {
      extraMap.set(m[1], { id: m[1], jp: m[3].trim(), kana: m[4].trim(), zh: m[5].trim() });
    }
  }
  const extra = [...extraMap.values()].sort(
    (a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)),
  );

  const sections = new Map();
  for (const raw of wordsText.split("\n")) {
    const m = raw.match(/^\| \*\*(\d\d\.\d)\*\* \| (.+) \|$/);
    if (!m) continue;
    const key = m[1];
    const cols = m[2].split("|").map((s) => s.trim());
    // Standard 4-col matrix: [课节, title/cards, words(W/X), gloss/notes(, optional grammar G/A)]
    const dataCols = cols.slice(1);
    const wordsCol = dataCols.find((c) => /[WX]\d{3,4}/.test(c)) || "";
    const wordsIdx = dataCols.indexOf(wordsCol);
    const glossCol = wordsIdx >= 0 && dataCols[wordsIdx + 1] ? dataCols[wordsIdx + 1] : "";
    const grammarCol = dataCols.find((c) => /\b[GA]\d+\b/.test(c)) || "";
    sections.set(key, {
      words: wordsCol.match(/[WX]\d{3,4}/g) || [],
      gloss: glossCol.match(/[WX]\d{3,4}/g) || [],
      grammar: grammarCol.match(/[GA]\d+/g) || [],
    });
  }
  assert.equal(sections.size, expectedSections, `words.md 应包含 ${expectedSections} 个课节词表行，实际 ${sections.size}`);
  return { extra, sections };
}

function loadManifest(dir) {
  const manifestPath = path.join(dir, "manifest.json");
  if (!fs.existsSync(manifestPath)) return null;
  return JSON.parse(fs.readFileSync(manifestPath, "utf8"));
}

function compileLevel({ dir, manifest: manifestArg, extraV2Path, lessonsPlanPath, lessonCount, reviewCount, themeCount }) {
  const rootDir = path.resolve(__dirname, "..");
  const manifest = manifestArg || loadManifest(dir) || {};
  const totalLessons = lessonCount ?? manifest.lessonCount ?? 24;
  const totalReviews = reviewCount ?? manifest.reviewCount ?? Math.floor(totalLessons / 3);
  const expectedThemes = themeCount ?? manifest.themeCount ?? null;
  const resolveSeed = (p) => (p ? (path.isAbsolute(p) ? p : path.join(rootDir, p)) : null);
  const extraSeedPath = extraV2Path !== undefined ? extraV2Path : resolveSeed(manifest.extraSeed);
  const planPath = lessonsPlanPath !== undefined ? lessonsPlanPath : resolveSeed(manifest.grammarSeed?.plan);

  const readingWords = Boolean(manifest.readingWords);
  const quizOpts = {
    level: manifest.level || "",
    sectionQuizCount: manifest.sectionQuizCount ?? 8,
    sectionAudioSlot: manifest.sectionAudioSlot ?? 7,
    examCount: manifest.examCount ?? 20,
    examReadingRange: manifest.examReadingRange ?? [10, 12],
    examAudioRange: manifest.examAudioRange ?? [13, 16],
  };

  const read = (file) => readLf(path.join(dir, file));
  const themesFile = path.join(dir, "themes.md");
  const themeQuizMin = manifest.themeQuizMin ?? 1;
  const themes = fs.existsSync(themesFile)
    ? parseThemes(read("themes.md"), expectedThemes, { themeQuizMin })
    : [];
  const { extra, sections: wordMatrix } = parseWordsMatrix(
    read("words.md"),
    extraSeedPath && fs.existsSync(extraSeedPath) ? readLf(extraSeedPath) : null,
    totalLessons * (readingWords ? 5 : 4),
  );

  // Optional legacy syllabus plan table (used by N5 v3 to keep G00-G80/A1-A27 IDs aligned)
  const plan = new Map();
  if (planPath && fs.existsSync(planPath)) {
    const planRows = parseTableRows(readLf(planPath)).filter(([k]) =>
      /^\d\d\.\d /.test(k),
    );
    for (const [key, goal, forms] of planRows) {
      plan.set(key.split(" ")[0], { goal, grammar: forms.match(/[GA]\d+/g) || [] });
    }
  }

  const lessons = Array.from({ length: totalLessons }, (_, i) => {
    const id = String(i + 1).padStart(2, "0");
    const md = read(`${id}.md`);
    const quizMd = read(`${id}-quiz.md`);
    const [intro, ...parts] = md.split(/^## \d\d\.\d[　 ]/m);
    assert.equal(parts.length, 6, `${id}.md 应包含 6 个小节`);
    const quiz = parseQuiz(id, quizMd, quizOpts);
    const lessonTitle = intro
      .split("\n")[0]
      .replace(/^#\s*(?:第\s*\d+\s*课|\d\d)[　 ]+/, "")
      .replace(/（[^）]*）\s*$/, "")
      .trim();
    const unit = Math.floor(i / 3);

    const dialogues = parts.slice(0, 4).map((part, n) => {
      const key = `${id}.${n + 1}`;
      const secTitle = part.split("\n")[0].trim();
      const body = part.split(/^### (?:精讲|[^词课])/m)[0];
      const lines = parseDialogueLines(part);
      assert(lines.length >= 2, `${key} 对话行数不足`);
      const rules = parseRules(part, lines);
      assert(rules.length >= 1, `${key} 缺少精讲`);

      const sceneMatch = part.match(/^>?\s*\*\*场记\*\*[　 ：:]+(.+)$/m);
      const themeMatch = part.match(/^>?\s*\*\*回看专题\*\*[　 ：:]+(.+)$/m);
      const grammarMatch = part.match(/^>?\s*\*\*语法编号\*\*[　 ：:]+(.+)$/m);
      const topics = [];
      for (const line of body.split("\n")) {
        const t = line.trim();
        if (/^>?\s*\*\*(?:随句听懂|回看专题)\*\*/.test(t) || /^>?\s*\*随文注\*/.test(t)) {
          topics.push(clean(t.replace(/^>\s*/, "")));
        }
      }

      const wm = wordMatrix.get(key);
      assert(wm, `${key} 缺少词表映射`);
      const pl = plan.get(key);
      const grammarIds =
        pl?.grammar?.length
          ? pl.grammar
          : grammarMatch
            ? grammarMatch[1].match(/[GA]\d+/g) || []
            : wm.grammar || [];

      return {
        title: secTitle,
        goal: pl?.goal || secTitle,
        grammar: grammarIds,
        sceneNote: sceneMatch ? clean(sceneMatch[1]) : "",
        themeRef: themeMatch ? { unit: themes.some((t) => t.unit === unit) ? unit : null, note: clean(themeMatch[1]) } : null,
        topics,
        lines,
        rules,
        words: wm.words,
        gloss: wm.gloss,
        questions: quiz.sections[n].questions,
      };
    });

    const reading = parseReading(parts[4], id);
    if (readingWords) {
      const rwm = wordMatrix.get(`${id}.5`);
      if (rwm) {
        reading.words = rwm.words;
        if (rwm.gloss?.length) reading.extraGloss = rwm.gloss;
      }
    }

    return {
      title: lessonTitle,
      unit,
      themeUnit: themes.some((t) => t.unit === unit) ? unit : null,
      dialogues,
      reading,
      speaking: parseSpeaking(parts[5], id),
      exam: quiz.exam,
    };
  });

  const reviews = Array.from({ length: totalReviews }, (_, i) => {
    const id = "R" + (i + 1);
    return parseReview(id, read(`${id}.md`), { level: manifest.level || "" });
  });

  const pkg = { themes, lessons, reviews, extra };
  const { validateCourse } = require("../core/course-schema.ts");
  const schemaErrors = validateCourse(pkg, {
    sectionQuizCount: quizOpts.sectionQuizCount,
    examCount: quizOpts.examCount,
    themeQuizMin: manifest.themeQuizMin ?? 1,
  });
  assert.equal(schemaErrors.length, 0, "CoursePackage schema validation failed:\n" + schemaErrors.join("\n"));
  return pkg;
}

module.exports = { compileLevel, loadManifest, parseThemes, parseQuiz, parseReview };
