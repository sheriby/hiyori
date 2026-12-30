import { Capacitor, registerPlugin } from "@capacitor/core";

const feedback = registerPlugin("StudyFeedback");
function pulse(kind) {
  if (Capacitor.isNativePlatform()) feedback.pulse({ kind }).catch(() => {});
}
window.mobileFeedback = {
  pulse,
  light: () => pulse("light"),
  success: () => pulse("success"),
  warn: () => pulse("warn"),
};

function pulseResultFromDom() {
  const result = document.querySelector("main [data-correct]");
  if (result) pulse(result.dataset.correct === "true" ? "success" : "warn");
}

let feedbackBound = false;
if (!feedbackBound) {
  feedbackBound = true;
  // Layered haptics across swipes, taps, 4-grade FSRS cards, shadowing toggles, and quizzes.
  document.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;

    const shortcut = event.target.closest("[data-shortcut]");
    if (shortcut && !shortcut.matches(':disabled,[aria-disabled="true"]')) {
      const sc = shortcut.dataset.shortcut;
      if (sc === "shadow-toggle" || sc === "loop-toggle") {
        pulse("light");
        return;
      }
    }

    const button = event.target.closest("[data-do]");
    if (!button || button.matches(':disabled,[aria-disabled="true"]')) {
      // Subtle tick for Wave 4 segmented controls / speed chips inside ShadowingBar, Dojo, KanaLab
      const softBtn = event.target.closest(
        ".shadow-bar button, .dojo-stage button[aria-pressed], .kana-lab button[aria-pressed]",
      );
      if (softBtn && !softBtn.matches(':disabled,[aria-disabled="true"]')) {
        pulse("light");
      }
      return;
    }

    const [action, arg] = button.dataset.do.split(":");
    if (action === "rate") {
      if (arg === "1") pulse("warn");
      else if (arg === "2") pulse("light");
      else if (arg === "3" || arg === "4") pulse("success");
      return;
    }
    if (action === "learn" || action === "grade") {
      if (arg === "0") pulse("warn");
      else if (arg === "1" || arg === "2") pulse("success");
      else pulse("light");
      return;
    }
    if (
      ["reveal", "flip", "star", "tile-in", "tile-out", "rule-page"].includes(
        action,
      )
    ) {
      pulse("light");
    }
    if (["answer", "drill-check"].includes(action)) {
      requestAnimationFrame(pulseResultFromDom);
    }
  });
  window.addEventListener("hiyori-theme", syncBackground);
}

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
