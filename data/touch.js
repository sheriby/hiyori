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
  // Keep the original glossary in the lesson so its audio and bookmarks still work.
  function openGlossary(toggle) {
    clearLine();
    const gloss = main.querySelector(".glossary");
    const title = gloss.querySelector(".book-title");
    const list = gloss.querySelector(".gloss-list");
    const sheet = document.createElement("dialog");
    sheet.className = "gloss-sheet";
    sheet.setAttribute("aria-label", "词句速查");
    const close = document.createElement("button");
    close.type = "button";
    close.className = "gloss-dismiss";
    close.setAttribute("aria-label", "收起速查");
    close.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5"/></svg>';
    title.append(close);
    gloss.before(sheet);
    sheet.append(gloss);
    gloss.classList.add("expanded");
    toggle.setAttribute("aria-expanded", "true");
    for (const row of list.children) row.hidden = false;
    list.style.removeProperty("--row-space");
    sheet.onclose = () => {
      close.remove();
      toggle.setAttribute("aria-expanded", "false");
      gloss.classList.remove("expanded");
      sheet.replaceWith(gloss);
    };
    sheet.onclick = e => {
      if (e.target === sheet || close.contains(e.target) || e.target.closest('[data-do^="locate:"]'))
        sheet.close();
    };
    let startY;
    sheet.ontouchstart = e => {
      startY = title.contains(e.target) && e.touches.length === 1 ? e.touches[0].clientY : null;
    };
    sheet.ontouchend = e => {
      if (startY === null) return;
      if (e.changedTouches[0].clientY - startY > 50) sheet.close();
    };
    sheet.setAttribute("closedby", "closerequest");
    sheet.show();
  }
  function syncReader() {
    const bar = main.querySelector(".story-foot .reader-tools");
    if (
      bar &&
      main.querySelector(".glossary") &&
      !bar.querySelector(".touch-gloss")
    ) {
      const toggle = document.createElement("button");
      toggle.className = "touch-gloss";
      toggle.textContent = "速查";
      toggle.setAttribute("aria-haspopup","dialog");
      toggle.setAttribute("aria-expanded","false");
      toggle.onclick = () => openGlossary(toggle);
      bar.prepend(toggle);
    }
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
