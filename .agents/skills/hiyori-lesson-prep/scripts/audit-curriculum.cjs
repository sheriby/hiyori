#!/usr/bin/env node
"use strict";

/**
 * Hiyori 教案通用自动化质检脚本（适用 N5 v4 及后续全新备课的 N4 / N3 / N2）
 *
 * 用法：
 *   node .agents/skills/hiyori-lesson-prep/scripts/audit-curriculum.cjs --dir docs/n5/v4
 *   node .agents/skills/hiyori-lesson-prep/scripts/audit-curriculum.cjs --dir docs/n5/v4 --lessons 16-24 --ruby
 *   node .agents/skills/hiyori-lesson-prep/scripts/audit-curriculum.cjs --dir docs/n5/v4 --words data/words.js
 *   node .agents/skills/hiyori-lesson-prep/scripts/audit-curriculum.cjs --calendar 2026-05
 */

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function parseArgs(argv) {
  const args = { dir: null, lessons: null, words: null, wordVar: null, ruby: false, compile: false, calendar: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dir") args.dir = argv[++i];
    else if (a === "--lessons") args.lessons = argv[++i];
    else if (a === "--words") args.words = argv[++i];
    else if (a === "--var") args.wordVar = argv[++i];
    else if (a === "--ruby") args.ruby = true;
    else if (a === "--compile") args.compile = true;
    else if (a === "--calendar") args.calendar = argv[++i];
    else if (a === "-h" || a === "--help") {
      console.log(
        "Usage: node audit-curriculum.cjs --dir <curriculum_dir> [--lessons 1-3] [--words data/words.js] [--var N5_WORDS] [--ruby] [--calendar YYYY-MM]"
      );
      process.exit(0);
    }
  }
  return args;
}

function printCalendar(ym) {
  const m = /^(\d{4})-(\d{2})$/.exec(ym);
  if (!m) {
    console.error(`[ERROR] 无效 --calendar 格式: ${ym}（应为 YYYY-MM）`);
    process.exit(1);
  }
  const year = Number(m[1]);
  const month = Number(m[2]);
  const jpDay = ["日", "月", "火", "水", "木", "金", "土"];
  const days = new Date(year, month, 0).getDate();
  console.log(`=== ${year}年${month}月 真实日历星期表 ===`);
  for (let d = 1; d <= days; d++) {
    const w = new Date(year, month - 1, d).getDay();
    process.stdout.write(`${String(d).padStart(2, "0")}(${jpDay[w]}) `);
    if (w === 6 || d === days) process.stdout.write("\n");
  }
}

function parseLessonRange(spec) {
  if (!spec) return null;
  const set = new Set();
  for (const part of spec.split(",")) {
    const rm = /^(\d+)-(\d+)$/.exec(part.trim());
    if (rm) {
      for (let n = Number(rm[1]); n <= Number(rm[2]); n++) set.add(n);
    } else if (/^\d+$/.test(part.trim())) {
      set.add(Number(part.trim()));
    }
  }
  return set;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.calendar) {
    printCalendar(args.calendar);
    if (!args.dir) return;
  }
  if (!args.dir) {
    console.error("[ERROR] 请提供 --dir <课程目录> 或 --calendar YYYY-MM");
    process.exit(1);
  }

  const dir = path.resolve(args.dir);
  if (!fs.existsSync(dir)) {
    console.error(`[ERROR] 目录不存在: ${dir}`);
    process.exit(1);
  }

  const lessonFilter = parseLessonRange(args.lessons);
  const files = fs.readdirSync(dir).filter(f => f.endsWith(".md")).sort();
  const errors = [];
  const warnings = [];

  // 1. Forbidden / draft / SC-in-JP scan (only inside actual Japanese dialogue tables)
  const draftPatterns = [
    { re: /立刻修正|改已学|确保唯一解/, label: "草稿自注残留" },
    { re: /→（/, label: "未清理的草稿箭头注释" },
    { re: /有生命|无生命/, label: "禁止的存在动词生物学分类措辞" },
  ];
  // Strictly Simplified-Chinese-only chars that do NOT exist in Japanese Shinjitai
  const scOnlyRe = /[馆车书电门习场实动时气间说听读买卖问请谢们这那为对欢进关开闭长]/;

  for (const f of files) {
    const lm = /^(\d{2})(?:-quiz)?\.md$/.exec(f);
    if (lessonFilter && lm && !lessonFilter.has(Number(lm[1]))) continue;
    const isMeta = f === "README.md" || f === "words.md";
    const lines = fs.readFileSync(path.join(dir, f), "utf8").split("\n");
    let inDialogueTable = false;
    lines.forEach((line, idx) => {
      if (!isMeta) {
        for (const p of draftPatterns) {
          if (p.re.test(line)) errors.push(`[TEXT] ${f}:${idx + 1} ${p.label}: ${line.trim().slice(0, 80)}`);
        }
      }
      if (/^\|\s*人物\s*\|\s*(?:日语)?课文\s*\|/.test(line)) {
        inDialogueTable = true;
        return;
      }
      if (inDialogueTable && !line.startsWith("|")) {
        inDialogueTable = false;
      }
      if (inDialogueTable && !/^\|\s*---/.test(line)) {
        const cols = line.split("|").map(s => s.trim());
        const jp = (cols[2] || "").replace(/\*\([^)]*\)\*/g, "");
        const sc = jp.match(scOnlyRe);
        if (sc) {
          errors.push(`[SC-IN-JP] ${f}:${idx + 1} 日语台词混入简体字「${sc[0]}」: ${jp.slice(0, 60)}`);
        }
      }
    });
  }

  // 2. Quiz integrity, option uniqueness, streak & B34 fixed-slot bias check
  const quizFiles = files.filter(f => /^\d{2}-quiz\.md$/.test(f)).filter(f => {
    if (!lessonFilter) return true;
    return lessonFilter.has(Number(f.slice(0, 2)));
  });

  const manifestPath = path.join(dir, "manifest.json");
  const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, "utf8")) : null;
  const sectionQuizCount = manifest?.sectionQuizCount ?? 8;
  const examCount = manifest?.examCount ?? 20;
  const orderSlot = manifest?.examOrderSlot ?? 8;
  const isV4 = manifest?.version === "v4";

  const slotDist = Array.from({ length: sectionQuizCount }, () => ({ A: 0, B: 0, C: 0, D: 0 }));
  let totalSectionQuizzes = 0;
  let totalSectionQs = 0;
  let totalExamQs = 0;
  let consecutive1234 = 0;
  const secQRe = new RegExp(`^\\|\\s*(0[1-9]|1[0-9])\\s*\\|`);
  const examQRe = new RegExp(`^\\|\\s*(0[1-9]|[12][0-9])\\s*\\|`);

  for (const qf of quizFiles) {
    const lessonNum = Number(qf.slice(0, 2));
    const lines = fs.readFileSync(path.join(dir, qf), "utf8").split("\n");
    const secOpts = { 1: {}, 2: {}, 3: {}, 4: {} };
    const examOpts = {};
    const secKeys = { 1: {}, 2: {}, 3: {}, 4: {} };
    const examKeys = {};

    let mode = "";
    let curSec = 0;
    let q08Line = "";
    let exam08Ans = "";

    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      const sm = /^##\s+\d{2}\.([1-4])\s+小测/.exec(l);
      if (sm) {
        mode = "sec_q";
        curSec = Number(sm[1]);
        continue;
      }
      if (/^##\s+整课测验/.test(l)) {
        mode = "exam_q";
        curSec = 0;
        continue;
      }
      if (l.includes("分节小测答案")) {
        mode = "sec_a";
        continue;
      }
      if (l.includes("整课测验答案")) {
        mode = "exam_a";
        continue;
      }

      if (mode === "sec_q" && secQRe.test(l)) {
        const q = Number(l.match(secQRe)[1]);
        const cols = l.split("|").map(s => s.trim()).slice(1, -1);
        const opts = cols.slice(2);
        secOpts[curSec][q] = opts;
        if (opts.length < 3 || opts.some(o => !o)) {
          errors.push(`[QUIZ] ${qf}:${i + 1} ${lessonNum}.${curSec}-0${q} 选项数量或内容异常`);
        }
        if (new Set(opts).size !== opts.length) {
          errors.push(`[QUIZ] ${qf}:${i + 1} ${lessonNum}.${curSec}-0${q} 存在完全重复选项`);
        }
      } else if (mode === "exam_q" && examQRe.test(l)) {
        const q = Number(l.match(examQRe)[1]);
        const cols = l.split("|").map(s => s.trim()).slice(1, -1);
        const opts = cols.slice(2);
        examOpts[q] = opts;
        if (q === orderSlot) q08Line = l;
        if (opts.length < 3 || opts.some(o => !o)) {
          errors.push(`[EXAM] ${qf}:${i + 1} 整课 ${q} 选项异常`);
        }
        if (new Set(opts).size !== opts.length) {
          errors.push(`[EXAM] ${qf}:${i + 1} 整课 ${q} 存在完全重复选项`);
        }
      } else if (mode === "sec_a" && secQRe.test(l)) {
        const q = Number(l.match(secQRe)[1]);
        const cols = l.split("|").map(s => s.trim());
        for (let k = 1; k <= 4; k++) {
          const km = /^\*\*([A-D])\*\*/.exec(cols[k + 1] || "");
          if (!km) errors.push(`[KEY] ${qf}:${i + 1} ${lessonNum}.${k}-0${q} 缺少有效教师键`);
          else secKeys[k][q] = km[1];
        }
      } else if (mode === "exam_a" && examQRe.test(l)) {
        const q = Number(l.match(examQRe)[1]);
        const cols = l.split("|").map(s => s.trim());
        const km = /^\*\*([A-D])\*\*/.exec(cols[2] || "");
        if (!km) errors.push(`[KEY] ${qf}:${i + 1} 整课 ${q} 缺少有效教师键`);
        else {
          examKeys[q] = km[1];
          if (q === orderSlot) exam08Ans = cols[3] || "";
        }
      }
    }

    const idxMap = { A: 0, B: 1, C: 2, D: 3 };
    for (let k = 1; k <= 4; k++) {
      totalSectionQuizzes++;
      let seq = "";
      for (let q = 1; q <= sectionQuizCount; q++) {
        const opts = secOpts[k][q];
        const key = secKeys[k][q];
        if (!opts) errors.push(`[QUIZ] ${qf} 缺少 ${lessonNum}.${k}-${String(q).padStart(2, "0")} 题面`);
        if (!key) errors.push(`[KEY] ${qf} 缺少 ${lessonNum}.${k}-${String(q).padStart(2, "0")} 教师键`);
        if (opts && key && !opts[idxMap[key]]) {
          errors.push(`[KEY] ${qf} ${lessonNum}.${k}-${String(q).padStart(2, "0")} 键 ${key} 超出选项范围`);
        }
        if (key) {
          seq += key;
          slotDist[q - 1][key]++;
          totalSectionQs++;
        }
      }
      if (/([A-D])\1\1/.test(seq)) {
        warnings.push(`[STREAK] ${qf} ${lessonNum}.${k} 小测出现 3 连同键: ${seq}`);
      }
    }

    let eseq = "";
    for (let q = 1; q <= examCount; q++) {
      if (!examOpts[q]) errors.push(`[EXAM] ${qf} 缺少整课第 ${q} 题题面`);
      if (!examKeys[q]) errors.push(`[KEY] ${qf} 缺少整课第 ${q} 题教师键`);
      else {
        if (examOpts[q] && !examOpts[q][idxMap[examKeys[q]]]) {
          errors.push(`[KEY] ${qf} 整课第 ${q} 题键 ${examKeys[q]} 超出选项范围`);
        }
        eseq += examKeys[q];
        totalExamQs++;
      }
    }
    if (/([A-D])\1\1\1/.test(eseq)) {
      errors.push(`[STREAK] ${qf} 整课卷出现 4 连同键: ${eseq}`);
    }
    if (q08Line.includes("★") && /①[^②]*②[^③]*③[^④]*④/.test(exam08Ans)) {
      consecutive1234++;
      if (consecutive1234 >= 2) {
        warnings.push(`[ORDER] ${qf} 整课 0${orderSlot} 连续出现 ①②③④ 原序作答，建议打乱片段编号`);
      }
    } else {
      consecutive1234 = 0;
    }
  }

  // B34 slot distribution bias check (when >= 12 section quizzes in scope)
  if (totalSectionQuizzes >= 12) {
    for (let q = 0; q < sectionQuizCount; q++) {
      const d = slotDist[q];
      const maxVal = Math.max(d.A, d.B, d.C);
      const ratio = maxVal / totalSectionQuizzes;
      if (ratio > 0.55) {
        errors.push(
          `[B34-BIAS] 分节小测第 0${q + 1} 题位严重偏斜（${Math.round(ratio * 100)}%）：A=${d.A}, B=${d.B}, C=${d.C}`
        );
      } else if (ratio > 0.45) {
        warnings.push(
          `[B34-WARN] 分节小测第 0${q + 1} 题位略偏（${Math.round(ratio * 100)}%）：A=${d.A}, B=${d.B}, C=${d.C}`
        );
      }
    }
  }

  // 3. Unit Reviews (R*.md) integrity (supports both v3 table rows and v4 bullet answer keys)
  const reviewFiles = files.filter(f => /^R\d+\.md$/.test(f));
  for (const rf of reviewFiles) {
    const lines = fs.readFileSync(path.join(dir, rf), "utf8").split("\n");
    const qOpts = {};
    const keys = {};
    let inAns = false;
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (l.includes("答案与辨析") || l.includes("教师页")) inAns = true;
      if (inAns) {
        const bm = /^-\s+\*\*(\d\d)\s+([ABCD])\*\*[：:]/.exec(l);
        if (bm) {
          keys[Number(bm[1])] = bm[2];
          continue;
        }
      }
      const qm = /^\|\s*(0[1-9]|1[0-2])\s*\|/.exec(l);
      if (!qm) continue;
      const q = Number(qm[1]);
      if (!inAns) {
        const cols = l.split("|").map(s => s.trim()).slice(1, -1);
        qOpts[q] = cols.slice(2);
      } else {
        const cols = l.split("|").map(s => s.trim());
        const km = /^\*\*([A-D])\*\*/.exec(cols[2] || "");
        if (km) keys[q] = km[1];
      }
    }
    let rseq = "";
    for (let q = 1; q <= 12; q++) {
      if (!keys[q]) errors.push(`[REVIEW] ${rf} 缺少第 ${q} 题教师键`);
      else rseq += keys[q];
    }
    if (/([A-D])\1\1\1/.test(rseq)) {
      errors.push(`[STREAK] ${rf} 出现 4 连同键: ${rseq}`);
    }
  }

  // 4. words.md matrix duplicate check + matrix-to-lesson card presence check (B37)
  const wordsPath = path.join(dir, "words.md");
  let matrixSummary = null;
  if (fs.existsSync(wordsPath)) {
    const wordsMd = fs.readFileSync(wordsPath, "utf8");
    const seenW = new Map();
    const seenX = new Map();
    const contextualW = new Set();
    let checkedCards = 0;
    let reviewReuseCount = 0;

    for (const line of wordsMd.split("\n")) {
      const m = /^\|\s*\*\*(\d{2})\.(\d)\*\*\s*\|\s*([^|]+)\|\s*([^|]+)\|(?:\s*([^|]*)\|)?/.exec(line);
      if (!m) continue;
      const lessonNum = Number(m[1]);
      const sec = `${m[1]}.${m[2]}`;
      const cardListText = m[3];
      const idCol = m[4];
      const ctxCol = m[5] || "";
      const localSeen = new Set();

      for (const id of idCol.match(/[WX]\d{3,4}/g) || []) {
        if (localSeen.has(id)) {
          errors.push(`[MATRIX-DUP] words.md 同节重复占号 ${id}: ${sec}`);
          continue;
        }
        localSeen.add(id);
        const map = id[0] === "W" ? seenW : seenX;
        if (map.has(id)) {
          if (isV4) reviewReuseCount++;
          else errors.push(`[MATRIX-DUP] words.md 重复占号 ${id}: ${map.get(id)} 与 ${sec}`);
        } else {
          map.set(id, sec);
        }
      }

      // v4 words.md column 5 lists contextual/extra W IDs mapped per lesson.
      for (const id of ctxCol.match(/W\d{3,4}/g) || []) {
        contextualW.add(id);
      }

      // Verify formal words appear in the lesson file (catches B37)
      if (!lessonFilter || lessonFilter.has(lessonNum)) {
        const lFile = path.join(dir, `${m[1]}.md`);
        if (fs.existsSync(lFile)) {
          const lTxt = fs.readFileSync(lFile, "utf8");
          const rawItems = cardListText
            .replace(/^[^：:]+[：:]/, "")
            .split("＋")[0]
            .split("、")
            .map(s => s.replace(/[（(][^）)]*[）)]/g, "").replace(/\*[^*]*\*/g, "").trim())
            .filter(Boolean);
          for (const term of rawItems) {
            checkedCards++;
            if (!lTxt.includes(term)) {
              errors.push(`[B37-CARD] words.md ${sec} 登记了正式词「${term}」，但在 ${m[1]}.md 中未出现`);
            }
          }
        }
      }
    }

    matrixSummary = { coreW: seenW.size, coreX: seenX.size, contextualW: contextualW.size, checkedCards, reviewReuseCount };

    // Optional raw word bank closure check
    if (args.words) {
      const rawFile = path.resolve(args.words);
      const src = fs.readFileSync(rawFile, "utf8");
      let varName = args.wordVar;
      if (!varName) {
        const vmMatch = /const\s+(N[2-5]_WORDS)\s*=/.exec(src);
        varName = vmMatch ? vmMatch[1] : "N5_WORDS";
      }
      const rawWords = vm.runInNewContext(src + `; ${varName};`);
      // Gather formal W IDs + v4 column-5 contextual W IDs + v3 closure matrix W IDs
      const allMentionedW = new Set([...seenW.keys(), ...contextualW]);
      const closurePart = wordsMd.split("完整覆盖与去向矩阵")[1] || "";
      const cleanedClosure = closurePart.split("## 接入 App")[0].replace(/\*\([^)]*\)\*/g, "");
      for (const id of cleanedClosure.match(/W\d{3,4}/g) || []) allMentionedW.add(id);

      const missing = [];
      for (let i = 0; i < rawWords.length; i++) {
        const id = "W" + String(i).padStart(3, "0");
        if (!allMentionedW.has(id)) missing.push(id);
      }
      matrixSummary.rawTotal = rawWords.length;
      matrixSummary.unionW = allMentionedW.size;
      matrixSummary.missingW = missing.length;
      if (missing.length > 0) {
        errors.push(`[MATRIX-MISS] 相对 ${args.words}(${varName}) 缺失 ${missing.length} 个原词编号: ${missing.slice(0, 10).join(", ")}`);
      }
    }
  }

  // 5. Optional Ruby pre-flight scan (extracts Japanese spans only, catches P0 mis-readings early)
  let rubyFlags = [];
  if (args.ruby) {
    const annotatorPath = path.resolve(process.cwd(), "scripts/ruby-annotator.cjs");
    if (fs.existsSync(annotatorPath)) {
      const { createAnnotator } = require(annotatorPath);
      const ruby = createAnnotator({ level: "N5" });
      const candidates = new Set();
      const counterRe = /[一二三四五六七八九十百千万]+[本枚冊杯歳人席票番円階分時間日]|(?:[一-龥]{1,3})(?:先生|さん|先輩|館長|東口|西口|南口|北口)|上映会|交換会|空いている|雨が降ります|来賓|舞台|案内|三百メートル|三日間/g;
      for (const f of files) {
        const lm = /^(\d{2})(?:-quiz)?\.md$/.exec(f);
        if (lessonFilter && lm && !lessonFilter.has(Number(lm[1]))) continue;
        if (f === "README.md" || f === "words.md") continue;
        const lines = fs.readFileSync(path.join(dir, f), "utf8").split("\n");
        for (const l of lines) {
          // Only extract from Japanese dialogue/reading/script chunks containing kana
          if (!/[あ-んア-ン]/.test(l)) continue;
          const jpParts = [];
          if (/^\|[^|]*\|[^|]*\|/.test(l)) {
            const cols = l.split("|").map(s => s.trim());
            // For dialogue rows col2 is JP; for quiz rows options cols 3..6 are JP
            for (const c of cols.slice(2)) {
              if (/[あ-んア-ン]/.test(c) && !scOnlyRe.test(c) && !/[的是在和与不这那吗呢]/.test(c)) jpParts.push(c);
            }
          } else if (l.startsWith("> ") || l.startsWith("- **")) {
            jpParts.push(l);
          }
          for (const seg of jpParts) {
            for (const m of seg.matchAll(counterRe)) {
              if (!scOnlyRe.test(m[0]) && !/[的是在和与不这那]/.test(m[0])) candidates.add(m[0]);
            }
          }
        }
      }
      const suspectRe = /\{木\|き\}\{下\|くだ\}|\{空\|そら\}いている|\{来\|き\}賓|\{上\|うえ\}映|\{三\|みっ\}\{十\|じゅう\}|\{一\|ひと\}(?:冊|万|歳|キロ)|\{八\|やっ\}(?:本|冊|十|歳)|\{雨\|あめ\}が\{降\|お\}|館\{長\|なが\}|\{東\|ひがし\}\{口\|くち\}|交\{換\|か\}|\{消\|け\}え|\{五\|ご\}つ|\{六\|ろく\}つ|\{何時\|なんじ\}\{間\|あいだ\}|\{道\|みち\}具|\{前\|まえ\}\{着\|き\}|\{窓\|まど\}\{口\|くち\}|\{足\|た\}で/;
      for (const c of [...candidates].sort()) {
        const out = ruby.annotate(c);
        const stripped = out.replace(/\{[^|]+\|[^}]+\}/g, "");
        if (suspectRe.test(out) || /[一-龥]/.test(stripped)) {
          rubyFlags.push(`${c} => ${out}`);
        }
      }
    } else {
      warnings.push("[RUBY] 未找到 scripts/ruby-annotator.cjs，跳过注音预检");
    }
  }

  // 6. Optional CoursePackage compile, schema & compiled-artifact verification (Gate A2)
  if (args.compile) {
    const compilerPath = path.resolve(process.cwd(), "scripts/course-compiler.cjs");
    const annotatorPath = path.resolve(process.cwd(), "scripts/ruby-annotator.cjs");
    if (fs.existsSync(compilerPath)) {
      try {
        const { compileLevel, loadManifest } = require(compilerPath);
        const manifest = loadManifest(dir);
        if (!manifest) throw new Error(`缺少 manifest.json: ${dir}`);
        const pkg = compileLevel({ dir, manifest });
        const ruby = fs.existsSync(annotatorPath)
          ? require(annotatorPath).createAnnotator({
              level: manifest?.level || "N5",
              extraWords: pkg.extra,
              overrides: manifest?.rubyOverrides || {},
            })
          : null;
        const compiledSuspectRe = /\{消\|け\}え|\{五\|ご\}つ|\{六\|ろく\}つ|\{何時\|なんじ\}\{間\|あいだ\}|\{道\|みち\}具|\{前\|まえ\}\{着\|き\}|\{窓\|まど\}\{口\|くち\}|\{足\|た\}で|\{会\|あ\}(?![ういっわえお])|\{分\|わ\}(?![かけ])/;
        const dirtyKanaRe = /[（(][ぁ-んァ-ヴー]+[）)]/;
        const dirtyCnRe = /[（(](?:酒店|留言板|公寓|服务台|展区|大厅|拖鞋|海报|拉杆)[）)]/;
        const checkJp = (tag, jp) => {
          if (/[（(]$/.test(jp)) errors.push(`[COMPILE] ${tag} 示范句被括号截断: ${jp}`);
          if (dirtyKanaRe.test(jp)) errors.push(`[COMPILE] ${tag} 含内联假名重复注音括号: ${jp}`);
          if (dirtyCnRe.test(jp)) errors.push(`[COMPILE] ${tag} 含漏网中文括注: ${jp}`);
          if (ruby) {
            const marked = ruby.annotate(jp);
            const left = marked.replace(/\{[^|]+\|[ぁ-んー]+\}/g, "").match(/[一-龯々]+/g);
            if (left) errors.push(`[COMPILE] ${tag} 存在漏注汉字 [${left.join(",")}]: ${jp}`);
            if (compiledSuspectRe.test(marked)) errors.push(`[COMPILE] ${tag} 命中高危错注: ${marked}`);
          }
        };
        for (const t of pkg.themes) {
          t.pages.forEach((p, pi) => {
            for (const [jp] of p.clips || []) checkJp(`${t.id}.P${pi + 1} clip`, jp);
            for (const [key] of p.audioItems || []) {
              if (/[／/]/.test(key)) errors.push(`[COMPILE] ${t.id}.P${pi + 1} 专题词格音频不应合并两词: ${key}`);
            }
          });
        }
        pkg.lessons.forEach((l, li) => {
          l.dialogues.forEach((d, di) => {
            d.rules.forEach((r, ri) => {
              for (const [jp] of r.examples) checkJp(`L${li + 1}.${di + 1} rule${ri}`, jp);
            });
          });
          for (const b of l.exam.blocks) {
            for (const line of b.lines) {
              if (/^(?:共[\s　]*20[\s　]*题|说明[：:]|范围[：:]|标题中的|先遮住)/.test(line)) {
                errors.push(`[COMPILE] L${li + 1} 整卷阅读混入中文说明: ${line.slice(0, 60)}`);
              } else checkJp(`L${li + 1} exam`, line);
            }
          }
        });
        pkg.reviews.forEach((r, ri) => {
          for (const b of r.blocks) {
            for (const line of b.lines) {
              if (/^(?:范围[：:]|说明[：:]|标题中的|你是|周六你要|周末同好|先遮住)/.test(line)) {
                errors.push(`[COMPILE] R${ri + 1} 阅读混入中文说明: ${line.slice(0, 60)}`);
              } else checkJp(`R${ri + 1}`, line);
            }
          }
        });
        const breakdownValidatorPath = path.resolve(__dirname, "../../../../scripts/validate-breakdowns.cjs");
        if (fs.existsSync(breakdownValidatorPath)) {
          const bdDir = path.join(dir, "breakdowns");
          if (!fs.existsSync(bdDir)) {
            errors.push("[BREAKDOWN] 缺少 breakdowns/ 单文节分段解析目录（请为每课前 4 节编写 01.json~XX.json）");
          } else {
            const { validateDir } = require(breakdownValidatorPath);
            const bdRes = validateDir(dir, lessonFilter, true);
            for (const bdErr of bdRes.errors) {
              errors.push(`[BREAKDOWN] ${bdErr}`);
            }
          }
        }
      } catch (err) {
        errors.push(`[COMPILE] CoursePackage 编译或 Schema 校验失败: ${err.message}`);
      }
    } else {
      warnings.push("[COMPILE] 未找到 scripts/course-compiler.cjs，跳过编译校验");
    }
  }

  // Print report
  console.log("=== Hiyori 教案自动化质检报告 ===");
  console.log(`目录: ${dir}${args.lessons ? ` (课号 ${args.lessons})` : " (全量)"}`);
  console.log(`测验统计: ${quizFiles.length} 课 / ${totalSectionQuizzes} 套小测 (${totalSectionQs} 题) / 整课 (${totalExamQs} 题) / 复习卷 ${reviewFiles.length} 套`);
  if (totalSectionQuizzes > 0) {
    console.log(`小测题位分布 (Q01–Q0${sectionQuizCount}):`);
    slotDist.forEach((d, i) => console.log(`  Q0${i + 1}: A=${d.A} B=${d.B} C=${d.C}`));
  }
  if (matrixSummary) {
    let mLine = `词表矩阵: 正式 W=${matrixSummary.coreW}, 正式 X=${matrixSummary.coreX}, 已核对落卡词=${matrixSummary.checkedCards}`;
    if (matrixSummary.reviewReuseCount) mLine += `, 跨节复现=${matrixSummary.reviewReuseCount}`;
    if (matrixSummary.rawTotal) {
      mLine += `, 原词库并集=${matrixSummary.unionW}/${matrixSummary.rawTotal} (缺=${matrixSummary.missingW})`;
    }
    console.log(mLine);
  }
  if (args.ruby) {
    console.log(`注音预检命中待关注/未标条目 (${rubyFlags.length} 条，建议接入前登记至 words.md):`);
    rubyFlags.slice(0, 30).forEach(r => console.log(`  - ${r}`));
    if (rubyFlags.length > 30) console.log(`  ... 其余 ${rubyFlags.length - 30} 条略`);
  }

  if (warnings.length) {
    console.log(`\n⚠️ 警告 (${warnings.length}):`);
    warnings.forEach(w => console.log("  " + w));
  }
  if (errors.length) {
    console.log(`\n❌ 错误 (${errors.length}):`);
    errors.forEach(e => console.log("  " + e));
    process.exit(1);
  }
  console.log("\n✅ 质检通过（0 错误）。");
}

main();
