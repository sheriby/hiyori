import { Capacitor, registerPlugin } from "@capacitor/core";
import { dailyFiles, grammarGuideFiles, lessonFiles } from "./lesson";
const plugin = registerPlugin("CourseAudio");
import { audioIndex } from "./audio-index";
const HOST_KEY = "hiyori-lan-host";
const LEGACY_HOST_KEY = "macHost";
const { source, available, ready, files, clear } = audioIndex(
  window.bundledAudio,
  () => Capacitor.isNativePlatform() ? plugin.list() : Promise.resolve({}),
  path => Capacitor.convertFileSrc(path),
);
window.mobileAudio = { source };
let busy = false;
const dialog = document.createElement("dialog");
dialog.id = "downloads";
const closeSvg = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5"/></svg>';
dialog.innerHTML = `<div class="voice-title"><h2>离线课程</h2><button type="button" aria-label="关闭" class="voice-close">${closeSvg}</button></div>
<div id="reminder"></div>
<div class="pair"><input aria-label="Mac 局域网地址" placeholder="Mac 局域网 IP" autocomplete="off"><input aria-label="配对码" placeholder="配对码" maxlength="8" inputmode="numeric" autocomplete="off"></div>
<p role="status"></p><div class="packages"></div>`;
document.body.append(dialog);
const [host, pin] = dialog.querySelectorAll("input");
host.value = localStorage.getItem(HOST_KEY) || localStorage.getItem(LEGACY_HOST_KEY) || "";
const status = dialog.querySelector("p");
const rows = dialog.querySelector(".packages");
dialog.querySelector("button").onclick = () => dialog.close();
dialog.onclose = () => {
  cancel = true;
  if (busy && Capacitor.isNativePlatform()) {
    plugin.cancel?.().catch(() => {});
  }
};
let cancel = false;
function show() {
  rows.replaceChildren();
  const previewStage = typeof isPreviewStage === "function" ? isPreviewStage(stage) : stage > 0;
  const pairBox = dialog.querySelector(".pair");
  if (pairBox) pairBox.hidden = previewStage;
  if (previewStage) {
    status.textContent = `${STAGES[stage]} 当前为预览阶段，暂未内置或开放离线音频包；可切回 N5 下载正式语音包。`;
    return;
  }
  status.textContent = "";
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
      if (!missing.length) {
        if (!confirm("删除本课下载的音频？共用音频会保留。")) return;
      } else if (!host.value.trim() || pin.value.trim().length !== 8) {
        status.textContent = "请输入 Mac 地址和 8 位配对码";
        return;
      }
      busy = true;
      cancel = false;
      status.textContent = "";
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
          const cleanHost = host.value.trim();
          try {
            localStorage.setItem(HOST_KEY, cleanHost);
            localStorage.removeItem(LEGACY_HOST_KEY);
          } catch {}
          let count = paths.length - missing.length;
          for (const path of missing) {
            if (cancel) break;
            action.textContent = ++count + " / " + paths.length;
            files[path] = (
              await plugin.download({
                path,
                host: cleanHost,
                pin: pin.value.trim(),
              })
            ).file;
          }
        }
      } catch (e) {
        if (!cancel) status.textContent = e?.message || "操作失败，请重试";
      } finally {
        busy = false;
        show();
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
  try { await ready(); } catch { return toast("无法读取下载列表，请重试"); }
  show();
  dialog.showModal();
  dialog.querySelector("button").focus();
};
document.querySelector(".account")?.append(button);

document.addEventListener("visibilitychange", () => {
  if (document.hidden && !busy && !dialog.open) {
    clear();
    rows.replaceChildren();
  }
});
let poll;
function resetPlayer() {
  clearInterval(poll);
  poll = undefined;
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
      speed: listening.slow ? 0.75 : voices.speed,
      volume: voices.volume / 100,
    });
    clearInterval(poll);
    poll = setInterval(refreshPlayer, 900);
  } catch (error) {
    toast(error?.message || "无法开启锁屏连播");
  }
});
