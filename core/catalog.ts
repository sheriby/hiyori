// Pages span complete grid rows at all breakpoints (1, 2 or 3 columns).
const pageSize = 30;
export function catalogPages(ids: number[], describe: (id: number) => string) {
  let next = 0;
  const html = (start: number) =>
    ids.slice(start, start + pageSize).map(describe).join("");
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const page = entry.target as HTMLElement;
      if (!page.isConnected) continue;
      if (entry.isIntersecting) {
        if (!page.childElementCount) restore(page);
      } else if (page.childElementCount && !page.contains(document.activeElement)
          && entry.boundingClientRect.height > 0) {
        // Keep the measured space even when translations wrap to several lines.
        page.style.height = entry.boundingClientRect.height + "px";
        page.replaceChildren();
        page.tabIndex = 0;
      }
    }
  }, { rootMargin: "600px 0px" });

  function restore(page: HTMLElement) {
    page.innerHTML = html(Number(page.dataset.start));
    page.style.height = "";
    page.removeAttribute("tabindex");
  }

  function append(list: HTMLElement) {
    const page = document.createElement("div");
    page.className = "catalog-page";
    page.dataset.start = String(next);
    page.addEventListener("focus", () => {
      restore(page);
      page.querySelector<HTMLElement>("a, button")?.focus();
    });
    restore(page);
    list.append(page);
    observer.observe(page);
    next += pageSize;
    if (next >= ids.length) list.nextElementSibling?.remove();
  }

  return { append, disconnect: () => observer.disconnect() };
}
