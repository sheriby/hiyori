import { convertRomaji } from "../domain/romaji.ts";

export interface RomajiChangeMeta {
  pending: boolean;
}

export function bindRomajiInput(
  input: HTMLInputElement | HTMLTextAreaElement,
  katakana = false,
  onChange?: (value: string, meta: RomajiChangeMeta) => void,
): () => void {
  // Live conversion keeps incomplete Latin tokens (like trailing n, ny, sh)
  // directly in the input, so committed kana (e.g. nn -> ん) never glues to
  // subsequent keystrokes.
  let composing = false;
  input.autocapitalize = "none";
  input.setAttribute("autocorrect", "off");
  input.addEventListener("compositionstart", () => {
    composing = true;
  });
  input.addEventListener("compositionend", () => {
    composing = false;
    update();
  });
  input.addEventListener("input", (event) => {
    const inputEvent = event as InputEvent;
    if (composing || inputEvent.isComposing) return;
    if (inputEvent.inputType?.startsWith("delete")) {
      onChange?.(input.value, { pending: /[a-zA-Z]/.test(input.value) });
    } else update();
  });
  function update() {
    const cursor = input.selectionStart;
    if (cursor === null || cursor !== input.selectionEnd) {
      onChange?.(input.value, { pending: /[a-zA-Z]/.test(input.value) });
      return;
    }
    const left = input.value.slice(0, cursor);
    const right = input.value.slice(cursor);
    const display = convertRomaji(left, katakana, true);
    if (display !== left) {
      input.value = display + right;
      input.setSelectionRange(display.length, display.length);
    }
    const pending = /[a-zA-Z]/.test(input.value);
    onChange?.(input.value, { pending });
  }
  return () => {};
}
