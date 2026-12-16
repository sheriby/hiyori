import { settings, showSheet } from "./shell";
const main = document.querySelector("main");
const find = (selector) => main.querySelector(selector);
const many = (selector) => Array.from(main.querySelectorAll(selector));
function presentCourse() {
  const stages = many(".flowtabs a").map((a, i) => [
    flowLabels[i],
    a,
    ["cards", "book", "grammar", "headphones", "test"][i],
    a.matches(".chosen"),
  ]);
  const chapters = many(".groupbar button,.chapter-bar .story-tabs a").map(
    (a) => [a.textContent, a, null, a.matches(".chosen")],
  );
  showSheet(find(".flowhead strong").textContent, [
    ["", stages],
    ["小节", chapters],
  ]);
}
function tools() {
  const index = find(".lesson-tools .index-btn");
  const items = [
    ["本课目录", index, "library"],
    ...many(
      ".lesson-tools .section-tools button,.reader-tools button:not(.touch-gloss),.story-head [data-do^=story-slow],.ear-controls button:nth-child(n+5),.screen-listen",
    ).map((el) => [el.textContent, el]),
    ["查词", find(".flowhead [data-lookup]"), "search"],
    ["收藏本课", find(".flowhead [data-do^='star:']"), "bookmark"],
  ];
  showSheet("更多", [
    ["", items],
    ["", settings().filter(([label]) => label.startsWith("离线") || label.startsWith("声线"))],
  ]);
}
function showChat() {
  let prev = "";
  for (const line of many(".scene-lines .dialogline:is(.turn-0, .turn-1)")) {
    const speaker = line.querySelector(".speaker");
    const play = line.querySelector("button[data-do^='audio:']");
    if (!speaker || !play) continue;
    const name = speaker.textContent;
    if (name === prev) line.classList.add("same-speaker");
    prev = name;
    const avatar = HIYORI_META.avatarFor(name);
    if (!avatar) {
      play.classList.add("chat-avatar", "guest-avatar");
      play.textContent = name;
      speaker.remove();
      continue;
    }
    const image = document.createElement("img");
    image.alt = "";
    image.src = avatar;
    play.classList.add("chat-avatar");
    play.setAttribute("aria-label", name + "，" + play.getAttribute("aria-label"));
    play.replaceChildren(image);
    speaker.remove();
  }
}
function practiceLayout() {
  const page = find(".narrow:not(.flowhead)");
  if (!page || page.dataset.vueManaged || !page.querySelector(".drill,.options,.studybox")) return;
  if (!["train", "quiz", "flash"].includes(route) && !page.querySelector(".options")) return;
  const back = page.querySelector(":scope > .back");
  const heading = page.querySelector("h1");
  if (back && heading) {
    const bar = document.createElement("div");
    bar.className = "study-bar practice-bar";
    back.setAttribute("aria-label", "返回" + back.textContent.trim());
    back.innerHTML = icon("chev");
    const label = page.querySelector(".progresslabel span");
    if (label?.textContent === heading.textContent) label.textContent = "";
    bar.append(back, heading);
    page.querySelector(".titleline")?.replaceWith(bar);
  }
  const footer = page.querySelector(".drill > .actions, .feedback + [data-do=next]");
  if (footer) {
    footer.classList.add("practice-actions");
    page.append(footer);
    const pad = page.querySelector(".romaji-pad");
    if (pad) page.append(pad);
    const feedback = page.querySelector(".feedback, .drill-result");
    if (feedback) feedback.scrollIntoView({ block: "nearest" });
  }
}
export function layout() {
  practiceLayout();
  const card = find(".word-card");
  if (card && !card.dataset.vueManaged) {
    const mark = find(".panel-head .round");
    const read = card.querySelector(".sub");
    const play = read.querySelector("[data-do^='audio:']");
    const controls = document.createElement("div");
    controls.className = "card-tools";
    controls.append(play, mark);
    read.after(controls);
    if (!read.textContent.trim()) read.remove();
    const skills = card.querySelector(".skill-time");
    if (skills) {
      const labels = skills.textContent.split("　").map((text) => {
        const tag = document.createElement("span");
        tag.textContent = text;
        return tag;
      });
      skills.replaceChildren(...labels);
    }
  }
  const head = find(".flowhead");
  if (!head || head.dataset.vueManaged) return;
  showChat();
  const step = find(".flowtabs .chosen");
  const current = find(".groupbar .chosen,.chapter-bar .story-tabs .chosen");
  const controls = head.querySelector(".study-bar") || document.createElement("div");
  controls.className = "study-bar";
  if (!controls.childElementCount) controls.innerHTML =
    '<button aria-label="返回课程">' +
    icon("chev") +
    '</button><button class="lesson-picker" aria-haspopup="dialog"><span></span>' +
    icon("chev") +
    '</button><button aria-label="更多操作"><svg width="23" height="24" fill="currentColor" viewBox="0 0 24 24"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></button>';
  const [back, title, more] = controls.children;
  back.onclick = () => {
    const detail = find(".detail-pane:not([hidden])");
    if (detail) {
      detail.querySelector('[data-do="clear-line"]')?.click();
      return;
    }
    const gloss = find(".glossary.expanded");
    if (gloss) {
      gloss.classList.remove("expanded");
      return;
    }
    find(".flowhead a.back").click();
  };
  const storyHead = find(".story-head");
  if (storyHead && !storyHead.querySelector(".story-actions")) {
    const rc = storyHead.querySelector(".read-controls");
    const rs = storyHead.querySelector(".read-switches");
    if (rc && rs) {
      const group = document.createElement("div");
      group.className = "story-actions";
      rc.before(group);
      group.append(rc, rs);
    }
  }
  const sectionTitle = find(".application h2, .role-play h2");
  const label = find("[data-study-title]")?.dataset.studyTitle || (!find(".groupbar") ? step.lastChild.textContent
    : sectionTitle ? sectionTitle.textContent
    : find(".grammar-desk") ? "精讲"
    : find(".ear") ? "盲听"
    : find(".scene-lines") ? "课文"
    : find(".options") ? "测验"
    : "单词");
  const lessonIdx = flowState().i;
  const lessonNo = Number.isInteger(lessonIdx) ? "第 " + pad(localId("l", lessonIdx) + 1) + " 课" : find(".flowhead strong").textContent;
  const tabs = many(".groupbar button,.chapter-bar .story-tabs a");
  const secIdx = current ? tabs.indexOf(current) : -1;
  const isLessonBody = !!find(".scene-lines, .ear, .lesson-sheet");
  title.querySelector("span").textContent = isLessonBody
    ? lessonNo + " · " + (secIdx >= 0 ? "第 " + (secIdx + 1) + " 节" : label)
    : label + " · " + (current?.textContent || find(".flowhead strong").textContent);
  title.onclick = presentCourse;
  more.onclick = tools;
  if (!controls.isConnected) head.append(controls);
  const intro = find(".scene-intro");
  if (intro && !intro.dataset.bound) {
    intro.dataset.bound = "1";
    const lineHeight = parseFloat(getComputedStyle(intro).lineHeight) || 19.5;
    if (intro.scrollHeight > lineHeight * 2.4) {
      intro.classList.add("collapsible");
      intro.setAttribute("role", "button");
      intro.setAttribute("tabindex", "0");
      intro.setAttribute("aria-expanded", "false");
      intro.setAttribute("aria-label", "展开场景导语");
      const toggle = () => {
        const expanded = intro.classList.toggle("expanded");
        intro.setAttribute("aria-expanded", String(expanded));
        intro.setAttribute("aria-label", expanded ? "收起场景导语" : "展开场景导语");
      };
      intro.addEventListener("click", toggle);
      intro.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggle();
        }
      });
    }
  }
  const grammar = find(".grammar-desk");
  if (grammar) grammar.append(grammar.querySelector(".story-next"));
  const next = find(".chapter-bar .story-next a.primary");
  if (next) {
    const forward = document.createElement("a");
    forward.href = next.href;
    const target = find(".story-foot,.ear-heading");
    const isEar = target?.classList.contains("ear-heading");
    forward.className = isEar ? "phone-next ear-next" : "phone-next";
    forward.setAttribute("aria-label", next.textContent);
    forward.innerHTML = isEar ? "<span>下一节</span>" + icon("chev") : icon("chev");
    target?.append(forward);
  }
  const caption = find(".ear-heading");
  if (caption) {
    const cover = document.createElement("div");
    cover.className = "album";
    const lesson = flowState().i;
    const art = lesson % 5;
    const pack = typeof packForLesson === "function" ? packForLesson(lesson) : null;
    if (pack?.covers) {
      const id = pack.covers.lessons[typeof packLocalLesson === "function" ? packLocalLesson(lesson) : lesson];
      cover.classList.add("n5-cover");
      if (ANDROID_ART && pack.stage === 0 && id < 27) cover.dataset.cover = id;
      else if (ANDROID_ART && pack.stage === 1 && id < 27) cover.dataset.cover = "s1-" + id;
      else cover.style.cssText = coverStyle(id, pack.covers);
    } else if (art) {
      cover.classList.add("illustrated");
      cover.style.backgroundPosition = ["", "right top", "left bottom", "left top", "right bottom"][art];
    }
    cover.setAttribute("aria-hidden", "true");
    caption.before(cover);
  }
}
