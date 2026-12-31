// Lazy on-demand loader for the 2.5 MB precomputed morphological index (data/tokens.js).
// Keeps cold start (#home / #lessons / #words / #vocab / #dojo / #kana-lab / #practice)
// free of the 2.5 MB script while guaranteeing full morphological tokens on reading/study routes.
import { ref } from "vue";
import { resetTokenizerCache } from "./text.ts";

export const tokenIndexVersion = ref(0);
let loadPromise: Promise<boolean> | null = null;

export function isTokensLoaded(): boolean {
  return typeof TOKEN_INDEX !== "undefined" && Boolean(TOKEN_INDEX);
}

export function ensureTokensLoaded(): Promise<boolean> {
  if (isTokensLoaded()) return Promise.resolve(true);
  if (typeof document === "undefined") return Promise.resolve(false);
  if (loadPromise) return loadPromise;

  loadPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-hiyori-tokens="1"]',
    );
    if (existing) {
      existing.addEventListener(
        "load",
        () => {
          resetTokenizerCache();
          tokenIndexVersion.value++;
          resolve(isTokensLoaded());
        },
        { once: true },
      );
      existing.addEventListener("error", () => resolve(false), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = "data/tokens.js";
    script.async = true;
    script.dataset.hiyoriTokens = "1";
    script.onload = () => {
      resetTokenizerCache();
      tokenIndexVersion.value++;
      resolve(isTokensLoaded());
    };
    script.onerror = () => {
      loadPromise = null;
      resolve(false);
    };
    document.head.appendChild(script);
  });

  return loadPromise;
}
