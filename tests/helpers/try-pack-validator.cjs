// Shared 10-gate zero-defect validator for N4, N3, and N2 TRY! course packs.
// Enforces:
//   1. Option validity & deduplication (raw + ruby-stripped) across Check/Cloze/Passage/Speak/MCQ/Order/Listen/Review
//   2. `why` vs answer index & quoted Japanese answer self-consistency
//   3. `contrast.pairHighlights` 100% literal hit & clean-text contrast pair contract
//   4. Recursive ruby hygiene (balanced braces, no `{...}` without `|`, no missing お/ご prefix, no inline kana paren, no raw `**` in JP/forms)
//   5. High-frequency polyphone, date & counter static misreading rules + SC-in-JP check
//   6. `★` ordering question anti-original-order (`[0,1,2,3]` forbidden) + `optionsAnnotated` presence
//   7. Breakdown chunk `role` strict 5-color whitelist (`topic`, `obj`, `mod`, `pred`, `interj`) + exact text parity
//   8. Full speaker & partner avatar resolution (dialogue, listen, speak.partner, review turns via `speaker`) + voiceId validity
//   9. Zero legacy worldview / internal-terminology residue across packs, grammar guides & story outlines
//  10. `compareTables` structure, unique IDs, ruby hygiene, zero raw `**`, and compiled pack pass-through (137 tables across N4/N3/N2)
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "../..");

const LETTERS = ["A", "B", "C", "D"];
const VALID_VOICES = new Set(["a", "b", 2, 8, 10, 11, 13, 14, 20, 46]);
const VALID_CHUNK_ROLES = new Set(["topic", "obj", "mod", "pred", "interj"]);

const SPEAKER_ALIAS = {
  kohane: "心羽",
  yuzuha: "柚葉",
  nanase: "七瀬",
  miori: "美織",
  teacher_f: "星野老师",
  shopkeeper: "木下先生",
};

const BANNED_USER_TEXT =
  /TRY!|\bTRY\b|方案\s*B|まとめの問題|无音频|动漫社|アニメ部|漫画店|漫画专门店|广播部|放送部|放送室|ぽてねこ|高木老师|高木先生|三分钟动画|VOICEVOX|美織ちゃん|轻礼貌体|山崎/;

const POLYPHONE_RULES = [
  { re: /\{何\|なに\}ですか/g, label: "何ですか must be なんですか" },
  { re: /\{知\|しら\}らない/g, label: "知らない must be {知|し}らない" },
  { re: /\{遅\|おそ\}れ/g, label: "遅れる must be {遅|おく}れ" },
  { re: /\{嫌\|いや\}い/g, label: "嫌い must be {嫌|きら}い" },
  { re: /\{冷\|つめ\}え/g, label: "冷える must be {冷|ひ}え" },
  { re: /\{来\|く\}ます/g, label: "来ます must be {来|き}ます" },
  { re: /\{頼\|たよ\}もしい/g, label: "頼もしい must be {頼|たの}もしい" },
  { re: /\{悔\|くや\}や/g, label: "悔やむ okurigana doubled" },
  { re: /\{笑\|わらい\}/g, label: "笑い must be {笑|わら}い" },
  { re: /\{急\|きゅう\}ぐ/g, label: "急ぐ must be {急|いそ}ぐ" },
  { re: /\{判断\|はんじ\}/g, label: "判断 must be はんだん" },
  { re: /\{新\|あたら\}たな/g, label: "新たな must be {新|あら}たな" },
  { re: /\{訪\|おとず\}ねる/g, label: "訪ねる must be {訪|たず}ねる" },
  { re: /\{直\|なお\}ちに/g, label: "直ちに must be {直|ただ}ちに" },
  { re: /\{省略\|しょうりょく\}/g, label: "省略 must be しょうりゃく" },
  { re: /\{書市\|しょし\}/g, label: "書市 must be しょいち" },
  { re: /\{高得点\|こうてん\}/g, label: "高得点 must be こうとくてん" },
  { re: /\{10月18日\|じゅうはちにち\}/g, label: "10月18日 missing じゅうがつ" },
  { re: /(?:25|5)\{分\|ぷん\}/g, label: "5/25分 must be ふん" },
  { re: /(?:30|10|20|3|4)\{分\|ふん\}/g, label: "3/4/10/20/30分 must be ぷん" },
  { re: /\{雨\|あめ\}が\{降\|お\}/g, label: "雨が降る must be ふ" },
  { re: /バスを\{降\|ふ\}/g, label: "バスを降りる must be お" },
  { re: /\{部屋\|へや\}が\{空\|そら\}/g, label: "部屋が空く must be あ/す" },
  { re: /\{木\|き\}\{下\|くだ\}|\{木下\|きした\}/g, label: "木下 must be きのした" },
  { re: /\{何時\|なんじ\}\{間\|あいだ\}/g, label: "何時間 must be なんじかん" },
  { re: /\{五\|ご\}つ|\{六\|ろく\}つ/g, label: "五つ/六つ must be いつつ/むっつ" },
  { re: /\{消\|け\}え/g, label: "消える must be {消|き}え" },
  { re: /\{足\|た\}で/g, label: "足で must be {足|あし}で" },
  { re: /\{前\|まえ\}\{着\|き\}|\{窓\|まど\}\{口\|くち\}/g, label: "前着/窓口 misreading" },
  { re: /\{身近\|みじか\}/g, label: "身近 must be {身近|みぢか}" },
];

const SC_IN_JP_RE = /[读馆车书电门习场实动时气间说听买卖问请谢们这那为对欢进关开闭长]/;

function stripRuby(s) {
  return String(s || "").replace(/\{([^|{}]+)\|([^{}]+)\}/g, "$1");
}

let cachedMeta = null;
function loadMeta() {
  if (!cachedMeta) {
    const ctx = {};
    vm.runInNewContext(
      fs.readFileSync(path.join(root, "data/course-meta.js"), "utf8") + "\nthis.M = HIYORI_META;",
      ctx,
    );
    cachedMeta = ctx.M;
  }
  return cachedMeta;
}

function validateTryPack({ level, lessons, pack, levelGuide, storyDocRel }) {
  const issues = [];
  const meta = loadMeta();

  // Gate 1: Options validity & deduplication (raw + ruby-stripped)
  function checkOptions(where, opts, ans, { forbidRuby = false } = {}) {
    if (!Array.isArray(opts) || opts.length < 3) {
      issues.push(`OPT_LEN ${where}: expected >=3 options, got ${opts?.length}`);
      return;
    }
    if (typeof ans !== "number" || !Number.isInteger(ans) || ans < 0 || ans >= opts.length) {
      issues.push(`OPT_ANS_OOB ${where}: ans=${ans} out of 0..${opts.length - 1}`);
    }
    const trimmed = opts.map((o) => String(o ?? "").trim());
    if (trimmed.some((o) => !o)) {
      issues.push(`OPT_BLANK ${where}: contains empty option`);
    }
    if (new Set(trimmed).size !== trimmed.length) {
      issues.push(`OPT_DUP_RAW ${where}: ${JSON.stringify(trimmed)}`);
    }
    const stripped = trimmed.map(stripRuby);
    if (new Set(stripped).size !== stripped.length) {
      issues.push(`OPT_DUP_PLAIN ${where}: ${JSON.stringify(stripped)}`);
    }
    if (forbidRuby && trimmed.some((o) => /\{[^|{}]+\|[^{}]+\}/.test(o))) {
      issues.push(`OPT_RAW_RUBY ${where}: ${JSON.stringify(trimmed)}`);
    }
  }

  // Gate 2: `why` vs answer index & quoted Japanese answer self-consistency
  function checkWhy(where, opts, ans, why) {
    const ansLetter = LETTERS[ans];
    if (!ansLetter || !why) return;
    const text = String(why);
    const exclRe = /排(?:除)?\s*[「『]?([A-D](?:\s*[/／、,・]\s*[A-D])*)/g;
    for (const m of text.matchAll(exclRe)) {
      const excluded = m[1].match(/[A-D]/g) || [];
      if (excluded.includes(ansLetter)) {
        issues.push(`WHY_EXCLUDES_ANS ${where}: ans=${ansLetter} but why says "${m[0]}"`);
      }
    }
    const ansText = Array.isArray(opts) && opts[ans] != null
      ? stripRuby(opts[ans]).replace(/[〜～]/g, "").trim()
      : "";
    const pickQuoteRe = /(?:选|选择|应选|正解(?:为|是)?|答案为?)\s*([A-D])\s*[「『]([^」』]{1,30})[」』]/;
    const m1 = pickQuoteRe.exec(text);
    if (m1) {
      const [, citedL, citedT] = m1;
      if (citedL !== ansLetter) {
        issues.push(`WHY_LETTER_MISMATCH ${where}: ans=${ansLetter}("${ansText}") vs why 选${citedL}「${citedT}」`);
      } else if (ansText) {
        const cleanCited = stripRuby(citedT).replace(/[〜～・]/g, "").trim();
        // Only compare when quoted text is clearly Japanese (contains kana, not Chinese translation)
        if (/[ぁ-んァ-ヴー]/.test(cleanCited) && !/[的是在和与为表用这那排]/.test(cleanCited)) {
          if (!ansText.includes(cleanCited) && !cleanCited.includes(ansText)) {
            issues.push(`WHY_TEXT_MISMATCH ${where}: ans=${ansLetter} opts[ans]="${ansText}" vs why 选${citedL}「${citedT}」`);
          }
        }
      }
    } else {
      const pickOnlyRe = /(?:选|选择|应选|正解(?:为|是)?|答案为?)\s*([A-D])(?![A-Za-z])/;
      const m2 = pickOnlyRe.exec(text);
      if (m2 && m2[1] !== ansLetter) {
        issues.push(`WHY_LETTER_MISMATCH ${where}: ans=${ansLetter} vs why "${m2[0]}"`);
      }
    }
  }

  // Gate 4 & 5: Ruby syntax, polyphone rules, Japanese-field hygiene
  function checkRubyString(where, text, { isJp = false, forbidBold = false } = {}) {
    if (typeof text !== "string" || !text) return;
    const opens = (text.match(/\{/g) || []).length;
    const closes = (text.match(/\}/g) || []).length;
    if (opens !== closes) {
      issues.push(`RUBY_UNBALANCED ${where}: ${text.slice(0, 80)}`);
    }
    for (const m of text.matchAll(/\{([^{}]+)\}/g)) {
      if (!m[1].includes("|")) {
        issues.push(`RUBY_MISSING_PIPE ${where}: ${m[0]}`);
        continue;
      }
      const parts = m[1].split("|");
      const [surface, reading] = parts;
      if (parts.length !== 2 || !surface || !reading) {
        issues.push(`RUBY_MALFORMED ${where}: ${m[0]}`);
        continue;
      }
      if (surface === reading) {
        issues.push(`RUBY_SAME ${where}: ${m[0]}`);
      }
      if (/^[ァ-ヴー]+$/.test(surface) && /^[ぁ-んァ-ヴー]+$/.test(reading)) {
        issues.push(`RUBY_KATAKANA ${where}: ${m[0]}`);
      }
      if (/^(お|ご)[一-龯々]/.test(surface) && !reading.startsWith(surface[0])) {
        issues.push(`RUBY_MISSING_PREFIX ${where}: ${m[0]}`);
      }
    }
    const plain = stripRuby(text);
    for (const { re, label } of POLYPHONE_RULES) {
      for (const m of text.matchAll(re)) {
        issues.push(`POLYPHONE ${where} (${label}): ${m[0]}`);
      }
    }
    if (forbidBold && text.includes("**")) {
      issues.push(`RAW_BOLD ${where}: ${text.slice(0, 80)}`);
    }
    if (isJp) {
      if (/[一-龯々]+[（(][ぁ-んー]{2,}[）)]/.test(plain)) {
        issues.push(`INLINE_KANA_PAREN ${where}: ${plain.slice(0, 80)}`);
      }
      if (plain.includes("木下先生")) {
        issues.push(`OOC_KINOSHITA_SENSEI ${where}: ${plain.slice(0, 80)}`);
      }
      const jpBody = plain.replace(/^[（(][^）)]+[）)]\s*/g, "");
      if (/[ぁ-んァ-ヴー]/.test(jpBody)) {
        const sc = jpBody.match(SC_IN_JP_RE);
        if (sc) {
          issues.push(`SC_IN_JP ${where}: "${sc[0]}" in ${plain.slice(0, 80)}`);
        }
      }
    }
  }

  function scanTree(obj, loc) {
    if (typeof obj === "string") {
      checkRubyString(loc, obj);
      if (BANNED_USER_TEXT.test(obj)) {
        issues.push(`BANNED_TEXT ${loc}: "${obj.match(BANNED_USER_TEXT)[0]}"`);
      }
    } else if (Array.isArray(obj)) {
      obj.forEach((v, i) => scanTree(v, `${loc}[${i}]`));
    } else if (obj && typeof obj === "object") {
      for (const [k, v] of Object.entries(obj)) {
        if (k === "audio") continue;
        scanTree(v, `${loc}.${k}`);
      }
    }
  }

  // Gate 8 helper: avatar resolution
  const missingAvatars = new Set();
  function checkSpeakerAvatar(where, rawSpeaker) {
    if (!rawSpeaker) return;
    const sp = SPEAKER_ALIAS[rawSpeaker] || rawSpeaker;
    if (!meta.avatarFor(sp)) {
      missingAvatars.add(`${rawSpeaker} (${where})`);
    }
  }

  // Full tree ruby + banned-text sweep
  scanTree(pack.stories, `${level}.stories`);
  scanTree(pack.papers, `${level}.papers`);
  scanTree(pack.reviews, `${level}.reviews`);
  scanTree(levelGuide.entries, `${level}.grammar`);

  // Gate 9: Check story.md outline does not prescribe deprecated register rules
  if (storyDocRel) {
    const storyPath = path.join(root, storyDocRel);
    if (fs.existsSync(storyPath)) {
      const storySrc = fs.readFileSync(storyPath, "utf8");
      if (/轻礼貌体/.test(storySrc)) {
        issues.push(`BANNED_STORY_DOC ${storyDocRel}: 轻礼貌体`);
      }
    }
  }

  // Grammar guide deep validation (Gates 1, 2, 3, 4)
  for (const entry of levelGuide.entries) {
    for (const [ei, ex] of (entry.examples || []).entries()) {
      checkRubyString(`${level} G${entry.id}.ex[${ei}]`, ex.jp, { isJp: true, forbidBold: true });
    }
    for (const [fi, f] of (entry.forms || []).entries()) {
      checkRubyString(`${level} G${entry.id}.forms[${fi}]`, f.form, { forbidBold: true });
      checkRubyString(`${level} G${entry.id}.forms[${fi}].note`, f.note, { forbidBold: true });
    }
    for (const [ci, ch] of (entry.checks || []).entries()) {
      const loc = `${level} G${entry.id}.check[${ci}]`;
      checkOptions(loc, ch.opts, ch.ans);
      checkWhy(loc, ch.opts, ch.ans, ch.why);
      checkRubyString(loc + ".stem", ch.stem, { isJp: true, forbidBold: true });
      (ch.opts || []).forEach((o, oi) =>
        checkRubyString(`${loc}.opt[${oi}]`, o, { isJp: true, forbidBold: true }),
      );
    }
    if (entry.contrast) {
      const loc = `${level} G${entry.id}.contrast`;
      if (!Array.isArray(entry.contrast.pair) || entry.contrast.pair.length !== 2) {
        issues.push(`CONTRAST_PAIR_LEN ${loc}`);
      } else {
        for (let pi = 0; pi < 2; pi++) {
          const line = entry.contrast.pair[pi];
          checkRubyString(`${loc}.pair[${pi}]`, line, { isJp: true, forbidBold: true });
          if (/[／/]/.test(line) || /[（(]/.test(line)) {
            issues.push(`CONTRAST_DIRTY_PAIR ${loc}.pair[${pi}]: ${line}`);
          }
        }
        const ph = entry.contrast.pairHighlights;
        if (!Array.isArray(ph) || ph.length !== 2) {
          issues.push(`CONTRAST_HL_MISSING ${loc}`);
        } else {
          for (let pi = 0; pi < 2; pi++) {
            const h = ph[pi];
            if (h == null) continue;
            const plain = stripRuby(entry.contrast.pair[pi]);
            const targets = Array.isArray(h) ? h : [h];
            for (const t of targets) {
              if (!t || /[〜～]/.test(t) || !plain.includes(t)) {
                issues.push(`CONTRAST_HL_MISS ${loc}[${pi}]: "${t}" not in "${plain}"`);
              }
            }
          }
        }
      }
    }
  }

  // Lessons deep validation (Gates 1, 2, 4, 5, 6, 7, 8)
  for (let li = 0; li < lessons.length; li++) {
    const unit = lessons[li];
    const baseSlot = li * 6;

    for (let si = 0; si < 3; si++) {
      const sc = unit.scenes[si];
      for (let di = 0; di < sc.dialogue.length; di++) {
        const d = sc.dialogue[di];
        const loc = `${level} ${sc.code}[${di}]`;
        checkRubyString(loc, d.jp, { isJp: true, forbidBold: true });
        if (!VALID_VOICES.has(d.voiceId)) {
          issues.push(`BAD_VOICE ${loc}: ${d.voiceId}`);
        }
        checkSpeakerAvatar(loc, d.speaker);

        // Gate 7: Breakdown chunk role whitelist & text parity
        const chunks = sc.breakdowns[di];
        if (!Array.isArray(chunks) || !chunks.length) {
          issues.push(`EMPTY_BREAKDOWN ${loc}`);
        } else {
          let joined = "";
          for (let ci = 0; ci < chunks.length; ci++) {
            const c = chunks[ci];
            if (!Array.isArray(c) || c.length !== 4) {
              issues.push(`BAD_CHUNK_TUPLE ${loc} c${ci}`);
              continue;
            }
            const [text, role, label, note] = c;
            joined += text || "";
            if (!VALID_CHUNK_ROLES.has(role)) {
              issues.push(`BAD_CHUNK_ROLE ${loc} c${ci}: "${role}"`);
            }
            if (!text || !String(label || "").trim() || !String(note || "").trim()) {
              issues.push(`EMPTY_CHUNK_FIELD ${loc} c${ci}`);
            }
          }
          const expected = stripRuby(d.jp);
          if (joined !== expected) {
            issues.push(`BREAKDOWN_TEXT_MISMATCH ${loc}: "${joined}" !== "${expected}"`);
          }
        }
      }
    }

    // Reading: cloze + passages
    const readStory = pack.stories[baseSlot + 3];
    if (readStory?.cloze) {
      // Check no redundant fullwidth parens wrapping cloze blank slots: （ + blank + ）
      const segs = readStory.cloze.segments || [];
      for (let si = 0; si < segs.length; si++) {
        if (segs[si].text) checkRubyString(`${level} ${unit.code}.cloze.seg[${si}]`, segs[si].text, { isJp: true, forbidBold: true });
        if (segs[si].blank != null) {
          const prev = segs[si - 1]?.text || "";
          const next = segs[si + 1]?.text || "";
          if (/（\s*$/.test(prev) && /^\s*）/.test(next)) {
            issues.push(`CLOZE_EXTRA_PAREN ${level} ${unit.code} blank ${segs[si].blank}`);
          }
        }
      }
      for (const b of readStory.cloze.blanks || []) {
        const loc = `${level} ${unit.code}.cloze.b${b.num}`;
        checkOptions(loc, b.opts, b.ans, { forbidRuby: true });
        checkWhy(loc, b.opts, b.ans, b.why);
      }
    }
    for (const p of readStory?.passages || []) {
      for (const [lIdx, row] of (p.lines || []).entries()) {
        checkRubyString(`${level} ${unit.code}.${p.id}.line[${lIdx}]`, row[0], { isJp: true, forbidBold: true });
      }
      for (const [qi, q] of (p.tasks || []).entries()) {
        const loc = `${level} ${unit.code}.${p.id}.q${qi}`;
        const opts = q.opts || q.options;
        const ans = typeof q.ans === "number" ? q.ans : q.answer;
        checkOptions(loc, opts, ans);
        checkWhy(loc, opts, ans, q.why);
        checkRubyString(loc + ".ask", q.ask || q.stem, { isJp: true, forbidBold: true });
      }
    }

    // SummaryQuiz: mcq, order, listen, speak
    for (const q of unit.summaryQuiz.mcq || []) {
      const loc = `${level} ${unit.code}.${q.id}`;
      checkOptions(loc, q.opts, q.ans);
      checkWhy(loc, q.opts, q.ans, q.why);
      checkRubyString(loc + ".stem", q.stem, { isJp: true, forbidBold: true });
    }
    for (const q of unit.summaryQuiz.order || []) {
      const loc = `${level} ${unit.code}.${q.id}`;
      const sorted = [...(q.order || [])].sort((a, b) => a - b);
      if (JSON.stringify(sorted) !== "[0,1,2,3]") {
        issues.push(`ORDER_NOT_PERM ${loc}: ${JSON.stringify(q.order)}`);
      }
      if (JSON.stringify(q.order) === "[0,1,2,3]") {
        issues.push(`ORDER_ORIGINAL_SEQ ${loc}: order must not be [0,1,2,3]`);
      }
      if (!(q.starIndex >= 0 && q.starIndex < 4)) {
        issues.push(`ORDER_STAR_OOB ${loc}: starIndex=${q.starIndex}`);
      }
      checkOptions(loc + ".chips", q.chips, q.order?.[q.starIndex]);
    }
    for (const q of unit.summaryQuiz.listen || []) {
      const loc = `${level} ${unit.code}.${q.id}`;
      checkOptions(loc, q.opts, q.ans);
      checkWhy(loc, q.opts, q.ans, q.why);
      checkRubyString(loc + ".stem", q.stem, { isJp: true, forbidBold: true });
      for (const [ti, t] of (q.script || []).entries()) {
        if (!VALID_VOICES.has(t.voiceId)) {
          issues.push(`BAD_LISTEN_VOICE ${loc}[${ti}]: ${t.voiceId}`);
        }
        checkSpeakerAvatar(`${loc}[${ti}]`, t.speaker);
        checkRubyString(`${loc}[${ti}]`, t.text, { isJp: true, forbidBold: true });
      }
    }
    for (const q of unit.summaryQuiz.speak || []) {
      const loc = `${level} ${unit.code}.${q.id}`;
      checkOptions(loc, q.opts, q.ans);
      checkWhy(loc, q.opts, q.ans, q.why);
      checkSpeakerAvatar(loc + ".partner", q.partner);
      if (q.responder) checkSpeakerAvatar(loc + ".responder", q.responder);
      checkRubyString(loc + ".partnerLine", q.partnerLine, { isJp: true, forbidBold: true });
    }

    // Verify compiled paper order questions preserve optionsAnnotated
    const paper = pack.papers[li];
    for (const [qi, q] of (paper?.questions || []).entries()) {
      if (q.kind === "句序排序") {
        if (!Array.isArray(q.optionsAnnotated) || q.optionsAnnotated.length !== 4) {
          issues.push(`ORDER_MISSING_ANNOTATED ${level} paper[${li}] Q${qi + 1}`);
        }
      }
    }

    // Gate 10: compareTables structure, unique IDs, ruby hygiene, zero raw `**`, and pack pass-through
    const cmpTables = unit.compareTables;
    if (!Array.isArray(cmpTables) || cmpTables.length === 0) {
      issues.push(`CMP_MISSING ${level} ${unit.code}: expected >= 1 compareTables`);
    } else {
      const seenCmpIds = new Set();
      for (const [ti, tbl] of cmpTables.entries()) {
        const loc = `${level} ${unit.code}.compareTables[${ti}]`;
        if (!tbl || typeof tbl !== "object") {
          issues.push(`CMP_BAD_OBJ ${loc}`);
          continue;
        }
        if (!tbl.id || typeof tbl.id !== "string" || !tbl.id.trim()) {
          issues.push(`CMP_NO_ID ${loc}`);
        } else if (seenCmpIds.has(tbl.id)) {
          issues.push(`CMP_DUP_ID ${loc}: ${tbl.id}`);
        } else {
          seenCmpIds.add(tbl.id);
        }
        for (const field of ["title", "leftLabel", "rightLabel"]) {
          const val = tbl[field];
          if (typeof val !== "string" || !val.trim()) {
            issues.push(`CMP_EMPTY_${field.toUpperCase()} ${loc}`);
          } else {
            checkRubyString(`${loc}.${field}`, val, { forbidBold: true });
            if (BANNED_USER_TEXT.test(val)) {
              issues.push(`BANNED_TEXT ${loc}.${field}: "${val.match(BANNED_USER_TEXT)[0]}"`);
            }
          }
        }
        if (!Array.isArray(tbl.rows) || tbl.rows.length < 2) {
          issues.push(`CMP_TOO_FEW_ROWS ${loc}: got ${tbl.rows?.length ?? 0}`);
        } else {
          for (const [ri, row] of tbl.rows.entries()) {
            for (const col of ["aspect", "left", "right"]) {
              const val = row?.[col];
              if (typeof val !== "string" || !val.trim()) {
                issues.push(`CMP_EMPTY_CELL ${loc}.rows[${ri}].${col}`);
              } else {
                checkRubyString(`${loc}.rows[${ri}].${col}`, val, { forbidBold: true });
                if (BANNED_USER_TEXT.test(val)) {
                  issues.push(`BANNED_TEXT ${loc}.rows[${ri}].${col}: "${val.match(BANNED_USER_TEXT)[0]}"`);
                }
              }
            }
          }
        }
      }
      if (Array.isArray(pack.lessonCompareTables)) {
        if ((pack.lessonCompareTables[li]?.length || 0) !== cmpTables.length) {
          issues.push(`CMP_PACK_MISMATCH ${level} ${unit.code}: pack.lessonCompareTables[${li}] len != ${cmpTables.length}`);
        }
        for (let si = 0; si < 3; si++) {
          const st = pack.stories[li * 6 + si];
          if (!Array.isArray(st?.compareTables) || st.compareTables.length !== cmpTables.length) {
            issues.push(`CMP_STORY_MISMATCH ${level} ${unit.code} s${si}: story.compareTables missing or wrong length`);
          }
        }
      }
    }
  }

  // Reviews deep validation (Gates 1, 2, 4, 5, 8 — fixes dead `t.role` -> `t.speaker`)
  for (let ri = 0; ri < (pack.reviews || []).length; ri++) {
    const rv = pack.reviews[ri];
    for (const [bi, blk] of (rv.blocks || []).entries()) {
      for (const [hi, h] of (blk.headings || []).entries()) {
        checkRubyString(`${level} review[${ri}].b${bi}.h${hi}`, h, { isJp: true, forbidBold: true });
      }
      for (const [lIdx, l] of (blk.lines || []).entries()) {
        checkRubyString(`${level} review[${ri}].b${bi}.l${lIdx}`, l, { isJp: true, forbidBold: true });
      }
    }
    for (const [qi, q] of (rv.questions || []).entries()) {
      const loc = `${level} review[${ri}].Q${qi + 1}`;
      checkOptions(loc, q.options, q.answer);
      checkWhy(loc, q.options, q.answer, q.why);
      checkRubyString(loc + ".ask", q.ask, { isJp: true, forbidBold: true });
      for (const [ti, t] of (q.turns || []).entries()) {
        if (!VALID_VOICES.has(t.voice)) {
          issues.push(`BAD_REV_VOICE ${loc}[${ti}]: ${t.voice}`);
        }
        const sp = t.speaker || t.role;
        checkSpeakerAvatar(`${loc}[${ti}]`, sp);
        checkRubyString(`${loc}[${ti}]`, t.jp, { isJp: true, forbidBold: true });
      }
    }
  }

  if (missingAvatars.size > 0) {
    issues.push(`MISSING_AVATARS (${missingAvatars.size}): ${[...missingAvatars].slice(0, 15).join(", ")}`);
  }

  assert.equal(
    issues.length,
    0,
    `${level} 9-gate zero-defect validator failed (${issues.length} issues):\n${issues.slice(0, 40).join("\n")}`,
  );
}

/**
 * Permanent longest-option bias redline gate (Wave 8 W8-10).
 * Computes visible surface display length (stripping `{漢字|かな}` readings) and enforces
 * strict-unique-longest answer ratio ceilings across speak, read, and listen exercises:
 *   - speakLongest  <= 42%
 *   - readLongest   <= 40%
 *   - listenLongest <= 40%
 */
function assertOptionLengthBalance(
  level,
  lessons,
  { speakMax = 0.42, readMax = 0.4, listenMax = 0.4 } = {},
) {
  function measure(pool) {
    let strictLongest = 0;
    for (const q of pool) {
      const opts = q.opts || q.options || [];
      const ans = typeof q.ans === "number" ? q.ans : q.answer;
      const lens = opts.map((o) => [...stripRuby(o).trim()].length);
      const ansLen = lens[ans];
      const maxOther = Math.max(...lens.filter((_, i) => i !== ans));
      if (ansLen > maxOther) strictLongest++;
    }
    const total = pool.length;
    const ratio = total > 0 ? strictLongest / total : 0;
    return { strictLongest, total, ratio, pct: Number((ratio * 100).toFixed(1)) };
  }

  const speakPool = lessons.flatMap((u) => u.summaryQuiz?.speak || []);
  const readPool = lessons.flatMap((u) =>
    (u.reading?.passages || []).flatMap((p) => p.questions || []),
  );
  const listenPool = lessons.flatMap((u) => u.summaryQuiz?.listen || []);

  const speak = measure(speakPool);
  const read = measure(readPool);
  const listen = measure(listenPool);

  assert.ok(speak.total > 0, `${level} speak pool must be non-empty`);
  assert.ok(read.total > 0, `${level} read pool must be non-empty`);
  assert.ok(listen.total > 0, `${level} listen pool must be non-empty`);

  assert.ok(
    speak.ratio <= speakMax,
    `${level} speakLongest=${speak.strictLongest}/${speak.total} (${speak.pct}%) exceeds ${(speakMax * 100).toFixed(0)}% redline`,
  );
  assert.ok(
    read.ratio <= readMax,
    `${level} readLongest=${read.strictLongest}/${read.total} (${read.pct}%) exceeds ${(readMax * 100).toFixed(0)}% redline`,
  );
  assert.ok(
    listen.ratio <= listenMax,
    `${level} listenLongest=${listen.strictLongest}/${listen.total} (${listen.pct}%) exceeds ${(listenMax * 100).toFixed(0)}% redline`,
  );

  return { speak, read, listen };
}

/**
 * Permanent explanation-depth & ★ ordering-slot balance gate (Wave 11 W11-10).
 *   - Enforces shortWhy (< minWhyLen, default 26) === 0 across ALL unit exercises,
 *     review questions, and grammar guide checks.
 *   - Enforces 24 ★ ordering questions have balanced answer slots (`minSlot <= count <= maxSlot`, default 4..8).
 */
function assertWhyDepthAndOrderBalance(
  level,
  lessons,
  pack,
  levelGuide,
  { minWhyLen = 26, expectedOrderCount = 24, minSlot = 4, maxSlot = 8 } = {},
) {
  const shortWhy = [];
  const checkWhyLen = (where, why) => {
    const s = String(why || "").trim();
    if (s.length < minWhyLen) {
      shortWhy.push(`${where} (${s.length} < ${minWhyLen}): ${s}`);
    }
  };

  for (const entry of levelGuide?.entries || []) {
    for (const [ci, ch] of (entry.checks || []).entries()) {
      checkWhyLen(`${level} G${entry.id}.check[${ci}]`, ch.why);
    }
  }

  const slotCounts = [0, 0, 0, 0];
  let orderTotal = 0;
  for (const u of lessons) {
    for (const b of u.reading?.cloze?.blanks || []) {
      checkWhyLen(`${level} ${u.code}.cloze.b${b.num}`, b.why);
    }
    for (const p of u.reading?.passages || []) {
      for (const [qi, q] of (p.questions || []).entries()) {
        checkWhyLen(`${level} ${u.code}.${p.id}.q${qi}`, q.why);
      }
    }
    for (const q of u.summaryQuiz?.mcq || []) {
      checkWhyLen(`${level} ${u.code}.${q.id}`, q.why);
    }
    for (const q of u.summaryQuiz?.order || []) {
      checkWhyLen(`${level} ${u.code}.${q.id}`, q.why);
      const ansSlot = q.order?.[q.starIndex];
      assert.ok(
        Number.isInteger(ansSlot) && ansSlot >= 0 && ansSlot < 4,
        `${level} ${u.code}.${q.id}: invalid ★ answer slot ${ansSlot}`,
      );
      slotCounts[ansSlot]++;
      orderTotal++;
    }
    for (const q of u.summaryQuiz?.listen || []) {
      checkWhyLen(`${level} ${u.code}.${q.id}`, q.why);
    }
    for (const q of u.summaryQuiz?.speak || []) {
      checkWhyLen(`${level} ${u.code}.${q.id}`, q.why);
    }
  }
  for (const [ri, rv] of (pack?.reviews || []).entries()) {
    for (const [qi, q] of (rv.questions || []).entries()) {
      checkWhyLen(`${level} review[${ri}].Q${qi + 1}`, q.why);
    }
  }

  assert.equal(
    shortWhy.length,
    0,
    `${level} shortWhy(<${minWhyLen}) gate failed (${shortWhy.length}):\n${shortWhy.slice(0, 20).join("\n")}`,
  );
  assert.equal(
    orderTotal,
    expectedOrderCount,
    `${level} expected ${expectedOrderCount} ★ ordering questions, got ${orderTotal}`,
  );
  for (let slot = 0; slot < 4; slot++) {
    assert.ok(
      slotCounts[slot] >= minSlot && slotCounts[slot] <= maxSlot,
      `${level} ★ ordering slot ${slot} count=${slotCounts[slot]} outside [${minSlot}, ${maxSlot}] (dist=${JSON.stringify(slotCounts)})`,
    );
  }

  return { shortWhyCount: 0, orderTotal, slotCounts };
}

module.exports = {
  BANNED_USER_TEXT,
  VALID_CHUNK_ROLES,
  VALID_VOICES,
  stripRuby,
  validateTryPack,
  assertOptionLengthBalance,
  assertWhyDepthAndOrderBalance,
};
