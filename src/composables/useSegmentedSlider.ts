// Shared segmented-control sliding thumb animator for mobile tab bars and rule sliders.
// Extracted from mobile/shell.js so CatalogView.vue and legacy shell hooks share one memory map.

const sliderMemory = new Map<string, number>();

function prefersReduced(): boolean {
  return (
    typeof matchMedia === "function" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Position (and smoothly animate) the `.seg-thumb` indicator inside a segmented bar.
 */
export function syncSlider(
  el: HTMLElement | null,
  itemSel: string,
  activeSel: string,
  key: string,
  contentNodes: Array<HTMLElement | null | undefined> = [],
): void {
  if (!el) {
    sliderMemory.delete(key);
    return;
  }
  const items = [...el.querySelectorAll<HTMLElement>(itemSel)];
  const activeIdx = items.findIndex((n) => n.matches(activeSel));
  if (!items.length || activeIdx < 0) return;

  el.dataset.slider = "1";
  let thumb = el.querySelector<HTMLElement>(":scope > .seg-thumb");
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
    if (typeof thumb.animate === "function") {
      thumb.animate(
        [
          { transform: `translateX(${fromX}px)`, width: fromW + "px" },
          { transform: `translateX(${toX}px)`, width: toW + "px" },
        ],
        { duration: 300, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      );
    }
    const dir = activeIdx > prev ? 1 : -1;
    for (const node of contentNodes) {
      if (node && typeof node.animate === "function") {
        node.animate(
          [
            { opacity: 0.45, transform: `translateX(${dir * 16}px)` },
            { opacity: 1, transform: "translateX(0px)" },
          ],
          { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
        );
      }
    }
  }
  sliderMemory.set(key, activeIdx);
}

/**
 * Remove remembered slider positions whose keys satisfy `predicate` (or all keys if omitted).
 */
export function pruneSliders(predicate?: (key: string) => boolean): void {
  for (const key of [...sliderMemory.keys()]) {
    if (!predicate || predicate(key)) {
      sliderMemory.delete(key);
    }
  }
}
