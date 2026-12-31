import { Capacitor, registerPlugin } from "@capacitor/core";
import {
  clampPlaybackSpeed,
  dailyFiles,
  grammarGuideFiles,
  lessonFiles,
} from "./lesson";
const plugin = registerPlugin("CourseAudio");
import { audioIndex } from "./audio-index";
const HOST_KEY = "hiyori-lan-host";
const LEGACY_HOST_KEY = "macHost";

function safeStorageGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}

function safeStorageRemove(key) {
  try {
    localStorage.removeItem(key);
  } catch {}
}

// Strict RFC1918 + loopback 127/8 check aligned with desktop & CourseAudio.java
function isLanIpv4(value) {
  const parts = String(value || "").trim().split(".");
  if (parts.length !== 4) return false;
  const nums = parts.map((p) => (/^[0-9]{1,3}$/.test(p) ? Number(p) : -1));
  if (nums.some((n) => n < 0 || n > 255)) return false;
  const [a, b] = nums;
  return (
    a === 10 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a === 127
  );
}

function formatDownloadError(error, wasCancelled) {
  const code = String(error?.code || "");
  const msg = String(error?.message || "");
  if (wasCancelled || code === "CANCELLED" || msg.includes("已取消")) {
    return "已取消下载，已完成片段已保留，可随时继续续传";
  }
  if (code === "NON_LOCAL_HOST" || msg.includes("非局域网")) {
    return "非局域网地址：请输入与电脑同一 Wi-Fi 下的局域网 IP（如 192.168.x.x 或 10.x.x.x）";
  }
  if (code === "BAD_PIN" || msg.includes("配对码")) {
    return "配对码错误或缺少该声线音频：请核对电脑端显示的 8 位数字配对码";
  }
  if (code === "NO_SPACE" || msg.includes("存储空间")) {
    return "存储空间不足：请清理手机可用空间后再继续下载";
  }
  if (code === "TIMEOUT" || msg.includes("超时") || msg.includes("无法连接")) {
    return "局域网连接超时：请确认与电脑在同一 Wi-Fi、电脑未息屏且共享保持开启";
  }
  return msg || "局域网下载失败，请检查电脑共享、配对码及网络后重试";
}

const { source, available, ready, files, clear } = audioIndex(
  window.bundledAudio,
  () => Capacitor.isNativePlatform() ? plugin.list() : Promise.resolve({}),
  path => Capacitor.convertFileSrc(path),
);
window.mobileAudio = {
  source,
  setSpeed(rate) {
    if (!Capacitor.isNativePlatform()) return Promise.resolve(false);
    const speed = clampPlaybackSpeed(rate, NaN);
    if (!Number.isFinite(speed)) {
      return Promise.resolve(false);
    }
    return plugin
      .setSpeed({ speed })
      .then((res) => Boolean(res?.updated))
      .catch(() => false);
  },
  yieldFocus() {
    if (!Capacitor.isNativePlatform()) return Promise.resolve(false);
    resetPlayer();
    return plugin
      .yieldFocus()
      .then((res) => Boolean(res?.yielded))
      .catch(() => false);
  },
};
window.addEventListener("hiyori-speed", (event) => {
  const next = event?.detail?.speed ?? event?.detail;
  window.mobileAudio?.setSpeed?.(next);
});
window.addEventListener("hiyori-shadowing", (event) => {
  const active = Boolean(event?.detail?.enabled ?? event?.detail);
  if (active) window.mobileAudio?.yieldFocus?.();
});
document.addEventListener(
  "click",
  (event) => {
    if (!(event.target instanceof Element)) return;
    if (event.target.closest('[data-shortcut="shadow-toggle"]')) {
      window.mobileAudio?.yieldFocus?.();
    }
  },
  true,
);

let busy = false;
let previousFocus = null;
const dialog = document.createElement("dialog");
dialog.id = "downloads";
dialog.setAttribute("aria-label", "离线课程与提醒");
dialog.setAttribute("aria-modal", "true");
const closeSvg = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5"/></svg>';
dialog.innerHTML = `<div class="voice-title"><h2>离线课程</h2><button type="button" aria-label="关闭" class="voice-close">${closeSvg}</button></div>
<div id="reminder"></div>
<div class="pair"><input aria-label="电脑局域网地址" placeholder="电脑局域网 IP" autocomplete="off"><input aria-label="配对码" placeholder="配对码" maxlength="8" inputmode="numeric" autocomplete="off"></div>
<p role="status" aria-live="polite"></p><div class="packages"></div>`;
document.body.append(dialog);
const [host, pin] = dialog.querySelectorAll("input");
host.value = safeStorageGet(HOST_KEY) || safeStorageGet(LEGACY_HOST_KEY) || "";
const status = dialog.querySelector("p");
const rows = dialog.querySelector(".packages");
dialog.querySelector("button").onclick = () => dialog.close();
dialog.onclose = () => {
  cancel = true;
  if (busy && Capacitor.isNativePlatform()) {
    plugin.cancel?.().catch(() => {});
  } else {
    rows.replaceChildren();
  }
  const restore = previousFocus;
  previousFocus = null;
  if (restore && restore.isConnected) {
    try {
      restore.focus({ preventScroll: true });
    } catch {}
  }
};
let cancel = false;
function show(notice = "") {
  rows.replaceChildren();
  const previewStage = typeof isPreviewStage === "function" ? isPreviewStage(stage) : stage > 0;
  const pairBox = dialog.querySelector(".pair");
  if (pairBox) pairBox.hidden = previewStage;
  if (previewStage) {
    status.textContent = `${STAGES[stage]} 当前为预览阶段，暂未内置或开放离线音频包；可切回 N5 下载正式语音包。`;
    return;
  }
  status.textContent = notice;
  const groups = inStage("l", stage).map((id, j) => [
    STAGES[stage] + " · " + pad(j + 1) + " " + LESSONS[id][0],
    lessonFiles(id),
  ]);
  if (!stage) {
    groups.unshift(
      [
        "五十音",
        kana.flat().map((k) => voiceSource(k.id, voices.reader).split("?")[0]),
      ],
      [
        "语法手账与每日一句",
        [...new Set([...grammarGuideFiles(), ...dailyFiles()])],
      ],
    );
  }
  for (const [title, paths] of groups) {
    const missing = paths.filter((path) => !available(path));
    const row = document.createElement("div");
    const label = document.createElement("span");
    const action = document.createElement("button");
    const saved = paths.filter((path) => files[path]);
    label.textContent = title;
    row.append(label, action);
    action.className = "btn";
    action.textContent = missing.length
      ? "下载 " + (paths.length - missing.length) + "/" + paths.length
      : saved.length
        ? "已下载"
        : "已内置";
    action.disabled = busy || (!missing.length && !saved.length);
    action.onclick = async () => {
      if (busy) return;
      const cleanHost = host.value.trim();
      const cleanPin = pin.value.trim();
      if (!missing.length) {
        if (action.dataset.confirmDelete !== "1") {
          action.dataset.confirmDelete = "1";
          action.textContent = "确认删除？";
          status.textContent = "再次点击将删除本课下载的音频（共用音频会保留）";
          setTimeout(() => {
            if (action.dataset.confirmDelete === "1") {
              delete action.dataset.confirmDelete;
              action.textContent = "已下载";
            }
          }, 3500);
          return;
        }
        delete action.dataset.confirmDelete;
      } else if (!cleanHost || !isLanIpv4(cleanHost)) {
        status.textContent =
          "非局域网地址：请输入与电脑同一 Wi-Fi 下的局域网 IP（如 192.168.x.x 或 10.x.x.x）";
        return;
      } else if (!/^[0-9]{8}$/.test(cleanPin)) {
        status.textContent = "配对码格式有误：请输入电脑端显示的 8 位数字配对码";
        return;
      }
      busy = true;
      cancel = false;
      status.textContent = "";
      action.setAttribute("aria-busy", "true");
      let nextNotice = "";
      try {
        if (!missing.length) {
          for (const path of saved) {
            if (
              groups.some(
                ([_, other]) =>
                  other !== paths &&
                  other.includes(path) &&
                  other.some((p) => p !== path && Boolean(files[p])),
              )
            )
              continue;
            await plugin.remove({ path });
            delete files[path];
          }
        } else {
          safeStorageSet(HOST_KEY, cleanHost);
          safeStorageRemove(LEGACY_HOST_KEY);
          let count = paths.length - missing.length;
          for (const path of missing) {
            if (cancel) {
              nextNotice = "已取消下载，已完成片段已保留，可随时继续续传";
              break;
            }
            action.textContent = ++count + " / " + paths.length;
            files[path] = (
              await plugin.download({
                path,
                host: cleanHost,
                pin: cleanPin,
              })
            ).file;
          }
        }
      } catch (e) {
        nextNotice = formatDownloadError(e, cancel);
      } finally {
        busy = false;
        action.removeAttribute("aria-busy");
        if (dialog.open) show(nextNotice);
        else rows.replaceChildren();
      }
    };
    rows.append(row);
  }
}
const button = document.createElement("button");
button.className = "level";
button.setAttribute("aria-label", "离线课程与提醒");
button.innerHTML =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg>';
button.onclick = async () => {
  previousFocus =
    document.activeElement instanceof HTMLElement ? document.activeElement : null;
  try { await ready(); } catch { previousFocus = null; return toast("无法读取下载列表，请重试"); }
  show();
  dialog.showModal();
  dialog.querySelector("button").focus({ preventScroll: true });
};
document.querySelector(".account")?.append(button);

let poll;
let listeningActive = false;

function stopPoll() {
  if (poll !== undefined) {
    clearInterval(poll);
    poll = undefined;
  }
}

function startPoll() {
  stopPoll();
  if (!document.hidden && listeningActive && Capacitor.isNativePlatform()) {
    poll = setInterval(refreshPlayer, 900);
  }
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    stopPoll();
    if (!busy && !dialog.open) {
      clear();
      rows.replaceChildren();
    }
  } else if (listeningActive) {
    void refreshPlayer();
    startPoll();
  }
});

function resetPlayer() {
  listeningActive = false;
  stopPoll();
  document.querySelector(".screen-listen")?.replaceChildren("锁屏连播");
}
window.mobileAudio.stop = () => {
  if (Capacitor.isNativePlatform()) plugin.stop().catch(() => {});
  resetPlayer();
};
async function refreshPlayer() {
  if (document.hidden || !Capacitor.isNativePlatform()) return;
  try {
    if ((await plugin.status()).active) {
      listeningActive = true;
      document.querySelector(".screen-listen")?.replaceChildren("停止锁屏连播");
    } else resetPlayer();
  } catch {
    resetPlayer();
  }
}
document.addEventListener("click", async (e) => {
  if (!(e.target instanceof Element) || !e.target.closest(".screen-listen")) return;
  if (!Capacitor.isNativePlatform()) return;
  const session = listening;
  try {
    if ((await plugin.status()).active) return window.mobileAudio.stop();
  } catch {
    return resetPlayer();
  }
  if (!session || listening !== session) return;
  if (typeof isPreviewClip === "function" && listening.ids.some((id) => isPreviewClip(id))) {
    return toast("该预览课程暂未内置配音");
  }
  const clips = listening.ids.map(
    (id) => voiceSource(id, voiceFor(id)).split("?")[0],
  );
  if (!clips.every(available)) {
    try { await ready(); } catch { return toast("无法读取下载列表，请重试"); }
  }
  if (listening !== session) return;
  if (!clips.every(available)) return toast("请先下载当前声线的课程音频");
  stopSound();
  try {
    await plugin.listen({
      clips,
      index: listening.index,
      title: Array.from(document.querySelectorAll(".ear-heading h2"))
        .map((el) => {
          const copy = el.cloneNode(true);
          copy.querySelectorAll("rt").forEach((rt) => rt.remove());
          return copy.textContent;
        })
        .join(""),
      speed: clampPlaybackSpeed(listening.slow ? 0.75 : voices.speed, 1),
      volume: voices.volume / 100,
    });
    listeningActive = true;
    startPoll();
  } catch (error) {
    toast(error?.message || "无法开启锁屏连播");
  }
});
