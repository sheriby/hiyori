<script setup lang="ts">
import { nextTick, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { useDialogFocus } from "../composables/useDialogFocus.ts";
import { confirmState, resolveConfirm } from "../stores/useConfirmStore.ts";

const route = useRoute();
const dialogRef = ref<HTMLDialogElement | null>(null);
const {
  captureTrigger,
  focusInitial,
  onKeydown: onDialogKeydown,
  restoreFocus,
} = useDialogFocus(dialogRef, {
  initialFocusSelector: ".confirm-cancel",
});

watch(
  () => route.fullPath,
  () => {
    if (confirmState.open) resolveConfirm(false);
  },
);

watch(
  () => confirmState.open,
  (open) => {
    const d = dialogRef.value;
    if (!d) return;
    if (open) {
      if (!d.open) {
        captureTrigger();
        d.showModal();
      }
      nextTick(() => focusInitial());
    } else if (d.open) {
      d.close();
      restoreFocus();
    }
  },
  { flush: "sync" },
);

function onCancel(): void {
  resolveConfirm(false);
}

function onAccept(): void {
  resolveConfirm(true);
}

function onBackdrop(e: MouseEvent): void {
  if (e.target === dialogRef.value) resolveConfirm(false);
}

function onNativeCancel(e: Event): void {
  e.preventDefault();
  resolveConfirm(false);
}
</script>

<template>
  <dialog
    id="confirm-dialog"
    ref="dialogRef"
    class="confirm-dialog"
    tabindex="-1"
    role="alertdialog"
    aria-modal="true"
    aria-labelledby="confirm-dialog-title"
    aria-describedby="confirm-dialog-message"
    @click="onBackdrop"
    @keydown="onDialogKeydown"
    @cancel="onNativeCancel"
  >
    <div v-if="confirmState.open" class="confirm-body">
      <h2 id="confirm-dialog-title" class="confirm-title">{{ confirmState.title }}</h2>
      <p id="confirm-dialog-message" class="confirm-message">{{ confirmState.message }}</p>
      <div class="confirm-actions">
        <button
          type="button"
          class="confirm-btn confirm-cancel"
          @click="onCancel"
        >{{ confirmState.cancelText }}</button>
        <button
          type="button"
          class="confirm-btn confirm-ok"
          :class="{ danger: confirmState.danger }"
          @click="onAccept"
        >{{ confirmState.confirmText }}</button>
      </div>
    </div>
  </dialog>
</template>

<style scoped lang="scss">
.confirm-dialog {
  width: min(360px, calc(100vw - 32px));
  padding: 0;
  margin: auto;
  border: 1px solid var(--border);
  border-radius: var(--radius-xl);
  background: var(--surface);
  color: var(--text-primary);
  box-shadow: var(--shadow-dialog);
  overflow: hidden;
}

.confirm-dialog::backdrop {
  background: var(--backdrop);
  backdrop-filter: blur(4px);
}

.confirm-body {
  padding: 20px 20px 18px;
}

.confirm-title {
  margin: 0 0 8px;
  font-size: var(--font-size-heading);
  font-weight: 650;
  line-height: 1.3;
  color: var(--text-primary);
}

.confirm-message {
  margin: 0 0 18px;
  font-size: var(--font-size-control);
  line-height: 1.55;
  color: var(--text-secondary);
}

.confirm-actions {
  display: flex;
  gap: 10px;
  justify-content: flex-end;
}

.confirm-btn {
  min-height: 40px;
  min-width: 82px;
  padding: 0 16px;
  border-radius: var(--radius-md);
  font-family: inherit;
  font-size: var(--font-size-control);
  font-weight: 600;
  cursor: pointer;
  transition:
    background-color var(--dur-fast) var(--ease-standard),
    border-color var(--dur-fast) var(--ease-standard),
    opacity var(--dur-fast) var(--ease-standard);
}

.confirm-btn:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.confirm-cancel {
  border: 1px solid var(--border);
  background: var(--surface-raised);
  color: var(--text-primary);
}

.confirm-cancel:hover {
  background: var(--surface-hover);
}

.confirm-ok {
  border: 1px solid transparent;
  background: var(--primary-fill);
  color: var(--text-on-accent);
}

.confirm-ok:hover {
  background: var(--primary-hover);
}

.confirm-ok.danger {
  border-color: var(--negative-border);
  background: var(--negative-soft);
  color: var(--negative);
}

.confirm-ok.danger:hover {
  opacity: 0.9;
}
</style>
