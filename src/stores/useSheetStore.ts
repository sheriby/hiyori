// Typed Pinia setup store for the mobile bottom ActionSheet (.phone-sheet).
// Replaces src/stores/sheetStore.js with exact behavioral parity.
import { reactive, toRefs } from "vue";
import { defineStore } from "pinia";
import { ensurePinia } from "./pinia.ts";
import { ACTIVE_STAGES, STAGES } from "./useCourseStore.ts";
import { stageRef } from "./useAppStore.ts";
import { openCloudAudioDialog } from "./useCloudAudioStore.ts";
import { getAppUpdateStore, openUpdateDialog } from "./useAppUpdateStore.ts";

export type SheetActionTarget =
  | (() => unknown)
  | Element
  | { click(): void };

export type SheetAction = SheetActionTarget | null | undefined;

export type SheetItemTuple = readonly [
  text: string,
  action: SheetAction,
  symbol?: string | null,
  chosen?: boolean,
];

export type SheetGroupTuple = readonly [
  label: string,
  items: readonly SheetItemTuple[],
];

export interface SheetItem {
  text: string;
  action: SheetActionTarget;
  symbol: string | null;
  chosen: boolean;
}

export interface SheetGroup {
  label: string;
  items: SheetItem[];
}

export interface SheetStepItem {
  key: string;
  label: string;
  chosen: boolean;
  action: SheetActionTarget;
}

export interface SheetState {
  open: boolean;
  seq: number;
  title: string;
  groups: SheetGroup[];
  steps: SheetStepItem[];
}

interface ThemeChoice {
  name: string;
  choose: () => void;
  selected: boolean;
}

export const useSheetStore = defineStore("sheet", () => {
  const state = reactive<SheetState>({
    open: false,
    seq: 0,
    title: "",
    groups: [],
    steps: [],
  });

  function showSheet(
    title: string,
    groups: readonly SheetGroupTuple[] = [],
    steps: readonly SheetStepItem[] = [],
  ): void {
    const normalizedGroups: SheetGroup[] = [];
    for (const [label, items] of groups || []) {
      const normalizedItems: SheetItem[] = [];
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
    state.title = String(title ?? "");
    state.groups = normalizedGroups;
    state.steps = (steps || [])
      .filter((s) => s && s.action)
      .map((s) => ({
        key: String(s.key),
        label: String(s.label),
        chosen: Boolean(s.chosen),
        action: s.action,
      }));
    state.open = true;
    state.seq++;
  }

  function closeSheet(): void {
    state.open = false;
  }

  function settings(): SheetItemTuple[] {
    const stageName = STAGES[stageRef.value] || STAGES[0];
    const hasUpdate = Boolean(getAppUpdateStore().availableUpdate);

    return [
      ...(ACTIVE_STAGES.length > 1
        ? ([
            [
              "学习阶段 · " + stageName,
              document.querySelector("#course"),
              "library",
            ],
          ] as SheetItemTuple[])
        : []),
      ["离线课程与提醒", () => openCloudAudioDialog(), "headphones"],
      ["播放设置", document.querySelector("#voice-button"), "speaker"],
      [
        "外观 · " + HiyoriCore.theme.label,
        () =>
          showSheet("外观", [
            [
              "",
              HiyoriCore.theme
                .choices()
                .map(
                  (c: ThemeChoice): SheetItemTuple => [
                    c.name,
                    c.choose,
                    null,
                    c.selected,
                  ],
                ),
            ],
          ]),
        "appearance",
      ],
      ["进度备份", document.querySelector("#backup-button"), "cards"],
      [hasUpdate ? "检查更新 · 有新版" : "检查更新", () => openUpdateDialog(), "arrow"],
      ["资料来源", document.querySelector("footer a"), "book"],
    ];
  }

  function openSettingsSheet(): void {
    showSheet("设置", [["", settings()]]);
  }

  return {
    state,
    ...toRefs(state),
    showSheet,
    closeSheet,
    settings,
    openSettingsSheet,
  };
});

export function getSheetStore() {
  return useSheetStore(ensurePinia());
}

export const sheetState: SheetState = getSheetStore().state;

export function showSheet(
  title: string,
  groups: readonly SheetGroupTuple[] = [],
  steps: readonly SheetStepItem[] = [],
): void {
  getSheetStore().showSheet(title, groups, steps);
}

export function closeSheet(): void {
  getSheetStore().closeSheet();
}

export function settings(): SheetItemTuple[] {
  return getSheetStore().settings();
}

export function openSettingsSheet(): void {
  getSheetStore().openSettingsSheet();
}
