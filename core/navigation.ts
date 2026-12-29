export interface NavItem {
  readonly id: string;
  readonly href: string;
  readonly label: string;
  readonly symbol: string;
  readonly filledPath: string;
}

export const NAV_ITEMS: readonly NavItem[] = [
  {
    id: "home",
    href: "#home",
    label: "首页",
    symbol: "grid",
    filledPath: "M3 10 12 2l9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z",
  },
  {
    id: "lessons",
    href: "#lessons",
    label: "课程",
    symbol: "library",
    filledPath: "M2 5Q7 3 11 6v15Q7 18 2 20ZM22 5Q17 3 13 6v15q4-3 9-1Z",
  },
  {
    id: "practice",
    href: "#practice",
    label: "练习",
    symbol: "pen",
    filledPath: "M4 15 16 3q2-2 4 0t0 4L8 19l-6 2Z",
  },
  {
    id: "saved",
    href: "#saved",
    label: "收藏",
    symbol: "bookmark",
    filledPath: "M5 4Q5 2 7 2h10q2 0 2 2v18l-7-5-7 5Z",
  },
];

const LESSON_ROUTES = [
  "kana",
  "kana-lab",
  "topics",
  "topic",
  "guide",
  "vocab",
  "words",
  "grammar",
  "point",
  "lesson",
  "listen",
  "flash",
  "roadmap",
];

const PRACTICE_ROUTES = ["quiz", "train", "dojo"];

const STUDY_ROUTES = [
  "flash",
  "lesson",
  "listen",
  "quiz",
  "train",
  "topic",
  "dojo",
  "kana-lab",
];

export function isStudyRoute(route: string, part = ""): boolean {
  return STUDY_ROUTES.includes(route) || (route === "point" && Boolean(part));
}

export function navSection(route: string, flow = false): string {
  if (flow || LESSON_ROUTES.includes(route)) return "lessons";
  return PRACTICE_ROUTES.includes(route) ? "practice" : route;
}

export function navigation(nav: HTMLElement, icon: (key: string) => string) {
  const links = NAV_ITEMS.map(({ id, href, label, symbol }) => {
    const link = document.createElement("a");
    link.href = href;
    link.className = "navlink";
    link.innerHTML = icon(symbol) + label;
    nav.append(link);
    return { id, link, symbol };
  });
  return (route: string, flow: boolean) => {
    const active = navSection(route, flow);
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
