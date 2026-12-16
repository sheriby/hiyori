// Thin compatibility facade for legacy mobile/study.js until Phase 3 migrates study views to Vue.
// Navigation (#nav Teleport), profile menu button, and .phone-sheet ActionSheet are now declarative Vue components.
import {
  pruneSliders,
  syncSlider,
} from "../src/composables/useSegmentedSlider.js";
export { settings, showSheet } from "../src/stores/sheetStore.js";

export function refresh() {
  const main = document.querySelector("main");
  if (!main) return;
  const ruleSlider = main.querySelector(".rule-slider");
  if (ruleSlider) {
    const sKey = ruleSlider.classList.contains("topic-tabs")
      ? "topic:" + location.hash
      : "rule:" + location.hash.split("/").slice(0, 4).join("/");
    const body = main.querySelector(".sheet-body");
    syncSlider(
      ruleSlider,
      "button",
      '[aria-pressed="true"]',
      sKey,
      body ? [body] : [],
    );
  } else {
    pruneSliders((k) => k.startsWith("topic:") || k.startsWith("rule:"));
  }
}
