const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const { compile, annotate } = require("./n5-manuscripts.cjs");
const meta = require("../data/course-meta.js");

const data = (id) => fs.readFileSync(path.join(__dirname, "../data", id + ".js"), "utf8");

// Concise single-line scene intros for student UI (18-23 Chinese chars, fits cleanly in 1 line on phone).
const SCENE_INTROS = {
  "01.1": "新学期早晨，心羽在教室门口认识新同桌柚叶。",
  "01.2": "课前，心羽好奇地翻看柚叶桌上的漫画与动画册。",
  "01.3": "课间靠窗聊天气，柚叶邀心羽明天去参观动漫社。",
  "01.4": "心羽掏出手账，记下明天参观与放映的时间地点。",
  "02.1": "放学后，心羽跟着柚叶上三楼寻找动漫社部室。",
  "02.2": "走进动漫社部室，七濑学姐递来入部登记纸。",
  "02.3": "四点半试看会前，学姐教心羽认清部室器材按钮。",
  "02.4": "短篇动画试看会结束，大家聊起天气并道别。",
  "03.1": "放学后的部室长桌上，三人认领各自的画具文具。",
  "03.2": "七濑学姐摊开社刊目录，安排心羽和柚叶搭档。",
  "03.3": "柚叶擅长画画、心羽擅长写作，两人敲定分工。",
  "03.4": "星野老师来部室看社刊目录，听柚叶读卷首问候。",
  "04.1": "周四课间，两人核对放学练画与值日安排。",
  "04.2": "两人约放学去部室，路过的七濑学姐顺口确认时间。",
  "04.3": "周四放学老师借用部室，三人改约午休短会。",
  "04.4": "周五午休前，三人商量十五分钟碰头会的安排。",
  "05.1": "周五清晨，心羽难得早到教室并聊起起床时间。",
  "05.2": "午休前课间，两人聊起今早的早饭与午饭便当。",
  "05.3": "午休交稿前，七濑学姐打趣心羽有没有熬夜追番。",
  "05.4": "交完社刊草稿，柚叶约心羽下周二放学聊设定。",
  "06.1": "五月一日放学后，三人在部室看五月活动月历。",
  "06.2": "对着五月月历，柚叶说明放映会与例行练习的频率。",
  "06.3": "两人顺着月历确认周六放映时长与周日部室休假。",
  "06.4": "前一周周五，七濑学姐提前通知下周例行练习改期。",
  "07.1": "筹备社刊专栏时，心羽拿出全家福给柚叶看。",
  "07.2": "看着全家福，两人聊起各自哥哥姐姐与弟弟的年龄。",
  "07.3": "七濑学姐帮忙整理专栏，顺口聊起心羽家人的职业。",
  "07.4": "心羽说起家里的绝版画集，邀柚叶周六来家里玩。",
  "08.1": "周六下午，柚叶来到心羽家玄关遇见一只小花猫。",
  "08.2": "在心羽房间翻相册，两人找掉落的照片和躲在椅子下的猫。",
  "08.3": "听见窗外风声，柚叶朝院子张望并顺便找洗手间。",
  "08.4": "选完照片去厨房喝冷饮，两人聊起下期社刊选题。",
  "09.1": "在部室讨论社刊选题时，三人聊起动漫之外的兴趣爱好。",
  "09.2": "挑放映会开场曲时，三人聊起偏爱的音乐风格。",
  "09.3": "周一放学，三人在部室兴起玩起动画配音试声。",
  "09.4": "三人统计四格漫画主题问卷，食堂美食高票胜出。",
  "10.1": "周二午休，心羽和柚叶去学校食堂吃饭兼取材。",
  "10.2": "两人在食堂窗口点主食，顺手加点蔬菜小面包。",
  "10.3": "买饮料时，心羽看见合作书店原画展的海报。",
  "10.4": "收银台统一结账后，两人端着咖喱饭聊四格点子。",
  "11.1": "周三放学，七濑学姐拿出合作书店寄来的明信片。",
  "11.2": "周四放学，两人按地图穿过商店街寻找星空书店。",
  "11.3": "巧遇木下店长生日，柚叶送上贺图并收到点心回礼。",
  "11.4": "回到部室，两人和七濑学姐分享书店伴手礼。",
  "12.1": "周六早晨出发前，两人看着阴天讨论午后天气预报。",
  "12.2": "出门前又闷又热，两人按气温挑选轻便服装。",
  "12.3": "刚走到玄关外头刮起大风，七濑学姐发来叮嘱消息。",
  "12.4": "心羽致电木下店长，商定将原画展取材改到下周六。",
  "13.1": "周五放学，两人去学校事务室借用便携投影仪。",
  "13.2": "回到部室，七濑学姐示范便携投影仪的操作步骤。",
  "13.3": "学姐提醒先核对编号再开机，用完关机再装盒。",
  "13.4": "审完稿收器材，心羽和学姐帮柚叶拎重包找贴纸。",
  "14.1": "周六上午十点，两人带速写本准时来到星空书店。",
  "14.2": "木下店长带两人逛原画展区，说明馆内拍照规则。",
  "14.3": "休息角飘来面包香，木下店长切出刚出炉的热面包。",
  "14.4": "看着刚摆整齐的画集，两人听店长聊起小镇生活。",
  "15.1": "四格取材开始，木下店长聊起每天开店前的准备。",
  "15.2": "店长翻出柜台手记本，分享日常记录的工作习惯。",
  "15.3": "尝着烤面包，两人听店长讲述早晨开店后的小憩。",
  "15.4": "书店收音机响起动画名曲，引出海边钟楼的线索。",
  "16.1": "熬夜赶稿着凉，心羽清晨发消息说明自己发烧请假。",
  "16.2": "心羽去诊所看病，医生检查后开药并叮嘱早点休息。",
  "16.3": "七濑学姐来电安慰心羽，替她顶稿并免去今天部活。",
  "16.4": "病愈返校，心羽面对汉字小测与截稿日赶紧复习。",
  "17.1": "放学后在部室摊开圣地地图，两人约周六去钟楼。",
  "17.2": "七濑学姐问起出行计划，两人顺便打算逛海边公园。",
  "17.3": "海边车道正在施工，两人决定乘电车再换公交前往。",
  "17.4": "临别前，两人核对周六清晨集合与换乘的时间。",
  "18.1": "直达公交延误，柚叶看站牌找到另一趟便捷线路。",
  "18.2": "公园前下车后，两人对照地图与路牌认清去路。",
  "18.3": "距八点半报时只剩十分钟，两人快步赶往钟楼。",
  "18.4": "八点二十四分赶到钟楼，两人架好相机等钟响。",
  "19.1": "上午十点半，三人在海边小镇的大桥下写生。",
  "19.2": "午后一点，三人转到海边公园的树荫长椅继续画。",
  "19.3": "画完草图喝着冷饮，三人聊起各自难忘的假期回忆。",
  "19.4": "吹着海风，三人聊起与这片海边小镇的缘分。",
  "20.1": "九月初午休，心羽和柚叶写文化祭企划并改称呼。",
  "20.2": "放学后，两人向七濑学姐汇报社刊与上映会企划。",
  "20.3": "三人去教员室向星野老师提交企划并申请会场。",
  "20.4": "次日放学，七濑学姐带回星野老师关于会场的答复。",
  "21.1": "次日放学，三人依次勘察教室、图书室和体育馆。",
  "21.2": "三人站在正门看指示牌，比较两处会场的距离设施。",
  "21.3": "回到部室，三人核对各候选会场的座位数是否够用。",
  "21.4": "白板上比对全部条件，三人正式敲定文化祭会场。",
  "22.1": "文化祭前一周，三人对照一万日元预算核对清单。",
  "22.2": "三人先去一楼事务室，确认可直接借用的文具。",
  "22.3": "周四放学，三人去百货文具层挑选袋子与卡纸。",
  "22.4": "回部室分装邀请函，顺便确认事务室物品归还规则。",
  "23.1": "周五放学后，七濑学姐逐项检查文化祭准备工作。",
  "23.2": "三人定好明天统一着装，并确认木下店长的衣着特征。",
  "23.3": "体育馆排练回部室，三人最后核对尚未收尾的事项。",
  "23.4": "傍晚五点半，柚叶和学姐安慰紧张的开场主持心羽。",
  "24.1": "周六九点半，心羽和柚叶在校门口迎接木下店长。",
  "24.2": "体育馆入口排起长队，七濑学姐决定顺延十分钟开场。",
  "24.3": "十点十分，心羽捧着四格社刊登台开启文化祭上映会。",
  "24.4": "上映会圆满落幕，大家在出口送别来宾并约定明年。",
};

function buildRuntime() {
  const { themes, lessons, reviews, extra } = compile();
  const [words, additions, base] = vm.runInNewContext(
    data("words") +
      data("context") +
      require("./level-data.cjs")() +
      ";[N5_WORDS,ADDITIONS,N5_WORDS.length+levelData.reduce((n,l)=>n+l.spellings.length,0)]",
  );
  // Apply v3 spelling/reading overrides cleanly without shifting W IDs.
  for (const [id, row] of Object.entries(meta.n5WordOverrides)) {
    words[Number(id)] = row;
  }

  const start = base + additions.filter((row) => row[0] >= 0).length;
  const idx = (id) => (id.startsWith("W") ? Number(id.slice(1)) : start + Number(id.slice(1)) - 1);
  const lexicon = Object.fromEntries(words.map((w, i) => [i, w]));
  const extras = [];
  for (const { id, jp, kana, zh } of extra) {
    const row = [jp, kana, zh];
    lexicon[idx(id)] = row;
    extras[idx(id) - start] = [0, ...row];
  }

  const recordings = require("./n5-recordings.cjs").recordings({ themes, lessons, reviews }).map;
  const supplements = [];
  const grammarDoc = fs.readFileSync(path.join(__dirname, "../docs/n5/v2/grammar.md"), "utf8");
  const labels = new Map([...grammarDoc.matchAll(/^\| A(\d+) \| (.+?) \| \d+\./gm)].map((m) => [+m[1], m[2]]));
  const grammarId = (g) => (g == null ? null : Number(g.slice(1)) + (g.startsWith("A") ? 80 : 0));

  const introduced = new Set();
  const stories = [];
  const plan = [];
  const catalog = [];
  const cues = [];
  const listen = [];
  const first = (q) => [
    q.ask,
    [q.options[q.answer], ...q.options.filter((_, j) => j !== q.answer)],
    q.why,
  ];

  // Annotate themes & bind clip IDs
  const compiledThemes = themes.map((theme, t) => ({
    ...theme,
    pages: theme.pages.map((page, p) => ({
      title: page.title,
      blocks: page.blocks,
      clips: (page.clips || []).map(([jp, zh], k) => ({
        id: `th${t}-${p}-${k}`,
        jp: annotate(jp),
        zh,
      })),
      audioMap: Object.fromEntries((page.audioItems || []).map(([key], k) => [key, `th${t}-${p}-a${k}`])),
    })),
  }));

  for (const [i, l] of lessons.entries()) {
    const groups = [];
    for (const s of l.dialogues) {
      const items = s.words.map(idx);
      const grammar = s.grammar.map(grammarId);
      groups.push([items, grammar]);
      const candidates = new Set([
        ...items,
        ...s.gloss.map(idx),
        ...[...introduced].filter((w) => lexicon[w][0].length >= 2),
      ]);
      items.forEach((w) => introduced.add(w));
      const lines = s.lines.map(([, jp, zh]) => {
        const hits = {};
        for (const id of candidates) {
          const term = lexicon[id][0];
          if (jp.includes(term)) hits[id] = term;
        }
        return [annotate(jp), zh, hits];
      });
      const roles = s.lines.map(([role]) => role);
      const rules = s.rules.map((rule, k) => {
        const g = grammarId(s.grammar[k] ?? (k >= s.grammar.length ? s.grammar.at(-1) : null));
        const examples = rule.examples.map(([jp, zh]) => [annotate(jp), zh]);
        if (g >= 81) {
          recordings["g" + g] ??= recordings["e" + stories.length + "-" + k + "-0"];
          const exZh = examples[0]?.[1] || s.lines.find(([, dJp]) => examples[0]?.[0] && dJp.includes(examples[0][0].replace(/\{([^|]+)\|[^}]+\}/g, "$1")))?.[2] || s.lines[0][2];
          supplements[g - 81] ??= [
            labels.get(g - 80),
            rule.notes[0] || rule.tab,
            exZh,
            examples[0]?.[0] || annotate(s.lines[0][1]),
          ];
        }
        const phrases = Array.from(rule.notes.join(" ").matchAll(/「([^」]+)」/g), (m) =>
          m[1].replace(/[。？！]$/, ""),
        );
        const phrase = phrases.find(
          (t) => t?.length > 1 && s.lines.some(([, jp]) => jp.includes(t)),
        );
        const source = phrase ? s.lines.findIndex(([, jp]) => jp.includes(phrase)) : -1;
        return { ...rule, g, examples, source, phrase };
      });
      // Ensure every supplement grammar item in this section gets registered even if rules.length < grammar.length
      for (const g of grammar) {
        if (g >= 81 && !supplements[g - 81]) {
          const fallbackRule = rules[0];
          recordings["g" + g] ??= recordings["e" + stories.length + "-0-0"];
          supplements[g - 81] = [
            labels.get(g - 80),
            fallbackRule.notes[0] || fallbackRule.tab,
            fallbackRule.examples[0]?.[1] || s.lines[0][2],
            fallbackRule.examples[0]?.[0] || annotate(s.lines[0][1]),
          ];
        }
      }
      const sceneKey = `${String(i + 1).padStart(2, "0")}.${groups.length}`;
      const shortIntro = SCENE_INTROS[sceneKey] || s.sceneNote;
      const hasProtagonist = roles.some((name) => name.includes("心羽"));
      stories.push({
        title: annotate(s.title),
        label: s.title,
        lines,
        roles,
        turns: hasProtagonist
          ? roles.map((name) => (name.includes("心羽") ? 1 : 0))
          : roles.map((name) => (name === roles[0] ? 0 : 1)),
        focus: [...new Set(rules.map((r) => r.phrase).filter(Boolean))],
        tip: shortIntro,
        note: shortIntro,
        sceneNote: s.sceneNote,
        themeRef: s.themeRef,
        rules,
        topics: s.topics,
        goal: s.goal,
        grammar,
        tasks: s.questions,
      });
    }

    // Section 5: Reading + unlocked translation + gloss
    const lines = [];
    const sources = [];
    for (const block of l.reading.blocks) {
      sources.push({ start: lines.length, headings: block.headings });
      for (const sentence of block.lines) lines.push([annotate(sentence), "", {}]);
    }
    stories.push({
      title: annotate(l.reading.title),
      label: l.reading.title,
      reading: true,
      taskTitle: "阅读理解",
      lines,
      sources,
      gloss: l.reading.gloss,
      translation: l.reading.translation,
      focus: [],
      tasks: l.reading.questions,
    });

    // Section 6: 3-step speaking (speak -> 3-choice discrimination -> explanation + drill)
    const prompts = l.speaking.turns.flatMap((t) => [
      [annotate(t.ask), "", {}],
      [annotate(t.answerText), t.alt || t.tip || "", {}],
    ]);
    stories.push({
      title: annotate(l.speaking.title),
      label: l.speaking.title,
      taskTitle: "口语接话",
      focus: [],
      lines: prompts,
      roles: l.speaking.turns.flatMap((t) => [t.role, t.role === "心羽" ? "柚叶" : "心羽"]),
      tasks: l.speaking.turns.map((t) => ({
        ...t,
        optionsAnnotated: t.options.map((o) => annotate(o)),
        drillAnswerAnnotated: t.drillAnswer ? annotate(t.drillAnswer) : "",
      })),
    });

    const opening = stories[6 * i];
    plan.push(groups);
    catalog.push([
      meta.n5LessonTitles[i],
      l.title,
      groups.flatMap((row) => row[1])[0],
      opening.lines.map(([jp, zh]) => [jp, zh]),
      ...first(l.reading.questions[0]),
    ]);
    cues.push([0, opening.rules[0].tab, opening.rules[0].notes[0] || opening.rules[0].tab]);
    listen.push(first(l.exam.questions[12]));
  }

  for (const paper of [...reviews, ...lessons.map((l) => l.exam)]) {
    for (const block of paper.blocks) block.lines = block.lines.map((line) => annotate(line));
  }

  // Every N5 word (W000..W673 + X001..X152) not assigned to PLAN goes into N5_CONTEXTUAL
  const contextual = [
    ...words.map((_, i) => i),
    ...extra.map((e) => idx(e.id)),
  ].filter((w) => !introduced.has(w));

  const assignments = {
    N5_GLOSS_LESSON: Object.fromEntries(
      lessons.flatMap((l, i) => l.dialogues.flatMap((d) => d.gloss.map((w) => [idx(w), i]))),
    ),
    N5_CONTEXTUAL: contextual,
    N5_AUDIO: recordings,
    N5_THEMES: compiledThemes,
    N5_UNITS: meta.n5Units,
    N5_LESSONS: catalog,
    STORIES: stories,
    N5_SPOKEN: [],
    FIRST_GLOSS: stories.map(() => []),
    STORY_GLOSS: [],
    N5_PAPERS: lessons.map((l) => l.exam),
    N5_REVIEWS: reviews,
    N5_WARMUP: themes[0]?.pages[0]?.blocks.find((b) => b.type === "table")?.rows.slice(1) || [],
  };

  const common = data("lessons");
  const wordOverridesCode = Object.entries(meta.n5WordOverrides)
    .map(([id, row]) => `N5_WORDS[${id}]=${JSON.stringify(row)};`)
    .join("");

  return [
    common,
    wordOverridesCode,
    ...Object.entries(assignments).map(([key, value]) => "const " + key + "=" + JSON.stringify(value) + ";"),
    "N5_GRAMMAR.push(..." + JSON.stringify(supplements) + ");",
    "for (const groups of PLAN.slice(18)) for (const row of groups) row[1]=row[1].map(g=>g+" + supplements.length + ");",
    "ADDITIONS.push(..." + JSON.stringify(extras) + ");",
    ...Object.entries({ PLAN: plan, N5_CUES: cues, N5_LISTEN: listen }).map(
      ([key, rows]) => key + ".splice(0,18,..." + JSON.stringify(rows) + ");",
    ),
    "for(const rows of [FOCUS,PAIRS,RECALL]) rows.splice(0,18,...Array(24).fill(null));",
    // The N4 bridges are keyed by the target grammar, not the old N5 order.
    "for(const [i,row] of RECALL.entries()) if(row){" +
      "if(row[0]>=18) row[0]+=6; else {" +
      "const g=[57,62,78,3,42,57,42,30,42,32,43,38,15,19,32,39,48,39][i-24]??39;" +
      "row[0]=PLAN.findIndex(groups=>groups.some(([,gs])=>gs.includes(g))); row[2]=0; row[3]=g; }};",
  ].join("\n");
}

module.exports = buildRuntime;
