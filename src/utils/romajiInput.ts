import { convertRomaji } from "../domain/romaji.ts";

export interface RomajiChangeMeta {
  pending: boolean;
}

export interface RomajiInputHandle {
  (): void;
  reset(): void;
  dispose(): void;
  setKatakana(enabled: boolean): void;
}

const PENDING_LATIN_RE = /[a-zA-ZＡ-Ｚａ-ｚ]/;

export function bindRomajiInput(
  input: HTMLInputElement | HTMLTextAreaElement,
  katakana = false,
  onChange?: (value: string, meta: RomajiChangeMeta) => void,
): RomajiInputHandle {
  // Live conversion keeps incomplete Latin tokens (like trailing n, ny, sh)
  // directly in the input, so committed kana (e.g. nn -> ん) never glues to
  // subsequent keystrokes.
  let composing = false;
  let kataMode = katakana;
  input.autocapitalize = "none";
  input.setAttribute("autocorrect", "off");
  if (!input.dataset.kanaMode) {
    input.dataset.kanaMode = kataMode ? "katakana" : "hiragana";
  }

  function onCompositionStart() {
    composing = true;
  }

  function onCompositionEnd() {
    composing = false;
    update();
  }

  function onInput(event: Event) {
    const inputEvent = event as InputEvent;
    // Self-heal if a browser/WebView dropped compositionend on blur or slot switch.
    if (
      composing &&
      inputEvent.isComposing === false &&
      inputEvent.inputType &&
      !inputEvent.inputType.includes("Composition")
    ) {
      composing = false;
    }
    if (composing || inputEvent.isComposing) return;
    if (inputEvent.inputType?.startsWith("delete")) {
      onChange?.(input.value, { pending: PENDING_LATIN_RE.test(input.value) });
    } else {
      update();
    }
  }

  function update() {
    const cursor = input.selectionStart;
    if (cursor === null || cursor !== input.selectionEnd) {
      onChange?.(input.value, { pending: PENDING_LATIN_RE.test(input.value) });
      return;
    }
    const left = input.value.slice(0, cursor);
    const right = input.value.slice(cursor);
    const useKata =
      input.dataset.kanaMode === "katakana"
        ? true
        : input.dataset.kanaMode === "hiragana"
          ? false
          : kataMode;
    const display = convertRomaji(left, useKata, true);
    if (display !== left) {
      input.value = display + right;
      input.setSelectionRange(display.length, display.length);
    }
    const pending = PENDING_LATIN_RE.test(input.value);
    onChange?.(input.value, { pending });
  }

  input.addEventListener("compositionstart", onCompositionStart);
  input.addEventListener("compositionend", onCompositionEnd);
  input.addEventListener("input", onInput);

  function reset() {
    composing = false;
  }

  function setKatakana(enabled: boolean) {
    kataMode = Boolean(enabled);
    input.dataset.kanaMode = kataMode ? "katakana" : "hiragana";
  }

  function dispose() {
    composing = false;
    input.removeEventListener("compositionstart", onCompositionStart);
    input.removeEventListener("compositionend", onCompositionEnd);
    input.removeEventListener("input", onInput);
  }

  const handle = Object.assign(() => reset(), { reset, dispose, setKatakana });
  return handle;
}
