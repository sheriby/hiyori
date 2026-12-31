<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { toastState } from "../stores/useAppStore.ts";

const toastRef = ref<HTMLElement | null>(null);
const supportsPopover =
  typeof HTMLElement !== "undefined" &&
  typeof HTMLElement.prototype.showPopover === "function";
let hideTimer = 0;

function syncPopover(visible: boolean) {
  const el = toastRef.value;
  if (!el || !supportsPopover) return;
  if (hideTimer) {
    clearTimeout(hideTimer);
    hideTimer = 0;
  }
  if (visible) {
    try {
      if (!el.matches(":popover-open")) el.showPopover();
    } catch {
      /* Ignore when detached or unsupported */
    }
  } else {
    hideTimer = window.setTimeout(() => {
      hideTimer = 0;
      if (toastState.visible) return;
      try {
        if (el.matches(":popover-open")) el.hidePopover();
      } catch {
        /* Ignore when detached */
      }
    }, 200);
  }
}

watch(
  () => [toastState.visible, toastState.text] as const,
  ([visible]) => syncPopover(visible),
  { flush: "post" },
);

onMounted(() => {
  if (toastState.visible) syncPopover(true);
});

onBeforeUnmount(() => {
  if (hideTimer) clearTimeout(hideTimer);
});
</script>

<template>
  <div
    id="toast"
    ref="toastRef"
    role="status"
    aria-live="polite"
    aria-atomic="true"
    data-no-lookup
    :popover="supportsPopover ? 'manual' : undefined"
    :class="{ show: toastState.visible }"
  >
    {{ toastState.text }}
  </div>
</template>
