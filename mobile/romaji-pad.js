import { icon } from "../src/utils/icons.js";
import { triggerKeyFeedback } from "../src/utils/keyboardFeedback.ts";

const PREF_KEY = "hiyori-system-keyboard";
const LEGACY_PREF_KEY = "hiyori.systemKeyboard";
const controllers = new WeakMap();

function safeGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}

function safeRemove(key) {
  try {
    localStorage.removeItem(key);
  } catch {}
}

// Set inputMode before focus so Android doesn't open the IME over the pad.
export function setupRomajiPad(input) {
  controllers.get(input)?.abort();
  const controller = new AbortController();
  const { signal } = controller;
  controllers.set(input, controller);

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

  function applyKey(label) {
    if (label === "收起") {
      input.blur();
      pad.hidden = true;
      return;
    }
    const letter = label === "空格" ? " " : label;
    const erase = letter === "⌫";
    const end = input.selectionEnd ?? input.value.length;
    let start = input.selectionStart ?? end;
    if (erase && start === end) {
      if (!start) {
        input.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Backspace",
            bubbles: true,
            cancelable: true,
          }),
        );
        input.focus({ preventScroll: true });
        return;
      }
      const prev = Array.from(input.value.slice(0, start)).pop();
      start -= prev ? prev.length : 1;
    }
    input.setRangeText(erase ? "" : letter, start, end, "end");
    input.dispatchEvent(
      new InputEvent("input", {
        bubbles: true,
        inputType: erase ? "deleteContentBackward" : "insertText",
        data: erase ? null : letter,
      }),
    );
    input.focus({ preventScroll: true });
  }

  let repeatDelay;
  let repeatTimer;
  let repeatedBackspace = false;

  function stopRepeat() {
    clearTimeout(repeatDelay);
    clearInterval(repeatTimer);
    repeatDelay = undefined;
    repeatTimer = undefined;
  }

  signal.addEventListener("abort", stopRepeat);

  toggle.onclick = () => {
    input.blur();
    select(!pad.hidden);
    safeSet(PREF_KEY, String(pad.hidden));
    safeRemove(LEGACY_PREF_KEY);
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

  const savedSystem = safeGet(PREF_KEY) ?? safeGet(LEGACY_PREF_KEY);
  select(savedSystem === "true");

  input.addEventListener(
    "focus",
    () => {
      if (input.inputMode === "none" && pad.isConnected) pad.hidden = false;
    },
    { signal },
  );

  pad.onpointerdown = (event) => {
    event.preventDefault();
    stopRepeat();
    repeatedBackspace = false;
    const key = event.target instanceof Element ? event.target.closest("button") : null;
    if (!key) return;
    const label = key.value;
    const kind =
      label === "⌫"
        ? "delete"
        : key === toggle || label === "空格" || label === "收起" || label === "、" || label === "。"
          ? "mod"
          : "key";
    triggerKeyFeedback(kind);
    if (label === "⌫") {
      repeatDelay = setTimeout(() => {
        repeatedBackspace = true;
        applyKey("⌫");
        triggerKeyFeedback("delete");
        repeatTimer = setInterval(() => {
          if (!pad.isConnected || pad.hidden) return stopRepeat();
          applyKey("⌫");
          triggerKeyFeedback("delete");
        }, 65);
      }, 380);
    }
  };

  pad.onpointerup = stopRepeat;
  pad.onpointercancel = stopRepeat;
  pad.onpointerleave = stopRepeat;

  pad.onclick = (event) => {
    stopRepeat();
    const key = event.target instanceof Element ? event.target.closest("button") : null;
    if (!key || key === toggle) return;
    if (key.value === "⌫" && repeatedBackspace) {
      repeatedBackspace = false;
      return;
    }
    applyKey(key.value);
  };
}
