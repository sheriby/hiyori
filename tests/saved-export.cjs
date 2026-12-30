// Pure unit & security gate for Wave 11 Saved Corpus Export (src/utils/savedExport.ts).
// Covers spreadsheet formula injection neutralization, Markdown 5-col table escaping,
// TSV 6-col sanitization + formula neutralization, and safe filename generation.
const assert = require("node:assert/strict");
const {
  neutralizeSpreadsheetFormula,
  formatSavedMarkdown,
  formatSavedTsv,
  savedExportFilename,
} = require("../src/utils/savedExport.ts");

// 1. neutralizeSpreadsheetFormula: dangerous leads (=, +, -, @, \t, \r, leading spaces + formula) vs normal text
for (const [input, expected] of [
  ["=CMD|' /C calc'!A0", "'=CMD|' /C calc'!A0"],
  ["+1+1", "'+1+1"],
  ["-2+3", "'-2+3"],
  ["@SUM(A1:A2)", "'@SUM(A1:A2)"],
  ["\t=1", "'\t=1"],
  ["\r=1", "'\r=1"],
  ["   =HYPERLINK(\"http://evil\")", "'   =HYPERLINK(\"http://evil\")"],
  ["\u3000+SUM(A1)", "'\u3000+SUM(A1)"],
  ["\u00A0@CMD", "'\u00A0@CMD"],
  [" \u3000 -2*3", "' \u3000 -2*3"],
  ["\uFEFF=CMD()", "'=CMD()"],
  ["\u0000=1+1", "'\u0000=1+1"],
  ["\u0001\u0007+2", "'\u0001\u0007+2"],
  ["\u007f@SUM(A1)", "'\u007f@SUM(A1)"],
  ["  \uFEFF-2+3", "'  -2+3"],
  ["食べる", "食べる"],
  ["天气；晴天", "天气；晴天"],
  ["100%", "100%"],
  ["N5 - 第 1 课", "N5 - 第 1 课"],
  ["foo@bar", "foo@bar"],
  ["", ""],
]) {
  assert.equal(
    neutralizeSpreadsheetFormula(input),
    expected,
    `neutralizeSpreadsheetFormula(${JSON.stringify(input)}) mismatch`,
  );
}

// 2. formatSavedMarkdown: 5-column table, pipe & newline escaping, title/date formatting
const sampleItems = [
  {
    word: "図書館",
    reading: "としょかん",
    meaning: "图书馆 | 藏书室\n常去学习",
    level: "N5",
    quote: "毎日、図書館で\r\n勉強します。",
    quoteZh: "每天在图书馆\t学习。",
  },
  {
    word: "=EVIL(1)",
    reading: "+read",
    meaning: "-neg",
    level: "@N4",
    quote: "  =SUM(A1)",
    quoteZh: "\u3000-cmd",
  },
];

const md = formatSavedMarkdown(sampleItems, {
  title: "星川语料表",
  date: new Date(2026, 11, 30),
});
const mdLines = md.split("\n");
assert.equal(mdLines[0], "# 星川语料表（共 2 条 · 2026-12-30）");
assert.equal(mdLines[2], "| 词形 | 读音 | 释义 | 等级 | 语境原句 |");
assert.equal(mdLines[3], "| --- | --- | --- | --- | --- |");
assert.equal(mdLines.length, 6, "Expected 4 header lines + 2 item rows");
assert.ok(mdLines[4].includes("图书馆 \\| 藏书室 常去学习"), `Pipe/newline escaping failed: ${mdLines[4]}`);
assert.ok(mdLines[4].includes("毎日、図書館で 勉強します。"), `CRLF collapsing failed: ${mdLines[4]}`);
assert.ok(!mdLines[4].includes("\r"), "Markdown row must not contain CR");

const emptyMd = formatSavedMarkdown([]);
assert.equal(emptyMd.split("\n").length, 4, "Empty Markdown export must still render valid 5-col header");

// 3. formatSavedTsv: exact 6 columns, tab/newline cleanup + spreadsheet formula neutralization
const tsv = formatSavedTsv(sampleItems);
const tsvLines = tsv.split("\n");
assert.equal(tsvLines.length, 3, "Expected header + 2 TSV data rows");
assert.equal(tsvLines[0], "词形\t读音\t释义\t等级\t语境原句\t原句译文");
assert.equal(tsvLines[0].split("\t").length, 6);

const row1 = tsvLines[1].split("\t");
assert.equal(row1.length, 6, "Row 1 must have exact 6 TSV columns");
assert.deepEqual(row1, [
  "図書館",
  "としょかん",
  "图书馆 | 藏书室 常去学习",
  "N5",
  "毎日、図書館で 勉強します。",
  "每天在图书馆 学习。",
]);

const row2 = tsvLines[2].split("\t");
assert.equal(row2.length, 6, "Row 2 must have exact 6 TSV columns");
assert.deepEqual(row2, [
  "'=EVIL(1)",
  "'+read",
  "'-neg",
  "'@N4",
  "'=SUM(A1)",
  "'-cmd",
]);

for (const bypassPayload of [
  "\uFEFF=CMD()",
  "\u0000=1+1",
  "\u0001\u0007+2",
  "\u007f@SUM(A1)",
  "  \uFEFF-2+3",
]) {
  const out = neutralizeSpreadsheetFormula(bypassPayload);
  assert.ok(out.startsWith("'"), `Bypass payload ${JSON.stringify(bypassPayload)} must be prefixed with '`);
  assert.ok(!out.includes("\uFEFF"), `Bypass payload ${JSON.stringify(bypassPayload)} must strip BOM (\\uFEFF)`);
}

// End-to-end TSV export must also neutralize BOM/NUL/control-char bypass payloads cleanly
{
  const evilTsv = formatSavedTsv([
    {
      word: "\uFEFF=CMD()",
      reading: "\u0000=1+1",
      meaning: "\u0001\u0007+2",
      level: "\u007f@SUM(A1)",
      quote: "  \uFEFF-2+3",
      quoteZh: "\uFEFF正常译文",
    },
  ]);
  assert.ok(!evilTsv.includes("\uFEFF"), "formatSavedTsv output must never contain BOM (\\uFEFF)");
  const cols = evilTsv.split("\n")[1].split("\t");
  assert.deepEqual(cols, [
    "'=CMD()",
    "'\u0000=1+1",
    "'\u0001\u0007+2",
    "'\u007f@SUM(A1)",
    "'-2+3",
    "正常译文",
  ]);
}

// 4. savedExportFilename: deterministic date formatting & safe extension fallback
assert.equal(savedExportFilename("md", new Date(2026, 0, 5)), "hiyori-saved-2026-01-05.md");
assert.equal(savedExportFilename("tsv", new Date(2026, 11, 30)), "hiyori-saved-2026-12-30.tsv");
assert.match(savedExportFilename("tsv", new Date("invalid")), /^hiyori-saved-\d{4}-\d{2}-\d{2}\.tsv$/);
assert.match(savedExportFilename("sh", new Date(2026, 5, 1)), /^hiyori-saved-2026-06-01\.tsv$/);

console.log("Saved Export OK: formula neutralization, 5-col Markdown, 6-col TSV & safe filenames verified");
