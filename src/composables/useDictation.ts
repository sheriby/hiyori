import { computed, nextTick, ref, watch, type ComputedRef, type Ref } from "vue";
import { Drills } from "../domain/drills.ts";
import { clean } from "../domain/study.ts";
import { convertRomaji } from "../domain/romaji.ts";
import { bindRomajiInput } from "../utils/romajiInput.ts";

export interface UseDictationOptions {
  rootRef: Ref<HTMLElement | null>;
  dictateInputRef: Ref<HTMLTextAreaElement | HTMLInputElement | null>;
  lines: Ref<any[]> | ComputedRef<any[]>;
  idx: Ref<number> | ComputedRef<number>;
  storyIndex: Ref<number> | ComputedRef<number>;
  chunkTexts?: Ref<string[] | undefined> | ComputedRef<string[] | undefined>;
  platform: { setupRomajiPad(input: HTMLInputElement | HTMLTextAreaElement): void };
  platformMobileRef: Ref<boolean> | ComputedRef<boolean>;
  uiState: any;
  activity: () => void;
  stopSound: () => void;
  selectSentence: (index: number) => void;
  onPlay: (mode?: string) => void;
}

export interface DictationDiffChunk {
  kind: string;
  text: string;
  [key: string]: any;
}

export function useDictation({
  rootRef,
  dictateInputRef,
  lines,
  idx,
  storyIndex,
  chunkTexts,
  platform,
  platformMobileRef,
  uiState,
  activity,
  stopSound,
  selectSentence,
  onPlay,
}: UseDictationOptions) {
  const dictateText = ref("");
  const dictateSlotValues = ref<string[]>([]);
  const activeSlotIndex = ref(0);
  const activeSlotCursor = ref(0);
  const dictateFocused = ref(false);
  const dictateResult = ref("");
  const dictateOk = ref<boolean | null>(null);
  const dictateDiff = ref<DictationDiffChunk[]>([]);
  let advanceTimer: ReturnType<typeof setTimeout> | null = null;
  let resetRomaji: (((() => void) & { dispose?: () => void }) | null) = null;
  let composingJustEnded = false;
  let composingEndTimer: ReturnType<typeof setTimeout> | null = null;
  let boundCompositionEl: HTMLTextAreaElement | HTMLInputElement | null = null;

  function onNativeCompositionEnd() {
    composingJustEnded = true;
    if (composingEndTimer != null) clearTimeout(composingEndTimer);
    composingEndTimer = setTimeout(() => {
      composingJustEnded = false;
      composingEndTimer = null;
    }, 0);
  }

  function clearAdvance() {
    if (advanceTimer != null) {
      clearTimeout(advanceTimer);
      advanceTimer = null;
    }
  }

  function clearStaleDiff() {
    if (dictateResult.value || dictateOk.value !== null || dictateDiff.value.length) {
      dictateResult.value = "";
      dictateOk.value = null;
      dictateDiff.value = [];
    }
  }

  function scrollActiveSlotIntoView() {
    nextTick(() => {
      const el = rootRef.value?.querySelector?.(".d-slot.active");
      el?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    });
  }

  function cleanupDictatePad() {
    const root = rootRef.value;
    if (!root) return;
    for (const el of root.querySelectorAll(".romaji-pad, .romaji-switch")) {
      el.remove();
    }
    const input = dictateInputRef.value;
    if (input) input.inputMode = "";
  }

  function syncDictatePad() {
    cleanupDictatePad();
    const input = dictateInputRef.value;
    if (!platformMobileRef.value || !uiState.listening?.write || !input) return;
    platform.setupRomajiPad(input);
    const root = rootRef.value;
    if (root) {
      const pad = root.querySelector(".romaji-pad");
      if (pad && pad.parentElement !== root) {
        root.append(pad);
      }
    }
  }

  function currentRawSlots() {
    const src = lines.value[idx.value]?.[0] || "";
    return src ? Drills.dictationWordSlots(src, chunkTexts?.value) : [];
  }

  function ensureSlotValues(count: number) {
    if (dictateSlotValues.value.length !== count) {
      dictateSlotValues.value = Array.from(
        { length: count },
        (_, i) => dictateSlotValues.value[i] || "",
      );
    }
    if (activeSlotIndex.value >= count) {
      activeSlotIndex.value = Math.max(0, count - 1);
    }
  }

  function syncJoinedDictateText() {
    dictateText.value = dictateSlotValues.value.join("");
  }

  function focusSlotInput(val: string, pos = val.length) {
    const el = dictateInputRef.value;
    const clampedPos = Math.max(0, Math.min(val.length, pos));
    activeSlotCursor.value = clampedPos;
    resetRomaji?.();
    if (!el) return;
    if (el.value !== val) el.value = val;
    el.setSelectionRange(clampedPos, clampedPos);
    el.focus({ preventScroll: true });
  }

  function finalizeSlot(si: number) {
    const cur = dictateSlotValues.value[si];
    if (!cur || !/[a-zA-ZＡ-Ｚａ-ｚ]/.test(cur)) return;
    const rawSlots = currentRawSlots();
    if (rawSlots[si]?.kana && /[a-z]/i.test(rawSlots[si].kana)) return;
    const finalized = convertRomaji(cur, false);
    if (finalized === cur) return;
    dictateSlotValues.value[si] = finalized;
    if (si === activeSlotIndex.value && dictateInputRef.value) {
      dictateInputRef.value.value = finalized;
      if (activeSlotCursor.value > finalized.length) {
        activeSlotCursor.value = finalized.length;
      }
    }
    syncJoinedDictateText();
  }

  function onDictateBlur() {
    finalizeSlot(activeSlotIndex.value);
    dictateFocused.value = false;
  }

  function selectDictateSlot(si: number, charPos?: number) {
    const rawSlots = currentRawSlots();
    if (!rawSlots.length) return;
    ensureSlotValues(rawSlots.length);
    const clamped = Math.max(0, Math.min(rawSlots.length - 1, si));
    if (clamped !== activeSlotIndex.value) {
      finalizeSlot(activeSlotIndex.value);
    }
    activeSlotIndex.value = clamped;
    const val = dictateSlotValues.value[clamped] || "";
    focusSlotInput(val, typeof charPos === "number" ? charPos : val.length);
    scrollActiveSlotIntoView();
  }

  function slotPosFromClientX(slotEl: EventTarget | null, clientX: number): number {
    const chEls = (slotEl as HTMLElement | null)?.querySelectorAll?.(".d-ch");
    if (!chEls?.length) return 0;
    for (let i = 0; i < chEls.length; i++) {
      const rect = chEls[i].getBoundingClientRect();
      if (clientX < rect.left + rect.width / 2) return i;
    }
    return chEls.length;
  }

  function onSlotMouseDown(si: number, event: MouseEvent) {
    const pos = slotPosFromClientX(event.currentTarget, event.clientX);
    selectDictateSlot(si, pos);
  }

  function onSlotClick(si: number, event: MouseEvent) {
    const pos = slotPosFromClientX(event.currentTarget, event.clientX);
    selectDictateSlot(si, pos);
  }

  function syncSlotCursor() {
    const el = dictateInputRef.value;
    if (!el) return;
    const val = dictateSlotValues.value[activeSlotIndex.value] || "";
    activeSlotCursor.value = Math.max(
      0,
      Math.min(val.length, el.selectionStart ?? val.length),
    );
  }

  function applySlotInput(rawVal: string, meta: { pending?: boolean } = { pending: false }) {
    clearStaleDiff();
    const rawSlots = currentRawSlots();
    if (!rawSlots.length) {
      dictateText.value = rawVal;
      return;
    }
    ensureSlotValues(rawSlots.length);
    const el = dictateInputRef.value;
    const rawCursor = el ? (el.selectionStart ?? rawVal.length) : rawVal.length;
    let si = activeSlotIndex.value;
    if (
      rawCursor === rawVal.length &&
      /\s$/.test(rawVal) &&
      rawVal.trim().length > 0 &&
      si < rawSlots.length - 1
    ) {
      const slotKana = rawSlots[si]?.kana || "";
      dictateSlotValues.value[si] = /[a-z]/i.test(slotKana)
        ? rawVal.trim()
        : convertRomaji(rawVal.trim(), false);
      activeSlotIndex.value = si + 1;
      syncJoinedDictateText();
      focusSlotInput(dictateSlotValues.value[si + 1] || "");
      scrollActiveSlotIntoView();
      return;
    }
    const trimmed = rawVal.replace(/\s+/g, "");
    const mappedCursor = rawVal.slice(0, rawCursor).replace(/\s+/g, "").length;
    if (el && el.value !== trimmed) {
      el.value = trimmed;
      const clamped = Math.max(0, Math.min(trimmed.length, mappedCursor));
      el.setSelectionRange(clamped, clamped);
    }
    const chars = [...trimmed];
    const slotLen = rawSlots[si].kanaLen;
    const cursorPos = Math.max(0, Math.min(trimmed.length, mappedCursor));
    const slotHasLatin = /[a-z]/i.test(rawSlots[si]?.kana || "");
    const pending =
      !slotHasLatin && (Boolean(meta?.pending) || /[a-zA-ZＡ-Ｚａ-ｚ]/.test(trimmed));
    if (
      !pending &&
      cursorPos >= trimmed.length &&
      chars.length > slotLen &&
      si < rawSlots.length - 1 &&
      !dictateSlotValues.value[si + 1]
    ) {
      let rest = chars;
      while (rest.length > 0 && si < rawSlots.length) {
        const cap = rawSlots[si].kanaLen;
        const nextEmpty =
          si < rawSlots.length - 1 && !dictateSlotValues.value[si + 1];
        if (!nextEmpty) {
          dictateSlotValues.value[si] = rest.join("");
          rest = [];
          break;
        }
        dictateSlotValues.value[si] = rest.slice(0, cap).join("");
        rest = rest.slice(cap);
        if (rest.length > 0) si++;
      }
      activeSlotIndex.value = si;
      syncJoinedDictateText();
      focusSlotInput(dictateSlotValues.value[si] || "");
      scrollActiveSlotIntoView();
      return;
    }
    dictateSlotValues.value[si] = trimmed;
    syncJoinedDictateText();
    activeSlotCursor.value = cursorPos;
    if (
      !pending &&
      cursorPos >= trimmed.length &&
      chars.length === slotLen &&
      si < rawSlots.length - 1 &&
      !dictateSlotValues.value[si + 1]
    ) {
      activeSlotIndex.value = si + 1;
      focusSlotInput("", 0);
      scrollActiveSlotIntoView();
    }
  }

  function onDictateInput(event: Event) {
    const ie = event as InputEvent;
    if (!ie.isComposing) return;
    clearStaleDiff();
    const rawSlots = currentRawSlots();
    const target = event.target as HTMLTextAreaElement | HTMLInputElement;
    const val = target.value;
    if (!rawSlots.length) {
      dictateText.value = val;
      return;
    }
    ensureSlotValues(rawSlots.length);
    dictateSlotValues.value[activeSlotIndex.value] = val;
    syncJoinedDictateText();
    activeSlotCursor.value = Math.max(
      0,
      Math.min(val.length, target.selectionStart ?? val.length),
    );
  }

  function onDictateKeydown(event: KeyboardEvent) {
    if (event.isComposing || event.keyCode === 229 || composingJustEnded) return;
    const el = dictateInputRef.value;
    const cur = dictateSlotValues.value[activeSlotIndex.value] || "";
    const selStart = el?.selectionStart ?? cur.length;
    const selEnd = el?.selectionEnd ?? selStart;
    if (event.key === "Tab") {
      const rawSlots = currentRawSlots();
      if (rawSlots.length > 1) {
        event.preventDefault();
        const delta = event.shiftKey ? -1 : 1;
        const nextIdx =
          (activeSlotIndex.value + delta + rawSlots.length) % rawSlots.length;
        selectDictateSlot(nextIdx);
      }
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.code === "Space") {
      event.preventDefault();
      onPlay?.("hear");
      return;
    }
    if (event.key === "Backspace") {
      if (selStart === 0 && selEnd === 0 && activeSlotIndex.value > 0) {
        event.preventDefault();
        clearStaleDiff();
        const prevIdx = activeSlotIndex.value - 1;
        const prevChars = [...(dictateSlotValues.value[prevIdx] || "")];
        if (prevChars.length) prevChars.pop();
        const nextVal = prevChars.join("");
        dictateSlotValues.value[prevIdx] = nextVal;
        activeSlotIndex.value = prevIdx;
        syncJoinedDictateText();
        focusSlotInput(nextVal, nextVal.length);
        scrollActiveSlotIntoView();
      }
      return;
    }
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      checkDictation();
      return;
    }
    if (event.key === "ArrowLeft") {
      if (selStart === 0 && selEnd === 0 && activeSlotIndex.value > 0) {
        event.preventDefault();
        finalizeSlot(activeSlotIndex.value);
        const prevIdx = activeSlotIndex.value - 1;
        const prevVal = dictateSlotValues.value[prevIdx] || "";
        activeSlotIndex.value = prevIdx;
        focusSlotInput(prevVal, prevVal.length);
        scrollActiveSlotIntoView();
        return;
      }
      requestAnimationFrame(syncSlotCursor);
      return;
    }
    if (event.key === "ArrowRight") {
      const rawSlots = currentRawSlots();
      if (
        selStart === cur.length &&
        selEnd === cur.length &&
        activeSlotIndex.value < rawSlots.length - 1
      ) {
        event.preventDefault();
        finalizeSlot(activeSlotIndex.value);
        const nextIdx = activeSlotIndex.value + 1;
        const nextVal = dictateSlotValues.value[nextIdx] || "";
        activeSlotIndex.value = nextIdx;
        focusSlotInput(nextVal, 0);
        scrollActiveSlotIntoView();
        return;
      }
      requestAnimationFrame(syncSlotCursor);
      return;
    }
    if (event.key === "Home" || event.key === "End") {
      requestAnimationFrame(syncSlotCursor);
    }
  }

  function onDictateClearSlot() {
    const rawSlots = currentRawSlots();
    if (!rawSlots.length) return;
    ensureSlotValues(rawSlots.length);
    const si = activeSlotIndex.value;
    dictateSlotValues.value[si] = "";
    dictateResult.value = "";
    dictateOk.value = null;
    dictateDiff.value = [];
    syncJoinedDictateText();
    focusSlotInput("");
  }

  function onDictateHintSlot() {
    const rawSlots = currentRawSlots();
    if (!rawSlots.length) return;
    ensureSlotValues(rawSlots.length);
    const si = activeSlotIndex.value;
    dictateSlotValues.value[si] = rawSlots[si].kana;
    dictateResult.value = "";
    dictateOk.value = null;
    dictateDiff.value = [];
    syncJoinedDictateText();
    let nextEmpty = dictateSlotValues.value.findIndex((v, i) => i > si && !v);
    if (nextEmpty < 0) {
      nextEmpty = dictateSlotValues.value.findIndex((v, i) => i < si && !v);
    }
    if (nextEmpty >= 0) {
      activeSlotIndex.value = nextEmpty;
      focusSlotInput("");
      scrollActiveSlotIntoView();
    } else {
      focusSlotInput(dictateSlotValues.value[si]);
    }
  }

  function resetDictationState() {
    dictateText.value = "";
    dictateSlotValues.value = [];
    activeSlotIndex.value = 0;
    activeSlotCursor.value = 0;
    dictateResult.value = "";
    dictateOk.value = null;
    dictateDiff.value = [];
    resetRomaji?.();
    if (dictateInputRef.value) dictateInputRef.value.value = "";
  }

  function clearDictationFeedback() {
    dictateText.value = "";
    dictateResult.value = "";
    dictateOk.value = null;
    dictateDiff.value = [];
  }

  function checkDictation() {
    const cur = uiState.listening;
    if (!cur || !cur.lines[cur.index]) return;
    clearAdvance();
    for (let i = 0; i < dictateSlotValues.value.length; i++) {
      finalizeSlot(i);
    }
    const rawJoined = dictateSlotValues.value.length
      ? dictateSlotValues.value.join("")
      : (dictateInputRef.value?.value ?? dictateText.value);
    const src = cur.lines[cur.index][0];
    const converted = convertRomaji(rawJoined, false);
    if (!clean(rawJoined) && !clean(converted)) {
      dictateOk.value = null;
      dictateDiff.value = [];
      dictateResult.value = "请先输入听写内容";
      if (!platformMobileRef.value) {
        nextTick(() => {
          dictateInputRef.value?.focus({ preventScroll: true });
        });
      }
      return;
    }
    const rawDiff = Drills.diffDictation(src, rawJoined, chunkTexts?.value);
    const convDiff =
      converted === rawJoined
        ? rawDiff
        : Drills.diffDictation(src, converted, chunkTexts?.value);
    const useRaw =
      rawDiff.ok ||
      (!convDiff.ok && rawDiff.percent > convDiff.percent);
    const diff = useRaw ? rawDiff : convDiff;
    dictateText.value = useRaw ? rawJoined : converted;
    const ok = diff.ok;
    dictateOk.value = ok;
    dictateDiff.value = ok ? [] : (diff.chunks as DictationDiffChunk[]);
    if (!ok) {
      const hasWrong = diff.chunks.some((c: any) => c.kind === "wrong");
      const hasMiss = diff.chunks.some((c: any) => c.kind === "miss");
      if (hasWrong && hasMiss) {
        dictateResult.value = `匹配 ${diff.percent}% · 红字有误，＿ 处漏字（标点不计）`;
      } else if (hasWrong) {
        dictateResult.value = `匹配 ${diff.percent}% · 红字处有误（标点不计）`;
      } else if (hasMiss) {
        dictateResult.value = `匹配 ${diff.percent}% · ＿ 处漏字（标点不计）`;
      } else {
        dictateResult.value = "和原句有差异，可重听或查看原文（标点可加可不加）。";
      }
      if (!platformMobileRef.value) {
        nextTick(() => {
          dictateInputRef.value?.focus({ preventScroll: true });
        });
      }
      return;
    }
    activity();
    const isLast = cur.index >= cur.lines.length - 1;
    if (isLast) {
      dictateResult.value = "正确，本节已全部听写完成！";
      return;
    }
    dictateResult.value = "正确，进入下一句…";
    const fromIdx = cur.index;
    const nextIdx = fromIdx + 1;
    advanceTimer = setTimeout(() => {
      advanceTimer = null;
      if (!uiState.listening?.write || uiState.listening.index !== fromIdx) return;
      stopSound();
      selectSentence(nextIdx);
      nextTick(() => {
        dictateInputRef.value?.focus({ preventScroll: true });
        onPlay("hear");
      });
    }, 550);
  }

  const dictateSlots = computed(() => {
    const src = lines.value[idx.value]?.[0] || "";
    if (!src) return [];
    const rawSlots = Drills.dictationWordSlots(src, chunkTexts?.value);
    if (!rawSlots.length) return [];
    const vals = dictateSlotValues.value;
    const curIdx = Math.max(
      0,
      Math.min(rawSlots.length - 1, activeSlotIndex.value),
    );
    return rawSlots.map((slot: any, si: number) => {
      const filled = vals[si] || "";
      const chars = [...filled];
      const isActive = si === curIdx;
      const caretPos =
        isActive && dictateFocused.value
          ? Math.max(0, Math.min(chars.length, activeSlotCursor.value))
          : -1;
      const isDone =
        !isActive &&
        [...clean(convertRomaji(filled, false))].length >= slot.kanaLen;
      return {
        kanaLen: slot.kanaLen,
        filled,
        chars,
        caretPos,
        punctBefore: slot.punctBefore || "",
        punct: slot.punctAfter,
        isActive,
        isDone,
      };
    });
  });

  const activeSlotHasValue = computed(() =>
    Boolean(dictateSlotValues.value[activeSlotIndex.value]),
  );

  function bindDictationInput() {
    const input = dictateInputRef.value;
    if (input) {
      resetRomaji?.dispose?.();
      resetRomaji = bindRomajiInput(input, false, (val, meta) => {
        applySlotInput(val, meta);
      });
      if (boundCompositionEl && boundCompositionEl !== input) {
        boundCompositionEl.removeEventListener(
          "compositionend",
          onNativeCompositionEnd,
        );
      }
      input.addEventListener("compositionend", onNativeCompositionEnd);
      boundCompositionEl = input;
    }
    syncDictatePad();
  }

  function disposeDictation() {
    clearAdvance();
    if (composingEndTimer != null) {
      clearTimeout(composingEndTimer);
      composingEndTimer = null;
    }
    composingJustEnded = false;
    resetRomaji?.dispose?.();
    resetRomaji = null;
    if (boundCompositionEl) {
      boundCompositionEl.removeEventListener(
        "compositionend",
        onNativeCompositionEnd,
      );
      boundCompositionEl = null;
    }
    cleanupDictatePad();
  }

  watch([idx, storyIndex], resetDictationState);

  return {
    dictateFocused,
    dictateResult,
    dictateOk,
    dictateDiff,
    dictateSlots,
    activeSlotIndex,
    activeSlotHasValue,
    clearAdvance,
    cleanupDictatePad,
    syncDictatePad,
    selectDictateSlot,
    onSlotMouseDown,
    onSlotClick,
    syncSlotCursor,
    onDictateInput,
    onDictateBlur,
    onDictateKeydown,
    onDictateClearSlot,
    onDictateHintSlot,
    resetDictationState,
    clearDictationFeedback,
    checkDictation,
    bindDictationInput,
    disposeDictation,
  };
}
