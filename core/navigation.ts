const items = [
  ["home", "grid", "首页"],
  ["lessons", "library", "课程"],
  ["practice", "pen", "练习"],
  ["saved", "bookmark", "收藏"],
];

function section(route: string, flow: boolean) {
  if (flow || ["kana", "topics", "topic", "words", "grammar", "point", "lesson", "listen", "flash", "roadmap"].includes(route))
    return "lessons";
  return route === "quiz" || route === "train" ? "practice" : route;
}

export function navigation(nav: HTMLElement, icon: (key: string) => string) {
  const links = items.map(([id, symbol, title]) => {
    const link = document.createElement("a");
    link.href = "#" + id;
    link.className = "navlink";
    link.innerHTML = icon(symbol) + title;
    nav.append(link);
    return { id, link, symbol };
  });
  return (route: string, flow: boolean) => {
    const active = section(route, flow);
    for (const { id, link, symbol } of links) {
      const selected = id === active;
      if (selected === link.classList.contains("active")) continue;
      link.classList.toggle("active", selected);
      if (selected) link.setAttribute("aria-current", "page");
      else {
        link.removeAttribute("aria-current");
        link.innerHTML = icon(symbol) + link.textContent;
      }
    }
  };
}
