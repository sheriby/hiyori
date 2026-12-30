export interface SavedExportItem {
  word: string;
  reading?: string;
  meaning?: string;
  level?: string;
  quote?: string;
  quoteZh?: string;
}

export interface SavedMarkdownOptions {
  title?: string;
  date?: Date;
}

const FORMULA_LEAD_RE = /^[=+\-@\t\r]/;
const LEADING_IGNORED_RE = /^[\s\u0000-\u001f\u007f\uFEFF]+/;

/**
 * Neutralize spreadsheet formula injection (CSV/TSV/Excel/Google Sheets).
 * Strips BOM (\uFEFF) and checks both raw start and text after stripping
 * leading whitespace/control characters ([\s\u0000-\u001f\u007f\uFEFF]+).
 * If either starts with '=', '+', '-', '@', '\t', or '\r', prefixes "'".
 */
export function neutralizeSpreadsheetFormula(cell: string): string {
  const raw = String(cell ?? "");
  if (!raw) return "";
  const text = raw.replace(/\uFEFF/g, "");
  if (!text) return "";
  const stripped = text.replace(LEADING_IGNORED_RE, "");
  if (FORMULA_LEAD_RE.test(text) || FORMULA_LEAD_RE.test(stripped)) {
    return "'" + text;
  }
  return text;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatDateTag(date: Date = new Date()): string {
  const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function savedExportFilename(
  ext: "tsv" | "md",
  date: Date = new Date(),
): string {
  const safeExt = ext === "md" ? "md" : "tsv";
  return `hiyori-saved-${formatDateTag(date)}.${safeExt}`;
}

function escapeMarkdownCell(value?: string): string {
  return String(value ?? "")
    .replace(/\uFEFF/g, "")
    .replace(/\r\n|\r|\n/g, " ")
    .replace(/\|/g, "\\|")
    .trim();
}

export function formatSavedMarkdown(
  items: readonly SavedExportItem[],
  options: SavedMarkdownOptions = {},
): string {
  const list = Array.isArray(items) ? items : [];
  const title = (options.title || "日和收藏复习表").trim();
  const datePart = options.date ? ` · ${formatDateTag(options.date)}` : "";
  const lines: string[] = [
    `# ${title}（共 ${list.length} 条${datePart}）`,
    "",
    "| 词形 | 读音 | 释义 | 等级 | 语境原句 |",
    "| --- | --- | --- | --- | --- |",
  ];
  for (const item of list) {
    const cols = [
      escapeMarkdownCell(item?.word),
      escapeMarkdownCell(item?.reading),
      escapeMarkdownCell(item?.meaning),
      escapeMarkdownCell(item?.level),
      escapeMarkdownCell(item?.quote),
    ];
    lines.push(`| ${cols.join(" | ")} |`);
  }
  return lines.join("\n");
}

function sanitizeTsvCell(value?: string): string {
  const cleaned = String(value ?? "")
    .replace(/\uFEFF/g, "")
    .replace(/[\t\r\n]+/g, " ")
    .trim();
  return neutralizeSpreadsheetFormula(cleaned);
}

export function formatSavedTsv(items: readonly SavedExportItem[]): string {
  const list = Array.isArray(items) ? items : [];
  const header = "词形\t读音\t释义\t等级\t语境原句\t原句译文";
  const rows: string[] = [header];
  for (const item of list) {
    rows.push(
      [
        sanitizeTsvCell(item?.word),
        sanitizeTsvCell(item?.reading),
        sanitizeTsvCell(item?.meaning),
        sanitizeTsvCell(item?.level),
        sanitizeTsvCell(item?.quote),
        sanitizeTsvCell(item?.quoteZh),
      ].join("\t"),
    );
  }
  return rows.join("\n");
}
