import { icon } from "../src/utils/icons.js";
import { triggerKeyFeedback } from "../src/utils/keyboardFeedback.ts";

// Set inputMode before focus so Android doesn't open the IME over the pad.
export function setupRomajiPad(input) {
  const preference = "hiyori.systemKeyboard";
  const anchor = input.closest(".dictate form") || input;
  const isDictate = Boolean(input.closest(".dictate"));
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "romaji-switch";
  const pad = document.createElement("div");
  pad.className = "romaji-pad";
  anchor.after(pad);

  function select(system) {
    input.inputMode = system ? "text" : "none";
    input.placeholder = system
      ? isDictate
        ? "听写本句（可加标点）"
        : "输入罗马音或日语"
      : isDictate
        ? "输入罗马音，可加 、。"
        : "输入罗马音";
    toggle.setAttribute("aria-label", system ? "内置键盘" : "系统键盘");
    toggle.innerHTML = system ? "内置键盘" : icon("keyboard");
    if (system) anchor.after(toggle);
    else pad.lastElementChild.prepend(toggle);
    pad.hidden = system;
  }

  toggle.onclick = () => {
    input.blur();
    select(!pad.hidden);
    localStorage.setItem(preference, String(pad.hidden));
    input.focus({ preventScroll: true });
  };

  for (const keys of ["qwertyuiop", "asdfghjkl", "'zxcvbnm⌫", ["-", "、", "空格", "。", "收起"]]) {
    const row = document.createElement("div");
    for (const letter of keys) {
      const key = document.createElement("button");
      key.type = "button";
      key.value = letter;
      if (letter === "空格" || letter === "收起") {
        key.setAttribute("aria-label", letter);
        key.innerHTML = icon(letter === "空格" ? "spacebar" : "collapseKeyboard");
      } else key.textContent = letter;
      if (letter === "⌫") key.setAttribute("aria-label", "退格");
      row.append(key);
    }
    pad.append(row);
  }

  select(localStorage.getItem(preference) === "true");
  input.addEventListener("focus", () => {
    if (input.inputMode === "none") pad.hidden = false;
  });
  pad.onpointerdown = (event) => {
    event.preventDefault();
    const key = event.target.closest("button");
    if (!key) return;
    const label = key.value;
    const kind =
      label === "⌫"
        ? "delete"
        : key === toggle || label === "空格" || label === "收起" || label === "、" || label === "。"
          ? "mod"
          : "key";
    triggerKeyFeedback(kind);
  };
  pad.onclick = (event) => {
    const key = event.target.closest("button");
    if (!key || key === toggle) return;
    const label = key.value;
    if (label === "收起") {
      input.blur();
      pad.hidden = true;
      return;
    }
    const letter = label === "空格" ? " " : label;
    const erase = letter === "⌫";
    const end = input.selectionEnd;
    let start = input.selectionStart;
    if (erase && start === end) {
      if (!start) {
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Backspace", bubbles: true, cancelable: true }));
        input.focus({ preventScroll: true });
        return;
      }
      start -= Array.from(input.value.slice(0, start)).pop().length;
    }
    input.setRangeText(erase ? "" : letter, start, end, "end");
    input.dispatchEvent(new InputEvent("input", {
      bubbles: true,
      inputType: erase ? "deleteContentBackward" : "insertText",
      data: erase ? null : letter,
    }));
    input.focus({ preventScroll: true });
  };
}
