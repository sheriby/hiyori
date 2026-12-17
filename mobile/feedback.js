import { Capacitor, registerPlugin } from "@capacitor/core";

const feedback = registerPlugin("StudyFeedback");
function pulse(kind) {
  if (Capacitor.isNativePlatform()) feedback.pulse({ kind }).catch(() => {});
}
window.mobileFeedback = { pulse };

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

// Read the surface only when a theme or page type changes.
let previousSurface;
export function syncBackground() {
  if (!Capacitor.isNativePlatform()) return;
  const root = document.documentElement;
  const study = document.querySelector("main").classList.contains("study");
  const surface = root.dataset.theme + (study ? "-study" : "-browse");
  if (previousSurface === surface) return;
  const color = getComputedStyle(document.body).backgroundColor;
  const [red, green, blue] = color.match(/\d+/g).map(Number);
  previousSurface = surface;
  feedback.setStatusBarBackground({
    rgb: (red << 16) | (green << 8) | blue,
    dark: root.dataset.theme === "dark",
  });
}
window.addEventListener("hiyori-theme", syncBackground);
