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
      const fromScale = toW > 0 ? fromW / toW : 1;
      thumb.style.transformOrigin = "left center";
      thumb.animate(
        [
          { transform: `translateX(${fromX}px) scaleX(${fromScale})` },
          { transform: `translateX(${toX}px) scaleX(1)` },
        ],
        {
          duration: 340,
          easing: "linear(0, 0.154, 0.445, 0.715, 0.904, 1.008, 1.049, 1.053, 1.040, 1.024, 1.011, 1.003, 0.998, 0.997, 1)",
        },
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
          { duration: 240, easing: "cubic-bezier(0.12, 0.9, 0.22, 1)" }, /* matches --ease-enter */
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
