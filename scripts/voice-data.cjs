// Both the player and the synthesizer use the stable clip IDs in the course files.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
function load(files, expression) {
  const code = files
    .map((name) =>
      fs.readFileSync(path.join(__dirname, "../data", name + ".js"), "utf8"),
    )
    .join("\n");
  return vm.runInNewContext(code + "\n" + expression);
}
const styles = new Map(
  load(["voices"], "VOICE_STYLES").map((v) => [String(v.id), v.pack]),
);
styles.set("14",1);
styles.set("11",4);
let clips;
const revised = new Set();
// Japanese textbook questions often use 。. Only mark direct questions
// for Open JTalk, leaving quotations, exclamations and そうか。 alone.
function speechText(text) {
  return text.replace(
    /(です|ます|ません|ました|でした|でしょう|ましょう|帰ろう|待とう|変えよう|撮ろう|試そう)か(?:。|$)/gu,
    "$1か？",
  );
}
function cacheClip(clip) {
  if (/^x\d{7}$/.test(clip)) return clip + "_level1";
  if (!/^[wsgpld]/.test(clip)) return clip;
  clips ??= courseClips();
  if (clip.startsWith("w") && clips.get(clip)?.[1].length <= 4)
    return clip + "_level1";
  return revised.has(clip) ? clip + "_rise1" : clip;
}
function courseClips() {
  const course = load(
    [
      "words",
      "grammar",
      "first-day",
      "stories",
      "lessons",
      "n4",
      "advanced",
      "context",
      "passages",
    ],
    "({N5_SPOKEN,STORIES,N5_WORDS,N5_GRAMMAR,N5_LESSONS,N4_WORDS,N4_GRAMMAR,N4_LESSONS,N3_WORDS,N3_GRAMMAR,N3_LESSONS,N2_WORDS,N2_GRAMMAR,N2_LESSONS,KANA_GROUPS,ADDITIONS,PASSAGES,N5_DAILY})",
  );
  const result = new Map();
  function sentence(key, jp) {
    const text = jp
      .replace(/\{([^|{}]+)\|[^{}]+\}/g, "$1")
      .replace(/[「」]/g, "");
    const spoken = speechText(text);
    if (spoken !== text) revised.add(key);
    result.set(key, [spoken, spoken]);
  }
  sentence("demo", "こんにちは！今日は一緒に、図書館で勉強しませんか？");
  for (const [level, offset] of Object.entries({
    N5: 0,
    N4: 1000,
    N3: 2000,
    N2: 5000,
  })) {
    course[level + "_WORDS"].forEach(([word, kana], i) =>
      result.set("w" + (offset + i), [word, kana]),
    );
    course[level + "_GRAMMAR"].forEach((row, i) =>
      sentence("g" + (offset + i), row[3]),
    );
    course[level + "_LESSONS"].forEach((row, i) =>
      row[3].forEach(([jp], j) => sentence("l" + (offset + i) + "-" + j, jp)),
    );
  }
  course.ADDITIONS.forEach(([level, word, kana], i) => {
    if (level >= 0) result.set("w" + (8000 + i), [word, kana]);
  });
  course.KANA_GROUPS.forEach(([, hs], i) =>
    (i === 2 ? hs.split(" ") : [...hs.replaceAll(" ", "")]).forEach((h, j) =>
      sentence("k" + i + "-" + j, h),
    ),
  );
  course.PASSAGES.forEach((rows, i) =>
    rows.forEach(([jp], j) => sentence("p" + i + "-" + j, jp)),
  );
  // Isolate the expanded story from the original cached passage and lesson IDs.
  course.STORIES.forEach(({ lines }, i) =>
    lines.forEach(([jp], j) => {
      const spoken = jp
        .replace(/\{([^|{}]+)\|([^{}]+)\}/g, (_, word, kana) =>
          [
            "星川",
            "四時",
            "十分",
            "二十日",
            "辛い",
            "辛く",
            "弾き",
            "弾く",
            "二十歳",
            "録",
            "録っ",
            "録る",
            "録り",
            "大勢",
            "上手",
            "下手",
            "一日",
            "一番星",
            "温",
            "昨夜",
            "明日",
            "二組",
            "七時",
            "七時半",
            "一日目",
            "一人",
            "二人",
            "晩御飯",
            "夕飯",
            "晩",
            "今朝",
          ].includes(word)
            ? kana
            : word,
        )
        .replace(/[「」]/g, "");
      sentence("s" + i + "-" + j, spoken);
    }),
  );
  const records = require("./n5-recordings.cjs").recordings();
  for (const [key, jp] of records.clips) {
    sentence(key, jp.replace(/\{([^|{}]+)\|([^{}]+)\}/g,
      (_, word, kana) => /[０-９0-9一二三四五六七八九十百千日月時分人]|明日|今朝|昨日|山崎|辛|弾|人気|大勢|上手|下手|行っ|行き/.test(word) ? kana : word));
  }
  require("./n5-manuscripts.cjs").compile().extra.forEach(({jp,kana},i)=>
    result.set("w"+(8000+course.ADDITIONS.length+i),[jp,kana]));
  // Reserve 90–99 for register comparisons. Offset preserves speaker parity.
  course.N5_SPOKEN.forEach(([s, j, jp]) =>
    sentence(
      "s" + s + "-" + (90 + j),
      jp.replace("{星川駅|ほしかわえき}", "ほしかわえき"),
    ),
  );
  course.N5_DAILY.forEach(([jp], i) => sentence("d" + i, jp));
  return result;
}
module.exports = {
  styles,
  speechText,
  cacheClip,
  lookup(clip) {
    if (/^x[0-9]{7}$/.test(clip))
      return require("./lexicon.cjs").voice(+clip.slice(1));
    return (clips ??= courseClips()).get(clip);
  },
};
