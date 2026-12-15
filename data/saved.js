const savedFilters = (() => {
  let selected = "";
  const categories = { w: "词汇", g: "语法", l: "课文", s: "句子" };

  return function savedFilters(main) {
    const tools = main.querySelector(".saved-tools");
    const rows = [...main.querySelectorAll(".saved-tools ~ .listrow")];
    if (!tools || !rows.length) {
      selected = "";
      return;
    }
    const counts = new Map([["", rows.length]]);
    for (const row of rows) {
      const key = row.querySelector('[data-do^="star:"]').dataset.do.split(":")[1];
      const group = key[0] === "x" ? "w" : /^n\d+-s/.test(key) ? "s" : key[0];
      row.dataset.group = group;
      const level = row.querySelector(".tiny");
      if (level && group !== "s") {
        level.textContent = level.textContent.replace(/\s*·\s*$/, "");
        level.className = "level-tag";
        level.dataset.level = level.textContent;
        row.querySelector("strong").after(level);
      }
      counts.set(group, (counts.get(group) || 0) + 1);
    }
    if (!counts.has(selected) || counts.size <= 2) selected = "";
    if (counts.size <= 2) return;

    const filters = document.createElement("div");
    filters.className = "saved-filters";
    filters.setAttribute("role", "group");
    filters.setAttribute("aria-label", "收藏分类");
    const select = (key) => {
      selected = key;
      for (const button of filters.children)
        button.setAttribute("aria-pressed", String(button.value === key));
      for (const row of rows) row.hidden = !!key && row.dataset.group !== key;
      tools.querySelector(".count").textContent = "共 " + counts.get(key) + " 项";
    };
    for (const [key, label] of Object.entries({ "": "全部", ...categories })) {
      if (!counts.has(key)) continue;
      const button = document.createElement("button");
      button.textContent = label;
      button.value = key;
      button.onclick = () => {
        stopSound();
        select(key);
        main.scrollTop = 0;
      };
      filters.append(button);
    }
    tools.before(filters);
    select(selected);
  };
})();
