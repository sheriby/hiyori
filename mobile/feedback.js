import { Capacitor, registerPlugin } from "@capacitor/core";

const feedback = registerPlugin("StudyFeedback");
function pulse(kind) {
  if (Capacitor.isNativePlatform()) feedback.pulse({ kind }).catch(() => {});
}

// Both swipes and taps dispatch the same grading actions.
document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-do]");
  if (!button || button.matches(':disabled,[aria-disabled="true"]')) return;
  const action = button.dataset.do.split(":")[0];
  if (["learn", "grade", "star", "tile-in", "tile-out"].includes(action))
    pulse("tick");
  if (["answer", "drill-check"].includes(action)) {
    requestAnimationFrame(() => {
      const result = document.querySelector("main [data-correct]");
      if (result) pulse(result.dataset.correct === "true" ? "correct" : "wrong");
    });
  }
});

// Reuse the actual surface colour so Android and CSS cannot drift apart.
if (Capacitor.isNativePlatform()) {
  const main = document.querySelector("main");
  let previous;
  const syncBackground = () => {
    const dark = document.documentElement.dataset.theme === "dark";
    const color = getComputedStyle(document.body).backgroundColor;
    if (previous === color) return;
    const [red, green, blue] = color.match(/\d+/g).map(Number);
    previous = color;
    feedback.setStatusBarBackground({ rgb: red << 16 | green << 8 | blue, dark });
  };
  new MutationObserver(syncBackground).observe(main, { attributeFilter: ["class"] });
  window.addEventListener("hiyori-theme", syncBackground);
  syncBackground();
}
