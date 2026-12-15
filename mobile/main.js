import { App } from "@capacitor/app";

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

import { Capacitor, registerPlugin } from "@capacitor/core";
import { plan } from "../scripts/search.cjs";
import { runAsync } from "../scripts/lookup.cjs";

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
window.offlineLookup = Capacitor.getPlatform() === "android" ? nativeLookup : browserLookup;
import "./offline";
import "./reminder";
import { refresh } from "./shell";
import { layout } from "./study";
import { syncBackground } from "./feedback";
import { setupRomajiPad } from "./romaji-pad";

window.mobileUI = {
  setupRomajiPad,
  mount() {
    refresh();
    layout();
    syncBackground();
  },
};

import { nativeProgress } from "./progress";

async function start() {
  if (Capacitor.isNativePlatform()) {
    try {
      window.studyStorage = await nativeProgress(registerPlugin("StudyProgress"), localStorage);
    } catch {
      // Never fall back to a stale WebView copy if the native read failed.
      window.studyStorage = { getItem() { throw Error("进度读取失败"); } };
    }
  }
  for (const src of ["app.js", "data/touch.js"]) {
    const script = document.createElement("script");
    script.async = false;
    script.src = src;
    document.head.append(script);
  }
}
start();
