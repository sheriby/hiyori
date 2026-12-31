import { reactive } from "vue";

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
}

export interface ConfirmState {
  open: boolean;
  title: string;
  message: string;
  confirmText: string;
  cancelText: string;
  danger: boolean;
}

export const confirmState: ConfirmState = reactive({
  open: false,
  title: "",
  message: "",
  confirmText: "确定",
  cancelText: "取消",
  danger: false,
});

let pendingResolve: ((ok: boolean) => void) | null = null;

export function requestConfirm(options: ConfirmOptions): Promise<boolean> {
  if (pendingResolve) {
    pendingResolve(false);
    pendingResolve = null;
  }
  confirmState.title = options.title;
  confirmState.message = options.message;
  confirmState.confirmText = options.confirmText || "确定";
  confirmState.cancelText = options.cancelText || "取消";
  confirmState.danger = Boolean(options.danger);
  confirmState.open = true;
  return new Promise<boolean>((resolve) => {
    pendingResolve = resolve;
  });
}

export function resolveConfirm(accepted: boolean): void {
  const done = pendingResolve;
  pendingResolve = null;
  confirmState.open = false;
  done?.(accepted);
}
