<script setup lang="ts">
import { reactive, ref } from "vue";
import {
  JIANGUOYUN_DAV_URL,
  type WebDavProviderPreset,
} from "../domain/webdavSync.ts";
import {
  loadWebDavConfig,
  saveWebDavConfig,
  syncWithWebDav,
  testWebDavConnection,
  type WebDavBundle,
} from "../services/webdavClient.ts";

const props = defineProps<{
  getLocalBundle: () => WebDavBundle | null;
  applyMerged: (progressRaw: string, studyTimes: Record<string, number>, msg: string) => Promise<void>;
}>();

const config = reactive(loadWebDavConfig());
const expanded = ref(Boolean(config.username));
const busy = ref(false);
const statusText = ref(config.lastSyncSummary || "");
const errorText = ref("");

function setPreset(preset: WebDavProviderPreset): void {
  config.preset = preset;
  if (preset === "jianguoyun") {
    config.serverUrl = JIANGUOYUN_DAV_URL;
  } else if (config.serverUrl === JIANGUOYUN_DAV_URL) {
    config.serverUrl = "";
  }
  saveWebDavConfig(config);
}

function persistConfig(): void {
  const saved = saveWebDavConfig(config);
  Object.assign(config, saved);
}

async function onTestConnection(): Promise<void> {
  if (busy.value) return;
  persistConfig();
  busy.value = true;
  errorText.value = "";
  statusText.value = "正在测试 WebDAV 连接…";
  try {
    const res = await testWebDavConnection(config);
    if (res.ok) {
      statusText.value = "连接成功，账号与应用密码有效";
    } else {
      statusText.value = "";
      errorText.value = res.error;
    }
  } finally {
    busy.value = false;
  }
}

async function onRunSync(): Promise<void> {
  if (busy.value) return;
  persistConfig();
  const local = props.getLocalBundle();
  if (!local) {
    errorText.value = "无法读取当前学习进度";
    return;
  }
  busy.value = true;
  errorText.value = "";
  statusText.value = "正在与 WebDAV 双向合并…";
  try {
    const outcome = await syncWithWebDav(config, local, (localB, remoteB) => {
      const a = HiyoriCore.decodeProgress(localB.progressRaw);
      const b = HiyoriCore.decodeProgress(remoteB.progressRaw);
      if (!a || !b) {
        throw new Error("云端或本地进度校验失败");
      }
      const mergedProg = HiyoriCore.mergeProgress(a, b);
      return {
        progressRaw: HiyoriCore.encodeProgress(mergedProg),
        studyTimes: HiyoriCore.mergeStudyTimes(localB.studyTimes, remoteB.studyTimes),
      };
    });
    config.lastSyncAt = outcome.syncedAt;
    if (outcome.uploadedSnapshot) {
      const d = new Date(outcome.syncedAt);
      config.lastSnapshotDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    }
    config.lastSyncError = "";
    config.lastSyncSummary = outcome.createdRemote
      ? `首次上传云端完成 · ${new Date(outcome.syncedAt).toLocaleTimeString()}`
      : `云端双向同步完成 · ${new Date(outcome.syncedAt).toLocaleTimeString()}`;
    persistConfig();
    statusText.value = config.lastSyncSummary;
    await props.applyMerged(
      outcome.progressRaw,
      outcome.studyTimes,
      outcome.createdRemote ? "已上传进度到 WebDAV 云端" : "WebDAV 双向云同步完成",
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "WebDAV 同步失败";
    statusText.value = "";
    errorText.value = msg;
    config.lastSyncError = msg;
    persistConfig();
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <details class="webdav-box" :open="expanded" @toggle="expanded = ($event.target as HTMLDetailsElement).open">
    <summary class="webdav-summary">
      <div>
        <strong>WebDAV 云端双向同步</strong>
        <span>坚果云或自建 WebDAV，支持手机/电脑独立同步与删除同步</span>
      </div>
    </summary>

    <div class="webdav-body">
      <div class="webdav-presets" role="group" aria-label="WebDAV 服务商">
        <button
          type="button"
          class="webdav-pill"
          :class="{ active: config.preset === 'jianguoyun' }"
          :aria-pressed="config.preset === 'jianguoyun'"
          @click="setPreset('jianguoyun')"
        >坚果云</button>
        <button
          type="button"
          class="webdav-pill"
          :class="{ active: config.preset === 'custom' }"
          :aria-pressed="config.preset === 'custom'"
          @click="setPreset('custom')"
        >自定义 WebDAV</button>
      </div>

      <div class="webdav-fields">
        <input
          v-if="config.preset === 'custom'"
          v-model="config.serverUrl"
          type="url"
          aria-label="WebDAV 服务器地址"
          placeholder="https://example.com/dav/"
          autocomplete="off"
          @change="persistConfig"
        />
        <input
          v-model="config.username"
          type="text"
          aria-label="WebDAV 账号"
          placeholder="账号 / 邮箱"
          autocomplete="username"
          @change="persistConfig"
        />
        <input
          v-model="config.password"
          type="password"
          aria-label="WebDAV 应用密码"
          placeholder="应用专用密码"
          autocomplete="current-password"
          @change="persistConfig"
        />
        <input
          v-model="config.remoteDir"
          type="text"
          aria-label="云端目录名"
          placeholder="云端目录（默认 Hiyori）"
          autocomplete="off"
          @change="persistConfig"
        />
      </div>

      <div class="webdav-actions">
        <button type="button" class="sync-btn" :disabled="busy" @click="onTestConnection">
          测试连接
        </button>
        <button type="button" class="sync-btn primary" :disabled="busy" @click="onRunSync">
          {{ busy ? "同步中…" : "立即云同步" }}
        </button>
      </div>

      <p v-if="statusText" class="sync-status" role="status">{{ statusText }}</p>
      <p v-if="errorText" class="sync-error" role="alert">{{ errorText }}</p>
    </div>
  </details>
</template>

<style scoped lang="scss">
.webdav-box {
  margin: 14px 0 12px;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background: var(--surface-subtle);
  overflow: hidden;
}

.webdav-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px;
  cursor: pointer;
  list-style: none;

  &::-webkit-details-marker {
    display: none;
  }

  &::after {
    content: "›";
    flex: none;
    font-size: 18px;
    line-height: 1;
    color: var(--text-muted);
    transition: transform var(--dur-fast) var(--ease-standard);
  }

  strong {
    display: block;
    font-size: var(--font-size-control);
    font-weight: 620;
    color: var(--text-primary);
  }

  span {
    display: block;
    margin-top: 2px;
    font-size: var(--font-size-caption);
    color: var(--text-muted);
  }
}

.webdav-box[open] > .webdav-summary::after {
  transform: rotate(90deg);
}

.webdav-body {
  padding: 0 12px 12px;
  display: grid;
  gap: 8px;
}

.webdav-presets {
  display: flex;
  gap: 6px;
}

.webdav-pill {
  flex: 1;
  min-height: 34px;
  padding: 4px 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-full);
  background: var(--surface);
  color: var(--text-secondary);
  font-family: inherit;
  font-size: var(--font-size-caption);
  font-weight: 600;
  cursor: pointer;

  &.active {
    border-color: var(--border-accent);
    background: var(--accent-soft);
    color: var(--accent-text);
  }
}

.webdav-fields {
  display: grid;
  gap: 6px;

  input {
    width: 100%;
    min-height: 38px;
    padding: 0 10px;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    background: var(--surface);
    color: var(--text-primary);
    font-family: inherit;
    font-size: var(--font-size-sm);
    box-sizing: border-box;
  }
}

.webdav-actions {
  display: grid;
  grid-template-columns: 1fr 1.4fr;
  gap: 8px;
}
</style>
