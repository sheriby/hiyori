(() => {
  const main = document.querySelector("main");
  if (!matchMedia("(pointer: coarse), (max-width: 760px)").matches) return;
  let gesture;
  main.addEventListener("pointerdown", (e) => {
    const card = e.target.closest(".word-card");
    gesture =
      e.isPrimary &&
      e.pointerType === "touch" &&
      card &&
      !e.target.closest("button,a")
        ? { card, x: e.clientX, y: e.clientY }
        : null;
  });
  main.addEventListener("pointercancel", () => (gesture = null));
  main.addEventListener("pointerup", (e) => {
    if (!gesture) return;
    const { card, x, y } = gesture;
    gesture = null;
    const dx = e.clientX - x;
    if (Math.abs(dx) < 65 || Math.abs(dx) < 2 * Math.abs(e.clientY - y)) return;
    const actions =
      dx > 0
        ? ["learn:1", "grade:1"]
        : ["learn:0", "grade:0", "reveal", "flip"];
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
