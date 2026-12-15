// Single source of truth for active stages, cast/avatar/voice bindings, and cover atlases.
// Shared by the browser app, mobile shell, Node build pipeline, and test suite.
const HIYORI_META = (() => {
  const activeStages = ["N5", "N4"];
  const stageTitles = ["星川动漫社", "放学后三分钟", "校园短片", "动画工作室"];
  const voiceDefaults = { reader: 2, a: 8, b: 10, speed: 1, volume: 100 };

  const cast = {
    kohane: { name: "心羽", avatar: "assets/avatar-kohane.jpg", voice: "a" },
    yuzuha: { name: "柚叶", avatar: "assets/avatar-yuzuha.jpg", voice: "b" },
    nanase: { name: "七濑学姐", avatar: "assets/avatar-nanase.jpg", voice: 2 },
    miori: { name: "美織", avatar: "assets/avatar-miori.jpg", voice: 46 },
    teacher_f: { name: "星野老师", avatar: "assets/avatar-hoshino.jpg", voice: 20 },
    shopkeeper: { name: "木下先生", avatar: "assets/avatar-kinoshita.jpg", voice: 13 },
  };

  const roleAliases = {
    心羽: "kohane",
    "心羽・柚葉": "kohane",
    "心羽・柚葉・美織": "kohane",
    柚叶: "yuzuha",
    柚葉: "yuzuha",
    七濑学姐: "nanase",
    七瀬学姐: "nanase",
    七瀬: "nanase",
    学姐: "nanase",
    "七濑学姐・柚叶": "nanase",
    交出部室钥匙的七瀬学姐: "nanase",
    美织: "miori",
    美織: "miori",
    美织学妹: "miori",
    美織学妹: "miori",
    星野老师: "teacher_f",
    星野先生: "teacher_f",
    来访的星野老师: "teacher_f",
    老师: "teacher_f",
    先生: "teacher_f",
    事务室老师: "teacher_f",
    木下先生: "shopkeeper",
    木下さん: "shopkeeper",
    木下店长: "shopkeeper",
    书店店长: "shopkeeper",
    书店木下店长: "shopkeeper",
    送来点心的木下店长: "shopkeeper",
    店长: "shopkeeper",
  };

  // Deterministic voice assignment for quiz/review/speaking guest speakers.
  const guestVoices = {
    甲: "a",
    乙: "b",
    A: "a",
    B: "b",
    女: "a",
    男: 11,
    女店员: 14,
    店员: 14,
    书店店员: 14,
    书店客人: 11,
    医生: 11,
    男老师: 11,
    打工店长: 13,
    印刷所の課長: 13,
    印刷所の担当: 11,
    印刷厂职员: 11,
    来校指导的印刷厂负责人: 13,
    图书室管理员: 20,
    // Male guests -> 11 (玄野武宏)
    ケン: 11,
    コウキ: 11,
    タカ: 11,
    ハルト: 11,
    ユウト: 11,
    リク: 11,
    ツバサ: 11,
    亮: 11,
    优: 11,
    俊: 11,
    圭: 11,
    康太: 11,
    拓: 11,
    森: 11,
    陆: 11,
    男同学: 11,
    男の子: 11,
    中学生の男の子: 11,
    母: 20,
    男性の客: 11,
    来場の男性: 11,
    带着妻子和儿子来参观的来宾: 11,
    访客: 11,
    来宾: 11,
    台下来宾: 11,
    社区来宾: 11,
    游客: 11,
    路人: 11,
    お客さん: 11,
    観客Ａ: 14,
    観客Ｂ: 11,
    // Female / peer guests -> 8 / 10 / 2 / 14 / 46
    サキ: "a",
    リナ: "a",
    结衣: "a",
    奈奈: "a",
    优奈: "a",
    枫: "a",
    花: "a",
    葵: "a",
    阳菜: "a",
    メイ: "b",
    マヤ: "b",
    ノア: "b",
    明里: "b",
    桃: "b",
    直绪: "b",
    真耶: "b",
    空: "b",
    美纪: "b",
    莲: 11,
    友: "b",
    同伴: "b",
    マヤ先輩: 2,
    新同学: 2,
    新来的兼职同学: 14,
    同班同学: 2,
    同班好友: "b",
    同班朋友: "b",
    外国留学生朋友: 14,
    朋友: "b",
    同学: 2,
    学生: 2,
    社团学姐: 2,
    社团后辈: 46,
    女性の客: 14,
    来場の女性: 14,
    来店女客人: 14,
    感冒的同学: "b",
    好朋友: "b",
    委员: 14,
    係: 14,
    司会: "a",
  };

  function normalizeSpeaker(raw) {
    return String(raw || "")
      .replace(/（[^）]*）/g, "")
      .replace(/・(?:普通形|敬体|简体|礼貌体|敬语|校门口|会场|舞台)$/g, "")
      .replace(/・[^・]+$/g, (m, offset, str) => {
        // Keep multi-character cast combos intact when explicitly aliased
        return roleAliases[str.trim()] ? m : "";
      })
      .trim();
  }

  function avatarFor(raw) {
    const exact = roleAliases[String(raw || "").trim()];
    if (exact) return cast[exact].avatar;
    const norm = normalizeSpeaker(raw);
    const id = roleAliases[norm];
    return id ? cast[id].avatar : null;
  }

  function voiceKeyFor(raw) {
    const trimmed = String(raw || "").trim();
    if (!trimmed) return "reader";
    if (roleAliases[trimmed]) return cast[roleAliases[trimmed]].voice;
    if (guestVoices[trimmed] != null) return guestVoices[trimmed];
    // Handle patterns like "乙（心羽）" or "来宾・校门口"
    const paren = trimmed.match(/（([^）]+)）/);
    if (paren && roleAliases[paren[1]]) return cast[roleAliases[paren[1]]].voice;
    const norm = normalizeSpeaker(trimmed);
    if (roleAliases[norm]) return cast[roleAliases[norm]].voice;
    if (guestVoices[norm] != null) return guestVoices[norm];
    return null;
  }

  const n5Covers = {
    sheets: ["n5-v3-01-09.jpg", "n5-v3-10-18.jpg", "n5-v3-19-27.jpg"],
    lessons: Array.from({ length: 24 }, (_, i) => i),
    topic: 24,
    review: 25,
    emblem: 26,
  };

  const n5Units = [
    "初入动漫社",
    "追番与赶稿",
    "宅友串门与推番",
    "美食取材与漫画店",
    "原画展与四格取材",
    "赶稿插曲与圣地巡礼",
    "圣地写生与文化祭企划",
    "文化祭开幕与新约定",
  ];

  const n5LessonTitles = [
    "欢迎来到动漫社",
    "部室在哪里",
    "两个人的分工",
    "放学后的活动",
    "从早到晚",
    "本月的安排",
    "家人的照片",
    "我家的猫",
    "喜欢的作品",
    "食堂午餐",
    "车站前的书店",
    "下雨的周六",
    "准备放映机",
    "原画展的早晨",
    "书店的一天",
    "感冒这天",
    "车站碰面",
    "公交时刻",
    "海边的小镇",
    "文化祭企划",
    "选择会场",
    "采购清单",
    "前一天的确认",
    "文化祭当天",
  ];

  const n5WordOverrides = {
    135: ["終わる", "おわる", "结束"],
    573: ["毎月", "まいつき", "每月"],
    576: ["毎年", "まいとし", "每年"],
    579: ["曲がる", "まがる", "转弯"],
  };

  const n4Covers = {
    sheets: ["n4-v2-01-09.jpg", "n4-v2-10-18.jpg", "n4-v2-19-27.jpg"],
    lessons: Array.from({ length: 24 }, (_, i) => i),
    topic: 24,
    review: 25,
    emblem: 26,
  };

  const n4Units = [
    "新学期と魔法の企画",
    "動け！キャラとアフレコ！",
    "部費ピンチと本屋カフェ！",
    "名目は作画合宿！海辺の夏！",
    "修羅場突入！支え合う四人",
    "意見のぶつかりと消えた表紙！",
    "ハプニングと、そこは動かしたい！",
    "敬語と、放課後の三分間",
  ];

  const n4LessonTitles = [
    "好想被叫学姐！",
    "把十八页砍成三页！",
    "画得太顺的陷阱",
    "配音试声笑个不停！",
    "让角色活起来",
    "十秒试映会！",
    "「保存用」不算部费！",
    "星光书店咖啡角改装！",
    "围裙初打工与排班表",
    "向石拱桥出发！",
    "色卡救急与分镜减法",
    "浴衣、花火与明年的事",
    "渐渐动起来、却画不完！",
    "学姐也别硬撑呀",
    "正式配音与小小评审员",
    "加台词还是留白？",
    "消失的封面文件夹！",
    "打样出炉与色彩取舍",
    "雨天守护一百册部志！",
    "学姐，剩下的交给我们！",
    "百册勘误贴纸与「我想让它动！」",
    "星光书店文化祭预热角！",
    "还有五天、再来一百册！？",
    "放学后，三分钟的魔法。",
  ];

  const coversByStage = {
    0: n5Covers,
    1: n4Covers,
  };

  const unitsByStage = {
    0: n5Units,
    1: n4Units,
  };

  const levelSources = {
    N5: "docs/n5/v3",
    N4: "docs/n4/v2",
  };

  return {
    activeStages,
    stageTitles,
    voiceDefaults,
    cast,
    roleAliases,
    n5Covers,
    n5Units,
    n5LessonTitles,
    n5WordOverrides,
    n4Covers,
    n4Units,
    n4LessonTitles,
    coversByStage,
    unitsByStage,
    levelSources,
    avatarFor,
    voiceKeyFor,
    normalizeSpeaker,
  };
})();
if (typeof module !== "undefined") module.exports = HIYORI_META;
