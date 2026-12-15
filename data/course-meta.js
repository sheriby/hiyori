// Single source of truth for active stages, cast/avatar/voice bindings, and cover atlases.
// Shared by the browser app, mobile shell, Node build pipeline, and test suite.
const HIYORI_META = (() => {
  const activeStages = ["N5"];
  const stageTitles = ["星川动漫社", "生活会话", "校园短片", "动画工作室"];
  const voiceDefaults = { reader: 2, a: 8, b: 10, speed: 1, volume: 100 };

  const cast = {
    kohane: { name: "心羽", avatar: "assets/avatar-kohane.jpg", voice: "a" },
    yuzuha: { name: "柚叶", avatar: "assets/avatar-yuzuha.jpg", voice: "b" },
    nanase: { name: "七濑学姐", avatar: "assets/avatar-nanase.jpg", voice: 2 },
    teacher_f: { name: "星野老师", avatar: "assets/avatar-hoshino.jpg", voice: 20 },
    shopkeeper: { name: "木下先生", avatar: "assets/avatar-kinoshita.jpg", voice: 13 },
  };

  const roleAliases = {
    心羽: "kohane",
    柚叶: "yuzuha",
    七濑学姐: "nanase",
    学姐: "nanase",
    "七濑学姐・柚叶": "nanase",
    星野老师: "teacher_f",
    老师: "teacher_f",
    先生: "teacher_f",
    事务室老师: "teacher_f",
    木下先生: "shopkeeper",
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
    医生: 11,
    男老师: 11,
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
    访客: 11,
    来宾: 11,
    台下来宾: 11,
    社区来宾: 11,
    游客: 11,
    路人: 11,
    お客さん: 11,
    // Female / peer guests -> 8 / 10 / 2 / 14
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
    同班同学: 2,
    同学: 2,
    学生: 2,
    感冒的同学: "b",
    好朋友: "b",
    委员: 14,
    係: 14,
    司会: "a",
  };

  function normalizeSpeaker(raw) {
    return String(raw || "")
      .replace(/（[^）]*）/g, "")
      .replace(/・[^・]+$/g, "")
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

  const coversByStage = {
    0: n5Covers,
  };

  const unitsByStage = {
    0: n5Units,
  };

  const levelSources = {
    N5: "docs/n5/v3",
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
    coversByStage,
    unitsByStage,
    levelSources,
    avatarFor,
    voiceKeyFor,
    normalizeSpeaker,
  };
})();
if (typeof module !== "undefined") module.exports = HIYORI_META;
