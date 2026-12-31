// Lazy on-demand loader for legacy/supplemental reading passages (data/passages.js).
import { ref } from "vue";
// @ts-ignore Pure JS course store migrated in Phase 6.
import { notifyContentHydrated } from "../stores/courseStore.js";

export const passageVersion = ref(0);
let loadPromise: Promise<boolean> | null = null;

export function isPassagesLoaded(): boolean {
  return typeof PASSAGES !== "undefined" && Array.isArray(PASSAGES);
}

export function ensurePassagesLoaded(): Promise<boolean> {
  if (isPassagesLoaded()) return Promise.resolve(true);
  if (typeof document === "undefined") return Promise.resolve(false);
  if (loadPromise) return loadPromise;

  const finish = (resolve: (ok: boolean) => void) => {
    const ok = isPassagesLoaded();
    if (ok) {
      notifyContentHydrated();
      passageVersion.value++;
    } else {
      loadPromise = null;
    }
    resolve(ok);
  };

  loadPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-hiyori-passages="1"]',
    );
    if (existing) {
      existing.addEventListener("load", () => finish(resolve), { once: true });
      existing.addEventListener(
        "error",
        () => {
          loadPromise = null;
          resolve(false);
        },
        { once: true },
      );
      return;
    }

    const script = document.createElement("script");
    script.src = "data/passages.js";
    script.async = true;
    script.dataset.hiyoriPassages = "1";
    script.onload = () => finish(resolve);
    script.onerror = () => {
      loadPromise = null;
      resolve(false);
    };
    document.head.appendChild(script);
  });

  return loadPromise;
}
