const main = document.querySelector("main");
const bar = document.querySelector(".bar");
document.body.append(document.querySelector("#nav"));

const profile = document.createElement("button");
profile.className = "profile-menu";
profile.setAttribute("aria-label", "设置与下载");
profile.innerHTML =
  '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';

bar.append(profile);
const sheet = document.createElement("dialog");
sheet.className = "phone-sheet";
document.body.append(sheet);
sheet.onclick = (e) => {
  if (e.target === sheet) sheet.close();
};
window.addEventListener("hashchange", () => sheet.close());
export function showSheet(title, groups) {
  sheet.innerHTML =
    '<div class="sheet-content"><div class="sheet-title"><strong></strong><button type="button" aria-label="关闭"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5"/></svg></button></div></div>';
  const panel = sheet.firstChild;
  panel.querySelector("strong").textContent = title;
  panel.querySelector("button").onclick = () => sheet.close();
  for (const [label, items] of groups) {
    const list = document.createElement("section");
    for (const [text, action, symbol, chosen] of items) {
      if (!action) continue;
      const button = document.createElement("button");
      button.innerHTML =
        (symbol ? icon(symbol) : "") +
        "<span></span>" +
        icon(chosen ? "check" : "chev");
      button.querySelector("span").textContent = text;
      button.classList.toggle("current", !!chosen);
      button.onclick = () => {
        sheet.close();
        if (typeof action === "function") action();
        else action.click();
      };
      list.append(button);
    }
    if (!list.childElementCount) continue;
    if (label) {
      const h = document.createElement("h3");
      h.textContent = label;
      panel.append(h);
    }
    panel.append(list);
  }
  sheet.showModal();
}
export function settings() {
  return [
    ...(ACTIVE_STAGES.length > 1
      ? [
          [
            "学习阶段 · " + STAGES[stage],
            document.querySelector("#course"),
            "library",
          ],
        ]
      : []),
    [
      "离线课程与提醒",
      document.querySelector(".account button:last-child"),
      "cards",
    ],
    ["声线与音量", document.querySelector("#voice-button"), "headphones"],
    ["外观 · " + HiyoriCore.theme.label, () => showSheet("外观", [
      ["", HiyoriCore.theme.choices().map(c => [c.name, c.choose, null, c.selected])],
    ]), "appearance"],
    ["进度备份", document.querySelector("#backup-button"), "cards"],
    ["资料来源", document.querySelector("footer a"), "book"],
  ];
}
profile.onclick = () => showSheet("设置", [["", settings()]]);
const symbols = [
  "M3 10 12 2l9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z",
  "M2 5Q7 3 11 6v15Q7 18 2 20ZM22 5Q17 3 13 6v15q4-3 9-1Z",
  "M4 15 16 3q2-2 4 0t0 4L8 19l-6 2Z",
  "M5 4Q5 2 7 2h10q2 0 2 2v18l-7-5-7 5Z",
];
const sliderMemory = new Map();
const prefersReduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
function syncSlider(el, itemSel, activeSel, key, contentNodes = []) {
  if (!el) {
    sliderMemory.delete(key);
    return;
  }
  const items = [...el.querySelectorAll(itemSel)];
  const activeIdx = items.findIndex((n) => n.matches(activeSel));
  if (!items.length || activeIdx < 0) return;
  el.dataset.slider = "1";
  let thumb = el.querySelector(":scope > .seg-thumb");
  if (!thumb) {
    thumb = document.createElement("i");
    thumb.className = "seg-thumb";
    thumb.setAttribute("aria-hidden", "true");
    el.append(thumb);
  }
  const activeEl = items[activeIdx];
  const pad = parseFloat(getComputedStyle(el).paddingLeft) || 3;
  const toX = activeEl.offsetLeft - pad;
  const toW = activeEl.offsetWidth;
  thumb.style.width = toW + "px";
  thumb.style.transform = `translateX(${toX}px)`;

  const prev = sliderMemory.get(key);
  if (prev != null && prev !== activeIdx && prev < items.length && !prefersReduced()) {
    const prevEl = items[prev];
    const fromX = prevEl.offsetLeft - pad;
    const fromW = prevEl.offsetWidth;
    thumb.animate(
      [
        { transform: `translateX(${fromX}px)`, width: fromW + "px" },
        { transform: `translateX(${toX}px)`, width: toW + "px" },
      ],
      { duration: 300, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
    const dir = activeIdx > prev ? 1 : -1;
    for (const node of contentNodes) {
      node.animate(
        [
          { opacity: 0.45, transform: `translateX(${dir * 16}px)` },
          { opacity: 1, transform: "translateX(0px)" },
        ],
        { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      );
    }
  }
  sliderMemory.set(key, activeIdx);
}
export function refresh() {
  document.body.dataset.page = route;
  document.querySelectorAll("#nav a").forEach((el, i) => {
    if (el.classList.contains("active") && !el.querySelector('path[fill="currentColor"]'))
      el.querySelector("svg").innerHTML =
        '<path fill="currentColor" stroke="none" d="' + symbols[i] + '"/>';
  });
  const tabbar = main.querySelector(".tabbar");
  const tabContent = [];
  if (tabbar) {
    for (const c of main.children) {
      if (c.classList.contains("library-bar")) continue;
      if (c.id === "results" && c.querySelector(":scope > .library-tools")) {
        for (const sub of c.children) {
          if (!sub.classList.contains("library-tools")) tabContent.push(sub);
        }
      } else {
        tabContent.push(c);
      }
    }
  }
  syncSlider(tabbar, "a", ".active", "tabbar", tabContent);
  const ruleSlider = main.querySelector(".rule-slider");
  if (ruleSlider) {
    const sKey = ruleSlider.classList.contains("topic-tabs")
      ? "topic:" + location.hash
      : "rule:" + location.hash.split("/").slice(0, 4).join("/");
    const body = main.querySelector(".sheet-body");
    syncSlider(ruleSlider, "button", '[aria-pressed="true"]', sKey, body ? [body] : []);
  } else {
    for (const k of [...sliderMemory.keys()]) {
      if (k.startsWith("topic:") || k.startsWith("rule:")) sliderMemory.delete(k);
    }
  }
  const filters = main.querySelector(".scopes");
  if (filters) {
    if (route === "practice" && ACTIVE_STAGES.length <= 1) {
      filters.hidden = true;
      const head = document.createElement("h3");
      head.className = "practice-subhead";
      head.textContent = "更多测验";
      filters.after(head);
    } else {
    const scope = document.createElement("button");
    scope.className = "scope-picker";
    scope.innerHTML =
      filters.querySelector("[aria-pressed=true]").textContent + icon("chev");
    const input = main.querySelector("#query");
    const searchActions = [];
    if (input) {
      const field = input.closest(".searchbox");
      const label = "搜索" + main.querySelector(".tab.active").textContent;
      input.placeholder = label;
      input.setAttribute("aria-label", label);
      field.hidden = !input.value;
      const close = document.createElement("button");
      close.type = "button";
      close.textContent = "取消";
      close.onclick = (e) => {
        e.preventDefault();
        input.value = "";
        input.dispatchEvent(new Event("input", { bubbles: true }));
        field.hidden = true;
      };
      field.append(close);
      searchActions.push([
        label,
        () => {
          field.hidden = false;
          input.focus();
        },
        "search",
      ]);
    }
    scope.onclick = () =>
      showSheet(input ? "课程" : "等级", [
        ["", searchActions],
        [
          "",
          [...filters.children].map((el) => [
            el.textContent,
            el,
            null,
            el.matches("[aria-pressed=true]"),
          ]),
        ],
      ]);
    filters.after(scope);
    if (route === "grammar")
      filters.parentElement.querySelector(".primary")?.insertAdjacentHTML("afterbegin", icon("pen"));
    }
  }
  const daily = main.querySelector(".daily-drill");
  if (daily) {
    const count = daily.querySelector(".count");
    const state = db.daily[today()]?.completed ? "今日已完成" : "今日待复习";
    count.textContent = state + " · " + count.textContent;
    const links = daily.querySelectorAll(".actions a:not(.primary)");
    if (links.length) {
      const review = document.createElement("div");
      review.className = "practice-review";
      const symbols = {
        "#flash/due": "cards",
        "#quiz/revisit": "grammar",
        "#quiz/wrong": "bookmark",
      };
      for (const link of links) {
        const [title, count] = link.textContent.split(" · ");
        link.innerHTML =
          icon(symbols[link.hash]) + "<span></span><b></b>" + icon("chev");
        link.querySelector("span").textContent = title;
        link.querySelector("b").textContent = count;
        review.append(link);
      }
      daily.append(review);
    }
  }
  const drills = main.querySelector(".daily-drill+.panel .actions");
  if (drills)
    Array.from(drills.children).forEach((a, i) =>
      a.insertAdjacentHTML(
        "afterbegin",
        icon(["headphones", "cards", "pen", "library", "grammar"][i]) + "",
      ),
    );
  const empty = main.querySelector(".saved-tools+.empty");
  if (empty)
    empty.insertAdjacentHTML("beforeend", '<a href="#lessons">浏览课程</a>');
  const hero = main.querySelector(".hero");
  if (hero) {
    const streak = main.querySelector(".activity-summary dd");
    if (streak && parseInt(streak.textContent, 10)) {
      const badge = document.createElement("span");
      badge.className = "home-streak";
      badge.textContent = "连续 " + streak.textContent;
      hero.querySelector(".tag").after(badge);
    }
    const primary = hero.querySelector(".primary");
    primary.setAttribute("aria-label", primary.textContent);
    hero.querySelector(".lesson-completion span").textContent =
      primary.textContent +
      "　·　" +
      hero
        .querySelector(".lesson-completion span")
        .textContent.replace("已完成 ", "");
    primary.innerHTML = icon("play");
    const preview = hero.querySelector(".softplay");
    preview.setAttribute("aria-label", "试听");
    preview.innerHTML = icon("headphones");
  }
}
