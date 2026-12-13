import type { openProgress } from "./progress";

export function showBackups(dialog: HTMLDialogElement, store: ReturnType<typeof openProgress>, notify: (msg: string) => void) {
  dialog.innerHTML = '<div class="voice-title"><h2>进度备份</h2><button class="voice-close" aria-label="关闭">×</button></div>';
  dialog.querySelector("button")!.onclick = () => dialog.close();
  function action(label: string, run: () => boolean) {
    const button = document.createElement("button");
    button.textContent = label;
    button.onclick = () => {
      if (run()) dialog.close();
      else button.textContent = store.conflict ? "进度已变更，请刷新" : "操作失败，请检查存储空间";
    };
    dialog.append(button);
  }
  if (!store.readOnly) action("备份到本机", () => {
    if (store.backupTime("manual") && !confirm("替换本机的手动备份？")) return true;
    if (!store.backup()) return false;
    store.flush().then(() => notify("进度已备份到本机"), () => notify("备份写入失败"));
    return true;
  });
  for (const slot of ["manual", "previous"] as const) {
    const time = store.backupTime(slot);
    if (!time) continue;
    const name = slot === "manual" ? "手动备份" : "上次保存";
    action("恢复" + name + " · " + new Date(time).toLocaleString(), () => {
      if (!confirm("用" + name + "替换当前进度？")) return true;
      if (!store.restore(slot)) return false;
      store.flush().then(() => location.reload(), () => notify("恢复失败，请重新打开应用"));
      return true;
    });
  }
  if (dialog.childElementCount === 1) dialog.append("进度只读，暂无可恢复的备份");
  dialog.showModal();
}
