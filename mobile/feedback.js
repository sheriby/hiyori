import { Capacitor, registerPlugin } from "@capacitor/core";

const feedback = registerPlugin("StudyFeedback");
function pulse(kind) {
  if (Capacitor.isNativePlatform()) feedback.pulse({ kind }).catch(() => {});
}
window.mobileFeedback = { pulse };

// Both swipes and taps dispatch the same grading actions.
document.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest("[data-do]");
  if (!button || button.matches(':disabled,[aria-disabled="true"]')) return;
  const [action, arg] = button.dataset.do.split(":");
  if ((action === "learn" || action === "grade") && arg === "2") {
    pulse("correct");
  } else if (["learn", "grade", "star", "tile-in", "tile-out"].includes(action)) {
    pulse("tick");
  }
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
  const main = document.querySelector("main");
  if (!main) return;
  const study = main.classList.contains("study");
  const surface = root.dataset.theme + (study ? "-study" : "-browse");
  if (previousSurface === surface) return;
  const color = getComputedStyle(document.body).backgroundColor;
  const channels = color.match(/\d+/g);
  if (!channels || channels.length < 3) return;
  const [red, green, blue] = channels.map(Number);
  previousSurface = surface;
  feedback
    .setStatusBarBackground({
      rgb: (red << 16) | (green << 8) | blue,
      dark: root.dataset.theme === "dark",
    })
    .catch(() => {});
}
window.addEventListener("hiyori-theme", syncBackground);
