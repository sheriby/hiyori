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
  function start(root) {
    const recent = state().history;
    el(root, ".lex-list").innerHTML =
      `<div class="lex-label">最近查过 ${recent.length ? '<button data-lex="clear">清空</button>' : ""}</div>` +
      (recent.length
        ? recent
            .map(
              (x) =>
                `<button class="lex-row" data-lookup="${esc(x.word)}" data-entry="${x.id}"><strong>${esc(x.word)}</strong><small>${esc(x.kana)} · ${x.count} 次</small></button>`,
            )
            .join("")
        : '<p class="lex-muted">暂无记录</p>');
    el(root, ".lex-detail").innerHTML =
      `<div class="lex-label">口语速查</div><div class="lex-picks">${samples.map((t) => `<button data-lookup="${t}">${t}</button>`).join("")}</div>`;
  }
  function mount(root, query = "", id) {
    clearTimeout(root.timer);
    root.innerHTML = `<div class="lex-top"><label>${icon("search")}<input type="search" maxlength="64" autocomplete="off" spellcheck="false" aria-label="日中查词" placeholder="日语、中文、罗马音"></label>${panel.contains(root) ? '<a href="#dictionary" data-lex="expand">词典</a><button data-lex="close" aria-label="关闭">×</button>' : "<small>日中词典</small>"}</div><div class="lex-grid"><div class="lex-list"></div><article class="lex-detail"></article></div>`;
    const input = el(root, "input");
    input.value = query;
    input.focus({ preventScroll: true });
    input.select();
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
    search(root, query, true, id);
  }
  async function get(query) {
    const r = await fetch("/api/lexicon?" + query);
    if (!r.ok) throw Error("词库读取失败");
    return r.json();
  }
  async function search(root, term, remember, id) {
    const query = term.trim(),
      request = ++root.request;
    root.query = query;
    const left = el(root, ".lex-list"),
      right = el(root, ".lex-detail");
    if (!query) return start(root);
    try {
      const data = await get("q=" + encodeURIComponent(query));
      if (request !== root.request || !root.isConnected) return;
      root.results = data.items;
      root.contrast = data.contrast;
      left.innerHTML = data.items
        .map(
          (x) =>
            `<button class="lex-row" data-lex="entry" data-id="${x.id}"><strong lang="ja">${esc(x.word)}</strong><small>${esc(x.kana)}</small><span>${esc(x.zh)}</span></button>`,
        )
        .join("");
      if (!id && !data.items.length) {
        right.innerHTML =
          '<p class="lex-muted">未找到词条，试试原形或假名。</p>';
        return;
      }
      show(root, id || data.items[0].id, remember);
    } catch {
      if (request === root.request)
        right.textContent = "无法读取本地词库，请检查日和服务。";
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
  function describe(x, root) {
    const hint = root.results.find((t) => t.id === x.id)?.hint;
    const note = x.notes?.[0];
    return `<div class="lex-title"><h2 lang="ja">${esc(x.word)}</h2>${aud("x" + x.id)}${x.level ? "<span>" + esc(x.level) + "</span>" : ""}</div>
 <div class="lex-reading">${esc(x.kana)}</div>
 ${hint ? `<p class="lex-note">${esc(root.query)} → ${esc(x.word)}<br>${esc(hint)}</p>` : ""}
 <ol>${x.senses.map(([zh, pos]) => `<li>${pos ? `<small>${esc(pos)}</small>` : ""}${esc(zh)}</li>`).join("")}</ol>
 ${root.contrast ? `<section><h3>「${esc(root.query)}」怎么说</h3>${esc(root.contrast)}</section>` : ""}
 ${note ? `<section><h3>近义辨析</h3>${esc(note)}${x.notes[1].map(([w, t, n]) => `<details><summary>${esc(w)}　${esc(t || "")}</summary>${esc(n)}</details>`).join("")}</section>` : ""}
 ${x.variants.length > 2 ? `<section><h3>写法与读音</h3>${x.variants.map(esc).join("　")}</section>` : ""}
 ${x.kanji.length ? `<section><h3>汉字</h3>${x.kanji.map(([c, on, kun, count]) => `<div class="lex-kanji"><b>${esc(c)}</b><div>${count || ""} 画　音　${esc(on?.join("、") || "—")}<br>训　${esc(kun?.join("、") || "—")}</div></div>`).join("")}</section>` : ""}
 <a class="lex-credit" href="#sources">Tomoshi · JMdict · CC BY-SA 4.0 ↗</a>`;
  }
  async function show(root, id, remember) {
    const request = ++root.request;
    const right = el(root, ".lex-detail");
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
  function open(query = "", id) {
    const root = panel.open ? el(panel, ".lex") : el(app, ".lex");
    if (root) {
      mount(root, query, id);
      return;
    }
    panel.innerHTML = page();
    panel.showModal();
    mount(el(panel, ".lex"), query, id);
  }
  panel.addEventListener("close", () => {
    if (activeClip?.startsWith("x")) stopSound();
    panel.replaceChildren();
  });
  window.addEventListener("hashchange", () => panel.close());
  document.addEventListener("click", (e) => {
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
        location.hash = "dictionary/" + encodeURIComponent(root.query);
        panel.close();
        break;
      case "entry":
        show(root, +b.dataset.id, true);
        break;
    }
  });
  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.code === "KeyK" && !e.isComposing) {
      e.preventDefault();
      const input = el(panel.open ? panel : app, ".lex input");
      if (input) {
        input.focus();
        input.select();
      } else open(window.getSelection().toString().trim().slice(0, 64));
    }
  });
  document.addEventListener("DOMContentLoaded", () => {
    el(document, ".dict-link").innerHTML = icon("search") + "<span>词典</span>";
  });
  return { page, open, mount };
})();
