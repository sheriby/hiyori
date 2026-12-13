// Offline keyboard for word drills. Only Latin runs are converted; native IME
// composition and already committed Japanese text are left alone.
const Romaji = (() => {
  const map = Object.create(null);
  for (const [lead, row] of Object.entries({
    "": "あいうえお",
    k: "かきくけこ",
    s: "さしすせそ",
    t: "たちつてと",
    n: "なにぬねの",
    h: "はひふへほ",
    m: "まみむめも",
    r: "らりるれろ",
    g: "がぎぐげご",
    z: "ざじずぜぞ",
    d: "だぢづでど",
    b: "ばびぶべぼ",
    p: "ぱぴぷぺぽ",
    x: "ぁぃぅぇぉ",
    l: "ぁぃぅぇぉ",
  })) {
    [...row].forEach((v, i) => (map[lead + "aiueo"[i]] = v));
  }
  for (const [lead, base] of Object.entries({
    ky: "き",
    gy: "ぎ",
    sh: "し",
    sy: "し",
    j: "じ",
    jy: "じ",
    zy: "じ",
    ch: "ち",
    ty: "ち",
    cy: "ち",
    dy: "ぢ",
    ny: "に",
    hy: "ひ",
    by: "び",
    py: "ぴ",
    my: "み",
    ry: "り",
    fy: "ふ",
    vy: "ゔ",
    xy: "",
    ly: "",
  })) {
    [..."ゃぃゅぇょ"].forEach(
      (small, i) => (map[lead + "aiueo"[i]] = base + small),
    );
  }
  Object.assign(map, {
    shi: "し",
    chi: "ち",
    tsu: "つ",
    fu: "ふ",
    ji: "じ",
    ya: "や",
    yu: "ゆ",
    yo: "よ",
    ye: "いぇ",
    wa: "わ",
    wi: "うぃ",
    we: "うぇ",
    wo: "を",
    fa: "ふぁ",
    fi: "ふぃ",
    fe: "ふぇ",
    fo: "ふぉ",
    va: "ゔぁ",
    vi: "ゔぃ",
    vu: "ゔ",
    ve: "ゔぇ",
    vo: "ゔぉ",
    tsa: "つぁ",
    tsi: "つぃ",
    tse: "つぇ",
    tso: "つぉ",
    thi: "てぃ",
    dhi: "でぃ",
    thu: "てゅ",
    dhu: "でゅ",
    twu: "とぅ",
    dwu: "どぅ",
    xtsu: "っ",
    ltsu: "っ",
    xtu: "っ",
    ltu: "っ",
    xn: "ん",
    "n'": "ん",
    "-": "ー",
  });
  function syllables(run) {
    let result = "";
    for (let i = 0; i < run.length;) {
      const c = run[i],
        next = run[i + 1] || "";
      if (c === "n" && !/[aiueoy']/.test(next)) {
        result += "ん";
        i += next === "n" && !/[aiueoy]/.test(run[i + 2] || "") ? 2 : 1;
      } else if (
        (c === next && /[bcdfghjkmprstz]/.test(c)) ||
        run.startsWith("tch", i)
      ) {
        result += "っ";
        i++;
      } else {
        let key = run.slice(i, i + 4);
        while (key && !map[key]) key = key.slice(0, -1);
        result += map[key] || c;
        i += key.length || 1;
      }
    }
    return result;
  }
  function convert(text, katakana = false) {
    return text.replace(/[a-zＡ-Ｚａ-ｚ'’＇－-]+/gi, (run) => {
      const kana = syllables(
        run.normalize("NFKC").toLowerCase().replaceAll("’", "'"),
      );
      return katakana
        ? kana.replace(/[ぁ-ゖ]/g, (c) =>
            String.fromCharCode(c.charCodeAt(0) + 96),
          )
        : kana;
    });
  }
  function bind(input, katakana) {
    // Keep the source while typing continuously, so a visible ん can become
    // な or にゃ with the next keystroke. Edits start from the displayed text.
    let previous, composing = false;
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
      if (composing || event.isComposing) return;
      if (event.inputType?.startsWith("delete")) previous = null;
      else update();
    });
    function update() {
      const cursor = input.selectionStart;
      if (cursor !== input.selectionEnd) {
        previous = null;
        return;
      }
      const left = input.value.slice(0, cursor),
        right = input.value.slice(cursor);
      let raw = left;
      if (
        previous &&
        right === previous.right &&
        left.startsWith(previous.display)
      ) {
        raw = previous.raw + left.slice(previous.display.length);
      }
      const display = convert(raw, katakana);
      previous = { raw, display, right };
      if (display !== left) {
        input.value = display + right;
        input.setSelectionRange(display.length, display.length);
      }
    }
  }
  return { convert, bind };
})();
