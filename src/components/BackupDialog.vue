<script setup>
import { ref, watch } from "vue";
import AppIcon from "./AppIcon.vue";
import { progress, toast, uiState } from "../stores/progressStore.js";

const dialogRef = ref(null);
const actions = ref([]);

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

watch(
  () => uiState.backupDialogOpen,
  (open) => {
    const d = dialogRef.value;
    if (!d) return;
    if (open) {
      actions.value = buildActions();
      if (!d.open) d.showModal();
    } else if (d.open) {
      d.close();
    }
  },
  { flush: "sync" },
);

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
  uiState.backupDialogOpen = false;
  if (dialogRef.value?.open) dialogRef.value.close();
}

function onBackdrop(e) {
  if (e.target === dialogRef.value) close();
}

function onClose() {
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
      <h2>进度备份</h2>
      <button
        type="button"
        class="voice-close"
        aria-label="关闭"
        @click="close"
      >
        <AppIcon name="close" />
      </button>
    </div>
    <button
      v-for="item in actions"
      :key="item.key"
      type="button"
      @click="invoke(item)"
    >
      {{ item.label }}
    </button>
    <template v-if="uiState.backupDialogOpen && !actions.length">
      进度只读，暂无可恢复的备份
    </template>
  </dialog>
</template>
