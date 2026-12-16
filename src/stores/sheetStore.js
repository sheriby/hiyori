// Reactive store for the mobile bottom ActionSheet (.phone-sheet).
// Replaces mobile/shell.js's imperative dialog construction, showSheet(), and settings().
import { reactive } from "vue";
import { ACTIVE_STAGES, STAGES } from "./courseStore.js";
import { stageRef } from "./progressStore.js";

/**
 * Shared reactive state consumed by ActionSheet.vue.
 * `seq` increments on every showSheet() call so nested sheets (e.g. 设置 -> 外观)
 * can reliably detect a synchronous reopen even when `open` transitions true -> false -> true
 * within the same event turn.
 */
export const sheetState = reactive({
  open: false,
  seq: 0,
  title: "",
  groups: [],
});

/**
 * Normalize and open the bottom ActionSheet.
 * Each group is `[label, items]`, where each item is `[text, action, symbol?, chosen?]`.
 * Items with a falsy `action` and empty groups are omitted (exact parity with mobile/shell.js).
 */
export function showSheet(title, groups = []) {
  const normalizedGroups = [];
  for (const [label, items] of groups || []) {
    const normalizedItems = [];
    for (const [text, action, symbol, chosen] of items || []) {
      if (!action) continue;
      normalizedItems.push({
        text: String(text ?? ""),
        action,
        symbol: symbol || null,
        chosen: Boolean(chosen),
      });
    }
    if (!normalizedItems.length) continue;
    normalizedGroups.push({
      label: label || "",
      items: normalizedItems,
    });
  }
  sheetState.title = String(title ?? "");
  sheetState.groups = normalizedGroups;
  sheetState.open = true;
  sheetState.seq++;
}

/**
 * Close the bottom ActionSheet.
 */
export function closeSheet() {
  sheetState.open = false;
}

/**
 * Build the mobile settings item tuples (`[text, action, symbol]`).
 * Reads stage metadata directly from courseStore/progressStore rather than globals.
 */
export function settings() {
  const stageName = STAGES[stageRef.value] || STAGES[0];
  const offlineButton =
    document.querySelector('.account button[aria-label="离线课程与提醒"]') ||
    document.querySelector(".account button:last-child");

  return [
    ...(ACTIVE_STAGES.length > 1
      ? [
          [
            "学习阶段 · " + stageName,
            document.querySelector("#course"),
            "library",
          ],
        ]
      : []),
    ["离线课程与提醒", offlineButton, "cards"],
    ["声线与音量", document.querySelector("#voice-button"), "headphones"],
    [
      "外观 · " + HiyoriCore.theme.label,
      () =>
        showSheet("外观", [
          [
            "",
            HiyoriCore.theme
              .choices()
              .map((c) => [c.name, c.choose, null, c.selected]),
          ],
        ]),
      "appearance",
    ],
    ["进度备份", document.querySelector("#backup-button"), "cards"],
    ["资料来源", document.querySelector("footer a"), "book"],
  ];
}

/**
 * Open the top-level mobile settings sheet ("设置").
 */
export function openSettingsSheet() {
  showSheet("设置", [["", settings()]]);
}
