(() => {
  const main = document.querySelector("main");
  if (!matchMedia("(pointer: coarse), (max-width: 760px)").matches) return;
  let gesture;
  const canAnimate = matchMedia("(prefers-reduced-motion: no-preference)");
  function reset() {
    if (gesture && window.mobileAudio) {
      gesture.card.classList.remove("dragging");
      gesture.card.style.removeProperty("translate");
      gesture.card.style.removeProperty("rotate");
    }
    gesture = null;
  }
  main.addEventListener("touchstart", (e) => {
    reset();
    const card = e.target.closest(".panel")?.querySelector(".word-card");
    gesture =
      e.touches.length === 1 && card && !e.target.closest("button,a")
        ? { card, x: e.touches[0].clientX, y: e.touches[0].clientY }
        : null;
  });
  main.addEventListener("touchcancel", reset);
  main.addEventListener("touchmove", (e) => {
    if (!gesture || !window.mobileAudio || !canAnimate.matches) return;
    const { card, x, y } = gesture;
    const dx = e.touches[0].clientX - x;
    if (Math.abs(dx) < 2 * Math.abs(e.touches[0].clientY - y)) return;
    const shift = Math.max(-70, Math.min(70, dx * 0.45));
    card.classList.add("dragging");
    card.style.translate = shift + "px";
    card.style.rotate = shift / 22 + "deg";
  }, { passive: true });
  main.addEventListener("touchend", (e) => {
    if (!gesture) return;
    const { card, x, y } = gesture;
    reset();
    const touch = e.changedTouches[0];
    const dx = touch.clientX - x;
    if (Math.abs(dx) < 65 || Math.abs(dx) < 2 * Math.abs(touch.clientY - y))
      return;
    if (e.cancelable) e.preventDefault();
    const actions =
      dx > 0
        ? ["learn:1", "grade:1"]
        : ["learn:0", "grade:0", "reveal", "flip"];
    if (window.mobileAudio) navigator.vibrate?.(12);
    card
      .querySelector(actions.map((a) => '[data-do="' + a + '"]').join(","))
      ?.click();
  });
  // Keep the original glossary in the lesson so its audio and bookmarks still work.
  new MutationObserver(() => {
    const bar = main.querySelector(".story-foot .reader-tools");
    if (
      bar &&
      main.querySelector(".glossary") &&
      !bar.querySelector(".touch-gloss")
    ) {
      const toggle = document.createElement("button");
      toggle.className = "touch-gloss";
      toggle.textContent = "速查";
      toggle.onclick = () => {
        clearLine();
        const gloss = main.querySelector(".glossary");
        gloss.classList.toggle("expanded");
        toggle.textContent = gloss.classList.contains("expanded")
          ? "收起"
          : "速查";
      };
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
  }).observe(main, { childList: true });
})();
