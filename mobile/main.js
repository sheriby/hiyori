import { App } from "@capacitor/app";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { plan } from "../scripts/search.cjs";
import { runAsync } from "../scripts/lookup.cjs";
import { nativeProgress } from "./progress";
import { setupRomajiPad } from "./romaji-pad";

const AUX_KEY_RE = /^hiyori-[a-z0-9-]{1,48}$/;
const PROGRESS_SLOT_RE = /^hiyori-progress-/;
const AUX_KNOWN_KEYS = [
  "hiyori-study-time",
  "hiyori-review-goal",
  "hiyori-review-done",
  "hiyori-daily-goal",
  "hiyori-welcomed",
  "hiyori-vocab-batch",
  "hiyori-theme",
  "hiyori-level",
  "hiyori-voices",
  "hiyori-auto",
  "hiyori-reading",
  "hiyori-keyboard",
  "hiyori-desk",
  "hiyori-lan-host",
  "hiyori-daily-time",
  "hiyori-system-keyboard",
  "hiyori-shadow-gap",
  "hiyori-dojo-stats",
  "hiyori-kana-lab-stats",
];

let backBound = false;
let dialogStackBound = false;
let mirrorBound = false;
let preMountDone = false;
let postMountDone = false;
const dialogStack = [];

function pruneDialogStack() {
  for (let i = dialogStack.length - 1; i >= 0; i--) {
    const el = dialogStack[i];
    if (!el.isConnected || !el.open) dialogStack.splice(i, 1);
  }
}

function trackDialogStack() {
  if (dialogStackBound || typeof MutationObserver === "undefined") return;
  dialogStackBound = true;
  const syncDialog = (el) => {
    if (!(el instanceof HTMLDialogElement)) return;
    const idx = dialogStack.indexOf(el);
    if (el.open && el.isConnected) {
      if (idx >= 0) dialogStack.splice(idx, 1);
      dialogStack.push(el);
    } else if (idx >= 0) {
      dialogStack.splice(idx, 1);
    }
  };
  for (const d of document.querySelectorAll("dialog[open]")) syncDialog(d);
  const observer = new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === "attributes" && r.target instanceof HTMLDialogElement) {
        syncDialog(r.target);
      } else if (r.type === "childList") {
        for (const node of r.addedNodes) {
          if (node instanceof HTMLDialogElement) {
            if (node.open) syncDialog(node);
          } else if (node instanceof Element && node.firstElementChild) {
            node.querySelectorAll("dialog[open]").forEach(syncDialog);
          }
        }
        if (dialogStack.length && r.removedNodes.length) {
          pruneDialogStack();
        }
      }
    }
  });
  observer.observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["open"],
  });
}

function topOpenDialog() {
  pruneDialogStack();
  if (dialogStack.length) return dialogStack[dialogStack.length - 1];
  return [...document.querySelectorAll("dialog[open]")].at(-1) || null;
}

function fallbackRouteForHash(hash) {
  if (/^dojo(?:\/|$)/.test(hash)) return "practice";
  if (/^kana-lab(?:\/|$)/.test(hash)) return "kana";
  if (/^(?:lesson|listen|point|flash\/lesson)(?:\/|$)/.test(hash)) return "lessons";
  if (/^topic(?:\/|$)/.test(hash)) return "topics";
  if (/^(?:flash|quiz|train)(?:\/|$)/.test(hash)) return "practice";
  return "home";
}

export function handleBackNavigation({ canGoBack = false } = {}) {
  const modal = topOpenDialog();
  if (modal) {
    const modalResults = modal.querySelector(
      '.lex[data-view="detail"] [data-lex="results"]',
    );
    if (modalResults) modalResults.click();
    else modal.close();
    return;
  }

  const pageResults = document.querySelector(
    'main .lex[data-view="detail"] [data-lex="results"]',
  );
  if (pageResults) {
    pageResults.click();
    return;
  }

  const openPad = document.querySelector(".romaji-pad:not([hidden])");
  if (openPad) {
    const collapseBtn = openPad.querySelector('button[value="收起"]');
    if (collapseBtn) collapseBtn.click();
    else {
      openPad.hidden = true;
      openPad.setAttribute("aria-hidden", "true");
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    }
    return;
  }

  if (document.querySelector(".detail-pane:not([hidden])")) {
    document.querySelector('.detail-pane [data-do="clear-line"]')?.click();
    return;
  }

  const expandedGloss = document.querySelector(".glossary.expanded");
  if (expandedGloss) {
    expandedGloss.classList.remove("expanded");
    return;
  }

  const cleanHash = (location.hash || "").replace(/^#\/?/, "");
  if (!cleanHash || cleanHash === "home") {
    App.minimizeApp();
    return;
  }

  if (canGoBack) {
    history.back();
    return;
  }

  const viewBack = document.querySelector(
    'main .lab-back, main .practice-bar .back, main .study-bar button[aria-label^="返回"], main .narrow > .back',
  );
  if (viewBack instanceof HTMLElement) {
    viewBack.click();
    return;
  }
  location.hash = fallbackRouteForHash(cleanHash);
}

function bindBackButton() {
  if (backBound) return;
  backBound = true;
  trackDialogStack();
  App.addListener("backButton", handleBackNavigation);
}

function setupOfflineLookup() {
  const dictionary = registerPlugin("OfflineDictionary");
  function nativeLookup(params) {
    const steps = plan(new URL("https://localhost/?" + params));
    return runAsync(steps, async (requests) => {
      const { rows } = await dictionary.read({ requests });
      return rows;
    });
  }

  let worker,
    seq = 0;
  const requests = new Map();
  const browserLookup = (params) =>
    new Promise((resolve, reject) => {
      if (!worker) {
        worker = new Worker("lookup-worker.js");
        worker.onmessage = ({ data }) => {
          if (!data) return;
          const { id, result, error } = data;
          const request = requests.get(id);
          if (!request) return;
          requests.delete(id);
          if (error) request.reject(Error(error));
          else request.resolve(result);
        };
        worker.onerror = () => {
          for (const request of requests.values())
            request.reject(Error("词库读取失败"));
          requests.clear();
          worker.terminate();
          worker = null;
        };
      }
      requests.set(++seq, { resolve, reject });
      worker.postMessage({ id: seq, params: String(params) });
    });

  window.offlineLookup =
    Capacitor.getPlatform() === "android" ? nativeLookup : browserLookup;
}

function isAuxKey(key) {
  return AUX_KEY_RE.test(key) && !PROGRESS_SLOT_RE.test(key);
}

function setupNativePreferencesMirror(progressPlugin, initialSnapshot) {
  if (mirrorBound) return;
  mirrorBound = true;
  const mirrored = Object.create(null);
  // Restore any persisted hiyori-* auxiliary preferences missing from WebView localStorage.
  for (const [key, val] of Object.entries(initialSnapshot || {})) {
    if (!isAuxKey(key) || typeof val !== "string") continue;
    mirrored[key] = val;
    try {
      if (localStorage.getItem(key) === null) localStorage.setItem(key, val);
    } catch {}
  }

  function flushAuxKeys() {
    const patch = {};
    let dirty = false;
    const seen = new Set(Object.keys(mirrored));
    for (const key of AUX_KNOWN_KEYS) seen.add(key);
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && isAuxKey(k)) seen.add(k);
      }
    } catch {}
    for (const key of seen) {
      if (!isAuxKey(key)) continue;
      let val = null;
      try {
        val = localStorage.getItem(key);
      } catch {}
      const prev = Object.prototype.hasOwnProperty.call(mirrored, key)
        ? mirrored[key]
        : null;
      if (val !== prev) {
        patch[key] = val;
        if (val === null) delete mirrored[key];
        else mirrored[key] = val;
        dirty = true;
      }
    }
    if (dirty) progressPlugin.write(patch).catch(() => {});
  }

  // Persist theme lock immediately so MainActivity.onCreate() reads it on next cold start.
  window.addEventListener("hiyori-theme", () => {
    let val = null;
    try {
      val = localStorage.getItem("hiyori-theme");
    } catch {}
    const prev = Object.prototype.hasOwnProperty.call(mirrored, "hiyori-theme")
      ? mirrored["hiyori-theme"]
      : null;
    if (val !== prev) {
      if (val === null) delete mirrored["hiyori-theme"];
      else mirrored["hiyori-theme"] = val;
      progressPlugin.write({ "hiyori-theme": val }).catch(() => {});
    }
  });

  const flushAll = () => {
    flushAuxKeys();
    try {
      window.studyStorage?.flush?.().catch?.(() => {});
      window.progress?.flush?.().catch?.(() => {});
    } catch {}
  };

  App.addListener("pause", flushAll);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) flushAll();
  });
  window.addEventListener("pagehide", flushAll);
}

export async function initMobilePreMount() {
  if (preMountDone) return;
  preMountDone = true;
  bindBackButton();
  setupOfflineLookup();
  // Mark mobile platform immediately so Vue views & progressStore initialize in mobile mode
  window.mobileUI = {
    setupRomajiPad,
    mount() {},
  };
  if (Capacitor.isNativePlatform()) {
    const progressPlugin = registerPlugin("StudyProgress");
    window.mobileSync = {
      async sync(host, pin, body) {
        const res = await progressPlugin.sync({ host, pin, body });
        return res.body;
      },
      async exportFile(filename, content) {
        const res = await progressPlugin.exportFile({
          filename: String(filename || "hiyori-progress.json"),
          content: String(content ?? ""),
        });
        return { saved: Boolean(res?.saved ?? true), filename: res?.filename };
      },
      async webdav(req) {
        const res = await progressPlugin.webdavRequest(req);
        return {
          status: Number(res?.status) || 500,
          text: typeof res?.text === "string" ? res.text : "",
        };
      },
      async saveWebDavCredentials(username, password) {
        const res = await progressPlugin.saveWebDavCredentials({
          username: String(username ?? ""),
          password: String(password ?? ""),
        });
        return { saved: Boolean(res?.saved ?? true) };
      },
      async loadWebDavCredentials() {
        const res = await progressPlugin.loadWebDavCredentials();
        return {
          hasCredentials: Boolean(res?.hasCredentials),
          username: typeof res?.username === "string" ? res.username : "",
        };
      },
      async clearWebDavCredentials() {
        const res = await progressPlugin.clearWebDavCredentials();
        return { cleared: Boolean(res?.cleared ?? true) };
      },
    };
    try {
      const initialSnapshot = await progressPlugin.load();
      setupNativePreferencesMirror(progressPlugin, initialSnapshot);
      window.studyStorage = await nativeProgress(
        {
          load: async () => initialSnapshot,
          write: (changes) => progressPlugin.write(changes),
        },
        localStorage,
      );
    } catch {
      // Never fall back to a stale WebView copy if the native read failed.
      window.studyStorage = {
        getItem() {
          throw Error("进度读取失败");
        },
      };
    }
  }
}

export async function initMobilePostMount() {
  if (postMountDone) return;
  postMountDone = true;
  await import("./offline");
  const [, { syncBackground }] = await Promise.all([
    import("./reminder"),
    import("./feedback"),
  ]);

  window.mobileUI = {
    setupRomajiPad,
    mount() {
      syncBackground();
    },
  };
}
