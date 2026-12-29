import { Capacitor } from "@capacitor/core";
import { LocalNotifications as notifications } from "@capacitor/local-notifications";
const id = 501;
const TIME_KEY = "hiyori-daily-time";
const LEGACY_TIME_KEY = "dailyTime";

function safeGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}

function safeRemove(key) {
  try {
    localStorage.removeItem(key);
  } catch {}
}

const row = document.querySelector("#reminder");
if (row) {
  row.innerHTML =
    '<label for="daily-time">每日提醒</label><input type="time" id="daily-time"><button type="button" class="btn">开启</button>';
  const time = row.querySelector("input");
  const toggle = row.querySelector("button");
  let enabled = false;
  function render(value) {
    enabled = value;
    toggle.textContent = value ? "关闭" : "开启";
    time.disabled = value;
  }
  time.value = safeGet(TIME_KEY) || safeGet(LEGACY_TIME_KEY) || "20:00";
  if (!Capacitor.isNativePlatform()) {
    row.hidden = true;
  } else {
    notifications
      .getPending()
      .then((result) => render(result.notifications.some((n) => n.id === id)))
      .catch(() => render(false));
    toggle.onclick = async () => {
      toggle.disabled = true;
      const status = row.parentNode?.querySelector("p");
      if (status) status.textContent = "";
      try {
        if (enabled) {
          await notifications.cancel({ notifications: [{ id }] });
          render(false);
          return;
        }
        if (!time.value) return time.focus();
        if ((await notifications.requestPermissions()).display !== "granted") {
          if (status) status.textContent = "请在系统设置中允许通知";
          return;
        }
        const [hour, minute] = time.value.split(":").map(Number);
        await notifications.schedule({
          notifications: [
            {
              id,
              title: "hiyori",
              isExactNotification: false,
              body: "今天也来听一段日语吧。",
              schedule: { on: { hour, minute }, repeats: true },
            },
          ],
        });
        safeSet(TIME_KEY, time.value);
        safeRemove(LEGACY_TIME_KEY);
        render(true);
      } catch {
        if (status) status.textContent = "提醒设置失败，请检查通知权限";
      } finally {
        toggle.disabled = false;
      }
    };
  }
}
