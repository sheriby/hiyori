// N5 Skill Drills (Dictation, Recall, Particle, Word Order, Verb Conjugation).
import { icon } from "../utils/icons.js";
import {
  $,
  aud,
  back,
  btn,
  esc,
  head,
  link,
  mixedText,
  passageText,
  range,
  shuffled,
} from "../utils/text.js";
import {
  courseWords,
  PLAN,
  unitName,
  vocabMap,
  WORDS,
} from "../stores/courseStore.js";
import {
  activity,
  db,
  nextUnit,
  platform,
  schedule,
  toast,
  trackWord,
  uiState,
} from "../stores/progressStore.js";
import { stopSound } from "../stores/audioStore.js";
import { storyExample } from "./readerViews.js";


let _render = () => {};
export function bindDrillHooks({ render }) {
  if (render) _render = render;
}

export function skillsDue() {
  return ["hear", "recall"]
    .flatMap((mode) => Review.due(db.skills[mode]).map((w) => ({ mode, w })))
    .sort((a, b) => db.skills[a.mode][a.w].due - db.skills[b.mode][b.w].due);
}

export function drillWord({ mode, w }) {
  return HiyoriCore.wordQuestion(mode, w, WORDS[w]);
}

export function arrangeFrame(q) {
  if (q.mode === "order") {
    q.tiles = shuffled(q.parts);
    if (q.tiles.join("") === q.answer) q.tiles.reverse();
  }
  return q;
}

export function newDrill(mode) {
  const i = mode === "lesson" ? +uiState.part : nextUnit(0),
    deck = PLAN.slice(0, N5_LESSONS.length).flatMap((groups) =>
      groups.flatMap(([ws]) => ws),
    );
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
    const through = Math.max(i, ...db.done.filter((id) => N5_LESSONS[id]));
    const available = [4, 16, 13, 15].flatMap((lesson, k) =>
      lesson <= through + 1 ? [k] : [],
    );
    const start = Math.floor(Math.random() * available.length);
    qs = range(Math.min(10, verbs.length * available.length)).map((j) => {
      const [v, ...xs] = verbs[j % verbs.length],
        k =
          available[
            (start + (j % verbs.length) + Math.floor(j / verbs.length)) %
              available.length
          ],
        w = vocabMap.get(v),
        kanaText = WORDS[w]?.[1];
      const prefix = v.slice(0, -1);
      const read =
        v === "来る"
          ? ["きます", "こない", "きて", "きた"][k]
          : kanaText && xs[k].startsWith(prefix)
            ? kanaText.slice(0, -1) + xs[k].slice(prefix.length)
            : xs[k];
      return {
        mode,
        stem: v + " → " + forms[k],
        answer: xs[k],
        also: [read],
        why: available.map((index) => xs[index]).join("　"),
      };
    });
  } else {
    qs = Drills.practiceFrames(i, mode, shuffled(range(i))).map(arrangeFrame);
  }
  return { mode, qs, idx: 0, score: 0, used: [] };
}

export function drillPage() {
  const local =
    uiState.arg === "lesson" &&
    /^\d+$/.test(uiState.part) &&
    +uiState.part < N5_LESSONS.length;
  const mode = local
    ? "lesson"
    : Object.hasOwn(Drills.modes, uiState.arg)
      ? uiState.arg
      : "hear";
  uiState.drill ??= newDrill(mode);
  const title = local ? "本课巩固" : Drills.modes[mode],
    destination = local ? "lesson/" + uiState.part : "practice",
    label = local ? "回看课文" : "练习",
    header =
      back(label, destination) +
      head(title, local ? unitName(+uiState.part) : "N5");
  if (mode === "verb" && !uiState.drill.qs.length) {
    return `<div class="narrow">${header}<div class="studybox"><h2>第 4 课开始学习动词变形</h2>
      <div class="actions center">${link("学习ます形", "flash/lesson/3", "btn primary")}</div></div></div>`;
  }
  return HiyoriCore.renderDrill(uiState.drill, {
    header,
    label,
    destination,
    modes: Drills.modes,
    btn,
    link,
    aud,
    esc,
    passageText,
    mixedText,
    storyExample,
  });
}

export function moveDrillTile(button, index, place) {
  if (!HiyoriCore.moveTile(uiState.drill, index, place)) return;
  const appEl = $("#app");
  const target = appEl.querySelector(
    place ? ".tiles.placed" : ".tiles:not(.placed)",
  );
  const next = place
    ? null
    : Array.from(target.children).find(
        (item) => Number(item.dataset.do.split(":")[1]) > index,
      );
  button.dataset.do = (place ? "tile-out:" : "tile-in:") + index;
  target.insertBefore(button, next || null);
}

export function checkDrill(skip) {
  const result = HiyoriCore.gradeDrill(
    uiState.drill,
    $("#app")?.querySelector(".drill-input")?.value ?? "",
    skip,
    Romaji.convert,
    Drills.accepts,
  );
  if (result === "empty") toast("先输入答案");
  if (result !== "graded") return;
  const q = uiState.drill.qs[uiState.drill.idx];
  if (q.w != null) {
    trackWord(q.w, q.ok);
    schedule(db.skills[q.mode], q.w, q.ok);
  }
  activity();
  stopSound();
  _render(false);
}

export function drillLinks() {
  const due = skillsDue().length;
  const symbols = {
    hear: "headphones",
    recall: "cards",
    particle: "pen",
    order: "library",
    verb: "grammar",
  };
  return `<section class="panel above"><div class="panel-head"><h2>N5 专项练习</h2>${due ? link("到期训练 · " + due, "train/due", "section-link") : ""}</div><div class="actions">${Object.entries(
    Drills.modes,
  )
    .filter(([k]) => k !== "due")
    .map(([k, v]) =>
      link(
        platform.mobile ? v : icon(symbols[k]) + v + icon("chev"),
        "train/" + k,
      ),
    )
    .join("")}</div></section>`;
}
