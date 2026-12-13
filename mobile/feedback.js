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

// Match the status bar to the same main.study state as shell.css.
if (Capacitor.isNativePlatform()) {
  const main = document.querySelector("main");
  let previous;
  const syncBackground = () => {
    const study = main.classList.contains("study");
    if (previous === study) return;
    previous = study;
    feedback.setStatusBarBackground({ study });
  };
  new MutationObserver(syncBackground).observe(main, { attributeFilter: ["class"] });
  syncBackground();
}
