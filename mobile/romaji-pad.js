import { icon } from "../src/utils/icons.js";
import { triggerKeyFeedback } from "../src/utils/keyboardFeedback.ts";

const PREF_KEY = "hiyori-system-keyboard";
const LEGACY_PREF_KEY = "hiyori.systemKeyboard";
const controllers = new WeakMap();
const activePads = new Set();
let globalLifecycleBound = false;
let padSeq = 0;

function pruneDetachedPads() {
  for (const entry of Array.from(activePads)) {
    if (!entry.pad.isConnected || !entry.input.isConnected) {
      entry.controller.abort();
    }
  }
}

function bindGlobalPadLifecycle() {
  if (globalLifecycleBound) return;
  globalLifecycleBound = true;
  window.addEventListener("hashchange", pruneDetachedPads);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pruneDetachedPads();
  });
}

const KEY_ARIA_LABELS = {
  "'": "拨音分隔符撇号",
  "-": "长音符号横杠",
  "、": "日语顿号",
  "。": "日语句号",
  "⌫": "退格删除，长按连续删除",
  カナ: "切换平假名与片假名输入",
  空格: "空格，确认或跳至下一词",
  收起: "收起内置罗马音键盘",
};

function ariaLabelForKey(letter) {
  if (KEY_ARIA_LABELS[letter]) return KEY_ARIA_LABELS[letter];
  if (/^[a-z]$/i.test(letter)) return `字母 ${letter.toUpperCase()}`;
  return letter;
}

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
  bindGlobalPadLifecycle();
  pruneDetachedPads();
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
  pad.id = `romaji-pad-${++padSeq}`;
  pad.className = "romaji-pad";
  pad.setAttribute("role", "group");
  pad.setAttribute("aria-label", "内置罗马音键盘");
  toggle.setAttribute("aria-controls", pad.id);
  anchor.after(pad);

  const entry = { input, pad, toggle, controller };
  activePads.add(entry);

  function select(system) {
    input.inputMode = system ? "text" : "none";
    input.placeholder = system
      ? isDictate
        ? "听写本句（可加标点）"
        : "输入罗马音或日语"
      : isDictate
        ? "输入罗马音，可加 、。"
        : "输入罗马音";
    toggle.setAttribute(
      "aria-label",
      system ? "切换为内置罗马音键盘" : "切换为系统键盘",
    );
    toggle.setAttribute("aria-pressed", String(!system));
    toggle.innerHTML = system ? "内置键盘" : icon("keyboard");
    if (system) anchor.after(toggle);
    else pad.lastElementChild.prepend(toggle);
    pad.hidden = system;
    pad.setAttribute("aria-hidden", String(system));
  }

  function applyKey(label) {
    if (!input.isConnected) return;
    if (label === "カナ") {
      const nextKata = input.dataset.kanaMode !== "katakana";
      input.dataset.kanaMode = nextKata ? "katakana" : "hiragana";
      syncKanaModeButton();
      input.focus({ preventScroll: true });
      return;
    }
    if (label === "收起") {
      input.blur();
      pad.hidden = true;
      pad.setAttribute("aria-hidden", "true");
      toggle.setAttribute("aria-pressed", "false");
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
  let pressedKey = null;

  function clearPressedKey() {
    if (pressedKey && pressedKey !== toggle) {
      pressedKey.setAttribute("aria-pressed", "false");
    }
    pressedKey = null;
  }

  function stopRepeat() {
    clearTimeout(repeatDelay);
    clearInterval(repeatTimer);
    repeatDelay = undefined;
    repeatTimer = undefined;
    clearPressedKey();
  }

  signal.addEventListener("abort", () => {
    stopRepeat();
    activePads.delete(entry);
    if (controllers.get(input) === controller) controllers.delete(input);
    pad.remove();
    toggle.remove();
  });

  toggle.onclick = () => {
    input.blur();
    select(!pad.hidden);
    safeSet(PREF_KEY, String(pad.hidden));
    safeRemove(LEGACY_PREF_KEY);
    input.focus({ preventScroll: true });
  };

  for (const keys of ["qwertyuiop", "asdfghjkl", "'zxcvbnm⌫", ["カナ", "-", "、", "空格", "。", "收起"]]) {
    const row = document.createElement("div");
    for (const letter of keys) {
      const key = document.createElement("button");
      key.type = "button";
      key.value = letter;
      key.setAttribute("aria-label", ariaLabelForKey(letter));
      key.setAttribute("aria-pressed", "false");
      if (letter === "空格" || letter === "收起") {
        key.innerHTML = icon(letter === "空格" ? "spacebar" : "collapseKeyboard");
      } else {
        key.textContent = letter;
      }
      row.append(key);
    }
    pad.append(row);
  }

  const kanaModeBtn = pad.querySelector('button[value="カナ"]');
  function syncKanaModeButton() {
    if (!kanaModeBtn) return;
    const isKata = input.dataset.kanaMode === "katakana";
    kanaModeBtn.textContent = isKata ? "カナ" : "かな";
    kanaModeBtn.classList.toggle("is-katakana", isKata);
    kanaModeBtn.setAttribute("aria-pressed", String(isKata));
    kanaModeBtn.setAttribute(
      "aria-label",
      isKata ? "当前片假名，点击切回平假名" : "当前平假名，点击切换片假名",
    );
  }
  syncKanaModeButton();

  const savedSystem = safeGet(PREF_KEY) ?? safeGet(LEGACY_PREF_KEY);
  select(savedSystem === "true");

  input.addEventListener(
    "focus",
    () => {
      if (!pad.isConnected) {
        controller.abort();
        return;
      }
      if (input.inputMode === "none") {
        pad.hidden = false;
        pad.setAttribute("aria-hidden", "false");
        toggle.setAttribute("aria-pressed", "true");
      }
    },
    { signal },
  );

  input.addEventListener(
    "blur",
    () => {
      stopRepeat();
      queueMicrotask(pruneDetachedPads);
    },
    { signal },
  );

  pad.onpointerdown = (event) => {
    event.preventDefault();
    stopRepeat();
    repeatedBackspace = false;
    const key = event.target instanceof Element ? event.target.closest("button") : null;
    if (!key) return;
    if (key !== toggle) {
      pressedKey = key;
      key.setAttribute("aria-pressed", "true");
    }
    const label = key.value;
    const kind =
      label === "⌫"
        ? "delete"
        : key === toggle || label === "カナ" || label === "空格" || label === "收起" || label === "、" || label === "。"
          ? "mod"
          : "key";
    triggerKeyFeedback(kind);
    if (label === "⌫") {
      repeatDelay = setTimeout(() => {
        if (!pad.isConnected || pad.hidden || !input.isConnected) return stopRepeat();
        repeatedBackspace = true;
        applyKey("⌫");
        triggerKeyFeedback("delete");
        repeatTimer = setInterval(() => {
          if (!pad.isConnected || pad.hidden || !input.isConnected) return stopRepeat();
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
