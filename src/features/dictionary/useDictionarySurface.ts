// Composable managing search, selection, mobile views, history debounce, and lifecycle cleanup.
import { nextTick, onUnmounted, ref } from "vue";
import { db, save } from "../../stores/useAppStore.ts";
import { fetchLexicon, isCompactLexicon, isOfflineMode } from "./dictionaryApi.ts";
import { clearHistory, rememberEntry } from "./dictionaryData.ts";

export function useDictionarySurface() {
  const inputValue = ref("");
  const searchedQuery = ref("");
  const mobileView = ref<"start" | "list" | "detail">("start");
  const results = ref<any[]>([]);
  const contrast = ref("");
  const entry = ref<any | null>(null);
  const selectedId = ref<number | null>(null);
  const notFound = ref(false);
  const searchError = ref("");
  const detailError = ref("");

  const inputRef = ref<HTMLInputElement | null>(null);
  const gridRef = ref<HTMLElement | null>(null);
  const detailRef = ref<HTMLElement | null>(null);

  let requestSeq = 0;
  let searchTimer: ReturnType<typeof setTimeout> | undefined;
  let recordTimer: ReturnType<typeof setTimeout> | undefined;
  let active = true;

  function setMobileView(view: "start" | "list" | "detail") {
    if (!isCompactLexicon()) return;
    mobileView.value = view;
    if (gridRef.value) gridRef.value.scrollTop = 0;
    if (view === "detail") inputRef.value?.blur();
  }

  function showStart() {
    setMobileView("start");
    entry.value = null;
    selectedId.value = null;
    results.value = [];
    contrast.value = "";
    notFound.value = false;
    searchError.value = "";
    detailError.value = "";
  }

  function focusInput() {
    const apply = () => {
      const input = inputRef.value;
      if (!active || !input || !input.isConnected) return;
      if (input.closest("dialog:not([open])")) return;
      input.focus({ preventScroll: true });
      input.select();
    };
    if (inputRef.value && inputRef.value.value === inputValue.value) {
      apply();
    } else {
      nextTick(apply);
    }
  }

  async function show(id: number, remember: boolean) {
    const request = ++requestSeq;
    detailError.value = "";
    notFound.value = false;
    setMobileView("detail");
    if (isCompactLexicon()) {
      entry.value = null;
      selectedId.value = null;
    }
    try {
      const x = await fetchLexicon("id=" + id);
      if (!active || request !== requestSeq) return;
      entry.value = x;
      selectedId.value = id;
      clearTimeout(recordTimer);
      if (remember) {
        rememberEntry(db, save, x);
      } else {
        recordTimer = setTimeout(() => {
          if (active && request === requestSeq) {
            rememberEntry(db, save, x);
          }
        }, 1200);
      }
      await nextTick();
      if (active && request === requestSeq && detailRef.value) {
        detailRef.value.scrollTop = 0;
      }
    } catch {
      if (active && request === requestSeq) {
        entry.value = null;
        detailError.value = "词条加载失败。";
      }
    }
  }

  async function search(term: string, remember: boolean, id?: number, reading?: string) {
    const query = String(term ?? "").trim();
    const request = ++requestSeq;
    searchedQuery.value = query;
    entry.value = null;
    selectedId.value = null;
    notFound.value = false;
    searchError.value = "";
    detailError.value = "";
    setMobileView("list");
    if (!query) {
      showStart();
      return;
    }
    if (isCompactLexicon()) {
      results.value = [];
      contrast.value = "";
    }
    try {
      const data = await fetchLexicon("q=" + encodeURIComponent(query));
      if (!active || request !== requestSeq) return;
      if (reading) {
        id =
          data.items.find((t: any) => t.kana === reading && t.word === query)?.id ||
          id;
      }
      results.value = data.items;
      contrast.value = data.contrast || "";
      if (!id && !data.items.length) {
        setMobileView("start");
        notFound.value = true;
        return;
      }
      if (isCompactLexicon() && !remember && !id) return;
      show(id || data.items[0].id, remember);
    } catch {
      if (active && request === requestSeq) {
        results.value = [];
        contrast.value = "";
        searchError.value = isOfflineMode()
          ? "词库读取失败，请检查可用空间后重试。"
          : "无法读取本地词库，请检查日和服务。";
      }
    }
  }

  function openQuery(query = "", id?: number, reading?: string) {
    clearTimeout(searchTimer);
    clearTimeout(recordTimer);
    const text = String(query ?? "");
    inputValue.value = text;
    if (!isCompactLexicon() || !text) {
      focusInput();
    }
    requestSeq++;
    search(text, true, id, reading);
  }

  function onInput(value: string, isComposing = false) {
    inputValue.value = value;
    clearTimeout(searchTimer);
    requestSeq++;
    if (!isComposing) {
      searchTimer = setTimeout(() => search(inputValue.value, false), 180);
    }
  }

  function onEnter(isComposing = false) {
    if (isComposing) return;
    clearTimeout(searchTimer);
    search(inputValue.value, true);
  }

  function selectEntry(id: number | string) {
    show(Number(id), true);
  }

  function moveSelection(delta: number) {
    const list = results.value;
    if (!list.length) return;
    const curIdx = list.findIndex((item) => item.id === selectedId.value);
    const nextIdx =
      curIdx < 0
        ? delta > 0
          ? 0
          : list.length - 1
        : (curIdx + delta + list.length) % list.length;
    show(list[nextIdx].id, false);
  }

  function backToResults() {
    clearTimeout(recordTimer);
    requestSeq++;
    if (!results.value.length) {
      openQuery("");
      return;
    }
    setMobileView("list");
  }

  function clearRecentHistory() {
    clearHistory(db, save);
    showStart();
  }

  function reset() {
    clearTimeout(searchTimer);
    clearTimeout(recordTimer);
    requestSeq++;
    inputValue.value = "";
    searchedQuery.value = "";
    mobileView.value = "start";
    results.value = [];
    contrast.value = "";
    entry.value = null;
    selectedId.value = null;
    notFound.value = false;
    searchError.value = "";
    detailError.value = "";
  }

  onUnmounted(() => {
    active = false;
    clearTimeout(searchTimer);
    clearTimeout(recordTimer);
    requestSeq++;
  });

  return {
    inputValue,
    searchedQuery,
    mobileView,
    results,
    contrast,
    entry,
    selectedId,
    notFound,
    searchError,
    detailError,
    inputRef,
    gridRef,
    detailRef,
    openQuery,
    onInput,
    onEnter,
    selectEntry,
    moveSelection,
    backToResults,
    clearRecentHistory,
    focusInput,
    reset,
  };
}
