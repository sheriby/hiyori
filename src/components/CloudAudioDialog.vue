<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import AppIcon from "./AppIcon.vue";
import { useDialogFocus } from "../composables/useDialogFocus.ts";
import { formatPackBytes, summarizeCloudPack } from "../domain/cloudAudio.ts";
import { platformAdapter } from "../platform/adapter.ts";
import { isNativeCloudAudioAvailable } from "../services/cloudAudioPack.ts";
import { useCloudAudioStore } from "../stores/useCloudAudioStore.ts";

const store = useCloudAudioStore();
const dialogRef = ref<HTMLDialogElement | null>(null);
const confirmClearId = ref<string | null>(null);
let confirmTimer: ReturnType<typeof setTimeout> | undefined;

const {
  captureTrigger,
  focusInitial,
  onKeydown: onDialogKeydown,
  restoreFocus,
} = useDialogFocus(dialogRef, {
  initialFocusSelector: ".cloud-refresh, .voice-close",
});

const isAndroid = computed(() => isNativeCloudAudioAvailable());

const packRows = computed(() =>
  store.packs.map((pack) => {
    const summary = summarizeCloudPack(
      pack,
      store.downloads,
      store.cacheStats[pack.id.toLowerCase()],
    );
    const active = store.downloads[pack.id.toLowerCase()];
    const sizeText = formatPackBytes(summary.totalBytes);
    const cachedText = formatPackBytes(summary.cachedBytes);
    const progressText = active
      ? active.totalBytes > 0
        ? `正在下载 ${formatPackBytes(active.receivedBytes) || "0 KB"} / ${formatPackBytes(active.totalBytes)}（${summary.downloadPercent}%）`
        : summary.downloadPercent > 0
          ? `正在下载 ${summary.downloadPercent}%`
          : "正在拉取索引…"
      : "";
    return {
      pack,
      summary,
      sizeText,
      cachedText,
      progressText,
      progressScale: (summary.downloadPercent / 100).toFixed(4),
    };
  }),
);

watch(
  () => store.dialogOpen,
  (open) => {
    const d = dialogRef.value;
    if (!d) return;
    if (open && !d.open) {
      confirmClearId.value = null;
      captureTrigger();
      d.showModal();
      nextTick(() => focusInitial());
    } else if (!open && d.open) {
      d.close();
      restoreFocus();
    }
  },
  { flush: "sync" },
);

function onClose() {
  confirmClearId.value = null;
  if (confirmTimer) clearTimeout(confirmTimer);
  store.closeDialog();
  if (dialogRef.value?.open) dialogRef.value.close();
  restoreFocus();
}

function onBackdrop(e: MouseEvent) {
  if (e.target === dialogRef.value) onClose();
}

function onNativeClose() {
  confirmClearId.value = null;
  if (confirmTimer) clearTimeout(confirmTimer);
  store.dialogOpen = false;
  restoreFocus();
}

function onClearClick(packId: string) {
  if (confirmClearId.value !== packId) {
    confirmClearId.value = packId;
    if (confirmTimer) clearTimeout(confirmTimer);
    confirmTimer = setTimeout(() => {
      if (confirmClearId.value === packId) confirmClearId.value = null;
    }, 3500);
    return;
  }
  confirmClearId.value = null;
  if (confirmTimer) clearTimeout(confirmTimer);
  void store.clearPack(packId);
}

function openLanFallback() {
  onClose();
  platformAdapter.openLanDownloadDialog();
}
</script>

<template>
  <dialog
    id="cloud-audio-dialog"
    ref="dialogRef"
    aria-label="离线课程与提醒"
    aria-modal="true"
    @click="onBackdrop"
    @keydown="onDialogKeydown"
    @close="onNativeClose"
  >
    <div class="voice-title">
      <h2>离线课程与提醒</h2>
      <button
        type="button"
        class="voice-close"
        aria-label="关闭"
        @click="onClose"
      >
        <AppIcon name="close" />
      </button>
    </div>

    <div class="cloud-toolbar">
      <span class="cloud-hint">仅内置 N5，N4–N2 音频按需从魔搭下载</span>
      <button
        type="button"
        class="btn cloud-refresh"
        :disabled="store.loading"
        @click="store.refreshCatalog(true)"
      >
        {{ store.loading ? "刷新中…" : "刷新目录" }}
      </button>
    </div>

    <div class="cloud-list">
      <article class="cloud-row">
        <div class="cloud-copy">
          <div class="cloud-title-line">
            <strong>N5 完整语音包</strong>
            <span class="cloud-badge is-ready">已内置</span>
          </div>
          <small class="cloud-sub">星川图书室与喫茶店 · 随应用离线内置</small>
        </div>
      </article>

      <article
        v-for="{ pack, summary, sizeText, cachedText, progressText, progressScale } in packRows"
        :key="pack.id"
        class="cloud-row"
      >
        <div class="cloud-copy">
          <div class="cloud-title-line">
            <strong>{{ pack.label }}</strong>
            <span
              v-if="summary.isInstalled && !summary.hasUpdate"
              class="cloud-badge is-ready"
            >
              已就绪
            </span>
            <span
              v-else-if="summary.hasUpdate"
              class="cloud-badge is-update"
            >
              有更新
            </span>
            <span
              v-else-if="summary.isPartial"
              class="cloud-badge"
            >
              {{ summary.cachedClips }}/{{ summary.totalClips || "?" }}
            </span>
          </div>
          <small class="cloud-sub">{{ pack.description }}</small>
          <small v-if="summary.isDownloading" class="cloud-meta" role="status">
            {{ progressText }}
          </small>
          <small v-else-if="summary.isInstalled" class="cloud-meta">
            本机已缓存 {{ summary.cachedClips }} 条<template v-if="cachedText"> · {{ cachedText }}</template>
          </small>
          <small v-else-if="summary.hasRemoteIndex" class="cloud-meta">
            共 {{ summary.totalClips }} 条<template v-if="sizeText"> · 约 {{ sizeText }}</template>
          </small>
          <small v-else class="cloud-meta">
            待上传至魔搭云端目录
          </small>
          <div v-if="summary.isDownloading" class="cloud-progress-track">
            <div
              class="cloud-progress-fill"
              :style="{ transform: `scaleX(${progressScale})` }"
            ></div>
          </div>
        </div>

        <div class="cloud-actions">
          <button
            v-if="summary.isDownloading"
            type="button"
            class="btn"
            @click="store.cancelDownload(pack.id)"
          >
            取消
          </button>
          <template v-else-if="isAndroid">
            <button
              v-if="summary.hasRemoteIndex && (!summary.isInstalled || summary.hasUpdate)"
              type="button"
              class="btn primary"
              @click="store.downloadPack(pack.id)"
            >
              {{ summary.hasUpdate ? "更新" : summary.isPartial ? "续传" : "下载" }}
            </button>
            <button
              v-if="summary.cachedClips > 0"
              type="button"
              class="btn"
              @click="onClearClick(pack.id)"
            >
              {{ confirmClearId === pack.id ? "确认清理？" : "清理" }}
            </button>
          </template>
        </div>
      </article>
    </div>

    <div id="reminder" class="cloud-reminder"></div>

    <details class="lan-fallback">
      <summary>高级：局域网同步（5287）</summary>
      <div class="lan-fallback-body">
        <p>可连接同一 Wi-Fi 下的电脑端，使用 8 位配对码逐课同步音频。</p>
        <button type="button" class="btn" @click="openLanFallback">
          打开局域网同步
        </button>
      </div>
    </details>
  </dialog>
</template>

<style scoped lang="scss">
#cloud-audio-dialog {
  width: min(460px, calc(100vw - 24px));
  max-height: 84dvh;
  margin: auto;
  padding: 20px;
  border: 1px solid var(--border);
  border-radius: var(--radius-xl);
  background: var(--surface);
  color: var(--text-primary);
  box-shadow: var(--shadow-dialog);
  overflow-y: auto;
  scrollbar-width: none;
  &::-webkit-scrollbar {
    display: none;
  }
}

.cloud-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
}

.cloud-hint {
  font-size: 12px;
  color: var(--text-muted);
  line-height: 1.4;
}

.cloud-refresh {
  flex: none;
  min-height: 34px;
  padding: 0 12px;
  font-size: 13px;
}

.cloud-list {
  display: grid;
  gap: 10px;
}

.cloud-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-radius: var(--radius-md);
  background: var(--surface-raised);
}

.cloud-copy {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  flex: 1;
}

.cloud-title-line {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 14px;
}

.cloud-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border-radius: var(--radius-full);
  background: var(--surface-tint);
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 600;
  line-height: 1.3;
  font-variant-numeric: tabular-nums;
  &.is-ready {
    background: var(--positive-soft);
    color: var(--positive);
  }
  &.is-update {
    background: var(--warm-soft);
    color: var(--warm);
  }
}

.cloud-sub {
  font-size: 12px;
  color: var(--text-secondary);
  line-height: 1.4;
}

.cloud-meta {
  font-size: 12px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.cloud-progress-track {
  height: 5px;
  margin-top: 4px;
  border-radius: var(--radius-full);
  background: var(--control-track);
  overflow: hidden;
}

.cloud-progress-fill {
  width: 100%;
  height: 100%;
  border-radius: var(--radius-full);
  background: var(--primary-fill);
  transform-origin: left center;
  transition: transform var(--dur-fast) var(--ease-enter);
}

.cloud-actions {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: none;
  .btn {
    min-height: 36px;
    padding: 0 12px;
    font-size: 13px;
    white-space: nowrap;
  }
}

.cloud-reminder {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid var(--border-subtle);
  display: flex;
  align-items: center;
  gap: 8px;
  &:empty,
  &[hidden] {
    display: none;
  }
}

.lan-fallback {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--border-subtle);
  summary {
    cursor: pointer;
    font-size: 13px;
    font-weight: 500;
    color: var(--text-muted);
    padding: 4px 0;
  }
}

.lan-fallback-body {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 8px;
  p {
    margin: 0;
    font-size: 12px;
    color: var(--text-muted);
    line-height: 1.5;
  }
  .btn {
    flex: none;
    min-height: 36px;
    padding: 0 12px;
    font-size: 13px;
  }
}
</style>
