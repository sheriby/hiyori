<script setup>
import { onBeforeUnmount, ref, watch } from "vue";
import AppIcon from "./AppIcon.vue";
import {
  platformMobileRef,
  progress,
  studyTimes,
  timeKey,
  toast,
  uiState,
} from "../stores/useAppStore.ts";

const dialogRef = ref(null);
const fileInputRef = ref(null);
const actions = ref([]);

const lanActive = ref(false);
const lanHosts = ref([]);
const lanPin = ref("");
const lanRevision = ref(0);
const lanBusy = ref(false);
const lanMessage = ref("");
const lanError = ref("");

const phoneHost = ref("");
const phonePin = ref("");
let pollTimer = null;
const revKey = "hiyori-lan-rev";

function savedRevision() {
  try { return Number(sessionStorage.getItem(revKey) || 0) || 0; } catch { return 0; }
}
function rememberRevision(rev) {
  lanRevision.value = rev;
  try { sessionStorage.setItem(revKey, String(rev)); } catch {}
}

function formatPin(pin) {
  return pin && pin.length === 8 ? `${pin.slice(0, 4)} ${pin.slice(4)}` : pin;
}

function stopPolling() {
  if (pollTimer != null) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

function buildActions() {
  if (!progress) return [];
  const list = [];
  if (!progress.readOnly) {
    list.push({
      key: "backup",
      label: "备份到本机",
      run() {
        if (progress.backupTime("manual") && !confirm("替换本机的手动备份？"))
          return true;
        if (!progress.backup()) return false;
        progress.flush().then(
          () => toast("进度已备份到本机"),
          () => toast("备份写入失败"),
        );
        return true;
      },
    });
  }
  for (const slot of ["manual", "previous"]) {
    const time = progress.backupTime(slot);
    if (!time) continue;
    const name = slot === "manual" ? "手动备份" : "上次保存";
    list.push({
      key: slot,
      label: "恢复" + name + " · " + new Date(time).toLocaleString(),
      run() {
        if (!confirm("用" + name + "替换当前进度？")) return true;
        if (!progress.restore(slot)) return false;
        progress.flush().then(
          () => location.reload(),
          () => toast("恢复失败，请重新打开应用"),
        );
        return true;
      },
    });
  }
  return list;
}

async function applyMergedSnapshot(progressRaw, incomingStudyTimes, successMsg) {
  if (!progress || progress.readOnly) {
    throw Error("当前进度为只读状态，请先恢复备份");
  }
  if (incomingStudyTimes && typeof incomingStudyTimes === "object") {
    const mergedTimes = HiyoriCore.mergeStudyTimes(studyTimes, incomingStudyTimes);
    try {
      localStorage.setItem(timeKey, JSON.stringify(mergedTimes));
    } catch {}
  }
  const mergedRaw = progress.importMerged(progressRaw);
  if (!mergedRaw) {
    throw Error(
      progress.conflict
        ? "进度在其他页面已变更，请刷新后重试"
        : "进度数据校验失败，未做更改",
    );
  }
  await progress.flush();
  toast(successMsg);
  setTimeout(() => location.reload(), 320);
}

async function pollLanSync() {
  if (!lanActive.value || platformMobileRef.value) return;
  try {
    const res = await fetch(`/api/sync/lan?since=${lanRevision.value}`);
    if (!res.ok) return;
    const data = await res.json();
    if (!data.active) {
      lanActive.value = false;
      lanMessage.value = "局域网同步已超时关闭";
      stopPolling();
      return;
    }
    if (data.snapshot?.progressRaw) {
      stopPolling();
      rememberRevision(data.revision || lanRevision.value);
      lanMessage.value = "已收到手机进度，正在合并…";
      await applyMergedSnapshot(
        data.snapshot.progressRaw,
        data.snapshot.studyTimes,
        "已与手机完成双向同步",
      );
    }
  } catch {
    // Transient network poll failure; try again on next tick.
  }
}

function startPolling() {
  stopPolling();
  pollTimer = setInterval(() => {
    void pollLanSync();
  }, 1500);
}

async function refreshDesktopLanStatus() {
  if (platformMobileRef.value) return;
  try {
    const knownRev = lanRevision.value || savedRevision();
    const res = await fetch(`/api/sync/lan?since=${knownRev}`);
    if (!res.ok) return;
    const data = await res.json();
    lanActive.value = Boolean(data.active);
    if (data.active) {
      lanHosts.value = data.hosts || [];
      lanPin.value = data.pin || "";
      if (data.snapshot?.progressRaw && data.syncedCount > 0 && knownRev > 0) {
        rememberRevision(data.revision);
        await applyMergedSnapshot(
          data.snapshot.progressRaw,
          data.snapshot.studyTimes,
          "已与手机完成双向同步",
        );
        return;
      }
      rememberRevision(data.revision || 1);
      lanMessage.value = data.syncedCount
        ? `已同步 ${data.syncedCount} 次，等待下次连接…`
        : "等待手机连接（15 分钟无操作自动关闭）";
      startPolling();
    }
  } catch {
    // Static preview without server.cjs; hide errors quietly.
  }
}

async function startDesktopLanSync() {
  if (!progress || progress.readOnly || lanBusy.value) return;
  const progressRaw = progress.exportRaw();
  if (!progressRaw) {
    lanError.value = "无法读取当前学习进度";
    return;
  }
  lanBusy.value = true;
  lanError.value = "";
  try {
    const res = await fetch("/api/sync/lan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "start",
        progressRaw,
        studyTimes,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw Error(data.error || "无法开启局域网同步");
    }
    lanActive.value = true;
    lanHosts.value = data.hosts || [];
    lanPin.value = data.pin || "";
    rememberRevision(data.revision || 1);
    lanMessage.value = "等待手机连接（15 分钟无操作自动关闭）";
    startPolling();
  } catch (err) {
    lanError.value = err?.message || "开启失败，请确认由本地服务启动";
  } finally {
    lanBusy.value = false;
  }
}

async function stopDesktopLanSync() {
  lanBusy.value = true;
  lanError.value = "";
  stopPolling();
  try {
    await fetch("/api/sync/lan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "stop" }),
    });
    lanActive.value = false;
    lanPin.value = "";
    lanHosts.value = [];
    rememberRevision(0);
    lanMessage.value = "已关闭局域网同步";
  } catch {
    lanError.value = "关闭失败";
  } finally {
    lanBusy.value = false;
  }
}

async function runMobileLanSync() {
  if (!progress || progress.readOnly || lanBusy.value) return;
  const host = phoneHost.value.trim();
  const pin = phonePin.value.replace(/\s+/g, "");
  if (!/^[0-9]{1,3}(\.[0-9]{1,3}){3}$/.test(host) || !/^[0-9]{8}$/.test(pin)) {
    lanError.value = "请输入电脑局域网 IP 和 8 位配对码";
    return;
  }
  const progressRaw = progress.exportRaw();
  if (!progressRaw) {
    lanError.value = "无法读取当前学习进度";
    return;
  }
  lanBusy.value = true;
  lanError.value = "";
  lanMessage.value = "正在与电脑双向合并…";
  try {
    try {
      localStorage.setItem("macHost", host);
    } catch {}
    const payload = JSON.stringify({ progressRaw, studyTimes });
    let replyText = "";
    if (typeof window !== "undefined" && window.mobileSync?.sync) {
      replyText = await window.mobileSync.sync(host, pin, payload);
    } else {
      const res = await fetch(`http://${host}:5287/${pin}/api/sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
      });
      if (res.status === 404) {
        throw Error("配对码无效或电脑端尚未开启同步");
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw Error(err.error || `同步失败（HTTP ${res.status}）`);
      }
      replyText = await res.text();
    }
    const data = JSON.parse(replyText);
    if (!data?.progressRaw) throw Error("电脑返回数据异常");
    await applyMergedSnapshot(
      data.progressRaw,
      data.studyTimes,
      "双向同步完成",
    );
  } catch (err) {
    lanMessage.value = "";
    lanError.value =
      err?.message || "连接失败，请确认与电脑在同一 Wi-Fi 并已开启同步";
  } finally {
    lanBusy.value = false;
  }
}

function exportProgressFile() {
  if (!progress) return;
  const progressRaw = progress.exportRaw();
  if (!progressRaw) {
    toast("导出失败");
    return;
  }
  const bundle = {
    format: "hiyori-sync-v1",
    exportedAt: new Date().toISOString(),
    progressRaw,
    studyTimes,
  };
  const blob = new Blob([JSON.stringify(bundle, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const day = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `hiyori-progress-${day}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast("进度文件已导出");
}

function triggerImportFile() {
  fileInputRef.value?.click();
}

async function onImportFile(event) {
  const file = event.target.files?.[0];
  event.target.value = "";
  if (!file) return;
  lanError.value = "";
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const isEnvelope =
      parsed &&
      typeof parsed === "object" &&
      parsed.format === "hiyori-sync-v1" &&
      typeof parsed.progressRaw === "string";
    const incomingRaw = isEnvelope ? parsed.progressRaw : text;
    const incomingTimes = isEnvelope ? parsed.studyTimes : null;
    if (
      !confirm(
        "将导入文件与当前进度智能合并？（原进度会自动保留在「上次保存」中）",
      )
    ) {
      return;
    }
    await applyMergedSnapshot(incomingRaw, incomingTimes, "已合并导入的进度");
  } catch (err) {
    lanError.value = err?.message || "导入失败，请确认选择了有效的进度文件";
  }
}

watch(
  () => uiState.backupDialogOpen,
  (open) => {
    const d = dialogRef.value;
    if (!d) return;
    if (open) {
      actions.value = buildActions();
      lanError.value = "";
      if (platformMobileRef.value) {
        try {
          phoneHost.value = localStorage.getItem("macHost") || phoneHost.value;
        } catch {}
      } else {
        void refreshDesktopLanStatus();
      }
      if (!d.open) d.showModal();
    } else {
      stopPolling();
      if (d.open) d.close();
    }
  },
  { flush: "sync" },
);

onBeforeUnmount(stopPolling);

function invoke(item) {
  if (item.run()) {
    close();
  } else {
    item.label = progress?.conflict
      ? "进度已变更，请刷新"
      : "操作失败，请检查存储空间";
  }
}

function close() {
  stopPolling();
  uiState.backupDialogOpen = false;
  if (dialogRef.value?.open) dialogRef.value.close();
}

function onBackdrop(e) {
  if (e.target === dialogRef.value) close();
}

function onClose() {
  stopPolling();
  uiState.backupDialogOpen = false;
}
</script>

<template>
  <dialog
    id="backup-dialog"
    ref="dialogRef"
    aria-label="进度备份"
    @click="onBackdrop"
    @close="onClose"
  >
    <div class="voice-title">
      <h2>同步与备份</h2>
      <button
        type="button"
        class="voice-close"
        aria-label="关闭"
        @click="close"
      ><AppIcon name="close" /></button>
    </div>

    <div v-if="progress && !progress.readOnly" class="sync-section">
      <div class="sync-head">
        <strong>局域网双向同步</strong>
        <span>同 Wi-Fi 下自动合并电脑与手机新进度</span>
      </div>

      <template v-if="!platformMobileRef">
        <div v-if="lanActive" class="sync-card">
          <div class="sync-row">
            <span class="sync-label">电脑地址</span>
            <code class="sync-code">{{ lanHosts.join(" / ") || "127.0.0.1" }}</code>
          </div>
          <div class="sync-row">
            <span class="sync-label">配对码</span>
            <code class="sync-pin">{{ formatPin(lanPin) }}</code>
          </div>
          <p v-if="lanMessage" class="sync-status" role="status">{{ lanMessage }}</p>
          <button
            type="button"
            class="sync-btn"
            :disabled="lanBusy"
            @click="stopDesktopLanSync"
          >关闭局域网同步</button>
        </div>
        <button
          v-else
          type="button"
          class="sync-btn primary"
          :disabled="lanBusy"
          @click="startDesktopLanSync"
        >{{ lanBusy ? "正在开启…" : "开启局域网同步" }}</button>
      </template>

      <template v-else>
        <div class="sync-form">
          <input
            v-model="phoneHost"
            aria-label="电脑局域网 IP"
            placeholder="电脑局域网 IP"
            autocomplete="off"
          />
          <input
            v-model="phonePin"
            aria-label="8 位配对码"
            placeholder="8 位配对码"
            inputmode="numeric"
            maxlength="9"
            autocomplete="off"
          />
        </div>
        <button
          type="button"
          class="sync-btn primary"
          :disabled="lanBusy"
          @click="runMobileLanSync"
        >{{ lanBusy ? "正在同步…" : "与电脑双向同步" }}</button>
        <p v-if="lanMessage" class="sync-status" role="status">{{ lanMessage }}</p>
      </template>

      <p v-if="lanError" class="sync-error" role="alert">{{ lanError }}</p>
    </div>

    <div v-if="progress && !progress.readOnly" class="sync-files">
      <button type="button" class="sync-btn" @click="exportProgressFile">导出进度</button>
      <button type="button" class="sync-btn" @click="triggerImportFile">导入合并</button>
      <input
        ref="fileInputRef"
        type="file"
        accept="application/json,.json"
        hidden
        @change="onImportFile"
      />
    </div>

    <div v-if="progress && !progress.readOnly && actions.length" class="backup-divider"></div>

    <button
      v-for="item in actions"
      :key="item.key"
      type="button"
      @click="invoke(item)"
    >{{ item.label }}</button>
  </dialog>
</template>
