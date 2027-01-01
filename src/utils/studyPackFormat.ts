// Pure study-pack view-model & formatting helpers extracted from legacy data/n5-study.js.
// Erasable TypeScript syntax only (directly importable by Node 25 ESM tests).
// Must NOT depend on studyFlow.js or access window at top level.
import { aud, esc, mixedText, pad, passageText, ruby } from "./text.ts";
import { icon } from "./icons.ts";
import { LESSONS, offsets, packForStage } from "../stores/courseStore.ts";

export interface TopicFormatters {
  esc: (v: unknown) => string;
  mixedText: (text: unknown) => string;
  passageText: (jp: string, terms?: string[], withRuby?: boolean) => string;
  ruby: (s: string) => string;
  aud: (id: string, label?: string) => string;
  icon: (k: string) => string;
}

export interface ResolvedPackTheme {
  idx: number;
  theme: any;
  href: string;
  label: string;
}

export interface CoverStyleArg {
  id: number;
  covers: any;
}

export interface TopicListItem {
  idx: number;
  num: string;
  id: string;
  storageId: string;
  title: string;
  unit: number;
  unitLabel: string;
  href: string;
  done: boolean;
  coverStyleArg: CoverStyleArg | null;
  pageCount: number;
  quizCount: number;
  summary: string;
}

export interface TopicsListModel {
  level: string;
  stage: number;
  lessonOffset: number;
  title: string;
  description: string;
  doneCount: number;
  totalCount: number;
  coverStyleArg: CoverStyleArg | null;
  items: TopicListItem[];
}

const DEFAULT_FORMATTERS: TopicFormatters = {
  esc,
  mixedText,
  passageText,
  ruby,
  aud,
  icon,
};

function resolveFormatters(fmt?: Partial<TopicFormatters>): TopicFormatters {
  return fmt ? { ...DEFAULT_FORMATTERS, ...fmt } : DEFAULT_FORMATTERS;
}

export function pointUrl(i: number, n: number, lessons: any[] = LESSONS): string {
  return "point/" + lessons[i][2] + "/" + i + "/" + n;
}

function stripBackticks(raw: unknown): string {
  return String(raw || "").replace(/`([^`]+)`/g, "$1");
}

export function cleanRuleHeading(raw: string): string {
  return stripBackticks(raw)
    .replace(/[（(][^）)]*[，,、]\s*[GA]\d+(?:\s*[、，,]\s*[GA]\d+)*\s*[）)]/g, (m) =>
      m.replace(/[，,、]\s*[GA]\d+(?:\s*[、，,]\s*[GA]\d+)*/g, ""),
    )
    .replace(/\s*[（(]\s*[GA]\d+(?:\s*[、，,]\s*[GA]\d+)*\s*[）)]/g, "")
    .trim();
}

export function cleanRuleTab(raw: string): string {
  const clean = cleanRuleHeading(raw);
  const noParen = clean
    .replace(/[（(](?![ぁ-んァ-ヶ]{1,2}[）)])[^）)]*[）)]/g, "")
    .trim();
  return noParen.length >= 2 && noParen.length <= 16 ? noParen : clean;
}

export function cleanPageTitle(raw: string): string {
  return String(raw || "")
    .replace(/^页\s*\d+[：:]\s*/, "")
    .replace(/^\d+\.\s*/, "")
    .trim();
}

const SHORT_TOPIC_TAB_RULES: ReadonlyArray<readonly [RegExp, string]> = [
  [/音拍/, "音拍"],
  [/寒暄/, "寒暄"],
  [/数字\s*0.*班级/, "数字"],
  [/整点.*半点/, "时刻"],
  [/数字\s*11.*分钟/, "数字分钟"],
  [/星期.*日期/, "星期日期"],
  [/相对时间轴/, "时间轴"],
  [/称谓.*年龄/, "称谓年龄"],
  [/方位/, "方位存在"],
  [/形容词/, "形容词"],
  [/百.*金额/, "百千万"],
  [/量词/, "常用量词"],
  [/授受/, "授受视角"],
  [/三分类/, "三分类"],
  [/て形.*た形/, "て・た形"],
  [/自动词/, "自他动词"],
  [/ない形/, "ない形"],
  [/劝止.*义务/, "劝止义务"],
  [/出行.*助词/, "出行助词"],
  [/敬体.*普通形/, "敬体简体"],
  [/句中接续/, "简体接续"],
  [/比较句/, "比较句"],
  [/意向形/, "意向形"],
  [/补助动词/, "て补助动词"],
  [/可能形/, "可能形"],
  [/条件四兄弟/, "条件四兄弟"],
  [/时间边界/, "时间边界"],
  [/恩惠流向/, "授受流向"],
  [/ていく.*てくる/, "ていく・くる"],
  [/そうだ/, "そうだ"],
  [/ようだ.*らしい/, "推测阶梯"],
  [/被动.*使役/, "被动使役"],
  [/命令形/, "命令禁止"],
  [/尊敬语.*自谦语/, "尊谦对照"],
  [/内外关系/, "内外敬语"],
];

export function shortTopicTab(raw: string, i: number): string {
  const clean = cleanPageTitle(raw)
    .replace(/（[^）]*）/g, "")
    .replace(/\([^)]*\)/g, "")
    .trim();
  for (const [re, label] of SHORT_TOPIC_TAB_RULES) {
    if (re.test(clean)) return label;
  }
  return clean.length <= 4 ? clean : "第" + (i + 1) + "节";
}

export function audioKey(raw: string): string {
  return String(raw || "")
    .replace(/<br>/g, " ")
    .replace(/\*+/g, "")
    .replace(/`([^`]+)`/g, "$1")
    .trim();
}

export function resolvePackTheme(
  pack: any,
  localLesson: number,
): ResolvedPackTheme | null {
  if (!pack?.themes) return null;
  const unit = Math.floor(localLesson / 3);
  const idx = pack.themes.findIndex((t: any) => t.unit === unit);
  if (idx < 0) return null;
  const theme = pack.themes[idx];
  const stage = pack.stage ?? 0;
  const href = stage > 0 ? `#topic/${pack.level}/${idx}` : `#topic/${idx}`;
  return {
    idx,
    theme,
    href,
    label: "回看专题 " + pad(idx + 1) + " · " + theme.title,
  };
}

export function buildTopicsListModel(
  pack: any,
  doneTopics: string[] = [],
  stageFallback = 0,
): TopicsListModel {
  const resolvedPack = pack || packForStage(stageFallback) || packForStage(0) || null;
  const list: any[] = resolvedPack?.themes || [];
  const doneSet = new Set(doneTopics || []);
  const level = resolvedPack?.level || "N5";
  const stage = resolvedPack?.stage ?? stageFallback;
  const lessonOffset = offsets[stage]?.l || 0;
  const heroCover: CoverStyleArg | null = resolvedPack?.covers
    ? { id: resolvedPack.covers.topic, covers: resolvedPack.covers }
    : null;

  const items: TopicListItem[] = list.map((t: any, idx: number) => {
    const id = t.id || "";
    const storageId = t.storageId || id;
    const done = doneSet.has(storageId);
    const href = stage > 0 ? `#topic/${level}/${idx}` : `#topic/${idx}`;
    const unit = Number(t.unit) || 0;
    const unitName = resolvedPack?.units?.[unit] || "";
    const unitLabel = `第 ${pad(unit + 1)} 单元前${unitName ? " · " + unitName : ""}`;
    const pageCount = Array.isArray(t.pages) ? t.pages.length : 0;
    const quizCount = Array.isArray(t.quiz) ? t.quiz.length : 0;
    const summary = `${pageCount} 个短页 · ${quizCount} 题即时速练${done ? " · 已完成" : ""}`;
    return {
      idx,
      num: pad(idx + 1),
      id,
      storageId,
      title: t.title || "",
      unit,
      unitLabel,
      href,
      done,
      coverStyleArg: heroCover,
      pageCount,
      quizCount,
      summary,
    };
  });

  const doneCount = items.reduce((acc, item) => acc + (item.done ? 1 : 0), 0);

  return {
    level,
    stage,
    lessonOffset,
    title: `${level} 单元前置专题`,
    description: "每单元前先学基础规则与速练",
    doneCount,
    totalCount: items.length,
    coverStyleArg: heroCover,
    items,
  };
}

function renderSimpleTable(rows: any[][], f: TopicFormatters): string {
  return rows.length
    ? "<table>" +
        rows
          .map(
            (row, r) =>
              "<tr>" +
              row
                .map(
                  (cell) =>
                    (r === 0 ? "<th>" : "<td>") +
                    f.mixedText(stripBackticks(cell).replace(/<br>/g, " ")) +
                    (r === 0 ? "</th>" : "</td>"),
                )
                .join("") +
              "</tr>",
          )
          .join("") +
        "</table>"
    : "";
}

function tapBox(
  cls: string,
  key: string,
  innerHtml: string,
  audioMap: Record<string, string>,
  f: TopicFormatters,
): string {
  const id = audioMap && audioMap[audioKey(key)];
  if (!id) return `<div class="${cls}">${innerHtml}</div>`;
  return `<button type="button" class="${cls} tap-audio" data-do="audio:${id}" data-no-lookup aria-label="听读 ${f.esc(audioKey(key))}">${innerHtml}<span class="tap-spk" aria-hidden="true">${f.icon("speaker")}</span></button>`;
}

function splitTermKana(raw: string): { main: string; kana: string; tail: string } {
  const s = String(raw || "")
    .replace(/<br>/g, " ")
    .replace(/\*+/g, "")
    .replace(/`([^`]+)`/g, "$1")
    .trim();
  const m = s.match(/^([^（(]+?)[（(]([ぁ-んァ-ヶー・]+)[）)](.*)$/);
  if (m) {
    return {
      main: m[1].trim(),
      kana: m[2].trim(),
      tail: m[3].replace(/^\*$/, "").trim(),
    };
  }
  return { main: s, kana: "", tail: "" };
}

function inlineAudioText(
  raw: string,
  audioMap: Record<string, string>,
  f: TopicFormatters,
): { html: string; count: number } {
  const s = stripBackticks(raw);
  if (!audioMap) return { html: f.mixedText(s), count: 0 };
  const re = /([０-９0-9一-龯ぁ-んァ-ヶー]+)[（(]([ぁ-んァ-ヶー]+)[）)](\*?)/g;
  let out = "";
  let last = 0;
  let count = 0;
  for (const m of s.matchAll(re)) {
    const term = m[1];
    const kana = m[2];
    const star = m[3] || "";
    const id = audioMap[audioKey(term)];
    if (!id) continue;
    const idx = m.index ?? 0;
    if (idx > last) out += f.mixedText(s.slice(last, idx));
    out += `<button type="button" class="inline-spk" data-do="audio:${id}" data-no-lookup aria-label="听读 ${f.esc(term)}"><span class="isk-term">${f.mixedText(term)}${star ? '<sup class="isk-star">*</sup>' : ""}</span><span class="isk-kana">${f.esc(kana)}</span><span class="isk-ico" aria-hidden="true">${f.icon("speaker")}</span></button>`;
    last = idx + m[0].length;
    count++;
  }
  if (!count) return { html: f.mixedText(s), count: 0 };
  if (last < s.length) out += f.mixedText(s.slice(last));
  return { html: out, count };
}

function topicNoteBlock(
  text: string,
  audioMap: Record<string, string>,
  f: TopicFormatters,
): string {
  const raw = String(text || "").trim();
  if (raw.includes("·")) {
    const parts = raw
      .split(/\s*·\s*/)
      .map((p) => p.replace(/^`|`$/g, "").trim())
      .filter(Boolean);
    if (parts.length >= 4 && parts.every((p) => /^\d+\s+/.test(p))) {
      return (
        '<div class="topic-chip-grid topic-num-grid">' +
        parts
          .map((p) => {
            const [, num = "", kana = ""] = p.match(/^(\d+)\s+(.+)$/) || [];
            return tapBox(
              "topic-chip-tile",
              num,
              `<div class="chip-top">${f.esc(num)}</div><div class="chip-sub">${f.mixedText(kana)}</div>`,
              audioMap,
              f,
            );
          })
          .join("") +
        "</div>"
      );
    }
  }
  return '<p class="topic-lead">' + f.mixedText(stripBackticks(raw)) + "</p>";
}

interface CompactFormulaCard {
  kind: "compact-formula" | "html";
  count: number;
  head: string;
  tilesHtml: string;
  html: string;
}

function topicListBlock(
  items: string[],
  audioMap: Record<string, string>,
  f: TopicFormatters,
): string {
  const out: Array<string | CompactFormulaCard> = [];
  for (const rawItem of items || []) {
    const cleanItem = String(rawItem || "").replace(/\*+/g, "").trim();
    const plain = cleanItem.replace(/`([^`]+)`/g, "$1");

    // Pattern A: Formula + number-kana enumeration
    const formulaMatch = plain.match(/^([^：:（()）]{1,18})[：:]\s*(.+)$/);
    if (formulaMatch) {
      const [, head, body] = formulaMatch;
      const numPairs = [...body.matchAll(/(?:^|[、，\s])(\d+)\s+([ぁ-んァ-ヶー]+)/g)];
      if (numPairs.length >= 2) {
        out.push(
          `<div class="topic-formula-card"><div class="formula-head">${f.mixedText(head)}</div><div class="topic-chip-grid topic-num-grid">${numPairs
            .map(([, num, kana]) =>
              tapBox(
                "topic-chip-tile",
                num,
                `<div class="chip-top">${f.esc(num)}</div><div class="chip-sub">${f.esc(kana)}</div>`,
                audioMap,
                f,
              ),
            )
            .join("")}</div></div>`,
        );
        continue;
      }
      // Pattern B: "组合起来：１年２組 ＝ いちねんにくみ（先说年级，再说班级）。"
      const eqMatch = body.match(/^([０-９0-9一-龯ぁ-んァ-ヶー]+)\s*[＝=]\s*([ぁ-んァ-ヶー]+)(.*)$/);
      if (eqMatch) {
        const [, term, kana, note] = eqMatch;
        const cleanNote = note
          .replace(/^[（(]|[）)。]+$/g, "")
          .replace(/[。]$/, "")
          .trim();
        out.push(
          `<div class="topic-formula-card"><div class="formula-head">${f.mixedText(head)}</div>${tapBox(
            "topic-pair-tile wide",
            term,
            `<div class="pair-main">${f.mixedText(term)}</div><div class="pair-sub">${f.esc(kana)}${cleanNote ? " · " + f.esc(cleanNote) : ""}</div>`,
            audioMap,
            f,
          )}</div>`,
        );
        continue;
      }
      // Pattern C: Slash/comma-separated sample tiles
      const entries = body
        .replace(/[。]$/, "")
        .split(/\s*[／/、]\s*/)
        .map((e) => e.trim())
        .filter(Boolean);
      const parsed = entries
        .map((e) => e.match(/^([０-９0-9一-龯ぁ-んァ-ヶー]+)[（(]([ぁ-んァ-ヶー]+)[）)](.*)$/))
        .filter(
          (m): m is RegExpMatchArray =>
            Boolean(m) &&
            m![3].replace(/（[^）]*）$/g, "").trim().length <= 14 &&
            !/[，；。]/.test(m![3].replace(/（[^）]*）$/g, "")),
        );
      if (parsed.length >= 1 && parsed.length === entries.length) {
        const trailingNote = parsed[parsed.length - 1][3].match(/（([^）]+)）$/);
        const tilesHtml = parsed
          .map(([, term, kana, tail]) => {
            const zh = tail.replace(/（[^）]*）$/g, "").trim();
            return tapBox(
              "topic-chip-tile",
              term,
              `<div class="chip-top">${f.mixedText(term)}</div><div class="chip-sub">${f.esc(kana)}</div>${zh ? `<div class="chip-sub muted">${f.esc(zh)}</div>` : ""}`,
              audioMap,
              f,
            );
          })
          .join("");
        out.push({
          kind: parsed.length <= 2 && !trailingNote ? "compact-formula" : "html",
          count: parsed.length,
          head,
          tilesHtml,
          html: `<div class="topic-formula-card"><div class="formula-head">${f.mixedText(head)}</div><div class="topic-chip-grid topic-sample-grid" data-count="${parsed.length}">${tilesHtml}</div>${trailingNote ? `<div class="formula-note">${f.mixedText(trailingNote[1])}</div>` : ""}</div>`,
        });
        continue;
      }
      // Pattern D: Clean labeled rule item
      out.push(
        `<div class="topic-point-row"><div class="point-label">${f.mixedText(head)}</div><div class="point-body">${inlineAudioText(body, audioMap, f).html}</div></div>`,
      );
      continue;
    }

    // Pattern E: Slash-separated vocab strip without prefix
    const plainTrim = plain.replace(/[。]$/, "").trim();
    const slashNote = plainTrim.match(/（(注意[：:][^）]+)）$/);
    const slashParts = plainTrim
      .replace(/（注意[：:][^）]+）$/, "")
      .split(/\s*[／/]\s*/)
      .map((e) => e.trim())
      .filter(Boolean);
    const slashParsed = slashParts
      .map((e) => e.match(/^([０-９0-9一-龯ぁ-んァ-ヶー]+)[（(]([ぁ-んァ-ヶー]+)[）)](.*)$/))
      .filter((m): m is RegExpMatchArray => Boolean(m));
    if (slashParsed.length >= 2 && slashParsed.length === slashParts.length) {
      out.push(
        `<div class="topic-chip-grid topic-sample-grid" data-count="${slashParsed.length}">${slashParsed
          .map(([, term, kana, tail]) => {
            const zh = tail.trim();
            return tapBox(
              "topic-chip-tile",
              term,
              `<div class="chip-top">${f.mixedText(term)}</div><div class="chip-sub">${f.esc(kana)}</div>${zh ? `<div class="chip-sub muted">${f.esc(zh)}</div>` : ""}`,
              audioMap,
              f,
            );
          })
          .join("")}</div>${slashNote ? `<p class="formula-note">${f.mixedText(slashNote[1])}</p>` : ""}`,
      );
      continue;
    }

    out.push(
      `<div class="topic-point-row"><div class="point-body">${inlineAudioText(cleanItem, audioMap, f).html}</div></div>`,
    );
  }

  // Group consecutive compact formula cards into one unified strip
  const rendered: string[] = [];
  for (let idx = 0; idx < out.length; idx++) {
    const cur = out[idx];
    if (typeof cur === "object" && cur.kind === "compact-formula") {
      const group: CompactFormulaCard[] = [cur];
      while (idx + 1 < out.length) {
        const next = out[idx + 1];
        if (typeof next === "object" && next.kind === "compact-formula") {
          group.push(next);
          idx++;
        } else {
          break;
        }
      }
      if (group.length >= 2) {
        const total = group.reduce((n, g) => n + g.count, 0);
        const heading = group.map((g) => g.head).join(" · ");
        rendered.push(
          `<div class="topic-formula-card"><div class="formula-head">${f.mixedText(heading)}</div><div class="topic-chip-grid topic-sample-grid" data-count="${total}">${group.map((g) => g.tilesHtml).join("")}</div></div>`,
        );
      } else {
        rendered.push(cur.html);
      }
    } else {
      rendered.push(typeof cur === "string" ? cur : cur.html);
    }
  }
  return `<div class="topic-list-cards">${rendered.join("")}</div>`;
}

function topicTable(
  rows: any[][],
  audioMap: Record<string, string>,
  f: TopicFormatters,
): string {
  if (!rows || !rows.length) return "";
  const hdr = rows[0].map((c) => String(c || "").trim());
  const body = rows.slice(1);
  const cols = hdr.length;

  // 1. Repeated paired columns -> tappable 2/3-col tile grid
  const pairCount = hdr.filter((h) => h === "读音").length;
  if (cols >= 4 && cols % 2 === 0 && pairCount >= 2) {
    const pairs: Array<[string, string]> = [];
    for (let c = 0; c < cols; c += 2) {
      for (const r of body) {
        const main = String(r[c] || "").trim();
        const sub = String(r[c + 1] || "").trim();
        if (main || sub) pairs.push([main, sub]);
      }
    }
    return (
      '<div class="topic-pair-grid">' +
      pairs
        .map(([m, s]) =>
          tapBox(
            "topic-pair-tile",
            m,
            `<div class="pair-main">${f.mixedText(stripBackticks(m).replace(/<br>/g, " "))}</div><div class="pair-sub">${f.mixedText(stripBackticks(s).replace(/<br>/g, " "))}</div>`,
            audioMap,
            f,
          ),
        )
        .join("") +
      "</div>"
    );
  }

  // 2. Compact horizontal vocab matrix where row 0 itself is Japanese data
  const isMetaHeader =
    /^(例子|日语|数字|时刻|分钟|维度|关系|方位组|类别|百位|动词|含义|句型|助词|词类|场景)$/.test(
      hdr[0].replace(/（[^）]*）/g, "").trim(),
    );
  if (!isMetaHeader && cols >= 4 && body.length >= 1 && body.length <= 3) {
    const tiles: Array<[string, string[]]> = [];
    if (body.length === 3) {
      for (const [topRow, subRow] of [
        [hdr, body[0]],
        [body[1], body[2]],
      ]) {
        for (let c = 0; c < cols; c++) {
          const top = String(topRow[c] || "").trim();
          const sub = String(subRow[c] || "").trim();
          if (top || sub) tiles.push([top, sub ? [sub] : []]);
        }
      }
    } else {
      for (let c = 0; c < cols; c++) {
        const top = hdr[c];
        const sub = body.map((r) => String(r[c] || "").trim()).filter(Boolean);
        if (top || sub.length) tiles.push([top, sub]);
      }
    }
    return (
      `<div class="topic-chip-grid" data-count="${tiles.length}">` +
      tiles
        .map(([top, subs]) =>
          tapBox(
            "topic-chip-tile",
            top,
            `<div class="chip-top">${f.mixedText(stripBackticks(top).replace(/<br>/g, " "))}</div>${subs
              .map(
                (s, si) =>
                  `<div class="chip-sub${si > 0 ? " muted" : ""}">${f.mixedText(stripBackticks(s).replace(/<br>/g, " "))}</div>`,
              )
              .join("")}`,
            audioMap,
            f,
          ),
        )
        .join("") +
      "</div>"
    );
  }

  // 3. Dedicated clean tappable card rows for Greeting tables (日语 | 读音 | 意思 | 场合)
  if (cols === 4 && hdr[0] === "日语" && /意思/.test(hdr[2])) {
    return (
      '<div class="topic-greet-list">' +
      body
        .map((row) => {
          const jp = stripBackticks(row[0]).trim();
          const read = stripBackticks(row[1]).trim();
          const zh = stripBackticks(row[2]).trim();
          const use = stripBackticks(row[3]).trim();
          const diffRead = read && read !== jp;
          const id = audioMap && audioMap[audioKey(jp)];
          const inner = `<div class="greet-top">
                <span class="greet-jp">${f.mixedText(jp)}</span>
                ${diffRead ? `<span class="greet-read">读 ${f.mixedText(read)}</span>` : ""}
                <span class="greet-tail">
                  <span class="greet-zh">${f.mixedText(zh)}</span>
                  ${id ? `<span class="greet-spk" aria-hidden="true">${f.icon("speaker")}</span>` : ""}
                </span>
              </div>
              ${use ? `<div class="greet-use">${f.mixedText(use)}</div>` : ""}`;
          return id
            ? `<button type="button" class="topic-greet-row tap-row" data-do="audio:${id}" data-no-lookup aria-label="听读 ${f.esc(jp)}">${inner}</button>`
            : `<div class="topic-greet-row">${inner}</div>`;
        })
        .join("") +
      "</div>"
    );
  }

  // 4. Relative timeline (维度 | 前两格 | 前一格 | 当前 | 后一格 | 后两格)
  if (hdr[0] === "维度" && cols >= 5) {
    const slotNames = hdr.slice(1);
    return (
      '<div class="topic-timeline-list">' +
      body
        .map((row) => {
          const dim = String(row[0] || "").trim();
          const cells = row
            .slice(1)
            .map((cell, ci) => ({
              cell: String(cell || "").trim(),
              slot: slotNames[ci],
              isNow: /当前/.test(slotNames[ci]),
            }))
            .filter((x) => x.cell && x.cell !== "—");
          return `<div class="topic-timeline-card"><div class="tl-dim">${f.esc(dim)}</div><div class="tl-track" style="--tl-cols:${cells.length}">${cells
            .map(({ cell, slot, isNow }) => {
              const { main, kana } = splitTermKana(cell);
              return tapBox(
                "tl-chip" + (isNow ? " is-now" : ""),
                cell,
                `<div class="tl-slot">${f.esc(slot)}</div><div class="tl-main">${f.mixedText(main)}</div>${kana ? `<div class="tl-kana">${f.esc(kana)}</div>` : ""}`,
                audioMap,
                f,
              );
            })
            .join("")}</div></div>`;
        })
        .join("") +
      "</div>"
    );
  }

  // 5. Four-state Polite vs Plain conjugation chart
  if (hdr[0] === "词类" && cols === 5) {
    const stateLabels = hdr.slice(1);
    return (
      '<div class="topic-quad-list">' +
      body
        .map((row) => {
          const title = String(row[0] || "").trim();
          const cells = row.slice(1).map((raw, ci) => {
            const parts = String(raw || "")
              .split(/<br>/i)
              .map((s) => s.trim())
              .filter(Boolean);
            const plainForm = stripBackticks(parts[0] || "");
            const politeForm = stripBackticks(parts.slice(1).join(" "));
            return `<div class="quad-cell"><div class="quad-label">${f.esc(stateLabels[ci])}</div><div class="quad-plain">${f.mixedText(plainForm)}</div>${politeForm ? `<div class="quad-polite">${f.mixedText(politeForm)}</div>` : ""}</div>`;
          });
          return `<div class="topic-quad-card"><div class="quad-head">${f.mixedText(stripBackticks(title))}</div><div class="quad-grid">${cells.join("")}</div></div>`;
        })
        .join("") +
      "</div>"
    );
  }

  // 6. 3-4 column explanatory tables -> unified stacked native learning rows
  if (cols <= 4) {
    const isFamily = hdr[0] === "关系" && cols === 3;
    const legends: string[] = [];
    if (isFamily) {
      legends.push(
        "对外正式介绍自己家人用「对外介绍」；当面叫自己的父母/兄姐/祖父母，或谈别人家人时用「当面 / 他家」（日常聊自己家人也常见）。",
      );
    } else {
      for (const h of hdr) {
        const m = String(h).match(/（([^）]*\*[^）]*)）/);
        if (m) legends.push(m[1].replace(/^\*|\*$/g, "").trim());
      }
    }
    const cleanHdr = isFamily
      ? ["", "对外介绍", "谈他家"]
      : hdr.map((h) =>
          h
            .replace(/（[^）]*）/g, "")
            .replace(/\*[^*]*\*/g, "")
            .replace(/^(含义|意思)$/, "")
            .replace(/^代表示例|示例$/, "例")
            .replace(/^使用对象与场合$/, "")
            .replace(/^易混区分|易错提醒$/, "注意")
            .replace(/^本课接续要点$/, "接续")
            .replace(/^主语与助词骨架$/, "骨架")
            .trim(),
        );
    const legendHtml = legends.length
      ? `<p class="topic-table-legend">${isFamily ? "" : "注："}${legends.map((l) => f.mixedText(stripBackticks(l))).join("；")}</p>`
      : "";
    return (
      `<div class="topic-table-wrap topic-prose-wrap${isFamily ? " is-family" : ""}" data-cols="${cols}">${legendHtml}<table><thead><tr>` +
      hdr.map((h) => "<th>" + f.mixedText(stripBackticks(h).replace(/<br>/g, " ")) + "</th>").join("") +
      "</tr></thead><tbody>" +
      body
        .map((row) => {
          const sameSub = String(row[0] || "").trim() === String(row[1] || "").trim();
          return (
            "<tr>" +
            row
              .map((cell, ci) => {
                const text = String(cell || "").replace(/<br>/g, " / ");
                const hasStar = isFamily && ci === 2 && /\*/.test(text);
                const displayText = isFamily ? text.replace(/\*/g, "") : text;
                const plain = stripBackticks(displayText).trim();
                const inline =
                  ci >= 1
                    ? inlineAudioText(displayText, audioMap, f)
                    : { html: f.mixedText(plain), count: 0 };
                let content = inline.html;
                if (ci >= 1 && inline.count === 0) {
                  const { main } = splitTermKana(displayText);
                  const id = audioMap && audioMap[audioKey(main)];
                  if (id) {
                    content += ` <button type="button" class="mini-spk" data-do="audio:${id}" data-no-lookup aria-label="听读 ${f.esc(main)}">${f.icon("speaker")}</button>`;
                  }
                }
                const classes: string[] = [];
                if (ci === 1 && sameSub) classes.push("dup-sub");
                if (ci === 1 && !sameSub) {
                  const isShortPill =
                    !isFamily &&
                    inline.count === 0 &&
                    plain.length <= 16 &&
                    !/[、。]/.test(plain);
                  classes.push(isShortPill ? "is-pill" : "is-prose");
                }
                const showLabel = (isFamily && ci >= 1) || (cols === 4 && ci >= 2);
                const cellLabel = hasStar ? "当面 / 他家" : cleanHdr[ci];
                return (
                  `<td${showLabel && cellLabel ? ` data-label="${f.esc(cellLabel)}"` : ""}${classes.length ? ` class="${classes.join(" ")}"` : ""}>` +
                  content +
                  "</td>"
                );
              })
              .join("") +
            "</tr>"
          );
        })
        .join("") +
      "</tbody></table></div>"
    );
  }

  // Fallback wide matrix
  return '<div class="topic-table-wrap topic-matrix-wrap">' + renderSimpleTable(rows, f) + "</div>";
}

export function renderTopicBlocks(
  page: any,
  fmt?: Partial<TopicFormatters>,
): string {
  if (!page || !Array.isArray(page.blocks)) return "";
  const f = resolveFormatters(fmt);
  const audioMap: Record<string, string> = page.audioMap || {};

  // Merge consecutive callouts into a single clean tip box
  const mergedBlocks: any[] = [];
  for (const b of page.blocks) {
    if (
      b.type === "callout" &&
      mergedBlocks.length &&
      mergedBlocks[mergedBlocks.length - 1].type === "callout"
    ) {
      mergedBlocks[mergedBlocks.length - 1].lines.push(b.text);
    } else if (b.type === "callout") {
      mergedBlocks.push({ type: "callout", lines: [b.text] });
    } else {
      mergedBlocks.push(b);
    }
  }

  const renderCallout = (lines: string[]): string => {
    const numberedStarts = lines.filter((l) => /^\d+[)）]\s*/.test(l.trim())).length;
    if (numberedStarts >= 2 && lines.length >= 4) {
      const items: Array<{ title: string; body: string[] }> = [];
      for (const l of lines) {
        if (/^\d+[)）]\s*/.test(l.trim())) {
          items.push({ title: l.replace(/[：:]\s*$/, ""), body: [] });
        } else if (items.length) {
          items[items.length - 1].body.push(l);
        } else {
          items.push({ title: l, body: [] });
        }
      }
      return (
        '<div class="topic-guide-stack">' +
        items
          .map(
            (it, idx) =>
              `<details class="topic-guide-item"${idx === 0 ? " open" : ""}><summary><span class="topic-guide-title">${f.mixedText(stripBackticks(it.title))}</span></summary><div class="topic-guide-body">${it.body
                .map((b) => "<p>" + f.mixedText(stripBackticks(b)) + "</p>")
                .join("")}</div></details>`,
          )
          .join("") +
        "</div>"
      );
    }
    const html = lines
      .map((l) => {
        const cleanLine = stripBackticks(l);
        if (cleanLine.length > 100) {
          const splitParen = cleanLine.match(
            /^([^（]{18,80}[。！？」：:])（([\s\S]{35,})）[。.]?$/,
          );
          if (splitParen) {
            return `<p>${f.mixedText(splitParen[1])}</p><details class="topic-more"><summary>展开举例与说明</summary><p>${f.mixedText(splitParen[2])}</p></details>`;
          }
        }
        return "<p>" + f.mixedText(cleanLine) + "</p>";
      })
      .join("");
    return '<div class="rule-note topic-callout">' + html + "</div>";
  };

  return mergedBlocks
    .map((b) => {
      if (b.type === "heading") return "<h3>" + f.mixedText(stripBackticks(b.text)) + "</h3>";
      if (b.type === "callout") return renderCallout(b.lines);
      if (b.type === "list") return topicListBlock(b.items, audioMap, f);
      if (b.type === "table") return topicTable(b.rows, audioMap, f);
      return topicNoteBlock(b.text, audioMap, f);
    })
    .join("");
}

export function renderMaterials(
  blocks: any[],
  showRuby = true,
  gloss: any = [],
  fmt?: Partial<TopicFormatters>,
): string {
  const f = resolveFormatters(fmt);
  const safeBlocks = Array.isArray(blocks) ? blocks : [];
  const safeGloss = Array.isArray(gloss) ? gloss : [];
  return (
    safeBlocks
      .map(
        ({ headings, lines }: { headings?: string[]; lines?: string[] }) =>
          '<section class="source-note" data-reading-source>' +
          (Array.isArray(headings) ? headings : [])
            .map((h) =>
              "<h3>" +
              (/\{[^|{}]+\|[^{}]+\}/.test(String(h || ""))
                ? f.passageText(h, [], showRuby)
                : f.esc(h)) +
              "</h3>",
            )
            .join("") +
          (Array.isArray(lines) ? lines : [])
            .map((jp) => {
              const plain = String(jp || "")
                .replace(/\{([^|]+)\|[^}]+\}/g, "$1")
                .trim();
              const cls = /^※/.test(plain)
                ? ' class="reading-line is-note"'
                : /^[・①②③④⑤⑥\-]/.test(plain) || /^\d+\.\s*/.test(plain)
                  ? ' class="reading-line is-bullet"'
                  : ' class="reading-line"';
              return (
                `<div lang="ja"${cls}>` + f.passageText(jp, [], showRuby) + "</div>"
              );
            })
            .join("") +
          "</section>",
      )
      .join("") +
    (safeGloss.length
      ? '<p class="reading-gloss">' +
        safeGloss.map((g: unknown) => f.mixedText(g)).join(" ") +
        "</p>"
      : "")
  );
}
