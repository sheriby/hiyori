// Set inputMode before focus so Android doesn't open the IME over the pad.
window.setupRomajiPad = (input) => {
  const preference = "hiyori.systemKeyboard";
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "romaji-switch";
  const pad = document.createElement("div");
  pad.className = "romaji-pad";
  input.after(toggle, pad);

  function select(system) {
    input.inputMode = system ? "text" : "none";
    input.placeholder = system ? "输入罗马音或日语" : "输入罗马音";
    toggle.textContent = system ? "内置键盘" : "系统键盘";
    pad.hidden = system;
  }
  select(localStorage.getItem(preference) === "true");
  toggle.onclick = () => {
    input.blur();
    select(!pad.hidden);
    localStorage.setItem(preference, String(pad.hidden));
    input.focus({ preventScroll: true });
  };

  for (const keys of ["qwertyuiop", "asdfghjkl", "-zxcvbnm'⌫"]) {
    const row = document.createElement("div");
    for (const letter of keys) {
      const key = document.createElement("button");
      key.type = "button";
      key.textContent = letter;
      if (letter === "⌫") key.setAttribute("aria-label", "退格");
      row.append(key);
    }
    pad.append(row);
  }

  pad.onpointerdown = (event) => event.preventDefault();
  pad.onclick = (event) => {
    if (event.target.tagName !== "BUTTON") return;
    const letter = event.target.textContent;
    const erase = letter === "⌫";
    const end = input.selectionEnd;
    let start = input.selectionStart;
    if (erase && start === end) {
      if (!start) return;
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
};
