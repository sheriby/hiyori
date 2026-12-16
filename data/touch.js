window.initHiyoriTouch = (() => {
  let bound = false;
  function setup() {
    if (bound) return;
    const main = document.querySelector("main");
    if (!main) return;
    bound = true;
    if (!matchMedia("(pointer: coarse), (max-width: 760px)").matches) return;
  let gesture;
  const canAnimate = matchMedia("(prefers-reduced-motion: no-preference)");
  function reset() {
    if (gesture?.card && window.mobileAudio) {
      gesture.card.classList.remove("dragging");
      gesture.card.style.removeProperty("translate");
      gesture.card.style.removeProperty("rotate");
    }
    gesture = null;
  }
  function swipeSelection(target) {
    const rule = target.closest(".lesson-sheet")?.querySelector('.rule-slider [aria-pressed="true"]');
    if (rule) return rule;
    const filters = target.closest(".filters");
    if (filters) return filters.querySelector(".tab.active");
    const ear = target.closest(".ear");
    if (ear && ear.querySelector(".dictate:not([hidden])")) return null;
    if (target.closest(".segments, .transport"))
      return ear?.querySelector(".segments [aria-current=true]");
    const chapter = target.closest(".reader, .listening, .lesson-sheet")
      ?.querySelector(".chapter-bar .story-tabs .chosen");
    if (chapter) return chapter;
    if (ear) return ear.querySelector(".segments [aria-current=true]");
    if (target.closest(".explain-types")) return target.closest(".explain-types").querySelector(".chosen");
    return target.closest(".grammar-desk")?.querySelector(".explain-nav")
      ?? main.querySelector(".tabbar .tab.active, .saved-filters [aria-pressed=true]");
  }
  main.addEventListener("touchstart", (e) => {
    reset();
    if (e.touches.length !== 1) return;
    const target = e.target;
    if (target.closest("input,textarea,select,.glossary,.detail-pane,.loop-settings")) return;
    const selected = swipeSelection(target);
    if (!selected && target.closest("button,a")) return;
    const card = selected ? null : target.closest(".panel")?.querySelector(".word-card");
    if (card || selected)
      gesture = { card, selected, x: e.touches[0].clientX, y: e.touches[0].clientY };
  });
  main.addEventListener("touchcancel", reset);
  main.addEventListener("touchmove", (e) => {
    if (!gesture || e.touches.length !== 1) return;
    const { card, x, y } = gesture;
    const dx = e.touches[0].clientX - x;
    if (Math.abs(dx) < 2 * Math.abs(e.touches[0].clientY - y)) return;
    // Claim horizontal drags before Chromium starts a fling that can
    // consume the next tap. Leave vertical scrolling and pinching alone.
    if (Math.abs(dx) > 8 && e.cancelable) e.preventDefault();
    if (!card || !window.mobileAudio || !canAnimate.matches) return;
    const shift = Math.max(-70, Math.min(70, dx * 0.45));
    card.classList.add("dragging");
    card.style.translate = shift + "px";
    card.style.rotate = shift / 22 + "deg";
  }, { passive: false });
  main.addEventListener("touchend", (e) => {
    if (!gesture) return;
    const { card, selected, x, y } = gesture;
    reset();
    const touch = e.changedTouches[0];
    const dx = touch.clientX - x;
    if (Math.abs(dx) < 65 || Math.abs(dx) < 2 * Math.abs(touch.clientY - y))
      return;
    if (e.cancelable) e.preventDefault();
    if (selected?.matches(".explain-nav")) {
      if (selected.isConnected) selectPattern(patternIndex + (dx < 0 ? 1 : -1));
      return;
    }
    if (selected) {
      const next = dx < 0 ? selected.nextElementSibling : selected.previousElementSibling;
      if (next?.isConnected && next.matches("a,button")) next.click();
      return;
    }
    const actions =
      dx > 0
        ? ["learn:1", "grade:1"]
        : ["learn:0", "grade:0", "reveal", "flip"];
    card
      .querySelector(actions.map((a) => '[data-do="' + a + '"]').join(","))
      ?.click();
  });
  function syncReader() {
    const active = main.querySelector(".story-tabs .chosen");
    if (
      active &&
      active.offsetParent &&
      active.parentElement.scrollWidth > active.parentElement.clientWidth
    )
      active.parentElement.scrollLeft =
        active.offsetLeft - active.parentElement.offsetLeft - 12;
  }
  // Direct lesson links can render before this script loads.
  syncReader();
  new MutationObserver(syncReader).observe(main, { childList: true });
  }
  if (document.querySelector("main")) setup();
  return setup;
})();
