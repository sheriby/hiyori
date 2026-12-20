import { convertRomaji } from "../domain/romaji.ts";

interface RomajiSnapshot {
  raw: string;
  display: string;
  right: string;
}

export interface RomajiChangeMeta {
  pending: boolean;
}

export function bindRomajiInput(
  input: HTMLInputElement | HTMLTextAreaElement,
  katakana = false,
  onChange?: (value: string, meta: RomajiChangeMeta) => void,
): () => void {
  // Keep the source while typing continuously, so a visible ん can become
  // な or にゃ with the next keystroke. Edits start from the displayed text.
  let previous: RomajiSnapshot | null = null;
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
      previous = null;
      onChange?.(input.value, { pending: /[a-zA-Z]/.test(input.value) });
    } else update();
  });
  function update() {
    const cursor = input.selectionStart;
    if (cursor === null || cursor !== input.selectionEnd) {
      previous = null;
      onChange?.(input.value, { pending: /[a-zA-Z]/.test(input.value) });
      return;
    }
    const left = input.value.slice(0, cursor);
    const right = input.value.slice(cursor);
    let raw = left;
    if (
      previous &&
      right === previous.right &&
      left.startsWith(previous.display)
    ) {
      raw = previous.raw + left.slice(previous.display.length);
    }
    const display = convertRomaji(raw, katakana, true);
    previous = { raw, display, right };
    if (display !== left) {
      input.value = display + right;
      input.setSelectionRange(display.length, display.length);
    }
    const pending = /[a-zA-Z]/.test(input.value) || /(?:^|[^x])n$/i.test(raw);
    onChange?.(input.value, { pending });
  }
  return () => {
    previous = null;
  };
}
