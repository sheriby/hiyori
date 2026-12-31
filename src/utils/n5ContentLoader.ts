// Lazy on-demand loader for N5 full curriculum content (data/n5-content.js: stories, topics, exams, reviews).
// Keeps cold start (#home / #lessons / #words / #grammar / #practice / #vocab / #dojo / #kana-lab)
// powered by lightweight data/n5-meta.js while hydrating full N5 content in-place when study routes open.
import { ref } from "vue";
// @ts-ignore Pure JS course store migrated in Phase 6.
import { notifyContentHydrated, resetCourseCaches } from "../stores/courseStore.js";

export const n5ContentVersion = ref(0);
let loadPromise: Promise<boolean> | null = null;

export function isN5ContentLoaded(): boolean {
  const packs = (globalThis as any).COURSE_PACKS;
  if (!packs || !packs[0]) return true;
  if (packs[0].__contentLoaded === true) return true;
  // Monolithic data/n5.js (e.g. Node unit tests) does not set __contentLoaded=false
  if (packs[0].__contentLoaded === undefined) return true;
  return false;
}

export function ensureN5ContentLoaded(): Promise<boolean> {
  if (isN5ContentLoaded()) return Promise.resolve(true);
  if (typeof document === "undefined") return Promise.resolve(false);
  if (loadPromise) return loadPromise;

  const finish = (resolve: (ok: boolean) => void) => {
    const ok = isN5ContentLoaded();
    if (ok) {
      resetCourseCaches();
      notifyContentHydrated();
      n5ContentVersion.value++;
    } else {
      loadPromise = null;
    }
    resolve(ok);
  };

  loadPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-hiyori-n5-content="1"]',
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
    script.src = "data/n5-content.js";
    script.async = true;
    script.dataset.hiyoriN5Content = "1";
    script.onload = () => finish(resolve);
    script.onerror = () => {
      loadPromise = null;
      resolve(false);
    };
    document.head.appendChild(script);
  });

  return loadPromise;
}
