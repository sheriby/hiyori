// Reader & Glossary Pagination Service.
import { icon } from "../utils/icons.ts";
import { $ } from "../utils/text.ts";
import { platform } from "../stores/useAppStore.ts";
import { stopSound } from "../stores/useAudioStore.ts";
export { followLine } from "../utils/dom.ts";

export interface PageBoxElement extends HTMLElement {
  pages?: HTMLElement[][];
  page?: number;
  heights?: number[];
}

export function pager(): string {
  return `<div class="page-turn"><button data-do="turn:-1" aria-label="上一页">${icon("chev")}</button>
    <span aria-live="polite"></span><button data-do="turn:1" aria-label="下一页">${icon("chev")}</button></div>`;
}

export function displayPage(box: PageBoxElement, index: number): void {
  const pages = box.pages;
  if (!pages?.length) return;
  box.page = Math.min(pages.length - 1, Math.max(0, index));
  const current = pages[box.page];
  const offset = [...box.children].indexOf(current[0]);
  const needed = (box.heights || [])
    .slice(offset, offset + current.length)
    .reduce((sum, h) => sum + h, 0);
  const extra = Math.max(
    0,
    (box.clientHeight - 1 - needed) / (2 * current.length),
  );
  box.style.setProperty(
    "--row-space",
    Math.min(12, Math.floor(extra * 2) / 2) + "px",
  );
  for (const row of box.children) (row as HTMLElement).hidden = !current.includes(row as HTMLElement);
  const bar = box.closest("[data-book]")?.querySelector<HTMLElement>(".page-turn");
  if (!bar) return;
  const labelSpan = bar.querySelector("span");
  if (labelSpan) labelSpan.textContent = box.page + 1 + " / " + pages.length;
  bar.hidden = pages.length === 1;
  const prevBtn = bar.firstElementChild as HTMLButtonElement | null;
  const nextBtn = bar.lastElementChild as HTMLButtonElement | null;
  if (prevBtn) prevBtn.disabled = box.page === 0;
  if (nextBtn) nextBtn.disabled = box.page === pages.length - 1;
  box.scrollTop = 0;
}

export function layoutPages(box: PageBoxElement | null | undefined, anchor?: number): void {
  if (!box || box.closest(".gloss-sheet")) return;
  if (platform.mobile && box.matches(".grammar-desk .example-deck")) return;
  if (!box.clientHeight) return;
  const rows = [...box.children] as HTMLElement[];
  anchor ??= rows.findIndex((row) => !row.hidden);
  for (const row of rows) row.hidden = false;
  box.style.removeProperty("--row-space");
  const heights = rows.map((row) => row.getBoundingClientRect().height);
  const height = box.clientHeight - 1;
  box.heights = heights;
  const pages: HTMLElement[][] = [];
  let page: HTMLElement[] = [],
    used = 0;
  for (const [i, row] of rows.entries()) {
    if (page.length && used + heights[i] > height) {
      pages.push(page);
      page = [];
      used = 0;
    }
    page.push(row);
    used += heights[i];
  }
  if (page.length) pages.push(page);
  if (pages.length > 1) {
    const last = pages.at(-1)!,
      prev = pages.at(-2)!;
    while (
      prev.length > last.length + 1 &&
      used + heights[rows.indexOf(prev.at(-1)!)] <= height
    ) {
      const moved = prev.pop()!;
      last.unshift(moved);
      used += heights[rows.indexOf(moved)];
    }
  }
  box.pages = pages;
  displayPage(
    box,
    pages.findIndex((group) => group.includes(rows[anchor!])),
  );
}

export const pageObserver = new ResizeObserver((entries) => {
  for (const { target } of entries) layoutPages(target as PageBoxElement);
});

export function turnPage(direction: number, from?: Element | null): void {
  const appEl = $("#app");
  const box = (
    from?.closest("[data-book]")?.querySelector(".page-body") ||
    appEl?.querySelector(".page-body")
  ) as PageBoxElement | null;
  if (!box?.pages) return;
  const index = (box.page ?? 0) + direction;
  if (!box.pages[index]) return;
  if (!box.classList.contains("gloss-list")) stopSound();
  displayPage(box, index);
}
