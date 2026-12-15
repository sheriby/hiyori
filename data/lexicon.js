const Lexicon = (() => {
  const panel = document.getElementById("lex-dialog");
  const page = () => '<section class="lex"></section>';
  const state = () => (db.lexicon ??= { history: [] });
  const el = (root, s) => root.querySelector(s);
  const samples = [
    "食べてる",
    "看",
    "わかんない",
    "何してんの",
    "すげえ",
    "やべえ",
    "マジで",
    "ちゃった",
  ];
  function mobileView(root, view) {
    if (!window.offlineLookup) return;
    root.dataset.view = view;
    el(root, ".lex-grid").scrollTop = 0;
    if (view === "detail") el(root, "input").blur();
  }
  function start(root) {
    mobileView(root, "start");
    const recent = state().history;
    root.entry = null;
    el(root, ".lex-list").innerHTML =
      `<div class="lex-label">最近查过 ${recent.length ? '<button data-lex="clear">清空</button>' : ""}</div>` +
      (recent.length
        ? recent
            .map(
              (x) =>
                `<button class="lex-row" data-lookup="${esc(x.word)}" data-entry="${x.id}"><strong>${wordLabel(x.word, x.word, x.kana, x.id)}</strong><small>${wordLabel(x.kana, x.word, x.kana, x.id)} · ${x.count} 次</small></button>`,
            )
            .join("")
        : '<p class="lex-muted">暂无记录</p>');
    el(root, ".lex-detail").innerHTML =
      `<div class="lex-label">口语速查</div><div class="lex-picks">${samples.map((t) => `<button data-lookup="${t}">${passageText(t)}</button>`).join("")}</div>`;
  }
  function mount(root, query = "", id, reading) {
    clearTimeout(root.timer);
    root.innerHTML = `<div class="lex-top"><label>${icon("search")}<input type="search" maxlength="64" autocomplete="off" spellcheck="false" aria-label="日中查词" placeholder="日语、中文、罗马音"></label>${panel.contains(root) ? `<a href="#dictionary" data-lex="expand">词典</a><button type="button" class="lex-close" data-lex="close" aria-label="关闭">${icon("close")}</button>` : "<small>日中词典</small>"}</div><div class="lex-grid"><div class="lex-list"></div><article class="lex-detail"></article></div>`;
    const input = el(root, "input");
    input.value = query;
    if (window.offlineLookup) {
      el(root, ".lex-top").insertAdjacentHTML("afterbegin",
        `<button type="button" class="lex-back-btn" data-lex="results" aria-label="返回搜索结果">${icon("chev")}</button>`);
    }
    if (!window.offlineLookup || !query) {
      input.focus({ preventScroll: true });
      input.select();
    }
    input.oninput = (e) => {
      clearTimeout(root.timer);
      root.request++;
      if (!e.isComposing)
        root.timer = setTimeout(() => search(root, input.value, false), 180);
    };
    input.onkeydown = (e) => {
      if (e.key === "Escape" && panel.open && !e.isComposing) {
        e.preventDefault();
        panel.close();
        return;
      }
      if (e.key === "Enter" && !e.isComposing) {
        clearTimeout(root.timer);
        search(root, input.value, true);
      }
    };
    root.request = (root.request || 0) + 1;
    search(root, query, true, id, reading);
  }
  async function get(query) {
    if (window.offlineLookup) return window.offlineLookup(query);
    const r = await fetch("/api/lexicon?" + query);
    if (!r.ok) throw Error("词库读取失败");
    return r.json();
  }
  async function search(root, term, remember, id, reading) {
    const query = term.trim(),
      request = ++root.request;
    root.query = query;
    root.entry = null;
    mobileView(root, "list");
    const left = el(root, ".lex-list"),
      right = el(root, ".lex-detail");
    if (!query) return start(root);
    if (window.offlineLookup) left.replaceChildren();
    try {
      const data = await get("q=" + encodeURIComponent(query));
      if (request !== root.request || !root.isConnected) return;
      if (reading)
        id =
          data.items.find((t) => t.kana === reading && t.word === query)?.id ||
          id;
      root.results = data.items;
      root.contrast = data.contrast;
      left.innerHTML = data.items
        .map(
          (x) =>
            `<button class="lex-row" data-lex="entry" data-id="${x.id}"><strong lang="ja">${wordLabel(x.word, x.word, x.kana, x.id)}</strong><small>${wordLabel(x.kana, x.word, x.kana, x.id)}</small><span>${esc(x.zh)}</span></button>`,
        )
        .join("");
      if (!id && !data.items.length) {
        mobileView(root, "start");
        right.innerHTML =
          '<p class="lex-muted">未找到词条，试试原形或假名。</p>';
        return;
      }
      if (window.offlineLookup && !remember && !id) return;
      show(root, id || data.items[0].id, remember);
    } catch {
      if (request === root.request)
        (window.offlineLookup ? left : right).textContent = window.offlineLookup
          ? "词库读取失败，请检查可用空间后重试。"
          : "无法读取本地词库，请检查日和服务。";
    }
  }
  function rememberEntry(x) {
    const data = state();
    const old = data.history.find((t) => t.id === x.id);
    data.history = [
      { word: x.word, kana: x.kana, id: x.id, count: (old?.count || 0) + 1 },
      ...data.history.filter((t) => t.id !== x.id),
    ].slice(0, 100);
    save();
  }
  function courseId(x) {
    const reads = x.variants
      .filter((s) => /^[ぁ-ヿー]+$/.test(s))
      .map(Hiyori.clean);
    return spellings.findIndex(
      (word, id) =>
        x.variants.includes(word) && reads.includes(Hiyori.clean(WORDS[id][1])),
    );
  }
  function examples(x, w) {
    const matches = [];
    const forms = new Set([
      x.word,
      ...x.variants.filter((t) => t.length >= 2 && /\p{Script=Han}/u.test(t)),
    ]);
    for (const [s, story] of STORIES.entries()) {
      for (const [j, [jp, zh, hits]] of story.lines.entries()) {
        if (
          (w >= 0 && hits?.[w]) ||
          N5_INDEX.lines[s][j].some((idx) => {
            const [t, b, p] = N5_INDEX.tokens[idx];
            return (
              forms.has(b) &&
              (!["助词", "助动"].includes(p) ||
                x.senses.some(([, tag]) => tag.includes("助")))
            );
          })
        ) {
          matches.push({
            jp,
            zh,
            clip: "s" + s + "-" + j,
            url: "lesson/" + Math.floor(s / 6) + "/" + (s % 6),
            name: unitName(Math.floor(s / 6)) + " · " + story.label,
          });
        }
      }
    }
    if (w >= 0 && owners.w[w] > 0) {
      const loc = wordSection(w);
      if (loc) {
        const [i, n] = loc,
          k = passageId(i, n);
        PASSAGES[k].forEach(([jp, zh, hits], j) => {
          if (hits?.[w])
            matches.push({
              jp,
              zh,
              clip: "p" + k + "-" + j,
              url: "flash/lesson/" + i,
              name: unitName(i) + " · 第 " + (n + 1) + " 节",
            });
        });
      }
    }
    if (!matches.length) return "";
    const row = ({ jp, zh, clip, url, name }) =>
      `<div class="lex-example"><a href="#${url}">${esc(name)} ↗</a><div lang="ja">${passageText(jp)}${aud(clip)}</div><small>${esc(zh)}</small></div>`;
    return `<section><h3>课文例句 · ${matches.length}</h3>${matches.slice(0, 2).map(row).join("")}${matches.length > 2 ? `<details><summary>更多例句</summary>${matches.slice(2).map(row).join("")}</details>` : ""}</section>`;
  }
  function course(x, w) {
    const loc = wordSection(w);
    if (!loc) return "";
    const [i, n] = loc;
    return `<div class="lex-course"><a href="#flash/lesson/${i}" data-lex-group="${n}">${unitName(i)} · 第 ${n + 1} 节 ↗</a>　${esc(WORDS[w][2])}
    <small>认词 ${Review.clock(db.review[w])}　听写 ${Review.clock(db.skills.hear[w])}　回忆 ${Review.clock(db.skills.recall[w])}</small></div>`;
  }
  function selection() {
    const s = window.getSelection();
    if (!s.rangeCount || s.isCollapsed) return "";
    const frag = s.getRangeAt(0).cloneContents();
    frag.querySelectorAll("rt,button").forEach((n) => n.remove());
    return frag.textContent.trim().slice(0, 64);
  }
  const fromTouch = e => e.pointerType === "touch" || e.sourceCapabilities?.firesTouchEvents;
  const touchControl = "a,button,summary,label,input,textarea,select,[contenteditable=true]," +
    "[role=button],[role=link],[role=tab],[role=option],[data-do],[data-lookup],[data-lex]";
  const touchText = [
    ".dialogline .jp",
    "[data-reading-source] [lang=ja]",
    ".rule-example > [lang=ja]",
    ".example-deck .jp",
    ".usage > [lang=ja]",
    ".grammar-links .phonetics > p[lang=ja]",
    ".lex-example > [lang=ja]",
  ].join(",");
  // A double click must not run the link/button's first click. Keyboard
  // activation and clicks outside a word still run immediately.
  let pending;
  function finishClick() {
    if (!pending) return;
    const { control, timer } = pending;
    clearTimeout(timer);
    pending = null;
    if (control.isConnected && !control.closest("dialog:not([open])"))
      control.click();
  }
  document.addEventListener(
    "click",
    (e) => {
      if (!e.detail || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      let control = e.target.closest("a,button,summary");
      const word = e.target.closest("[data-word]");
      if (fromTouch(e)) {
        // Only running text is tappable. Controls and inspectable dialogue lines never misfire lookup.
        if (
          !word?.closest(touchText) ||
          e.target.closest(touchControl) ||
          word.closest(".scene-lines[data-scene] .dialogline")
        )
          return;
        e.preventDefault();
        e.stopImmediatePropagation();
        const { entry, reading } = word.dataset;
        open(word.dataset.word, Number(entry) || undefined, reading);
        return;
      }
      if (pending) {
        if (control === pending.control && e.detail > 1) {
          clearTimeout(pending.timer);
          pending = null;
          e.preventDefault();
          e.stopImmediatePropagation();
          return;
        }
        const action = control?.dataset.do;
        finishClick();
        if (control && !control.isConnected) {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (!/^(tile-|drill-)/.test(action)) return;
          control = app.querySelector('[data-do="' + CSS.escape(action) + '"]');
          if (!control) return;
          if (!word) {
            control.click();
            return;
          }
        }
      }
      if (!word || !control || control.matches(".detail-pane .chunk")) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (control.getAttribute("aria-disabled") !== "true")
        pending = { control, timer: setTimeout(finishClick, 380) };
    },
    true,
  );
  document.addEventListener("dblclick", (e) => {
    if (fromTouch(e)) return;
    const token = e.target.closest("[data-word]");
    if (!token) return;
    e.preventDefault();
    clearTimeout(pending?.timer);
    pending = null;
    window.getSelection().removeAllRanges();
    const { word, entry, reading } = token.dataset;
    open(word, Number(entry) || undefined, reading);
  });
  function cardKey(x) {
    const w = courseId(x);
    return w >= 0 ? "w" + w : "x" + x.id;
  }
  function keep(x) {
    const cards = (state().cards ??= {});
    cards[x.id] = [x.word, x.kana, x.senses[0][0]];
  }
  const extraQueue = () => (state().review ??= {});
  const card = (id) => state().cards[id.slice(1)];
  const due = () => Review.due(extraQueue()).map((id) => "x" + id);
  function controls(x) {
    const key = cardKey(x),
      external = key.startsWith("x"),
      id = +key.slice(1);
    const progress = (external ? extraQueue() : db.review)[id];
    return `<div class="lex-controls">${star(key)}${progress ? (progress.due <= Date.now() ? '<a href="#flash/due">去复习</a>' : `<small>复习 · ${Review.clock(progress)}</small>`) : '<button data-lex="review">＋ 加入复习</button>'}</div>`;
  }
  function savedRow(key) {
    const [word, kana, meaning] = card(key);
    return `<div class="listrow"><button data-lookup="${esc(word)}" data-entry="${key.slice(1)}"><small class="tiny">词典 · </small><strong>${wordLabel(word, word, kana, key.slice(1))}</strong><small class="reading">${wordLabel(kana, word, kana, key.slice(1))} · ${esc(meaning)}</small></button><span class="push"></span>${aud(key)}${star(key)}</div>`;
  }
  document.addEventListener(
    "click",
    (e) => {
      const b = e.target.closest('.lex [data-do^="star:x"]');
      if (b) keep(b.closest(".lex").entry);
    },
    true,
  );
  function describe(x, root) {
    const w = courseId(x);
    const level = w >= 0 ? levelOf("w", w) : x.level;
    const hint = root.results.find((t) => t.id === x.id)?.hint;
    const note = x.notes?.[0];
    return `<div class="lex-title"><h2 lang="ja">${wordLabel(x.word, x.word, x.kana, x.id)}</h2>${aud("x" + x.id)}${level ? "<span>" + esc(level) + "</span>" : ""}${controls(x)}</div>
 <div class="lex-reading">${wordLabel(x.kana, x.word, x.kana, x.id)}</div>
 ${hint ? `<p class="lex-note">${esc(root.query)} → ${esc(x.word)}<br>${esc(hint)}</p>` : ""}
 ${course(x, w)}
 ${x.tip ? '<p class="lex-note">' + esc(x.tip) + "</p>" : ""}
 <ol>${x.senses.map(([zh, pos]) => `<li>${pos ? `<small>${esc(pos)}</small>` : ""}${esc(zh)}</li>`).join("")}</ol>
 ${root.contrast ? `<section><h3>「${esc(root.query)}」怎么说</h3>${esc(root.contrast)}</section>` : ""}
 ${examples(x, w)}
 ${note ? `<section><h3>近义辨析</h3>${esc(note)}${x.notes[1].map(([w, t, n]) => `<details><summary>${wordLabel(w)}　${esc(t || "")}</summary>${esc(n)}</details>`).join("")}</section>` : ""}
 ${x.variants.length > 2 ? `<section><h3>写法与读音</h3>${x.variants.map((t) => wordLabel(t, x.word, x.kana, x.id)).join("　")}</section>` : ""}
 ${x.kanji.length ? `<section><h3>汉字</h3>${x.kanji.map(([c, on, kun, count]) => `<div class="lex-kanji"><b>${wordLabel(c)}</b><div>${count || ""} 画　音　${on?.map((t) => wordLabel(t, c)).join("、") || "—"}<br>训　${kun?.map((t) => wordLabel(t, c)).join("、") || "—"}</div></div>`).join("")}</section>` : ""}
 <a class="lex-credit" href="#sources">Tomoshi · JMdict · CC BY-SA 4.0 ↗</a>`;
  }
  async function show(root, id, remember) {
    const request = ++root.request;
    const right = el(root, ".lex-detail");
    mobileView(root, "detail");
    if (window.offlineLookup) right.replaceChildren();
    try {
      const x = await get("id=" + id);
      if (request !== root.request || !root.isConnected) return;
      root.entry = x;
      clearTimeout(root.recordTimer);
      if (remember) rememberEntry(x);
      else
        root.recordTimer = setTimeout(() => {
          if (root.isConnected && root.request === request) rememberEntry(x);
        }, 1200);
      root
        .querySelectorAll(".lex-row")
        .forEach((b) => b.classList.toggle("selected", +b.dataset.id === id));
      right.innerHTML = describe(x, root);
      right.scrollTop = 0;
    } catch (e) {
      if (request === root.request) right.textContent = "词条加载失败。";
    }
  }
  function open(query = "", id, reading) {
    const root = panel.open
      ? el(panel, ".lex")
      : document.querySelector("dialog[open]")
        ? null
        : el(app, ".lex");
    if (root) {
      mount(root, query, id, reading);
      return;
    }
    panel.innerHTML = page();
    panel.showModal();
    mount(el(panel, ".lex"), query, id, reading);
  }
  panel.addEventListener("close", () => {
    if (panel.open) return;
    if (activeClip?.startsWith("x")) stopSound();
    panel.replaceChildren();
  });
  window.addEventListener("hashchange", () => panel.close());
  document.addEventListener("click", (e) => {
    const jump = e.target.closest(".lex a[href]");
    if (jump && !e.metaKey && !e.ctrlKey) {
      if (jump.hasAttribute("data-lex-group")) {
        const i = +jump.hash.split("/").at(-1);
        const group = (db.groups[i] ??= { passed: [], sessions: {} });
        group.active = +jump.dataset.lexGroup;
        save();
        if (location.hash === jump.hash) render(false);
      }
      if (panel.open && jump.hash === location.hash) panel.close();
    }
    const b = e.target.closest("[data-lex],[data-lookup]");
    if (e.target === panel) {
      panel.close();
      return;
    }
    if (!b) return;
    const root = b.closest(".lex");
    if (b.hasAttribute("data-lookup"))
      return open(b.dataset.lookup, +b.dataset.entry || undefined);
    switch (b.dataset.lex) {
      case "results":
        root.request++;
        if (!el(root, ".lex-row")) return mount(root);
        mobileView(root, "list");
        break;
      case "review": {
        const x = root.entry,
          key = cardKey(x),
          id = +key.slice(1);
        const outside = key.startsWith("x");
        if (outside) keep(x);
        const queue = outside ? extraQueue() : db.review;
        queue[id] ??= { level: 0, due: Date.now() };
        save();
        b.closest(".lex-controls").outerHTML = controls(x);
        const loc = el(root, ".lex-course");
        if (loc) loc.outerHTML = course(x, courseId(x));
        break;
      }
      case "clear":
        state().history = [];
        save();
        start(root);
        break;
      case "close":
        panel.close();
        break;
      case "expand":
        e.preventDefault();
        location.hash =
          "dictionary/" +
          encodeURIComponent(root.query) +
          (root.entry ? "/" + root.entry.id : "");
        panel.close();
        break;
      case "entry":
        show(root, +b.dataset.id, true);
        break;
    }
  });
  function quickLookup(query = "") {
    const input = el(panel.open ? panel : app, ".lex input");
    if (input) {
      input.focus();
      input.select();
    } else open(query);
  }
  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.code === "KeyK" && !e.isComposing) {
      e.preventDefault();
      quickLookup(selection());
    }
  });
  function setupSearch() {
    const link = el(document, ".dict-link");
    if (!link) return;
    if (!link.dataset.vueManaged) {
      const shortcut = /Mac/.test(navigator.platform) ? "⌘ K" : "Ctrl K";
      link.innerHTML =
        icon("search") + "<span>日中查词</span><kbd>" + shortcut + "</kbd>";
      link.title = "日中词典 · " + shortcut;
    }
    link.onclick = (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      quickLookup();
    };
  }
  return { setupSearch, page, open, mount, due, card, extraQueue, savedRow };
})();
