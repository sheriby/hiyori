// Lesson Flow, Section Progression, Passage/Application Study, and Section Tests.
import { icon } from "../utils/icons.ts";
import {
  aud,
  btn,
  esc,
  link,
  mixedText,
  pad,
  passageText,
  pickOne,
  plain,
  ruby,
  shuffled,
  wordLabel,
} from "../utils/text.ts";
import {
  dialogueCount,
  episodes,
  GRAMMAR,
  inStage,
  isPreviewStage,
  LESSONS,
  lessonWords,
  owners,
  packForLesson,
  packLocalLesson,
  passageId,
  PLAN,
  sections,
  storyClipId,
  WORDS,
  CLOZE,
} from "../stores/courseStore.ts";
import {
  activity,
  db,
  ensureSectionSession,
  finished,
  getExistingSession,
  groupSession,
  masterWord,
  nextGroup,
  passed,
  platform,
  progressVersion,
  rememberSection,
  rememberSectionFor,
  save,
  schedule,
  scheduleWord,
  selectStage,
  studied,
  toast,
  trackWord,
  uiState,
  type GroupSessionState,
} from "../stores/useAppStore.ts";
import { resetLastSpeak, stopSound } from "../stores/useAudioStore.ts";
import { go, syncViewEffects } from "../router/routeCoordinator.ts";
import { storyExample } from "./storyExamples.ts";

export type SectionStepKey = "words" | "read" | "grammar" | "listen" | "quiz";

export const SECTION_STEPS: ReadonlyArray<{ key: SectionStepKey; label: string; icon: string }> = [
  { key: "words", label: "词卡", icon: "cards" },
  { key: "read", label: "课文", icon: "book" },
  { key: "grammar", label: "文法", icon: "grammar" },
  { key: "listen", label: "盲听", icon: "headphones" },
  { key: "quiz", label: "小测", icon: "test" },
];

export function normalizeSectionStep(raw?: string | null): SectionStepKey | "" {
  if (!raw) return "";
  if (raw === "reading") return "read";
  if (
    raw === "words" ||
    raw === "read" ||
    raw === "grammar" ||
    raw === "listen" ||
    raw === "quiz"
  ) {
    return raw;
  }
  return "";
}

export function resolveResumedStep(
  i: number,
  n: number,
  session?: GroupSessionState | null,
): SectionStepKey {
  const wordsLen = sections[i]?.[n]?.words?.length || 0;
  const explicit = normalizeSectionStep(session?.phase);
  if (explicit) return explicit;
  if (session?.quiz) return "quiz";
  if (session && (session.wordsDone || (wordsLen > 0 && session.pos >= wordsLen))) {
    return "read";
  }
  return "words";
}

export function sectionStepUrl(i: number, n: number, step: SectionStepKey): string {
  return `lesson/${i}/${n}/${step}`;
}

export function sectionStepItems(
  i: number,
  n: number,
  session?: GroupSessionState | null,
): Array<{ key: SectionStepKey; label: string; done: boolean; href: string }> {
  const hasAudio = !isPreviewStage(owners.l[i] ?? 0);
  const wordsLen = sections[i]?.[n]?.words?.length || 0;
  const secPassed = passed(i).includes(n);
  const doneSteps = session?.doneSteps || {};
  const wordsDone =
    secPassed ||
    Boolean(doneSteps.words || session?.wordsDone || (wordsLen > 0 && (session?.pos || 0) >= wordsLen));
  return SECTION_STEPS.filter((s) => hasAudio || s.key !== "listen").map((s) => ({
    key: s.key,
    label: s.label,
    done: s.key === "words" ? wordsDone : secPassed || Boolean(doneSteps[s.key]),
    href: "#" + sectionStepUrl(i, n, s.key),
  }));
}

export function lessonOutlineGroups(
  i: number,
  activeSection: number,
  isExam: boolean,
  onSelectSection: (n: number) => void,
  onSelectExam: () => void,
): Array<[string, Array<[string, () => void, string | null, boolean]>]> {
  const rows = sections[i] || [];
  const dlg = dialogueCount(i);
  const doneList = passed(i);
  const eps = episodes(i);
  const dialogueItems: Array<[string, () => void, string | null, boolean]> = [];
  const appliedItems: Array<[string, () => void, string | null, boolean]> = [];
  rows.forEach((row, j) => {
    const isDone = doneList.includes(j);
    const prefix = isDone ? "✓ " : "";
    const label = `${prefix}${pad(j + 1)} · ${row.label}`;
    const chosen = !isExam && j === activeSection;
    if (j < dlg) {
      dialogueItems.push([label, () => onSelectSection(j), null, chosen]);
    } else {
      const ep = eps[j];
      const isRead = Boolean(ep?.reading);
      const kind = isRead ? "阅读" : "口语";
      appliedItems.push([
        `${prefix}${kind} · ${row.label}`,
        () => onSelectSection(j),
        isRead ? "book" : "speaker",
        chosen,
      ]);
    }
  });
  const examDone = Boolean(db?.done.includes(i));
  const groups: Array<[string, Array<[string, () => void, string | null, boolean]>]> = [
    ["对话小节", dialogueItems],
  ];
  if (appliedItems.length) groups.push(["综合应用", appliedItems]);
  groups.push([
    "课末考核",
    [[`${examDone ? "✓ " : ""}整课测验`, onSelectExam, "test", isExam]],
  ]);
  return groups;
}

export function getSectionCardPos(
  i: number,
  n: number,
  session?: GroupSessionState | null,
): number {
  const len = sections[i]?.[n]?.words?.length || 0;
  if (!len) return 0;
  if (
    Number.isInteger(session?.cardPos) &&
    session!.cardPos! >= 0 &&
    session!.cardPos! < len
  ) {
    return session!.cardPos!;
  }
  return Math.min(Math.max(0, session?.pos || 0), len - 1);
}

export function stepSectionWord(i: number, n: number, delta: number): void {
  const len = sections[i]?.[n]?.words?.length || 0;
  if (!len) return;
  const b = ensureSectionSession(i, n);
  if (!b) return;
  const cur = getSectionCardPos(i, n, b);
  const next = Math.max(0, Math.min(len - 1, cur + delta));
  if (next === cur) return;
  b.cardPos = next;
  b.flip = false;
  resetLastSpeak();
  stopSound();
  progressVersion.value++;
  syncViewEffects();
}


export const flowLabels = ["分节学", "课文", "文法", "盲听", "测验"];

export function stepUrl(i: number, step = 0): string {
  return [
    "flash/lesson/" + i,
    "lesson/" + i,
    "point/" + LESSONS[i][2] + "/" + i,
    "listen/" + i,
    "quiz/read/" + i,
  ][step];
}

export function flowState(): { i: number; step: number } | null {
  const { route, arg, part } = uiState;
  const i =
    (route === "flash" && arg === "lesson") ||
    (route === "quiz" && arg === "read") ||
    route === "point"
      ? part
      : ["lesson", "listen"].includes(route)
        ? arg
        : "";
  if (!/^\d+$/.test(i) || !LESSONS[+i]) return null;
  const step = ["flash", "lesson", "point", "listen", "quiz"].indexOf(route);
  if (step < 0 || (step === 2 && +arg !== LESSONS[+i][2])) return null;
  return { i: +i, step };
}

export function visited(i: number, step: number): boolean {
  if (step === 4) return Boolean(db?.done.includes(i));
  if (step === 0) return studied(i);
  return false;
}

export const nextButton = (i: number, step: number): string =>
  link(flowLabels[step] + icon("arrow"), stepUrl(i, step), "btn primary");

export function extensionExample(entry: any): string {
  const [jp, zh] = entry.example;
  return `<div class="usage extension-example">
    <div lang="ja">${passageText(jp, [WORDS[entry.id][0]])}${aud("extra-" + entry.id, "播放用例")}</div>
    <small>${esc(zh)}</small><p>${mixedText(entry.usage)}</p></div>`;
}

export const wordExamples = new Map<number, number | undefined>();

export function exampleFor(id: number, gs: number[]): string {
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

export function passageExample(k: number, id: number): string {
  const entry = (typeof MAIN_SCENES !== "undefined" ? MAIN_SCENES : undefined)?.[k]?.extensions?.find((w: any) => w.id === id);
  if (entry) return extensionExample(entry);
  const j = PASSAGES[k].findIndex((row: any) => row[2][id]);
  if (j < 0 && (typeof MAIN_SCENES !== "undefined" ? MAIN_SCENES : undefined)?.[k]) return storyExample(id);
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

export function sectionExample(i: number, n: number, id: number): string {
  const scenes = episodes(i);
  if (scenes.length) {
    const scene = scenes[n];
    const j = scene?.lines?.findIndex((row: any) => row[2]?.[id]) ?? -1;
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

export function passageQuestions(i: number, n: number) {
  const k = passageId(i, n),
    lines: any[] = PASSAGES[k],
    [ws]: [number[]] = PLAN[i][n];
  const targets = lines.flatMap(([, , matches], j) =>
    Object.entries(matches).map(([w, text]) => ({ j, w: +w, text: String(text) })),
  );
  const exact = targets.filter(
    ({ w, text }) => WORDS[w][0] === text && text.length > 1,
  );
  const { j, w, text } = pickOne(exact.length ? exact : targets);
  const [jp, zh] = lines[j],
    other = (j + 1) % lines.length;
  const candidates = shuffled<string>([
    ...new Set<string>(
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
  const otherTranslations = shuffled<string>(
    [
      ...new Set<string>(
        PLAN[i].flatMap((_: any, a: number) =>
          PASSAGES[passageId(i, a)].map((row: any) => row[1]),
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

export const applicationTitle = (scene: any): string =>
  scene.taskTitle || (scene.reading ? "长句拆解" : "口语精讲");

export function applicationExplanation(
  s: number,
  scene: any,
  nav: { tabs: string; actions: string },
): string {
  const j = scene.reading ? scene.split[0] : scene.reply[0];
  const indices: number[] = scene.reading ? [j] : [j, j + 1];
  const focus = scene.reading
    ? `<p class="chunked" lang="ja">${scene.split[1]
        .split("/")
        .map((t: string) => "<span>" + passageText(t) + "</span>")
        .join("")}</p>`
    : `<p>${esc(scene.cue)}</p>`;
  const prefix = packForLesson(Math.floor(s / 6))?.prefix || "";
  return `<div class="narrow wide-study grammar-desk application">
    <div class="rule-column">${nav.tabs}<section class="panel rule"><h2>${nav.tabs ? esc(scene.label) : applicationTitle(scene)}</h2>
      ${focus}<div class="contrast">${mixedText(scene.explanation || scene.speech)}</div></section>
      <div class="actions story-next">${nav.actions}</div></div>
    <section class="panel examples"><h3>${scene.reading ? "原句" : "对话原声"}</h3>
      <div class="example-deck">${indices
        .map((k) => {
          const [jp, zh] = scene.lines[k];
          return `<article><div><div class="jp" lang="ja"><span>${passageText(jp)}</span>${aud(prefix + "s" + s + "-" + k, "朗读")}</div><p>${esc(zh)}</p></div></article>`;
        })
        .join("")}</div></section></div>`;
}

export function applicationQuestions(i: number, n: number, scene: any) {
  const s = i * 6 + n,
    lines: any[] = scene.lines;
  function question(j: number, stem: string, choices: string[], reading: string, why: string) {
    return {
      id: "application-" + s + "-" + j,
      type: "story",
      i,
      source: [s, j],
      kind: scene.reading ? "阅读" : "口语",
      stem,
      reading,
      why,
      media: null,
      opts: shuffled([...choices]),
      ans: choices[0],
    };
  }
  const alternatives = (j: number, col: number): string[] => {
    const values: string[] = lines.map((row) => (col ? row[col] : plain(row[col])));
    const other = [...new Set(values)].filter((t) => t !== values[j]);
    return [values[j], ...shuffled(other).slice(0, 2)];
  };
  if (scene.reading) {
    const [j, stem, ...choices] = scene.comprehension;
    const [k] = scene.split;
    return [
      question(j, stem, choices, "", "原文第 " + (j + 1) + " 句"),
      question(
        k,
        "这句话是什么意思？",
        alternatives(k, 1),
        ruby(lines[k][0]),
        scene.explanation,
      ),
    ];
  }
  const [j] = scene.reply;
  return [
    question(
      j + 1,
      scene.cue,
      alternatives(j + 1, 0),
      ruby(lines[j][0]),
      scene.speech,
    ),
  ];
}

export function groupIndex(i: number): string {
  return (
    '<div class="voice-title"><h2>本课目录 · ' +
    passed(i).length +
    " / " +
    sections[i].length +
    ' 节</h2><button type="button" class="voice-close" data-do="close-index" aria-label="关闭">' +
    icon("close") +
    '</button></div><div class="index-list">' +
    sections[i]
      .map(
        ({ words: ws, grammar: gs, scene }, j) =>
          '<div class="related"><strong>第 ' +
          (j + 1) +
          " 节 " +
          (episodes(i).length ? episodes(i)[j].label + " " : "") +
          (passed(i).includes(j) ? "✓" : "") +
          '</strong><p lang="ja">' +
          (scene
            ? passageText(scene.title)
            : ws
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

export function courseIndex(i: number): string {
  const current = nextGroup(i);
  const entries = sections[i]
    .map((row, n) => {
      const name = typeof row.label === "string" ? row.label : "第 " + (n + 1) + " 节";
      const state = passed(i).includes(n)
        ? icon("check")
        : n === current
          ? "当前"
          : "";
      return link(
        `<span class="route-num">${pad(n + 1)}</span><strong>${esc(name)}</strong>
      <span class="push"></span><small>${state}</small>${icon("chev")}`,
        stepUrl(i) + "/" + n,
        "route-item section-entry" + (n === current ? " current" : ""),
      );
    })
    .join("");
  return `<div class="voice-title"><h2>${esc(LESSONS[i][0])}</h2>
    <button type="button" class="voice-close" data-do="close-index" aria-label="关闭">${icon("close")}</button></div>
    <div class="index-list course-index">
      <div class="course-shortcuts">${link("整课单词", "flash/course/" + i)}
      ${link("课文", stepUrl(i, 1))}${link("整课测验", stepUrl(i, 4))}</div>
      ${entries}</div>`;
}

export function packQuestions(i: number, n: number): any[] {
  const pack = packForLesson(i);
  const local = packLocalLesson(i);
  const unit = n === 5,
    exam = n === 4,
    id = unit ? Math.floor(local / 3) : local;
  const paper = unit ? pack?.reviews?.[id] : exam ? pack?.papers?.[id] : null;
  const tasks: any[] = paper ? paper.questions : episodes(i)[n]?.tasks || [];
  const from = unit ? 6 : 9;
  const prefix = pack?.prefix || "";
  const idPrefix = (pack?.level || "n5").toLowerCase();
  const isCompactV4 = pack?.level === "N5" && pack?.version === "v4";
  const isLegacyOralLayout = !pack || (pack.level === "N5" && !isCompactV4);
  const secGrammar = n < 4 ? sections[i]?.[n]?.grammar || [] : [];
  const lessonPrimaryGrammar = LESSONS[i]?.[2] ?? null;
  let grammarCounter = 0;
  return tasks.map((q, k) => {
    const code = (id * 6 + n) * 20 + k;
    const reading = Boolean(
      paper &&
        !q.turns &&
        (typeof q.hasBlocks === "boolean"
          ? q.hasBlocks
          : Array.isArray(paper.readingRange)
            ? k >= paper.readingRange[0] && k <= paper.readingRange[1]
            : k >= from && k < from + (unit ? 2 : 3)),
    );
    const oral =
      typeof q.oral === "boolean"
        ? q.oral
        : isCompactV4
          ? false
          : unit
            ? k === 10
            : exam
              ? isLegacyOralLayout
                ? k >= 16 && k <= 18
                : false
              : k === 7;
    const isVocabQ = /怎么读|读音|对应的汉字|意思是|词义/.test(q.ask || "");
    const vocabCut = isLegacyOralLayout ? (exam ? 4 : 3) : unit ? 2 : exam ? 3 : 4;
    const kind =
      q.kind ||
      (q.turns
        ? "听力"
        : reading
          ? "阅读理解"
          : isCompactV4
            ? unit
              ? isVocabQ
                ? "词汇"
                : "综合运用"
              : exam
                ? k >= 13
                  ? "情景应答"
                  : isVocabQ || k < 2
                    ? "词汇"
                    : "语法"
                : k === 4
                  ? "情景应答"
                  : isVocabQ || k === 0
                    ? "词汇"
                    : "语法"
            : oral
              ? "口语接话"
              : paper && k === tasks.length - 1 && isLegacyOralLayout
                ? "专题"
                : isVocabQ || (!paper && k < vocabCut) || (unit && k < 2) || (exam && k < vocabCut)
                  ? "词汇"
                  : "语法");
    const isGrammarKind = ["语法", "词汇与语法", "句序排序"].includes(kind);
    const grammarId =
      q.grammar != null
        ? q.grammar
        : isGrammarKind
          ? secGrammar.length
            ? secGrammar[grammarCounter++ % secGrammar.length]
            : exam
              ? lessonPrimaryGrammar
              : null
          : null;
    return {
      id: idPrefix + "-" + code,
      type: "story",
      i,
      kind,
      grammar: grammarId,
      word: q.word ?? null,
      media: null,
      clip:
        q.turns?.map((_: any, j: number) => prefix + "t" + code + "-" + j).join(",") || null,
      stem: q.ask,
      askZh: q.askZh,
      opts: shuffled(q.options),
      original: q.options,
      ans: q.options[q.answer],
      why: q.why,
      blocks: reading ? paper.blocks : null,
      oral,
      transcript: q.turns?.map(({ jp }: { jp: string }) => [jp, ""]) || [],
    };
  });
}

export function answerExplanation(q: any): string {
  const why: string = q.why || "";
  return q.original
    ? why.replace(
        /(?<![A-Za-z0-9])[A-D](?![A-Za-z0-9案型級级班組组館棟号社店線階])/g,
        (c) => {
          const j = q.opts.indexOf(q.original[c.charCodeAt(0) - 65]);
          return j === -1 ? c : "ABCD"[j];
        },
      )
    : why;
}

export function learnNext(
  i: number,
  outcome: number | boolean,
  explicitSection?: number,
): void {
  const n =
    explicitSection != null && Number.isInteger(explicitSection) && explicitSection >= 0
      ? explicitSection
      : nextGroup(i);
  const b = ensureSectionSession(i, n);
  const ids = sections[i]?.[n]?.words || [];
  if (!b || !ids.length) return;
  const idx = getSectionCardPos(i, n, b);
  if (idx >= ids.length) return;
  rememberSectionFor(i, n);
  if (outcome === 2) {
    masterWord(ids[idx]);
    trackWord(ids[idx], true);
  } else {
    const ok = Boolean(outcome);
    trackWord(ids[idx], ok);
    scheduleWord(ids[idx], ok);
  }
  b.pos = Math.max(b.pos || 0, idx + 1);
  if (idx + 1 < ids.length) {
    b.cardPos = idx + 1;
    b.flip = false;
  } else {
    b.wordsDone = true;
    b.pos = ids.length;
    b.cardPos = 0;
    b.flip = false;
    (b.doneSteps ??= {}).words = true;
    b.phase = "read";
  }
  resetLastSpeak();
  stopSound();
  activity();
  if (idx + 1 >= ids.length && uiState.route === "lesson" && uiState.sectionStep === "words") {
    go(sectionStepUrl(i, n, "read"));
    return;
  }
  syncViewEffects();
}

export function advanceCourse(i: number): void {
  if (!db) return;
  if (db.history[owners.l[i]]?.i === i) delete db.history[owners.l[i]];
  if (LESSONS[i + 1] && !finished(i + 1)) {
    const s = owners.l[i + 1];
    if (!db.history[s]) db.history[s] = { i: i + 1, step: 0 };
    selectStage(s);
  }
}

export function finishSection(i: number, n: number): void {
  if (!db) return;
  const b = db.groups[i];
  const review = b.passed.includes(n);
  if (!review) b.passed.push(n);
  for (const g of sections[i]?.[n]?.grammar || []) {
    if (!db.points.includes(g)) db.points.push(g);
    if (!db.grammarReview[g]) schedule(db.grammarReview, g, true);
  }
  delete b.sessions[n];
  uiState.browsingSection = null;
  if (b.active === n) delete b.active;
  if (!review && studied(i)) {
    db.history[owners.l[i]] = { i, step: 4 };
    if (finished(i)) advanceCourse(i);
  }
  toast("第 " + (n + 1) + " 节已完成");
}

export function afterGroupAnswer(i: number, explicitSection?: number): void {
  const z = uiState.quiz;
  if (!z) return;
  const n =
    explicitSection != null && Number.isInteger(explicitSection) && explicitSection >= 0
      ? explicitSection
      : uiState.route === "lesson" && /^\d+$/.test(uiState.part)
        ? +uiState.part
        : nextGroup(i);
  const q = z.qs[z.idx];
  rememberSectionFor(i, n);
  if (z.answers[z.idx] !== q.ans) {
    z.qs.push({ ...q, opts: shuffled(q.opts) });
  }
  z.idx++;
  resetLastSpeak();
  const completed = z.idx === z.qs.length;
  if (completed) {
    finishSection(i, n);
    uiState.quiz = null;
  }
  stopSound();
  activity();
  if (completed && uiState.route === "lesson") {
    go("flash/lesson/" + i);
    return;
  }
  syncViewEffects();
}

export function selectSectionGroup(
  n: number,
  opts?: { lessonId?: number; keepStep?: SectionStepKey },
): void {
  uiState.indexDialog = null;
  stopSound();
  if (uiState.listening) platform.stop();
  uiState.listening = null;
  const i =
    opts?.lessonId != null && Number.isInteger(opts.lessonId) && opts.lessonId >= 0
      ? opts.lessonId
      : uiState.route === "lesson" || uiState.route === "listen"
        ? +uiState.arg
        : +uiState.part;
  if (!LESSONS[i] || !sections[i]?.[n]) return;
  uiState.browsingSection = { i, n };
  uiState.previewReading = false;
  uiState.showTrans = false;
  uiState.showRuby = true;
  const dlg = dialogueCount(i);
  if (n >= dlg) {
    go(`lesson/${i}/${n}`);
    return;
  }
  if (opts?.keepStep) {
    go(sectionStepUrl(i, n, opts.keepStep));
    return;
  }
  const existing = getExistingSession(i, n);
  const targetStep = HiyoriCore.hasSectionWork(existing)
    ? resolveResumedStep(i, n, existing)
    : "words";
  if (uiState.route === "flash" && uiState.arg === "lesson") {
    uiState.quiz = targetStep === "quiz" ? existing?.quiz || null : null;
    syncViewEffects();
    const appEl = document.querySelector("#app");
    if (appEl) appEl.scrollTop = 0;
    return;
  }
  go(sectionStepUrl(i, n, targetStep));
}

export function togglePreviewReading(open: boolean): void {
  uiState.previewReading = Boolean(open);
  stopSound();
  syncViewEffects();
}

export function revealSectionCard(
  explicitLesson?: number,
  explicitSection?: number,
): void {
  const i =
    explicitLesson != null && Number.isInteger(explicitLesson) && explicitLesson >= 0
      ? explicitLesson
      : uiState.route === "lesson"
        ? +uiState.arg
        : +uiState.part;
  const n =
    explicitSection != null && Number.isInteger(explicitSection) && explicitSection >= 0
      ? explicitSection
      : nextGroup(i);
  const session = ensureSectionSession(i, n);
  if (!session) return;
  session.flip = true;
  save();
  syncViewEffects();
}

export function selectSectionStep(
  i: number,
  n: number,
  targetStep: SectionStepKey,
  opts?: {
    commit?: boolean;
    pushUrl?: boolean;
    groupTestFn?: (i: number, section: number) => any;
    prevStep?: SectionStepKey;
  },
): void {
  if (!LESSONS[i] || !sections[i]?.[n]) return;
  stopSound();
  if (uiState.listening) platform.stop();
  uiState.listening = null;
  uiState.breakdown = null;
  uiState.chosenLine = null;
  uiState.previewReading = false;
  uiState.browsingSection = { i, n };

  const existing = getExistingSession(i, n);
  const hasWork = HiyoriCore.hasSectionWork(existing);
  const shouldCommit = Boolean(opts?.commit || hasWork);

  const markPrevDone = (b: GroupSessionState) => {
    if (
      opts?.commit === true &&
      (opts.prevStep === "read" ||
        opts.prevStep === "grammar" ||
        opts.prevStep === "listen")
    ) {
      (b.doneSteps ??= {})[opts.prevStep] = true;
    }
  };

  if (targetStep === "quiz") {
    const b = ensureSectionSession(i, n);
    if (b) {
      markPrevDone(b);
      if (!b.quiz && typeof opts?.groupTestFn === "function") {
        b.quiz = opts.groupTestFn(i, n);
      }
      b.phase = "quiz";
      uiState.quiz = b.quiz || null;
      rememberSectionFor(i, n);
      activity();
    }
  } else {
    uiState.quiz = null;
    if (shouldCommit) {
      const b = ensureSectionSession(i, n);
      if (b) {
        markPrevDone(b);
        b.phase = targetStep;
        if (targetStep === "listen" && db) {
          for (const g of sections[i][n].grammar || []) {
            if (!db.points.includes(g)) db.points.push(g);
          }
        }
        rememberSectionFor(i, n);
        activity();
      }
    }
  }

  if (opts?.pushUrl !== false) {
    go(sectionStepUrl(i, n, targetStep));
  } else {
    syncViewEffects();
    const appEl = document.querySelector("#app");
    if (appEl) appEl.scrollTop = 0;
  }
}

export function runSectionPhase(
  action: string,
  groupTestFn: (i: number, section: number) => any,
  explicitLesson?: number,
  explicitSection?: number,
): void {
  const i =
    explicitLesson != null && Number.isInteger(explicitLesson) && explicitLesson >= 0
      ? explicitLesson
      : uiState.route === "lesson"
        ? +uiState.arg
        : +uiState.part;
  const section =
    explicitSection != null && Number.isInteger(explicitSection) && explicitSection >= 0
      ? explicitSection
      : nextGroup(i);
  if (action === "start-section") {
    selectSectionStep(i, section, "quiz", {
      commit: true,
      pushUrl: uiState.route === "lesson",
      groupTestFn,
      prevStep: "listen",
    });
    return;
  }
  const rawPhase = action.slice("section-".length);
  const mapped = normalizeSectionStep(rawPhase);
  if (mapped) {
    selectSectionStep(i, section, mapped, {
      commit: true,
      pushUrl: uiState.route === "lesson",
      groupTestFn,
    });
    return;
  }
  const b = ensureSectionSession(i, section);
  if (!b) return;
  stopSound();
  if (uiState.listening) platform.stop();
  uiState.listening = null;
  rememberSectionFor(i, section);
  b.phase = rawPhase;
  activity();
  syncViewEffects();
  const appEl = document.querySelector("#app");
  if (appEl) appEl.scrollTop = 0;
}
