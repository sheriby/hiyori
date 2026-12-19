// Validate manually authored sentence breakdowns against compiled lesson manuscripts.
// Usage: node scripts/validate-breakdowns.cjs --dir docs/n5/v4 [--lessons 1,2,3] [--strict-coarse]
const fs = require("node:fs");
const path = require("node:path");
const { compileLevel, loadManifest } = require("./course-compiler.cjs");

const VALID_ROLES = new Set(["topic", "obj", "mod", "pred", "interj"]);
const BAD_LABEL_RE =
  /undefined|\/|连接修饰语|^名词$|^动词$|^形容$|^副词$|^助词$|^助动$|^表达$|^感叹$|^语气$/;
const BAD_NOTE_RE =
  /undefined|^(?:名词|动词|形容|副词|助词|助动|表达|感叹|语气|标点)$/;
const IDIOM_WHITELIST =
  /気をつけ|間に合|仕方が|しようが|ありがと|お待たせ|すみません|ごめんなさい|よろしく|どういたしまして|はじめまして|おはよう|こんにちは|こんばんは|いただきます|ごちそうさま|お邪魔|おかげ|気がす|気にし|気にな|気に入|お世話|お久しぶり|お元気|お大事|お疲れ|お先|おやすみ|ただいま|おかえり|いってき|いってら|おねがい|お願い|大丈夫|一生懸命|一所懸命|ごらんにな|ご覧にな|おっしゃ|いらっしゃ|召し上が|いただ/;
const COARSE_PARTICLE_RE =
  /[一-龯ぁ-んァ-ヶ](?:の|に|を|で|が|は|へ|から|まで)[一-龯ァ-ヶ]{1,}/;
const COARSE_VERB_NOUN_RE = /[一-龯]{2,}(?:する|した)[一-龯ァ-ヶ]{2,}/;
const COARSE_ADV_RE = /^(?:どうぞ|もう|まだ|今|すぐ|よく|とても|すごく|ちょっと|たぶん|きっと|ぜひ|まず|また|さらに|やはり|やっと|とうとう)[一-龯ぁ-んァ-ヶ]{2,}/;

function plain(jp) {
  return String(jp || "")
    .replace(/\{([^|{}]+)\|[^{}]+\}/g, "$1")
    .replaceAll(" ", "");
}

function isCoarseChunk(text) {
  const s = String(text || "").replace(/[「」『』（）()、。！？!?…・]/g, "");
  if (IDIOM_WHITELIST.test(s)) return false;
  if (s.length >= 6 && COARSE_PARTICLE_RE.test(s)) return true;
  if (s.length >= 7 && COARSE_VERB_NOUN_RE.test(s)) return true;
  if (s.length >= 5 && COARSE_ADV_RE.test(s)) return true;
  if (s.length >= 12) return true;
  return false;
}

function validateDir(dir, onlyLessons = null, strictCoarse = false) {
  const absDir = path.resolve(dir);
  const manifest = loadManifest(absDir);
  if (!manifest) throw new Error(`Missing manifest.json in ${absDir}`);
  const pkg = compileLevel({ dir: absDir, manifest });
  const bdDir = path.join(absDir, "breakdowns");
  const errors = [];
  let checkedLessons = 0;
  let checkedLines = 0;
  let checkedChunks = 0;

  for (let i = 0; i < pkg.lessons.length; i++) {
    const num = i + 1;
    if (onlyLessons && !onlyLessons.has(num)) continue;
    const pad = String(num).padStart(2, "0");
    const file = path.join(bdDir, `${pad}.json`);
    if (!fs.existsSync(file)) {
      errors.push(`${pad}.json: 文件缺失`);
      continue;
    }
    let data;
    try {
      data = JSON.parse(fs.readFileSync(file, "utf8"));
    } catch (e) {
      errors.push(`${pad}.json: JSON 解析失败: ${e.message}`);
      continue;
    }
    checkedLessons++;
    const lesson = pkg.lessons[i];
    for (let sIdx = 0; sIdx < lesson.dialogues.length; sIdx++) {
      const key = `${pad}.${sIdx + 1}`;
      const expectedLines = lesson.dialogues[sIdx].lines;
      const gotLines = data[key];
      if (!Array.isArray(gotLines)) {
        errors.push(`${pad}.json [${key}]: 缺少该节数组`);
        continue;
      }
      if (gotLines.length !== expectedLines.length) {
        errors.push(
          `${pad}.json [${key}]: 句数不符 (期望 ${expectedLines.length}, 实际 ${gotLines.length})`,
        );
        continue;
      }
      for (let j = 0; j < expectedLines.length; j++) {
        checkedLines++;
        const expectedText = plain(expectedLines[j][1]);
        const chunks = gotLines[j];
        if (!Array.isArray(chunks) || chunks.length === 0) {
          errors.push(`${pad}.json [${key}#${j + 1}]: 分段不能为空`);
          continue;
        }
        let joined = "";
        for (let ci = 0; ci < chunks.length; ci++) {
          checkedChunks++;
          const c = chunks[ci];
          if (!Array.isArray(c) || c.length !== 4) {
            errors.push(
              `${pad}.json [${key}#${j + 1} c${ci}]: 必须为 4 元组 [text, role, label, note]`,
            );
            continue;
          }
          const [text, role, label, note] = c;
          if (typeof text !== "string" || !text.length) {
            errors.push(`${pad}.json [${key}#${j + 1} c${ci}]: text 不能为空`);
          } else {
            joined += text;
          }
          if (!VALID_ROLES.has(role)) {
            errors.push(
              `${pad}.json [${key}#${j + 1} c${ci}]: 非法 role "${role}"`,
            );
          }
          if (
            typeof label !== "string" ||
            !label.trim() ||
            label.trim().length > 12 ||
            BAD_LABEL_RE.test(label.trim())
          ) {
            errors.push(
              `${pad}.json [${key}#${j + 1} c${ci}]: 不合格 label "${label}"`,
            );
          }
          const parts = String(label || "").split("·");
          if (parts.length !== new Set(parts).size) {
            errors.push(
              `${pad}.json [${key}#${j + 1} c${ci}]: label 存在重复项 "${label}"`,
            );
          }
          if (
            typeof note !== "string" ||
            note.trim().length < 4 ||
            note.trim().length > 120 ||
            BAD_NOTE_RE.test(note.trim())
          ) {
            errors.push(
              `${pad}.json [${key}#${j + 1} c${ci}]: 不合格 note "${note}"`,
            );
          }
          if (strictCoarse && isCoarseChunk(text)) {
            errors.push(
              `${pad}.json [${key}#${j + 1} c${ci}]: 分段过粗，请按单文节拆分 "${text}"`,
            );
          }
        }
        if (joined !== expectedText) {
          errors.push(
            `${pad}.json [${key}#${j + 1}]: 拼接原文不匹配\n  期望: ${expectedText}\n  实际: ${joined}`,
          );
        }
      }
    }
  }
  return { checkedLessons, checkedLines, checkedChunks, errors };
}

if (require.main === module) {
  let dir = "docs/n5/v4";
  let only = null;
  let strictCoarse = false;
  for (let i = 2; i < process.argv.length; i++) {
    if (process.argv[i] === "--dir") dir = process.argv[++i];
    else if (process.argv[i] === "--lessons") {
      only = new Set(process.argv[++i].split(",").map(Number).filter(Boolean));
    } else if (process.argv[i] === "--strict-coarse") {
      strictCoarse = true;
    }
  }
  const res = validateDir(dir, only, strictCoarse);
  console.log(
    `Validated ${dir}: ${res.checkedLessons} lessons, ${res.checkedLines} lines, ${res.checkedChunks} chunks, ${res.errors.length} errors`,
  );
  if (res.errors.length) {
    for (const err of res.errors.slice(0, 40)) console.error("  ✗ " + err);
    if (res.errors.length > 40)
      console.error(`  ... and ${res.errors.length - 40} more`);
    process.exit(1);
  }
}

module.exports = { validateDir, isCoarseChunk };
