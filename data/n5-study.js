// Browsing a lesson does not advance the study bookmark.
const N5Study = (() => {
  const pointUrl = (i, n) => stepUrl(i, 2) + "/" + n;
  let preview, current, topicState;

  function section() {
    return route === "point" ? Number(location.hash.split("/")[3] || 0) : Number(part || 0);
  }
  function page(title, body, actions, controls = "") {
    const { i, n, session } = current;
    const tabs = episodes(i)
      .map((s, k) =>
        link(s.label, route === "point" && k < 4 ? pointUrl(i, k) : "lesson/" + i + "/" + k, n === k ? "chosen" : ""),
      )
      .join("");
    return `<div class="narrow lesson-sheet" data-study-title="${title}">
      ${session ? "" : '<div class="chapter-bar"><div class="story-tabs">' + tabs + "</div></div>"}
      ${controls}<div class="sheet-body">${body}</div>
      <div class="actions sheet-footer">${actions}</div></div>`;
  }
  const table = (rows) =>
    rows.length
      ? "<table>" +
        rows
          .map(
            (row, r) =>
              "<tr>" +
              row.map((cell) => (r === 0 ? "<th>" : "<td>") + mixedText(cell.replace(/<br>/g, " ")) + (r === 0 ? "</th>" : "</td>")).join("") +
              "</tr>",
          )
          .join("") +
        "</table>"
      : "";

  function grammar(i, n, session) {
    const s = episodes(i)[n];
    const index = session ? session.ruleIndex : Number(location.hash.split("/")[4]);
    const k = Number.isInteger(index) && s.rules[index] ? index : 0;
    const rule = s.rules[k];
    current = { i, n, session, k };
    const slider =
      s.rules.length < 2
        ? ""
        : '<div class="rule-slider" role="group" aria-label="本节语法点">' +
          s.rules
            .map(
              ({ tab }, j) =>
                `<button data-do="rule-page:${j}" data-no-lookup aria-pressed="${j === k}">${esc(tab)}</button>`,
            )
            .join("") +
          "</div>";
    const [lead = "", ...notes] = rule.notes;
    const [form, ...intro] = lead.split("　");
    const heading = intro.length ? form : rule.tab;
    const explanation = intro.length ? intro.join("　") : lead;
    const topics = k === 0 ? s.topics || [] : [];
    const source = s.lines[rule.source];
    const unit = Math.floor(i / 3);
    const themeLink =
      k === 0 && typeof N5_THEMES !== "undefined" && N5_THEMES[unit]
        ? `<div class="theme-backlink">${link("回看专题 " + pad(unit + 1) + " · " + N5_THEMES[unit].title + icon("chev"), "topic/" + unit, "section-link")}</div>`
        : "";
    const body = `<section class="lesson-rule">
      <div class="rule-main"><div class="panel-head"><h2>${mixedText(heading)}</h2>${rule.g == null ? "" : star("g" + rule.g)}</div>
      ${themeLink}
      ${!i && !n && !k && N5_WARMUP.length ? "<details><summary>发音入门速查</summary>" + table([["例子", "拆拍慢读", "提醒"], ...N5_WARMUP]) + "</details>" : ""}
      ${explanation ? "<p>" + mixedText(explanation) + "</p>" : ""}${table(rule.table)}
      ${[...notes, ...topics].map((t) => '<p class="rule-note">' + mixedText(t) + "</p>").join("")}
      ${
        source
          ? `<div class="rule-source"><div class="rule-example"><div lang="ja">${passageText(source[0], [rule.phrase])}</div>
        ${aud("s" + (6 * i + n) + "-" + rule.source, "重听课文")}<small>${esc(source[1])}</small></div></div>`
          : ""
      }
      </div><div class="rule-examples">${rule.examples
        .map(
          ([jp, zh], j) =>
            `<div class="rule-example"><div lang="ja">${passageText(jp)}</div>
        ${aud("e" + (6 * i + n) + "-" + k + "-" + j, "朗读例句")}${zh ? "<small>" + esc(zh) + "</small>" : ""}</div>`,
        )
        .join("")}</div></section>`;
    const back = session ? btn("回到课文", "section-reading") : link("回到课文", "lesson/" + i + "/" + n);
    const next =
      k + 1 < s.rules.length
        ? btn(esc(s.rules[k + 1].tab) + icon("arrow"), "rule-page:" + (k + 1), "primary")
        : session
          ? btn("本节盲听" + icon("arrow"), "section-listen", "primary")
          : link("本节盲听" + icon("arrow"), "listen/" + i + "/" + n, "btn primary");
    return page("精讲", body, back + next, slider);
  }

  function turnRule(index) {
    const { i, n, k, session } = current;
    if (index === k || !episodes(i)[n].rules[index]) return;
    stopSound();
    if (session) {
      session.ruleIndex = index;
      rememberSection(i);
      activity();
    } else history.replaceState(history.state, "", "#" + pointUrl(i, n) + "/" + index);
    render(false);
  }

  function materials(blocks, rubyOn = showRuby, gloss = []) {
    return (
      blocks
        .map(
          ({ headings, lines }) =>
            '<section class="source-note" data-reading-source>' +
            headings.map((h) => "<h3>" + esc(h) + "</h3>").join("") +
            lines.map((jp) => '<div lang="ja">' + passageText(jp, [], rubyOn) + "</div>").join("") +
            "</section>",
        )
        .join("") +
      (gloss?.length
        ? '<p class="reading-gloss">' + gloss.map((g) => mixedText(g)).join(" ") + "</p>"
        : "")
    );
  }

  function review(s, answers) {
    const score = s.tasks.filter((q, k) => q.answer === answers[k]).length;
    const summary = `<div class="reading-summary"><strong>答对 ${score} / ${s.tasks.length} 题</strong>${
      s.translation ? `<div class="unlocked-translation"><h3>原文对照译文（已解锁）</h3><p>${esc(s.translation)}</p></div>` : ""
    }</div>`;
    return (
      summary +
      s.tasks
        .map((q, k) => {
          const pick = answers[k],
            correct = q.answer === pick;
          return `<section class="lesson-rule"><h3>${pad(k + 1)}　${esc(q.ask)}</h3>
        <p class="${correct ? "sheet-right" : "sheet-wrong"}">${correct ? "答对了" : "你的选择　" + esc(q.options[pick] ?? "未作答")}</p>
        <p><strong>正确答案　${esc(q.options[q.answer])}</strong></p>
        ${q.breakdown ? '<p class="reading-detail"><b>证据与拆解：</b>' + mixedText(q.breakdown) + "</p>" : ""}
        ${q.distractors ? '<p class="reading-detail"><b>排错：</b>' + mixedText(q.distractors) + "</p>" : !q.breakdown ? "<p>" + mixedText(q.why) + "</p>" : ""}</section>`;
        })
        .join("")
    );
  }

  function exercise(i, n, session) {
    const s = episodes(i)[n];
    if (preview?.hash !== location.hash) preview = { hash: location.hash };
    const state = ((session || preview).work ??= { step: 0, answers: [], picks: [] });
    if (!state.picks) state.picks = [];
    current = { i, n, state, session };
    const { step, answers } = state;
    const forward = (label) => btn(label + icon("arrow"), "sheet-next", "primary");
    const reset = btn("重新练习", "sheet-reset");
    const finish = session
      ? btn("完成本节", "sheet-done", "primary")
      : n === 4
        ? link("口语接话" + icon("arrow"), "lesson/" + i + "/5", "btn primary")
        : link("整课测验", "quiz/read/" + i, "btn primary");

    if (n === 4) {
      const blocks = s.sources.map(({ start, headings }, j) => ({
        headings,
        lines: s.lines.slice(start, s.sources[j + 1]?.start).map((row) => row[0]),
      }));
      const original = materials(blocks, state.ruby ?? showRuby, s.gloss);
      const ref =
        '<div class="sheet-reference"><details class="sheet-ref"><summary>查看原文</summary></details><div class="sheet-sources">' +
        original +
        "</div></div>";
      if (!step)
        return page(
          "阅读课文",
          original,
          btn((state.ruby ?? showRuby) ? "隐藏假名" : "显示假名", "sheet-ruby") + forward("阅读理解"),
        );
      if (step > s.tasks.length)
        return page("阅读精讲", ref + '<div class="sheet-task">' + review(s, answers) + "</div>", reset + finish);
      const q = s.tasks[step - 1];
      const body =
        ref +
        `<div class="sheet-task"><p class="sheet-count">阅读理解　${step} / ${s.tasks.length}</p>
        <h2>${esc(q.ask)}</h2>${translation(q)}<div class="sheet-choices">${q.options
          .map(
            (label, k) =>
              `<button data-do="sheet-pick:${k}" class="choice" aria-pressed="${answers[step - 1] === k}"><b>${"ABCD"[k]}</b><span data-no-lookup>${esc(label)}</span></button>`,
          )
          .join("")}</div></div>`;
      return page(
        "阅读理解",
        body,
        btn(step === 1 ? "阅读课文" : "上一题", "sheet-back") +
          (answers[step - 1] == null ? "" : forward(step === s.tasks.length ? "提交并看精讲" : "下一题")),
      );
    }

    // Section 6: 3-step speaking (speak -> 3-choice discrimination -> post-answer explanation + drill)
    const q = s.tasks[step];
    const j = step * 2;
    const pick = state.picks[step];
    const answered = pick != null;
    const avatar = typeof HIYORI_META !== "undefined" ? HIYORI_META.avatarFor(q.role) : null;
    const line = (k, name, showAvatar) =>
      `<div class="turn-prompt">${showAvatar && avatar ? `<img class="turn-avatar" src="${avatar}" alt="${esc(name)}">` : ""}<div class="turn-body"><strong>${esc(name)}</strong><div lang="ja">${passageText(s.lines[k][0])}</div></div>
      ${aud("s" + (6 * i + n) + "-" + k, "听" + name)}</div>`;

    let rightPanel = "";
    if (!state.open && !answered) {
      rightPanel = `<div class="turn-gap">① 先看着提示用日语开口试说，再展开三选一辨析</div>`;
    } else {
      const opts = q.options || [];
      const optList = `<div class="sheet-choices">${opts
        .map((label, k) => {
          const cls = !answered
            ? ""
            : k === q.answer
              ? " correct"
              : k === pick
                ? " incorrect"
                : "";
          const marked = q.optionsAnnotated?.[k] ? ruby(q.optionsAnnotated[k]) : esc(label);
          return `<button data-do="sheet-speak:${k}" class="choice${cls}" ${answered ? "disabled" : ""} aria-pressed="${pick === k}"><b>${"ABC"[k]}</b><span lang="ja" data-no-lookup>${marked}</span></button>`;
        })
        .join("")}</div>`;
      const feedback = answered
        ? `<div class="speak-feedback ${pick === q.answer ? "is-right" : "is-wrong"}">
            <p class="${pick === q.answer ? "sheet-right" : "sheet-wrong"}">${pick === q.answer ? "选对了！试着跟着参考音频大声说一遍：" : "再对照一下更自然的说法："}</p>
            ${line(j + 1, "参考答法", false)}
            ${q.alt ? '<p class="reading-detail"><b>等价答法：</b>' + mixedText(q.alt) + "</p>" : ""}
            ${q.tip ? '<p class="reading-detail"><b>要点：</b>' + mixedText(q.tip) + "</p>" : ""}
            ${
              q.drill
                ? `<div class="speak-drill"><p><b>换词口练：</b>${mixedText(q.drill)}</p>${
                    q.drillAnswer
                      ? `<details><summary>查看换词练参考</summary><p lang="ja">${passageText(q.drillAnswerAnnotated || q.drillAnswer)}</p></details>`
                      : ""
                  }</div>`
                : ""
            }
          </div>`
        : "";
      rightPanel = optList + feedback;
    }

    const body = `<div class="turn-context"><p class="sheet-count">口语接话　${step + 1} / ${s.tasks.length}</p>${line(j, q.role, true)}<p class="turn-mission"><b>事实与任务：</b>${esc(q.task)}</p></div>
      <div class="sheet-task"><h2>${answered ? "选后精讲与换词练" : state.open ? "② 选出最恰当的日语回应" : "① 请先用日语开口试说"}</h2>${rightPanel}</div>`;

    const actions = !state.open && !answered
      ? forward("展开三选一辨析")
      : !answered
        ? btn("收起选项", "sheet-retry")
        : btn("重做本轮", "sheet-retry") + (step === s.tasks.length - 1 ? finish : forward("下一轮"));
    return page("口语接话", body, actions);
  }

  // Independent Pre-Topic overview (#topics) & interactive study/quiz page (#topic/:id)
  function topicsList() {
    const list = typeof N5_THEMES !== "undefined" ? N5_THEMES : [];
    const doneSet = new Set(db.topics || []);
    return `<div class="topic-overview">
      <div class="topic-hero">
        <i aria-hidden="true" class="lesson-cover topic-cover" style="${coverStyle(HIYORI_META.n5Covers.topic)}"></i>
        <div>
          <h2>N5 单元前置专题</h2>
          <p>把数字、时刻、日期、量词、动词变形和敬简体等成体系规律集中在单元前一次打通，随时可回看听音与重刷速练。</p>
        </div>
      </div>
      <div class="topic-grid">${list
        .map((t, idx) => {
          const done = doneSet.has(t.id);
          return link(
            `<span class="route-num">${done ? icon("check") : pad(idx + 1)}</span>
            <span><small>第 ${pad(t.unit + 1)} 单元前 · ${HIYORI_META.n5Units[t.unit]}</small>
            <strong>${esc(t.title)}</strong>
            <small>${t.pages.length} 个短页 · ${t.quiz.length} 题即时速练${done ? " · 已完成" : ""}</small></span>
            <span class="push"></span>${icon("chev")}`,
            "topic/" + idx,
            "panel route-item topic-card" + (done ? " done" : ""),
          );
        })
        .join("")}</div></div>`;
  }

  function topic(idx) {
    const list = typeof N5_THEMES !== "undefined" ? N5_THEMES : [];
    const t = list[idx];
    if (!t) return topicsList();
    if (!topicState || topicState.idx !== idx) {
      topicState = { idx, page: 0, answers: [], submitted: false };
    }
    const totalPages = t.pages.length;
    const isQuiz = topicState.page >= totalPages;
    const tabsHtml =
      '<div class="rule-slider topic-tabs" role="group" aria-label="专题分页">' +
      t.pages
        .map(
          (p, pIdx) =>
            `<button data-do="topic-page:${pIdx}" data-no-lookup aria-pressed="${topicState.page === pIdx}">${esc(p.title.replace(/^页 \d+：/, "页 " + (pIdx + 1) + " · ").replace(/^\d+\.\s*/, ""))}</button>`,
        )
        .join("") +
      `<button data-do="topic-page:${totalPages}" data-no-lookup aria-pressed="${isQuiz}">即时速练 (${t.quiz.length})</button></div>`;

    let contentHtml = "";
    if (!isQuiz) {
      const p = t.pages[topicState.page];
      const blocksHtml = p.blocks
        .map((b) => {
          if (b.type === "heading") return "<h3>" + mixedText(b.text) + "</h3>";
          if (b.type === "callout") return '<p class="rule-note">' + mixedText(b.text) + "</p>";
          if (b.type === "list")
            return '<ul class="topic-list">' + b.items.map((it) => "<li>" + mixedText(it) + "</li>").join("") + "</ul>";
          if (b.type === "table") return '<div class="topic-table-wrap">' + table(b.rows) + "</div>";
          return "<p>" + mixedText(b.text) + "</p>";
        })
        .join("");
      const clipsHtml = p.clips?.length
        ? `<div class="topic-clips"><h3>本页跟读听音</h3><div class="topic-clip-grid">${p.clips
            .map(
              (c) =>
                `<div class="rule-example"><div lang="ja">${passageText(c.jp)}</div>${aud(c.id, "听读")}${c.zh ? "<small>" + mixedText(c.zh) + "</small>" : ""}</div>`,
            )
            .join("")}</div></div>`
        : "";
      contentHtml = `<div class="topic-page-body"><h2>${esc(p.title)}</h2>${blocksHtml}${clipsHtml}</div>`;
    } else {
      const score = topicState.submitted
        ? t.quiz.filter((q, k) => topicState.answers[k] === q.answer).length
        : 0;
      const allPicked = t.quiz.every((_, k) => topicState.answers[k] != null);
      contentHtml = `<div class="topic-quiz">
        ${topicState.submitted ? `<div class="reading-summary"><strong>速练得分：${score} / ${t.quiz.length}</strong>${score === t.quiz.length ? "　全部掌握，可以直接进入本单元课文！" : "　对照解析巩固薄弱项，随时可重刷。"}</div>` : ""}
        ${t.quiz
          .map((q, qIdx) => {
            const pick = topicState.answers[qIdx];
            return `<section class="lesson-rule"><h3>${pad(qIdx + 1)}　${mixedText(q.ask)}</h3>
              <div class="sheet-choices">${q.options
                .map((opt, oIdx) => {
                  const cls = !topicState.submitted
                    ? ""
                    : oIdx === q.answer
                      ? " correct"
                      : oIdx === pick
                        ? " incorrect"
                        : "";
                  return `<button data-do="topic-pick:${qIdx}-${oIdx}" class="choice${cls}" ${topicState.submitted ? "disabled" : ""} aria-pressed="${pick === oIdx}"><b>${"ABC"[oIdx]}</b><span data-no-lookup>${esc(opt)}</span></button>`;
                })
                .join("")}</div>
              ${topicState.submitted ? `<p class="reading-detail"><b>解析：</b>${mixedText(q.why)}</p>` : ""}</section>`;
          })
          .join("")}
        ${!topicState.submitted ? `<div class="actions">${btn("提交速练并看解析", "topic-submit", "primary" + (allPicked ? "" : " muted"))}</div>` : ""}
      </div>`;
    }

    const prevBtn =
      topicState.page > 0
        ? btn("上一页", "topic-page:" + (topicState.page - 1))
        : link("全部专题", "topics");
    const nextBtn = !isQuiz
      ? btn(
          topicState.page === totalPages - 1 ? "开始即时速练" + icon("arrow") : "下一页" + icon("arrow"),
          "topic-page:" + (topicState.page + 1),
          "primary",
        )
      : topicState.submitted
        ? btn("重刷速练", "topic-reset") +
          link("进入第 " + pad(t.unit + 1) + " 单元" + icon("arrow"), "flash/lesson/" + t.unit * 3, "btn primary")
        : "";

    return `<div class="narrow lesson-sheet topic-sheet" data-study-title="专题 ${pad(idx + 1)}">
      <div class="topic-header">
        ${link(icon("chev") + "返回专题列表", "topics", "back")}
        <div class="topic-title-line"><span class="tag">第 ${pad(t.unit + 1)} 单元前置 · ${HIYORI_META.n5Units[t.unit]}</span><h1>专题 ${pad(idx + 1)}：${esc(t.title)}</h1></div>
        ${t.summary ? '<p class="hint">' + mixedText(t.summary) + "</p>" : ""}
      </div>
      ${tabsHtml}
      <div class="sheet-body topic-body">${contentHtml}</div>
      <div class="actions sheet-footer">${prevBtn}${nextBtn}</div>
    </div>`;
  }

  function topicAct(action, raw) {
    stopSound();
    if (!topicState) return;
    if (action === "topic-page") {
      topicState.page = Number(raw);
    } else if (action === "topic-pick") {
      const [qIdx, oIdx] = String(raw).split("-").map(Number);
      topicState.answers[qIdx] = oIdx;
    } else if (action === "topic-submit") {
      const t = N5_THEMES[topicState.idx];
      if (!t.quiz.every((_, k) => topicState.answers[k] != null)) {
        toast("请先完成全部 6 道速练题");
        return;
      }
      topicState.submitted = true;
      db.topics ??= [];
      if (!db.topics.includes(t.id)) {
        db.topics.push(t.id);
        activity();
        save();
      }
    } else if (action === "topic-reset") {
      topicState.answers = [];
      topicState.submitted = false;
    }
    render(false);
  }

  const translation = (q) => (q.askZh ? "<details><summary>查看题意</summary>" + esc(q.askZh) + "</details>" : "");

  function act(action, value) {
    const { i, n, state, session } = current;
    stopSound();
    if (action === "sheet-done") finishSection(i, n);
    else {
      if (action === "sheet-ruby") state.ruby = !(state.ruby ?? showRuby);
      if (action === "sheet-reset") Object.assign(state, { step: 0, answers: [], picks: [], open: false });
      if (action === "sheet-pick") state.answers[state.step - 1] = value;
      if (action === "sheet-speak") {
        state.picks[state.step] = value;
        state.open = true;
      }
      if (action === "sheet-retry") {
        state.open = false;
        delete state.picks[state.step];
      }
      if (action === "sheet-back") state.step--;
      if (action === "sheet-next") {
        if (n === 5 && !state.open && state.picks[state.step] == null) state.open = true;
        else {
          state.step++;
          state.open = false;
        }
      }
      if (session) {
        session.phase =
          n === 5
            ? "reply"
            : !state.step
              ? "reading"
              : state.step > episodes(i)[n].tasks.length
                ? "grammar"
                : "comprehension";
        rememberSection(i);
      }
    }
    if (session) activity();
    render(false);
  }

  return {
    grammar,
    turnRule,
    materials,
    translation,
    exercise,
    act,
    topicsList,
    topic,
    topicAct,
    pointUrl,
    section,
    leave() {
      preview = null;
    },
  };
})();
