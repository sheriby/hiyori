// Level-agnostic study surface for authored CoursePacks (N5 / N4 / N3 / N2).
// Browsing a lesson does not advance the study bookmark.
const StudyPack = (() => {
  const pointUrl = (i, n) => stepUrl(i, 2) + "/" + n;
  let preview, current, topicState;

  function getPack(stageIdx = 0) {
    if (typeof COURSE_PACKS !== "undefined" && COURSE_PACKS[stageIdx]) return COURSE_PACKS[stageIdx];
    if (stageIdx === 0 && typeof N5_THEMES !== "undefined") {
      return {
        level: "N5",
        stage: 0,
        prefix: "",
        units: typeof HIYORI_META !== "undefined" ? HIYORI_META.n5Units : [],
        covers: typeof HIYORI_META !== "undefined" ? HIYORI_META.n5Covers : null,
        themes: N5_THEMES,
        warmup: typeof N5_WARMUP !== "undefined" ? N5_WARMUP : [],
      };
    }
    return null;
  }
  function lessonPack(i) {
    if (typeof packForLesson === "function") return packForLesson(i);
    if (typeof stageOf === "function") return getPack(stageOf(i));
    return getPack(0);
  }
  function localIndex(i) {
    return typeof packLocalLesson === "function" ? packLocalLesson(i) : i;
  }
  function lessonOffsetOf(stageIdx) {
    return typeof offsets !== "undefined" && offsets[stageIdx] ? offsets[stageIdx].l : 0;
  }

  function section() {
    return route === "point" ? Number(location.hash.split("/")[3] || 0) : Number(part || 0);
  }
  function page(title, body, actions, controls = "", extraCls = "") {
    const { i, n, session } = current;
    const tabs = episodes(i)
      .map((s, k) =>
        link(s.label, route === "point" && k < 4 ? pointUrl(i, k) : "lesson/" + i + "/" + k, n === k ? "chosen" : ""),
      )
      .join("");
    return `<div class="narrow lesson-sheet${extraCls ? " " + extraCls : ""}" data-study-title="${title}">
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

  function cleanRuleHeading(raw) {
    return String(raw || "")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/[（(][^）)]*[，,、]\s*[GA]\d+(?:\s*[、，,]\s*[GA]\d+)*\s*[）)]/g, (m) =>
        m.replace(/[，,、]\s*[GA]\d+(?:\s*[、，,]\s*[GA]\d+)*/g, ""),
      )
      .replace(/\s*[（(]\s*[GA]\d+(?:\s*[、，,]\s*[GA]\d+)*\s*[）)]/g, "")
      .trim();
  }

  function cleanRuleTab(raw) {
    const clean = cleanRuleHeading(raw);
    const noParen = clean.replace(/[（(](?![ぁ-んァ-ヶ]{1,2}[）)])[^）)]*[）)]/g, "").trim();
    return noParen.length >= 2 && noParen.length <= 16 ? noParen : clean;
  }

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
                `<button data-do="rule-page:${j}" data-no-lookup aria-pressed="${j === k}">${esc(cleanRuleTab(tab))}</button>`,
            )
            .join("") +
          "</div>";
    const [lead = "", ...notes] = rule.notes;
    const [form, ...intro] = lead.split("　");
    const heading = cleanRuleHeading(intro.length ? form : rule.tab);
    const explanation = intro.length ? intro.join("　") : lead;
    const topics = k === 0 ? s.topics || [] : [];
    const source = s.lines[rule.source];
    const pack = lessonPack(i);
    const local = localIndex(i);
    const prefix = pack?.prefix || "";
    const unit = Math.floor(local / 3);
    const themeIdx = pack?.themes ? pack.themes.findIndex((t) => t.unit === unit) : -1;
    const theme = themeIdx >= 0 ? pack.themes[themeIdx] : null;
    const topicHref = pack && pack.stage > 0 ? `topic/${pack.level}/${themeIdx}` : "topic/" + themeIdx;
    const themeLink =
      k === 0 && theme
        ? `<div class="theme-backlink">${link("回看专题 " + pad(themeIdx + 1) + " · " + theme.title + icon("chev"), topicHref, "section-link")}</div>`
        : "";
    const warmup = pack?.warmup || [];
    const body = `<section class="lesson-rule">
      <div class="rule-main"><div class="panel-head"><h2>${mixedText(heading)}</h2>${rule.g == null ? "" : star("g" + rule.g)}</div>
      ${themeLink}
      ${!pack?.stage && !local && !n && !k && warmup.length ? "<details><summary>发音入门速查</summary>" + table([["例子", "拆拍慢读", "提醒"], ...warmup]) + "</details>" : ""}
      ${explanation ? "<p>" + mixedText(explanation) + "</p>" : ""}${table(rule.table)}
      ${(() => {
        const allNotes = [...notes, ...topics];
        if (!allNotes.length) return "";
        if (allNotes.length === 1) return '<p class="rule-note">' + mixedText(allNotes[0]) + "</p>";
        return '<div class="rule-note-list">' + allNotes.map((t) => "<p>" + mixedText(t) + "</p>").join("") + "</div>";
      })()}
      ${
        source
          ? `<div class="rule-source"><div class="rule-example"><div lang="ja">${passageText(source[0], [rule.phrase])}</div>
        ${aud(prefix + "s" + (6 * local + n) + "-" + rule.source, "重听课文")}<small>${esc(source[1])}</small></div></div>`
          : ""
      }
      </div><div class="rule-examples">${rule.examples
        .map(
          ([jp, zh], j) =>
            `<div class="rule-example"><div lang="ja">${passageText(jp)}</div>
        ${aud(prefix + "e" + (6 * local + n) + "-" + k + "-" + j, "朗读例句")}${zh ? "<small>" + esc(zh) + "</small>" : ""}</div>`,
        )
        .join("")}</div></section>`;
    const back = session ? btn("回到课文", "section-reading") : link("回到课文", "lesson/" + i + "/" + n);
    const next =
      k + 1 < s.rules.length
        ? btn("<span>" + esc(cleanRuleTab(s.rules[k + 1].tab)) + "</span>" + icon("arrow"), "rule-page:" + (k + 1), "primary")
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
            lines
              .map((jp) => {
                const plain = String(jp || "").replace(/\{([^|]+)\|[^}]+\}/g, "$1").trim();
                const cls = /^※/.test(plain)
                  ? ' class="reading-line is-note"'
                  : /^[・①②③④⑤⑥\-]/.test(plain) || /^\d+\.\s*/.test(plain)
                    ? ' class="reading-line is-bullet"'
                    : ' class="reading-line"';
                return `<div lang="ja"${cls}>` + passageText(jp, [], rubyOn) + "</div>";
              })
              .join("") +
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
    const pack = lessonPack(i);
    const local = localIndex(i);
    const prefix = pack?.prefix || "";
    const avatar = typeof HIYORI_META !== "undefined" ? HIYORI_META.avatarFor(q.role) : null;
    const line = (k, name, showAvatar) =>
      `<div class="turn-prompt">${showAvatar && avatar ? `<img class="turn-avatar" src="${avatar}" alt="${esc(name)}">` : ""}<div class="turn-body"><div class="turn-head"><strong>${esc(name)}</strong>${aud(prefix + "s" + (6 * local + n) + "-" + k, "听" + name)}</div><div class="turn-text" lang="ja">${passageText(s.lines[k][0])}</div></div></div>`;

    const isIntro = !state.open && !answered;
    let body = "";
    if (isIntro) {
      body = `<div class="turn-context"><p class="sheet-count">口语接话　${step + 1} / ${s.tasks.length}</p>${line(j, q.role, true)}<p class="turn-mission"><b>事实与任务：</b>${esc(q.task)}</p><p class="turn-hint">先用日语开口试说，准备好后查看选项</p></div>`;
    } else {
      const opts = q.options || [];
      const optList = `<div class="sheet-choices${answered ? " is-answered" : ""}">${opts
        .map((label, k) => {
          const cls = !answered
            ? ""
            : k === q.answer
              ? " correct"
              : k === pick
                ? " incorrect"
                : " is-dimmed";
          const marked = q.optionsAnnotated?.[k] ? ruby(q.optionsAnnotated[k]) : esc(label);
          return `<button data-do="sheet-speak:${k}" class="choice${cls}" ${answered ? "disabled" : ""} aria-pressed="${pick === k}"><b>${"ABCD"[k]}</b><span lang="ja" data-no-lookup>${marked}</span></button>`;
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
      body = `<div class="turn-context"><p class="sheet-count">口语接话　${step + 1} / ${s.tasks.length}</p>${line(j, q.role, true)}<p class="turn-mission"><b>事实与任务：</b>${esc(q.task)}</p></div>
        <div class="sheet-task"><h2>${answered ? "选后精讲与换词练" : "选出最恰当的日语回应"}</h2>${optList + feedback}</div>`;
    }

    const actions = isIntro
      ? forward("查看选项")
      : !answered
        ? btn("收起选项", "sheet-retry")
        : btn("重做本轮", "sheet-retry") + (step === s.tasks.length - 1 ? finish : forward("下一轮"));
    return page("口语接话", body, actions, "", isIntro ? "speak-intro" : "");
  }

  // Independent Pre-Topic overview (#topics) & interactive study/quiz page (#topic/:id or #topic/:level/:id)
  function topicsList(stageIdx = typeof stage !== "undefined" ? stage : 0) {
    const pack = getPack(stageIdx) || getPack(0);
    const list = pack?.themes || [];
    const doneSet = new Set(db.topics || []);
    const levelLabel = pack?.level || "N5";
    const coverHtml = pack?.covers
      ? `<i aria-hidden="true" class="lesson-cover topic-cover" style="${coverStyle(pack.covers.topic, pack.covers)}"></i>`
      : "";
    return `<div class="topic-overview">
      <div class="topic-hero">
        ${coverHtml}
        <div>
          <h2>${esc(levelLabel)} 单元前置专题</h2>
          <p>每单元前先学基础规则与速练</p>
        </div>
      </div>
      <div class="topic-grid">${list
        .map((t, idx) => {
          const done = doneSet.has(t.storageId || t.id);
          const href = pack && pack.stage > 0 ? `topic/${pack.level}/${idx}` : "topic/" + idx;
          const unitName = pack?.units?.[t.unit] || "";
          return link(
            `<span class="route-num">${done ? icon("check") : pad(idx + 1)}</span>
            <span><small>第 ${pad(t.unit + 1)} 单元前${unitName ? " · " + esc(unitName) : ""}</small>
            <strong>${esc(t.title)}</strong>
            <small>${t.pages.length} 个短页 · ${t.quiz.length} 题即时速练${done ? " · 已完成" : ""}</small></span>
            <span class="push"></span>${icon("chev")}`,
            href,
            "panel route-item topic-card" + (done ? " done" : ""),
          );
        })
        .join("")}</div></div>`;
  }

  const cleanPageTitle = (raw) =>
    String(raw || "")
      .replace(/^页\s*\d+[：:]\s*/, "")
      .replace(/^\d+\.\s*/, "")
      .trim();

  function shortTopicTab(raw, idx) {
    const clean = cleanPageTitle(raw).replace(/（[^）]*）/g, "").replace(/\([^)]*\)/g, "").trim();
    const map = [
      [/音拍/, "音拍"],
      [/寒暄/, "寒暄"],
      [/数字\s*0.*班级/, "数字"],
      [/整点.*半点/, "时刻"],
      [/数字\s*11.*分钟/, "数字分钟"],
      [/星期.*日期/, "星期日期"],
      [/相对时间轴/, "时间轴"],
      [/称谓.*年龄/, "称谓年龄"],
      [/方位/, "方位存在"],
      [/形容词/, "形容词"],
      [/百.*金额/, "百千万"],
      [/量词/, "常用量词"],
      [/授受/, "授受视角"],
      [/三分类/, "三分类"],
      [/て形.*た形/, "て・た形"],
      [/自动词/, "自他动词"],
      [/ない形/, "ない形"],
      [/劝止.*义务/, "劝止义务"],
      [/出行.*助词/, "出行助词"],
      [/敬体.*普通形/, "敬体简体"],
      [/句中接续/, "简体接续"],
      [/比较句/, "比较句"],
      [/意向形/, "意向形"],
      [/补助动词/, "て补助动词"],
      [/可能形/, "可能形"],
      [/条件四兄弟/, "条件四兄弟"],
      [/时间边界/, "时间边界"],
      [/恩惠流向/, "授受流向"],
      [/ていく.*てくる/, "ていく・くる"],
      [/そうだ/, "そうだ"],
      [/ようだ.*らしい/, "推测阶梯"],
      [/被动.*使役/, "被动使役"],
      [/命令形/, "命令禁止"],
      [/尊敬语.*自谦语/, "尊谦对照"],
      [/内外关系/, "内外敬语"],
      // N3 v1 themes (T01..T06)
      [/わけ.*もの/, "わけ・もの"],
      [/こと.*家族/, "こと家族"],
      [/特征比喻/, "比喻推量"],
      [/伴随状态/, "状态极值"],
      [/立场.*替代/, "立场替代"],
      [/变化伴随/, "变化因果"],
      [/瞬间发现/, "瞬间感情"],
      [/假设条件/, "假设传闻"],
      [/四大倾向/, "倾向复合"],
      [/日常高频语气/, "语气时间"],
      [/压轴八大/, "高阶八式"],
      [/易混近义/, "近义速查"],
      // N2 v1 themes (T01..T06)
      [/正式复合助词/, "正式助词"],
      [/心理难以抑制/, "迫不得已"],
      [/もの.*こと.*句型/, "もの・こと"],
      [/前提决心/, "前提视角"],
      [/时间契机/, "契机让步"],
      [/过程推进/, "复合极限"],
      [/限る.*限り/, "限る六式"],
      [/立场.*断定/, "立场逆接"],
      [/正式基准/, "基准依据"],
      [/瞬间转折/, "瞬间否定"],
      [/概括否定/, "概括号召"],
      [/五大高频混淆/, "混淆总表"],
    ];
    for (const [re, label] of map) if (re.test(clean)) return label;
    return clean.length <= 4 ? clean : "第" + (idx + 1) + "节";
  }

  const audioKey = (raw) =>
    String(raw || "")
      .replace(/<br>/g, " ")
      .replace(/\*+/g, "")
      .replace(/`([^`]+)`/g, "$1")
      .trim();

  function tapBox(cls, key, innerHtml, audioMap) {
    const id = audioMap && audioMap[audioKey(key)];
    if (!id) return `<div class="${cls}">${innerHtml}</div>`;
    return `<button type="button" class="${cls} tap-audio" data-do="audio:${id}" data-no-lookup aria-label="听读 ${esc(audioKey(key))}">${innerHtml}<span class="tap-spk" aria-hidden="true">${icon("speaker")}</span></button>`;
  }

  function splitTermKana(raw) {
    const s = String(raw || "").replace(/<br>/g, " ").replace(/\*+/g, "").replace(/`([^`]+)`/g, "$1").trim();
    const m = s.match(/^([^（(]+?)[（(]([ぁ-んァ-ヶー・]+)[）)](.*)$/);
    if (m) return { main: m[1].trim(), kana: m[2].trim(), tail: m[3].replace(/^\*$/, "").trim() };
    return { main: s, kana: "", tail: "" };
  }

  function inlineAudioText(raw, audioMap) {
    const s = String(raw || "");
    if (!audioMap) return { html: mixedText(s), count: 0 };
    const re = /([０-９0-9一-龯ぁ-んァ-ヶー]+)[（(]([ぁ-んァ-ヶー]+)[）)](\*?)/g;
    let out = "";
    let last = 0;
    let count = 0;
    for (const m of s.matchAll(re)) {
      const term = m[1];
      const kana = m[2];
      const star = m[3] || "";
      const id = audioMap[audioKey(term)];
      if (!id) continue;
      if (m.index > last) out += mixedText(s.slice(last, m.index));
      out += `<button type="button" class="inline-spk" data-do="audio:${id}" data-no-lookup aria-label="听读 ${esc(term)}"><span class="isk-term">${mixedText(term)}${star ? '<sup class="isk-star">*</sup>' : ""}</span><span class="isk-kana">${esc(kana)}</span><span class="isk-ico" aria-hidden="true">${icon("speaker")}</span></button>`;
      last = m.index + m[0].length;
      count++;
    }
    if (!count) return { html: mixedText(s), count: 0 };
    if (last < s.length) out += mixedText(s.slice(last));
    return { html: out, count };
  }

  function topicNoteBlock(text, audioMap) {
    const raw = String(text || "").trim();
    // Turn `0 ゼロ（れい）` · `1 いち` · ... into a tappable 4-column number tile grid
    if (raw.includes("·")) {
      const parts = raw
        .split(/\s*·\s*/)
        .map((p) => p.replace(/^`|`$/g, "").trim())
        .filter(Boolean);
      if (parts.length >= 4 && parts.every((p) => /^\d+\s+/.test(p))) {
        return (
          '<div class="topic-chip-grid topic-num-grid">' +
          parts
            .map((p) => {
              const [, num, kana] = p.match(/^(\d+)\s+(.+)$/) || [];
              return tapBox(
                "topic-chip-tile",
                num,
                `<div class="chip-top">${esc(num)}</div><div class="chip-sub">${mixedText(kana)}</div>`,
                audioMap,
              );
            })
            .join("") +
          "</div>"
        );
      }
    }
    return '<p class="topic-lead">' + mixedText(raw) + "</p>";
  }

  function topicListBlock(items, audioMap) {
    const out = [];
    for (const rawItem of items || []) {
      const cleanItem = String(rawItem || "").replace(/\*+/g, "").trim();
      const plain = cleanItem.replace(/`([^`]+)`/g, "$1");

      // Pattern A: Formula + number-kana enumeration (e.g. "十几 ＝ じゅう ＋ 个位：11 じゅういち、12 じゅうに...")
      const formulaMatch = plain.match(/^([^：:（()）]{1,18})[：:]\s*(.+)$/);
      if (formulaMatch) {
        const [, head, body] = formulaMatch;
        const numPairs = [...body.matchAll(/(?:^|[、，\s])(\d+)\s+([ぁ-んァ-ヶー]+)/g)];
        if (numPairs.length >= 2) {
          out.push(
            `<div class="topic-formula-card"><div class="formula-head">${mixedText(head)}</div><div class="topic-chip-grid topic-num-grid">${numPairs
              .map(([, num, kana]) =>
                tapBox(
                  "topic-chip-tile",
                  num,
                  `<div class="chip-top">${esc(num)}</div><div class="chip-sub">${esc(kana)}</div>`,
                  audioMap,
                ),
              )
              .join("")}</div></div>`,
          );
          continue;
        }
        // Pattern B: "组合起来：１年２組 ＝ いちねんにくみ（先说年级，再说班级）。"
        const eqMatch = body.match(/^([０-９0-9一-龯ぁ-んァ-ヶー]+)\s*[＝=]\s*([ぁ-んァ-ヶー]+)(.*)$/);
        if (eqMatch) {
          const [, term, kana, note] = eqMatch;
          const cleanNote = note.replace(/^[（(]|[）)。]+$/g, "").replace(/[。]$/, "").trim();
          out.push(
            `<div class="topic-formula-card"><div class="formula-head">${mixedText(head)}</div>${tapBox(
              "topic-pair-tile wide",
              term,
              `<div class="pair-main">${mixedText(term)}</div><div class="pair-sub">${esc(kana)}${cleanNote ? " · " + esc(cleanNote) : ""}</div>`,
              audioMap,
            )}</div>`,
          );
          continue;
        }
        // Pattern C: "半点示例：四時半（よじはん） 4:30 ／ ..." or "金额组合示例：四百五十円（...）、..." or "周长：一週間（...） 一周 ／ ..."
        const entries = body
          .replace(/[。]$/, "")
          .split(/\s*[／/、]\s*/)
          .map((e) => e.trim())
          .filter(Boolean);
        const parsed = entries
          .map((e) => e.match(/^([０-９0-9一-龯ぁ-んァ-ヶー]+)[（(]([ぁ-んァ-ヶー]+)[）)](.*)$/))
          .filter((m) => m && m[3].replace(/（[^）]*）$/g, "").trim().length <= 14 && !/[，；。]/.test(m[3].replace(/（[^）]*）$/g, "")));
        if (parsed.length >= 1 && parsed.length === entries.length) {
          const trailingNote = parsed[parsed.length - 1][3].match(/（([^）]+)）$/);
          const tilesHtml = parsed
            .map(([, term, kana, tail]) => {
              const zh = tail.replace(/（[^）]*）$/g, "").trim();
              return tapBox(
                "topic-chip-tile",
                term,
                `<div class="chip-top">${mixedText(term)}</div><div class="chip-sub">${esc(kana)}</div>${zh ? `<div class="chip-sub muted">${esc(zh)}</div>` : ""}`,
                audioMap,
              );
            })
            .join("");
          out.push({
            kind: parsed.length <= 2 && !trailingNote ? "compact-formula" : "html",
            count: parsed.length,
            head,
            tilesHtml,
            html: `<div class="topic-formula-card"><div class="formula-head">${mixedText(head)}</div><div class="topic-chip-grid topic-sample-grid" data-count="${parsed.length}">${tilesHtml}</div>${trailingNote ? `<div class="formula-note">${mixedText(trailingNote[1])}</div>` : ""}</div>`,
          });
          continue;
        }
        // Pattern D: Clean labeled rule item (e.g. "います：人和一般动物的存在...", "时刻 vs 时长：...")
        out.push(
          `<div class="topic-point-row"><div class="point-label">${mixedText(head)}</div><div class="point-body">${inlineAudioText(body, audioMap).html}</div></div>`,
        );
        continue;
      }

      // Pattern E: Slash-separated vocab strip without prefix (e.g. "１年（いちねん） 一年级 ／ ２年（にねん） 二年级 ／ ３年（さんねん） 三年级")
      const plainTrim = plain.replace(/[。]$/, "").trim();
      const slashNote = plainTrim.match(/（(注意[：:][^）]+)）$/);
      const slashParts = plainTrim
        .replace(/（注意[：:][^）]+）$/, "")
        .split(/\s*[／/]\s*/)
        .map((e) => e.trim())
        .filter(Boolean);
      const slashParsed = slashParts
        .map((e) => e.match(/^([０-９0-9一-龯ぁ-んァ-ヶー]+)[（(]([ぁ-んァ-ヶー]+)[）)](.*)$/))
        .filter(Boolean);
      if (slashParsed.length >= 2 && slashParsed.length === slashParts.length) {
        out.push(
          `<div class="topic-chip-grid topic-sample-grid" data-count="${slashParsed.length}">${slashParsed
            .map(([, term, kana, tail]) => {
              const zh = tail.trim();
              return tapBox(
                "topic-chip-tile",
                term,
                `<div class="chip-top">${mixedText(term)}</div><div class="chip-sub">${esc(kana)}</div>${zh ? `<div class="chip-sub muted">${esc(zh)}</div>` : ""}`,
                audioMap,
              );
            })
            .join("")}</div>${slashNote ? `<p class="formula-note">${mixedText(slashNote[1])}</p>` : ""}`,
        );
        continue;
      }

      out.push(`<div class="topic-point-row"><div class="point-body">${inlineAudioText(cleanItem, audioMap).html}</div></div>`);
    }
    // Group consecutive compact formula cards (e.g. 周长 + 月长) into one unified strip so neither sits isolated
    const rendered = [];
    for (let idx = 0; idx < out.length; idx++) {
      const cur = out[idx];
      if (typeof cur === "object" && cur.kind === "compact-formula") {
        const group = [cur];
        while (idx + 1 < out.length && typeof out[idx + 1] === "object" && out[idx + 1].kind === "compact-formula") {
          group.push(out[++idx]);
        }
        if (group.length >= 2) {
          const total = group.reduce((n, g) => n + g.count, 0);
          const heading = group.map((g) => g.head).join(" · ");
          rendered.push(
            `<div class="topic-formula-card"><div class="formula-head">${mixedText(heading)}</div><div class="topic-chip-grid topic-sample-grid" data-count="${total}">${group.map((g) => g.tilesHtml).join("")}</div></div>`,
          );
        } else {
          rendered.push(cur.html);
        }
      } else {
        rendered.push(typeof cur === "string" ? cur : cur.html);
      }
    }
    return `<div class="topic-list-cards">${rendered.join("")}</div>`;
  }

  function topicTable(rows, audioMap) {
    if (!rows || !rows.length) return "";
    const hdr = rows[0].map((c) => String(c || "").trim());
    const body = rows.slice(1);
    const cols = hdr.length;

    // 1. Repeated paired columns (e.g. 时刻 / 读音, 分钟 / 读音, 百位 / 读音) -> tappable 2/3-col tile grid
    const pairCount = hdr.filter((h) => h === "读音").length;
    if (cols >= 4 && cols % 2 === 0 && pairCount >= 2) {
      const pairs = [];
      for (let c = 0; c < cols; c += 2) {
        for (const r of body) {
          const main = String(r[c] || "").trim();
          const sub = String(r[c + 1] || "").trim();
          if (main || sub) pairs.push([main, sub]);
        }
      }
      return (
        '<div class="topic-pair-grid">' +
        pairs
          .map(([m, s]) =>
            tapBox(
              "topic-pair-tile",
              m,
              `<div class="pair-main">${mixedText(m.replace(/<br>/g, " "))}</div><div class="pair-sub">${mixedText(s.replace(/<br>/g, " "))}</div>`,
              audioMap,
            ),
          )
          .join("") +
        "</div>"
      );
    }

    // 2. Compact horizontal vocab matrix where row 0 itself is Japanese data (weekdays, months, dates, ages, counters)
    const isMetaHeader = /^(例子|日语|数字|时刻|分钟|维度|关系|方位组|类别|百位|动词|含义|句型|助词|词类|场景)$/.test(
      hdr[0].replace(/（[^）]*）/g, "").trim(),
    );
    if (!isMetaHeader && cols >= 4 && body.length >= 1 && body.length <= 3) {
      const tiles = [];
      if (body.length === 3) {
        for (const [topRow, subRow] of [
          [hdr, body[0]],
          [body[1], body[2]],
        ]) {
          for (let c = 0; c < cols; c++) {
            const top = String(topRow[c] || "").trim();
            const sub = String(subRow[c] || "").trim();
            if (top || sub) tiles.push([top, sub ? [sub] : []]);
          }
        }
      } else {
        for (let c = 0; c < cols; c++) {
          const top = hdr[c];
          const sub = body.map((r) => String(r[c] || "").trim()).filter(Boolean);
          if (top || sub.length) tiles.push([top, sub]);
        }
      }
      return (
        `<div class="topic-chip-grid" data-count="${tiles.length}">` +
        tiles
          .map(([top, subs]) =>
            tapBox(
              "topic-chip-tile",
              top,
              `<div class="chip-top">${mixedText(top.replace(/<br>/g, " "))}</div>${subs
                .map((s, si) => `<div class="chip-sub${si > 0 ? " muted" : ""}">${mixedText(s.replace(/<br>/g, " "))}</div>`)
                .join("")}`,
              audioMap,
            ),
          )
          .join("") +
        "</div>"
      );
    }

    // 3. Dedicated clean tappable card rows for Greeting tables (日语 | 读音 | 意思 | 场合)
    if (cols === 4 && hdr[0] === "日语" && /意思/.test(hdr[2])) {
      return (
        '<div class="topic-greet-list">' +
        body
          .map((row) => {
            const jp = String(row[0] || "").trim();
            const read = String(row[1] || "").trim();
            const zh = String(row[2] || "").trim();
            const use = String(row[3] || "").trim();
            const diffRead = read && read !== jp;
            const id = audioMap && audioMap[audioKey(jp)];
            const inner = `<div class="greet-top">
                <span class="greet-jp">${mixedText(jp)}</span>
                ${diffRead ? `<span class="greet-read">读 ${mixedText(read)}</span>` : ""}
                <span class="greet-zh">${mixedText(zh)}</span>
                ${id ? `<span class="greet-spk" aria-hidden="true">${icon("speaker")}</span>` : ""}
              </div>
              ${use ? `<div class="greet-use">${mixedText(use)}</div>` : ""}`;
            return id
              ? `<button type="button" class="topic-greet-row tap-row" data-do="audio:${id}" data-no-lookup aria-label="听读 ${esc(jp)}">${inner}</button>`
              : `<div class="topic-greet-row">${inner}</div>`;
          })
          .join("") +
        "</div>"
      );
    }

    // 4. Relative timeline (维度 | 前两格 | 前一格 | 当前 | 后一格 | 后两格) -> 4 horizontal timeline cards with tappable audio chips
    if (hdr[0] === "维度" && cols >= 5) {
      const slotNames = hdr.slice(1);
      return (
        '<div class="topic-timeline-list">' +
        body
          .map((row) => {
            const dim = String(row[0] || "").trim();
            const cells = row
              .slice(1)
              .map((cell, ci) => ({ cell: String(cell || "").trim(), slot: slotNames[ci], isNow: /当前/.test(slotNames[ci]) }))
              .filter((x) => x.cell && x.cell !== "—");
            return `<div class="topic-timeline-card"><div class="tl-dim">${esc(dim)}</div><div class="tl-track" style="--tl-cols:${cells.length}">${cells
              .map(({ cell, slot, isNow }) => {
                const { main, kana } = splitTermKana(cell);
                return tapBox(
                  "tl-chip" + (isNow ? " is-now" : ""),
                  cell,
                  `<div class="tl-slot">${esc(slot)}</div><div class="tl-main">${mixedText(main)}</div>${kana ? `<div class="tl-kana">${esc(kana)}</div>` : ""}`,
                  audioMap,
                );
              })
              .join("")}</div></div>`;
          })
          .join("") +
        "</div>"
      );
    }

    // 5. Four-state Polite vs Plain conjugation chart (词类 | 现在肯定 | 现在否定 | 过去肯定 | 过去否定) -> clean 2x2 cards
    if (hdr[0] === "词类" && cols === 5) {
      const stateLabels = hdr.slice(1);
      return (
        '<div class="topic-quad-list">' +
        body
          .map((row) => {
            const title = String(row[0] || "").trim();
            const cells = row.slice(1).map((raw, ci) => {
              const parts = String(raw || "").split(/<br>/i).map((s) => s.trim()).filter(Boolean);
              const plainForm = parts[0] || "";
              const politeForm = parts.slice(1).join(" ");
              return `<div class="quad-cell"><div class="quad-label">${esc(stateLabels[ci])}</div><div class="quad-plain">${mixedText(plainForm)}</div>${politeForm ? `<div class="quad-polite">${mixedText(politeForm)}</div>` : ""}</div>`;
            });
            return `<div class="topic-quad-card"><div class="quad-head">${mixedText(title)}</div><div class="quad-grid">${cells.join("")}</div></div>`;
          })
          .join("") +
        "</div>"
      );
    }

    // 6. 3-4 column explanatory tables -> unified stacked native learning rows (with tap-to-play pills when audio exists)
    if (cols <= 4) {
      const isFamily = hdr[0] === "关系" && cols === 3;
      const legends = [];
      if (isFamily) {
        legends.push("对外正式介绍自己家人用「对外介绍」；当面叫自己的父母/兄姐/祖父母，或谈别人家人时用「当面 / 他家」（日常聊自己家人也常见）。");
      } else {
        for (const h of hdr) {
          const m = String(h).match(/（([^）]*\*[^）]*)）/);
          if (m) legends.push(m[1].replace(/^\*|\*$/g, "").trim());
        }
      }
      const cleanHdr = isFamily
        ? ["", "对外介绍", "谈他家"]
        : hdr.map((h) =>
            h
              .replace(/（[^）]*）/g, "")
              .replace(/\*[^*]*\*/g, "")
              .replace(/^(含义|意思)$/, "")
              .replace(/^代表示例|示例$/, "例")
              .replace(/^使用对象与场合$/, "")
              .replace(/^易混区分|易错提醒$/, "注意")
              .replace(/^本课接续要点$/, "接续")
              .replace(/^主语与助词骨架$/, "骨架")
              .trim(),
          );
      const legendHtml = legends.length
        ? `<p class="topic-table-legend">${isFamily ? "" : "注："}${legends.map((l) => mixedText(l)).join("；")}</p>`
        : "";
      return (
        `<div class="topic-table-wrap topic-prose-wrap${isFamily ? " is-family" : ""}" data-cols="${cols}">${legendHtml}<table><thead><tr>` +
        hdr.map((h) => "<th>" + mixedText(h.replace(/<br>/g, " ")) + "</th>").join("") +
        "</tr></thead><tbody>" +
        body
          .map((row) => {
            const sameSub = String(row[0] || "").trim() === String(row[1] || "").trim();
            return (
              "<tr>" +
              row
                .map((cell, ci) => {
                  const text = String(cell || "").replace(/<br>/g, " / ");
                  const hasStar = isFamily && ci === 2 && /\*/.test(text);
                  const displayText = isFamily ? text.replace(/\*/g, "") : text;
                  const plain = displayText.replace(/`([^`]+)`/g, "$1").trim();
                  const inline = ci >= 1 ? inlineAudioText(displayText, audioMap) : { html: mixedText(displayText), count: 0 };
                  let content = inline.html;
                  if (ci >= 1 && inline.count === 0) {
                    const { main } = splitTermKana(displayText);
                    const id = audioMap && audioMap[audioKey(main)];
                    if (id) {
                      content += ` <button type="button" class="mini-spk" data-do="audio:${id}" data-no-lookup aria-label="听读 ${esc(main)}">${icon("speaker")}</button>`;
                    }
                  }
                  const classes = [];
                  if (ci === 1 && sameSub) classes.push("dup-sub");
                  if (ci === 1 && !sameSub) {
                    const isShortPill = !isFamily && inline.count === 0 && plain.length <= 16 && !/[、。]/.test(plain);
                    classes.push(isShortPill ? "is-pill" : "is-prose");
                  }
                  const showLabel = (isFamily && ci >= 1) || (cols === 4 && ci >= 2);
                  const cellLabel = hasStar ? "当面 / 他家" : cleanHdr[ci];
                  return (
                    `<td${showLabel && cellLabel ? ` data-label="${esc(cellLabel)}"` : ""}${classes.length ? ` class="${classes.join(" ")}"` : ""}>` +
                    content +
                    "</td>"
                  );
                })
                .join("") +
              "</tr>"
            );
          })
          .join("") +
        "</tbody></table></div>"
      );
    }

    // Fallback wide matrix
    return '<div class="topic-table-wrap topic-matrix-wrap">' + table(rows) + "</div>";
  }

  function renderTopicBlocks(p) {
    if (!p || !Array.isArray(p.blocks)) return "";
    const audioMap = p.audioMap || {};
    // Merge consecutive callouts into a single clean tip box so we don't stack 3-4 grey boxes
    const mergedBlocks = [];
    for (const b of p.blocks) {
      if (b.type === "callout" && mergedBlocks.length && mergedBlocks[mergedBlocks.length - 1].type === "callout") {
        mergedBlocks[mergedBlocks.length - 1].lines.push(b.text);
      } else if (b.type === "callout") {
        mergedBlocks.push({ type: "callout", lines: [b.text] });
      } else {
        mergedBlocks.push(b);
      }
    }
    const renderCallout = (lines) => {
      // When a callout block consists of numbered points (e.g. "1) ... / 2) ... / 3) ..."),
      // render each point as a clean collapsible guide card (first open) instead of a screen-overflowing wall of text.
      const numberedStarts = lines.filter((l) => /^\d+[)）]\s*/.test(l.trim())).length;
      if (numberedStarts >= 2 && lines.length >= 4) {
        const items = [];
        for (const l of lines) {
          if (/^\d+[)）]\s*/.test(l.trim())) {
            items.push({ title: l.replace(/[：:]\s*$/, ""), body: [] });
          } else if (items.length) {
            items[items.length - 1].body.push(l);
          } else {
            items.push({ title: l, body: [] });
          }
        }
        return (
          '<div class="topic-guide-stack">' +
          items
            .map(
              (it, idx) =>
                `<details class="topic-guide-item"${idx === 0 ? " open" : ""}><summary><span class="topic-guide-title">${mixedText(it.title)}</span></summary><div class="topic-guide-body">${it.body
                  .map((b) => "<p>" + mixedText(b) + "</p>")
                  .join("")}</div></details>`,
            )
            .join("") +
          "</div>"
        );
      }
      const html = lines
        .map((l) => {
          if (l.length > 100) {
            const splitParen = l.match(/^([^（]{18,80}[。！？」：:])（([\s\S]{35,})）[。.]?$/);
            if (splitParen) {
              return `<p>${mixedText(splitParen[1])}</p><details class="topic-more"><summary>展开举例与说明</summary><p>${mixedText(splitParen[2])}</p></details>`;
            }
          }
          return "<p>" + mixedText(l) + "</p>";
        })
        .join("");
      return '<div class="rule-note topic-callout">' + html + "</div>";
    };
    return mergedBlocks
      .map((b) => {
        if (b.type === "heading") return "<h3>" + mixedText(b.text) + "</h3>";
        if (b.type === "callout") return renderCallout(b.lines);
        if (b.type === "list") return topicListBlock(b.items, audioMap);
        if (b.type === "table") return topicTable(b.rows, audioMap);
        return topicNoteBlock(b.text, audioMap);
      })
      .join("");
  }

  function topic(idx, stageIdx = typeof stage !== "undefined" ? stage : 0) {
    const pack = getPack(stageIdx) || getPack(0);
    const list = pack?.themes || [];
    const t = list[idx];
    if (!t) return topicsList(stageIdx);
    const sIdx = pack?.stage ?? 0;
    if (!topicState || topicState.idx !== idx || topicState.stage !== sIdx) {
      topicState = { stage: sIdx, idx, page: 0, answers: [], submitted: false };
    }
    const totalPages = t.pages.length;
    const isQuiz = topicState.page >= totalPages;
    const tabsHtml =
      '<div class="rule-slider topic-tabs" role="group" aria-label="专题分页">' +
      t.pages
        .map(
          (p, pIdx) =>
            `<button data-do="topic-page:${pIdx}" data-no-lookup aria-pressed="${topicState.page === pIdx}">${esc(shortTopicTab(p.title, pIdx))}</button>`,
        )
        .join("") +
      `<button data-do="topic-page:${totalPages}" data-no-lookup aria-pressed="${isQuiz}">速练</button></div>`;

    let contentHtml = "";
    let hasClips = false;
    if (!isQuiz) {
      const p = t.pages[topicState.page];
      const audioMap = p.audioMap || {};
      const blocksHtml = renderTopicBlocks(p);
      const uniqueClips = (p.clips || []).filter((c) => {
        const plain = String(c.jp || "").replace(/\{([^|]+)\|[^}]+\}/g, "$1").trim();
        return !audioMap[audioKey(plain)];
      });
      hasClips = uniqueClips.length > 0;
      const clipsHtml = hasClips
        ? `<aside class="topic-clips"><h3>跟读听音</h3><div class="topic-clip-grid">${uniqueClips
            .map(
              (c) =>
                `<div class="rule-example"><div lang="ja">${passageText(c.jp)}</div>${aud(c.id, "听读")}${c.zh ? "<small>" + mixedText(c.zh) + "</small>" : ""}</div>`,
            )
            .join("")}</div></aside>`
        : "";
      contentHtml = `<div class="topic-page-body"><h2>${esc(cleanPageTitle(p.title))}</h2>${blocksHtml}</div>${clipsHtml}`;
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
                  return `<button data-do="topic-pick:${qIdx}-${oIdx}" class="choice${cls}" ${topicState.submitted ? "disabled" : ""} aria-pressed="${pick === oIdx}"><b>${"ABCD"[oIdx]}</b><span data-no-lookup>${esc(opt)}</span></button>`;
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
          link("进入第 " + pad(t.unit + 1) + " 单元" + icon("arrow"), "flash/lesson/" + (lessonOffsetOf(sIdx) + t.unit * 3), "btn primary")
        : "";

    const unitName = pack?.units?.[t.unit] || "";
    return `<div class="narrow lesson-sheet topic-sheet${hasClips ? " has-clips" : ""}" data-study-title="专题 ${pad(idx + 1)}">
      <div class="topic-topbar">
        <a href="#topics" class="topic-back" aria-label="返回专题列表">${icon("chev")}</a>
        <div class="topic-top-title">
          <span class="topic-top-sub">专题 ${pad(idx + 1)} · 第 ${pad(t.unit + 1)} 单元${unitName ? " · " + esc(unitName) : ""}</span>
          <h1>${esc(t.title)}</h1>
        </div>
        <span class="topic-step" aria-label="当前页">${topicState.page + 1} / ${totalPages + 1}</span>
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
      const t = getPack(topicState.stage)?.themes?.[topicState.idx];
      document.querySelectorAll(`[data-do^="topic-pick:${qIdx}-"]`).forEach((el) => {
        el.setAttribute("aria-pressed", String(el.dataset.do === `topic-pick:${qIdx}-${oIdx}`));
      });
      const submit = document.querySelector('[data-do="topic-submit"]');
      if (submit && t) {
        submit.classList.toggle("muted", !t.quiz.every((_, k) => topicState.answers[k] != null));
      }
      return;
    } else if (action === "topic-submit") {
      const t = getPack(topicState.stage)?.themes?.[topicState.idx];
      if (!t || !t.quiz.every((_, k) => topicState.answers[k] != null)) {
        toast("请先完成全部 6 道速练题");
        return;
      }
      topicState.submitted = true;
      db.topics ??= [];
      const key = t.storageId || t.id;
      if (!db.topics.includes(key)) {
        db.topics.push(key);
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
    if (action === "sheet-speak") {
      requestAnimationFrame(() => {
        document.querySelector(".speak-feedback")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
    }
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
    renderTopicBlocks,
    shortTopicTab,
    cleanPageTitle,
    cleanRuleHeading,
    cleanRuleTab,
    audioKey,
    pointUrl,
    section,
    leave() {
      preview = null;
    },
  };
})();
const N5Study = StudyPack;
