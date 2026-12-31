<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from "vue";
import AppIcon from "./AppIcon.vue";
import WebDavSyncSection from "./WebDavSyncSection.vue";
import { useDialogFocus } from "../composables/useDialogFocus.ts";
import { requestConfirm } from "../stores/useConfirmStore.ts";
import {
  applyCompanionFromProgress,
  platformMobileRef,
  progress,
  studyTimes,
  syncCompanionToProgress,
  timeKey,
  toast,
  uiState,
} from "../stores/useAppStore.ts";
import { platformAdapter } from "../platform/adapter.ts";
import { today } from "../utils/text.ts";

const MAX_IMPORT_BYTES = 4 * 1024 * 1024;
const LAN_HOST_KEY = "hiyori-lan-host";
const LEGACY_HOST_KEY = "macHost";
const REV_KEY = "hiyori-lan-rev";

interface BackupAction {
  key: string;
  label: string;
  run: () => Promise<boolean | null>;
}

const dialogRef = ref<HTMLDialogElement | null>(null);
const fileInputRef = ref<HTMLInputElement | null>(null);
const actions = ref<BackupAction[]>([]);
const {
  captureTrigger,
  focusInitial,
  onKeydown: onDialogKeydown,
  restoreFocus,
} = useDialogFocus(dialogRef, { initialFocusSelector: ".voice-close" });

const lanActive = ref(false);
const lanHosts = ref<string[]>([]);
const lanPort = ref(5287);
const lanPin = ref("");
const lanRevision = ref(0);
const lanBusy = ref(false);
const lanMessage = ref("");
const lanError = ref("");

const phoneHost = ref("");
const phonePin = ref("");
let pollTimer: ReturnType<typeof setInterval> | null = null;

function savedRevision() {
  try {
    return Number(sessionStorage.getItem(REV_KEY) || 0) || 0;
  } catch {
    return 0;
  }
}

function rememberRevision(rev: number) {
  lanRevision.value = rev;
  try {
    sessionStorage.setItem(REV_KEY, String(rev));
  } catch {}
}

function readSavedHost() {
  try {
    return (
      localStorage.getItem(LAN_HOST_KEY) ||
      localStorage.getItem(LEGACY_HOST_KEY) ||
      ""
    );
  } catch {
    return "";
  }
}

function saveLanHost(host: string) {
  try {
    localStorage.setItem(LAN_HOST_KEY, host);
    localStorage.removeItem(LEGACY_HOST_KEY);
  } catch {}
}

// Cross-platform LAN IP allowlist (aligned with Rust lan_sync.rs, Node lan-sync.cjs,
// and Android CourseAudio/StudyProgress): strictly RFC1918 (10/8, 172.16/12, 192.168/16)
// and loopback (127/8). Explicitly rejects CGNAT (100.64/10), APIPA (169.254/16), and public IPs.
function isValidLanHost(host: string) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return false;
  const o = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  if (o.some((n) => n < 0 || n > 255)) return false;
  if (o[0] === 10) return true;
  if (o[0] === 172 && o[1] >= 16 && o[1] <= 31) return true;
  if (o[0] === 192 && o[1] === 168) return true;
  if (o[0] === 127) return true;
  return false;
}

function formatPin(pin: string) {
  return pin && pin.length === 8 ? `${pin.slice(0, 4)} ${pin.slice(4)}` : pin;
}

function stopPolling() {
  if (pollTimer != null) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

function buildActions(): BackupAction[] {
  if (!progress) return [];
  const p = progress;
  const list: BackupAction[] = [];
  if (!p.readOnly) {
    list.push({
      key: "backup",
      label: "备份到本机",
      async run() {
        if (p.backupTime("manual")) {
          const ok = await requestConfirm({
            title: "替换手动备份",
            message: "本机已有一份手动备份，确定用当前学习进度覆盖它吗？",
            confirmText: "替换备份",
            cancelText: "取消",
          });
          if (!ok) return null;
        }
        syncCompanionToProgress();
        if (!p.backup()) return false;
        p.flush().then(
          () => toast("进度已备份到本机"),
          () => toast("备份写入失败"),
        );
        return true;
      },
    });
  }
  for (const slot of ["manual", "previous"]) {
    const time = p.backupTime(slot);
    if (!time) continue;
    const name = slot === "manual" ? "手动备份" : "上次保存";
    list.push({
      key: slot,
      label: "恢复" + name + " · " + new Date(time).toLocaleString(),
      async run() {
        const ok = await requestConfirm({
          title: "恢复" + name,
          message: `确定用「${name}」替换当前学习进度吗？替换前会保留自动快照。`,
          confirmText: "立即恢复",
          cancelText: "取消",
          danger: true,
        });
        if (!ok) return null;
        if (!p.restore(slot)) return false;
        try {
          const restoredRaw = p.exportRaw();
          const decoded = restoredRaw ? HiyoriCore.decodeProgress(restoredRaw) : null;
          if (decoded?.companion) applyCompanionFromProgress(decoded.companion);
        } catch {}
        p.flush().then(
          () => location.reload(),
          () => toast("恢复失败，请重新打开应用"),
        );
        return true;
      },
    });
  }
  return list;
}

function getWebDavLocalBundle() {
  if (!progress || progress.readOnly) return null;
  syncCompanionToProgress();
  const progressRaw = progress.exportRaw();
  if (!progressRaw) return null;
  return { progressRaw, studyTimes: { ...studyTimes } };
}

async function applyMergedSnapshot(
  progressRaw: string,
  incomingStudyTimes: Record<string, any> | null | undefined,
  successMsg: string,
  onCommitted?: () => void,
) {
  if (!progress || progress.readOnly) {
    throw Error("当前进度为只读状态，请先恢复备份");
  }
  syncCompanionToProgress();
  // 1. Validate and merge progress first before mutating studyTimes or revision.
  const mergedRaw = progress.importMerged(progressRaw);
  if (!mergedRaw) {
    throw Error(
      progress.conflict
        ? "进度在其他页面已变更，请刷新后重试"
        : "进度数据校验失败，未做更改",
    );
  }
  await progress.flush();

  // 1b. Apply merged companion stats & preferences (Dojo, KanaLab, daily ring, prefs).
  try {
    const mergedDecoded = HiyoriCore.decodeProgress(mergedRaw);
    if (mergedDecoded?.companion) {
      applyCompanionFromProgress(mergedDecoded.companion);
    }
  } catch {}

  // 2. Mutate shared reactive studyTimes in-place so pagehide cannot clobber merged totals.
  if (incomingStudyTimes && typeof incomingStudyTimes === "object") {
    const mergedTimes = HiyoriCore.mergeStudyTimes(
      studyTimes,
      incomingStudyTimes,
    );
    for (const k of Object.keys(studyTimes)) {
      if (!(k in mergedTimes)) delete studyTimes[k];
    }
    Object.assign(studyTimes, mergedTimes);
    try {
      localStorage.setItem(timeKey, JSON.stringify(studyTimes));
    } catch {}
  }

  // 3. Commit synced revision only after persistence succeeds.
  onCommitted?.();

  toast(successMsg);
  setTimeout(() => location.reload(), 320);
}

async function pollLanSync() {
  if (!lanActive.value || platformMobileRef.value) return;
  try {
    const data = await platformAdapter.lanSyncStatus(lanRevision.value);
    if (!data) return;
    if (!data.active) {
      lanActive.value = false;
      lanMessage.value = "局域网同步已超时或自动关闭";
      stopPolling();
      return;
    }
    if (data.snapshot?.progressRaw) {
      stopPolling();
      lanError.value = "";
      lanMessage.value = "已收到手机进度，正在合并…";
      try {
        await applyMergedSnapshot(
          data.snapshot.progressRaw,
          data.snapshot.studyTimes,
          "已与手机完成双向同步",
          () => rememberRevision(data.revision || lanRevision.value),
        );
      } catch (err: any) {
        lanMessage.value = "";
        lanError.value = err?.message || "合并手机进度失败，请刷新后重试";
      }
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
    const data = await platformAdapter.lanSyncStatus(knownRev);
    if (!data) return;
    lanActive.value = Boolean(data.active);
    if (data.active) {
      lanHosts.value = data.hosts || [];
      lanPort.value = data.port || 5287;
      lanPin.value = data.pin || "";
      if (data.snapshot?.progressRaw && (data.syncedCount ?? 0) > 0) {
        lanError.value = "";
        lanMessage.value = "检测到手机已同步的进度，正在合并…";
        try {
          await applyMergedSnapshot(
            data.snapshot.progressRaw,
            data.snapshot.studyTimes,
            "已与手机完成双向同步",
            () => rememberRevision(data.revision || knownRev),
          );
        } catch (err: any) {
          lanMessage.value = "";
          lanError.value = err?.message || "合并手机进度失败，请刷新后重试";
        }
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
  syncCompanionToProgress();
  const progressRaw = progress.exportRaw();
  if (!progressRaw) {
    lanError.value = "无法读取当前学习进度";
    return;
  }
  lanBusy.value = true;
  lanError.value = "";
  try {
    const data = await platformAdapter.lanSyncStart({
      progressRaw,
      studyTimes,
    });
    lanActive.value = true;
    lanHosts.value = data.hosts || [];
    lanPort.value = data.port || 5287;
    lanPin.value = data.pin || "";
    if (data.snapshot?.progressRaw && (data.syncedCount ?? 0) > 0) {
      lanMessage.value = "已检测到手机同步进度，正在合并…";
      await applyMergedSnapshot(
        data.snapshot.progressRaw,
        data.snapshot.studyTimes,
        "已与手机完成双向同步",
        () => rememberRevision(data.revision || 1),
      );
      return;
    }
    rememberRevision(data.revision || 1);
    lanMessage.value = "等待手机连接（15 分钟无操作自动关闭）";
    startPolling();
  } catch (err: any) {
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
    await platformAdapter.lanSyncStop();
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

async function copySyncText(text: string, label: string) {
  if (!text) return;
  try {
    await navigator.clipboard?.writeText(text);
    toast(`已复制${label}`);
  } catch {
    toast("复制失败，请手动抄写");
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
  if (!isValidLanHost(host)) {
    lanError.value = "仅支持局域网私有 IP 地址（如 192.168.x.x）";
    return;
  }
  syncCompanionToProgress();
  const progressRaw = progress.exportRaw();
  if (!progressRaw) {
    lanError.value = "无法读取当前学习进度";
    return;
  }
  lanBusy.value = true;
  lanError.value = "";
  lanMessage.value = "正在与电脑双向合并…";
  try {
    saveLanHost(host);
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
      if (res.status === 429) {
        const err = await res.json().catch(() => ({}));
        throw Error(err.error || "配对码错误次数过多，请稍后重试");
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
  } catch (err: any) {
    lanMessage.value = "";
    lanError.value =
      err?.message || "连接失败，请确认与电脑在同一 Wi-Fi 并已开启同步";
  } finally {
    lanBusy.value = false;
  }
}

async function exportProgressFile() {
  if (!progress) return;
  syncCompanionToProgress();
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
  const json = JSON.stringify(bundle, null, 2);
  const filename = `hiyori-progress-${today()}.json`;

  try {
    if (
      typeof window !== "undefined" &&
      typeof window.mobileSync?.exportFile === "function"
    ) {
      const res = await window.mobileSync.exportFile(filename, json);
      if (res?.saved) toast("进度文件已导出");
      return;
    }
    if (
      typeof window !== "undefined" &&
      typeof window.desktopExport?.exportFile === "function"
    ) {
      const res = await window.desktopExport.exportFile(filename, json);
      if (res?.saved) {
        toast(`进度文件已保存至下载目录：${res.filename || filename}`);
      }
      return;
    }
    const blob = new Blob([json], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("进度文件已导出");
  } catch (err: any) {
    lanError.value = err?.message || "导出进度文件失败";
  }
}

function triggerImportFile() {
  fileInputRef.value?.click();
}

async function onImportFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  lanError.value = "";
  if (file.size > MAX_IMPORT_BYTES) {
    lanError.value = "进度文件超过 4 MB 大小限制，已拒绝导入";
    return;
  }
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
    const ok = await requestConfirm({
      title: "合并导入进度",
      message: "将导入文件与当前进度智能合并？（原进度会自动保留在「上次保存」中）",
      confirmText: "合并导入",
      cancelText: "取消",
    });
    if (!ok) {
      return;
    }
    await applyMergedSnapshot(incomingRaw, incomingTimes, "已合并导入的进度");
  } catch (err: any) {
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
        phoneHost.value = readSavedHost() || phoneHost.value;
      } else {
        void refreshDesktopLanStatus();
      }
      if (!d.open) {
        captureTrigger();
        d.showModal();
      }
      nextTick(() => focusInitial());
    } else {
      stopPolling();
      if (d.open) {
        d.close();
        restoreFocus();
      }
    }
  },
  { flush: "sync" },
);

onBeforeUnmount(stopPolling);

async function invoke(item: BackupAction) {
  const result = await item.run();
  if (result === null) return;
  if (result) {
    close();
  } else {
    const msg = progress?.conflict
      ? "进度已变更，请刷新"
      : "操作失败，请检查存储空间";
    item.label = msg;
    lanError.value = msg;
  }
}

function close() {
  stopPolling();
  uiState.backupDialogOpen = false;
  if (dialogRef.value?.open) dialogRef.value.close();
  restoreFocus();
}

function onBackdrop(e: MouseEvent) {
  if (e.target === dialogRef.value) close();
}

function onClose() {
  stopPolling();
  uiState.backupDialogOpen = false;
  restoreFocus();
}
</script>

<template>
  <dialog
    id="backup-dialog"
    ref="dialogRef"
    tabindex="-1"
    aria-labelledby="backup-dialog-title"
    :aria-describedby="progress && !progress.readOnly ? 'backup-dialog-desc' : undefined"
    @click="onBackdrop"
    @keydown="onDialogKeydown"
    @close="onClose"
  >
    <div class="voice-title">
      <h2 id="backup-dialog-title">同步与备份</h2>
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
        <span id="backup-dialog-desc">同 Wi-Fi 下自动合并电脑与手机新进度</span>
      </div>

      <template v-if="!platformMobileRef">
        <div v-if="lanActive" class="sync-card">
          <div class="sync-row">
            <span class="sync-label">电脑地址</span>
            <code
              class="sync-code"
              title="点击复制首选地址"
              @click="copySyncText(lanHosts[0] || '127.0.0.1', '电脑地址')"
            >{{ lanHosts.join(" / ") || "127.0.0.1" }}:{{ lanPort }}</code>
          </div>
          <div class="sync-row">
            <span class="sync-label">配对码</span>
            <code
              class="sync-pin"
              title="点击复制配对码"
              @click="copySyncText(lanPin, '配对码')"
            >{{ formatPin(lanPin) }}</code>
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
    </div>

    <p v-if="lanError" class="sync-error" role="alert">{{ lanError }}</p>

    <WebDavSyncSection
      v-if="progress && !progress.readOnly"
      :get-local-bundle="getWebDavLocalBundle"
      :apply-merged="applyMergedSnapshot"
    />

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
