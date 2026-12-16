import { App } from "@capacitor/app";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { plan } from "../scripts/search.cjs";
import { runAsync } from "../scripts/lookup.cjs";
import { nativeProgress } from "./progress";
import { setupRomajiPad } from "./romaji-pad";

let backBound = false;

function bindBackButton() {
  if (backBound) return;
  backBound = true;
  App.addListener("backButton", ({ canGoBack }) => {
    const modal =
      document.querySelector("dialog[open]:last-of-type") ||
      [...document.querySelectorAll("dialog[open]")].at(-1);
    const results = (modal || document).querySelector(
      '.lex[data-view="detail"] [data-lex="results"]',
    );
    if (results) results.click();
    else if (modal) modal.close();
    else if (document.querySelector(".detail-pane:not([hidden])"))
      document.querySelector('.detail-pane [data-do="clear-line"]')?.click();
    else if (document.querySelector(".glossary.expanded"))
      document.querySelector(".glossary.expanded").classList.remove("expanded");
    else if (location.hash === "#home" || !location.hash) App.minimizeApp();
    else if (canGoBack) history.back();
    else location.hash = "home";
  });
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
        worker.onmessage = ({ data: { id, result, error } }) => {
          const request = requests.get(id);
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

export async function initMobilePreMount() {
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
    };
    try {
      window.studyStorage = await nativeProgress(
        progressPlugin,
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
  await import("./offline");
  await import("./reminder");
  const { syncBackground } = await import("./feedback");

  window.mobileUI = {
    setupRomajiPad,
    mount() {
      syncBackground();
    },
  };
}
