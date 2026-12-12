import { LocalNotifications as notifications } from "@capacitor/local-notifications";
const id = 501;
const row = document.querySelector("#reminder");
row.innerHTML =
  '<label for="daily-time">每日提醒</label><input type="time" id="daily-time"><button class="btn">开启</button>';
const time = row.querySelector("input");
const toggle = row.querySelector("button");
let enabled = false;
function render(value) {
  enabled = value;
  toggle.textContent = value ? "关闭" : "开启";
  time.disabled = value;
}
time.value = localStorage.getItem("dailyTime") || "20:00";
notifications
  .getPending()
  .then((result) => render(result.notifications.some((n) => n.id === id)));
toggle.onclick = async () => {
  toggle.disabled = true;
  const status = row.parentNode.querySelector("p");
  status.textContent = "";
  try {
    if (enabled) {
      await notifications.cancel({ notifications: [{ id }] });
      render(false);
      return;
    }
    if (!time.value) return time.focus();
    if ((await notifications.requestPermissions()).display !== "granted") {
      status.textContent = "请在系统设置中允许通知";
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
    localStorage.setItem("dailyTime", time.value);
    render(true);
  } catch {
    status.textContent = "提醒设置失败，请检查通知权限";
  } finally {
    toggle.disabled = false;
  }
};
