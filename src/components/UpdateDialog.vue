<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import AppIcon from "./AppIcon.vue";
import { useDialogFocus } from "../composables/useDialogFocus.ts";
import { formatUpdateSize } from "../domain/appUpdate.ts";
import { isNativeUpdaterAvailable } from "../services/appUpdater.ts";
import { useAppUpdateStore } from "../stores/useAppUpdateStore.ts";

const store = useAppUpdateStore();
const dialogRef = ref<HTMLDialogElement | null>(null);
const {
  captureTrigger,
  focusInitial,
  onKeydown: onDialogKeydown,
  restoreFocus,
} = useDialogFocus(dialogRef, {
  initialFocusSelector: ".update-primary, .voice-close",
});

const isAndroid = computed(() => isNativeUpdaterAvailable());
const manifest = computed(() => store.availableUpdate);
const progressPct = computed(() => {
  const p = store.progress;
  if (!p) return 0;
  if (p.totalBytes > 0) {
    return Math.min(100, Math.round((p.receivedBytes / p.totalBytes) * 100));
  }
  return Math.min(100, Math.round(p.percent));
});
const progressScale = computed(() => (progressPct.value / 100).toFixed(4));
const progressText = computed(() => {
  const p = store.progress;
  if (!p) return "";
  if (p.phase === "verifying") return "正在校验安装包完整性与签名…";
  if (p.phase === "installing") return "校验完成，正在准备安装…";
  if (p.totalBytes > 0) {
    const rec = formatUpdateSize(p.receivedBytes) || "0 KB";
    const tot = formatUpdateSize(p.totalBytes);
    return `正在下载 ${rec} / ${tot}（${progressPct.value}%）`;
  }
  return progressPct.value > 0 ? `正在下载 ${progressPct.value}%` : "正在连接更新源…";
});
const apkSizeText = computed(() => formatUpdateSize(manifest.value?.sizeBytes));
const canInstallCached = computed(
  () =>
    !store.downloading &&
    Boolean(manifest.value) &&
    (store.needsInstallPermission || store.deferredInBackground),
);

watch(
  () => store.dialogOpen,
  (open) => {
    const d = dialogRef.value;
    if (!d) return;
    if (open && !d.open) {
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
  if (store.downloading) return;
  store.closeDialog();
  if (dialogRef.value?.open) dialogRef.value.close();
  restoreFocus();
}

function onBackdrop(e: MouseEvent) {
  if (e.target === dialogRef.value) onClose();
}

function onNativeClose() {
  if (store.downloading) {
    dialogRef.value?.showModal();
    return;
  }
  store.dialogOpen = false;
  restoreFocus();
}
</script>

<template>
  <dialog
    id="update-dialog"
    ref="dialogRef"
    aria-label="检查更新"
    aria-modal="true"
    @click="onBackdrop"
    @keydown="onDialogKeydown"
    @close="onNativeClose"
  >
    <div class="voice-title">
      <h2>应用更新</h2>
      <button
        type="button"
        class="voice-close"
        aria-label="关闭"
        :disabled="store.downloading"
        @click="onClose"
      >
        <AppIcon name="close" />
      </button>
    </div>

    <div class="update-version-row">
      <span class="update-kicker">当前版本</span>
      <strong class="update-ver">v{{ store.currentAppVersion.versionName }}</strong>
    </div>

    <p v-if="!isAndroid" class="update-note-muted">
      当前为浏览器预览环境，受跨域策略限制暂不支持检查或自动安装；请在 Android 客户端内使用魔搭应用内更新。
    </p>

    <template v-else>
      <div v-if="manifest" class="update-card">
        <div class="update-card-head">
          <strong>发现新版本 v{{ manifest.versionName }}</strong>
          <span v-if="apkSizeText" class="update-size">{{ apkSizeText }}</span>
        </div>
        <ul v-if="manifest.notes.length" class="update-notes">
          <li v-for="(note, idx) in manifest.notes" :key="idx">{{ note }}</li>
        </ul>
        <div v-if="store.downloading && store.progress" class="update-progress-wrap">
          <div class="update-progress-track">
            <div
              class="update-progress-fill"
              :style="{ transform: `scaleX(${progressScale})` }"
            ></div>
          </div>
          <p class="update-progress-text" role="status">{{ progressText }}</p>
        </div>
      </div>

      <p v-else-if="store.checkingUpdate" class="update-note-muted" role="status">
        正在从魔搭（ModelScope）检查最新版本…
      </p>

      <p v-else-if="store.error" class="update-error" role="alert">
        {{ store.error }}
      </p>

      <p v-else class="update-note-muted" role="status">
        当前已是最新版本，或暂未检测到正式渠道更新。
      </p>

      <div class="update-actions">
        <button
          v-if="store.downloading"
          type="button"
          class="btn"
          @click="store.cancelDownload()"
        >
          取消下载
        </button>
        <template v-else>
          <button
            v-if="canInstallCached"
            type="button"
            class="btn primary update-primary"
            @click="store.installCached()"
          >
            立即安装
          </button>
          <button
            v-else-if="manifest"
            type="button"
            class="btn primary update-primary"
            @click="store.startDownload()"
          >
            下载并更新
          </button>
          <button
            type="button"
            class="btn"
            :disabled="store.checkingUpdate"
            @click="store.checkAppUpdate(false)"
          >
            {{ store.checkingUpdate ? "检查中…" : "重新检查" }}
          </button>
        </template>
      </div>
    </template>
  </dialog>
</template>

<style scoped lang="scss">
#update-dialog {
  width: min(440px, calc(100vw - 28px));
  max-height: 82dvh;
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

.update-version-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  margin-bottom: 12px;
  border-radius: var(--radius-md);
  background: var(--surface-raised);
}

.update-kicker {
  font-size: 13px;
  color: var(--text-muted);
}

.update-ver {
  font-size: 15px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.update-card {
  padding: 14px;
  margin-bottom: 12px;
  border: 1px solid var(--border-accent);
  border-radius: var(--radius-md);
  background: var(--accent-soft);
}

.update-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 15px;
  color: var(--accent-text);
}

.update-size {
  font-size: 12px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.update-notes {
  margin: 10px 0 0;
  padding-left: 18px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--text-secondary);
}

.update-progress-wrap {
  margin-top: 12px;
}

.update-progress-track {
  height: 6px;
  border-radius: var(--radius-full);
  background: var(--control-track);
  overflow: hidden;
}

.update-progress-fill {
  width: 100%;
  height: 100%;
  border-radius: var(--radius-full);
  background: var(--primary-fill);
  transform-origin: left center;
  transition: transform var(--dur-fast) var(--ease-enter);
}

.update-progress-text {
  margin: 8px 0 0;
  font-size: 12px;
  color: var(--text-secondary);
  font-variant-numeric: tabular-nums;
}

.update-note-muted {
  margin: 0 0 14px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--text-muted);
}

.update-error {
  margin: 0 0 14px;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background: var(--negative-soft);
  color: var(--negative);
  font-size: 13px;
  line-height: 1.5;
}

.update-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 12px;
}
</style>
