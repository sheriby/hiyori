const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { annotate } = require("../scripts/n5-ruby-v3.cjs");

// 1. Core v2 compatibility cases
assert.equal(annotate("何ですか。何を着て、何時に着きますか。"), "{何|なん}ですか。{何|なに}を{着|き}て、{何時|なんじ}に{着|つ}きますか。");
assert.equal(annotate("山崎さんは七時半に来ます。"), "{山崎|やまさき}さんは{七時|しちじ}{半|はん}に{来|き}ます。");
assert.equal(annotate("曲が好き。右に曲がります。"), "{曲|きょく}が{好|す}き。{右|みぎ}に{曲|ま}がります。");
assert.equal(annotate("姉とお姉さん"), "{姉|あね}とお{姉|ねえ}さん");

// 2. Full P0/P1 regression cases from docs/n5/v3/words.md
const rubyCases = [
  ["星野先生と木下さん", "{星野|ほしの}{先生|せんせい}と{木下|きのした}さん"],
  ["上映会と交換会を開きます。部屋で開きます。ドアが開きました。", "{上映会|じょうえいかい}と{交換会|こうかんかい}を{開|ひら}きます。{部屋|へや}で{開|ひら}きます。ドアが{開|あ}きました。"],
  ["ドアが開いています。部屋が空いています。空が青いです。", "ドアが{開|あ}いています。{部屋|へや}が{空|あ}いています。{空|そら}が{青|あお}いです。"],
  ["雨が降りました。バスを降りました。", "{雨|あめ}が{降|ふ}りました。バスを{降|お}りました。"],
  ["このパンは熱いです。熱があります。", "このパンは{熱|あつ}いです。{熱|ねつ}があります。"],
  ["お風呂に入ります。", "お{風呂|ふろ}に{入|はい}ります。"],
  ["授業が終わります。", "{授業|じゅぎょう}が{終|お}わります。"],
  ["１年３組と３年１組", "{１年|いちねん}{３組|さんくみ}と{３年|さんねん}{１組|いちくみ}"],
  ["アニメ部の部室と先輩と見学", "アニメ{部|ぶ}の{部室|ぶしつ}と{先輩|せんぱい}と{見学|けんがく}"],
  ["映写機と原画展と読書会", "{映写機|えいしゃき}と{原画展|げんがてん}と{読書会|どくしょかい}"],
  ["来賓と館長と東口と案内と舞台", "{来賓|らいひん}と{館長|かんちょう}と{東口|ひがしぐち}と{案内|あんない}と{舞台|ぶたい}"],
  ["男の子と女の子と大学生", "{男の子|おとこのこ}と{女の子|おんなのこ}と{大学生|だいがくせい}"],
  ["四人、六十人、八十人", "{四人|よにん}、{六十人|ろくじゅうにん}、{八十人|はちじゅうにん}"],
  ["一歳、八歳、十歳、十二歳、十八歳", "{一歳|いっさい}、{八歳|はっさい}、{十歳|じゅっさい}、{十二歳|じゅうにさい}、{十八歳|じゅうはっさい}"],
  ["一票、四票、六票、八票、十票", "{一票|いっぴょう}、{四票|よんひょう}、{六票|ろっぴょう}、{八票|はっぴょう}、{十票|じゅっぴょう}"],
  ["三本、六本、八本、十本、何本", "{三本|さんぼん}、{六本|ろっぽん}、{八本|はっぽん}、{十本|じゅっぽん}、{何本|なんぼん}"],
  ["一冊、八冊、十冊、三十六冊、何冊", "{一冊|いっさつ}、{八冊|はっさつ}、{十冊|じゅっさつ}、{三十六冊|さんじゅうろくさつ}、{何冊|なんさつ}"],
  ["一枚、二十枚、五十枚、三十席", "{一枚|いちまい}、{二十枚|にじゅうまい}、{五十枚|ごじゅうまい}、{三十席|さんじゅっせき}"],
  ["三杯、四杯、六杯、八杯、十杯、何杯", "{三杯|さんばい}、{四杯|よんはい}、{六杯|ろっぱい}、{八杯|はっぱい}、{十杯|じゅっぱい}、{何杯|なんばい}"],
  ["二千円、三千円、八千円、一万円", "{二千円|にせんえん}、{三千円|さんぜんえん}、{八千円|はっせんえん}、{一万円|いちまんえん}"],
  ["三百メートル、三日間、二十年、何番、三番、八番", "{三百|さんびゃく}メートル、{三日間|みっかかん}、{二十年|にじゅうねん}、{何番|なんばん}、{三番|さんばん}、{八番|はちばん}"],
  ["十二時四十分発、一時着、時刻表", "{十二時|じゅうにじ}{四十分|よんじゅっぷん}{発|はつ}、{一時|いちじ}{着|ちゃく}、{時刻表|じこくひょう}"],
  ["星川高校アニメ部の主人公、ご覧ください！", "{星川高校|ほしかわこうこう}アニメ{部|ぶ}の{主人公|しゅじんこう}、ご{覧|らん}ください！"],
  ["開始時間の変更、変えない、体育館に決定、決まった？", "{開始|かいし}{時間|じかん}の{変更|へんこう}、{変|か}えない、{体育館|たいいくかん}に{決定|けってい}、{決|き}まった？"],
  ["本当に大変だけど、子ども用で五分以内・八十席以上！", "{本当|ほんとう}に{大変|たいへん}だけど、{子|こ}ども{用|よう}で{五分|ごふん}{以内|いない}・{八十席|はちじゅっせき}{以上|いじょう}！"],
  ["公民館の広場、海の写生会、美術部、記録用", "{公民館|こうみんかん}の{広場|ひろば}、{海|うみ}の{写生会|しゃせいかい}、{美術部|びじゅつぶ}、{記録用|きろくよう}"],
  ["部長の発表、映画同好会、来月の遠足、料金は六十以上", "{部長|ぶちょう}の{発表|はっぴょう}、{映画|えいが}{同好会|どうこうかい}、{来月|らいげつ}の{遠足|えんそく}、{料金|りょうきん}は{六十|ろくじゅう}{以上|いじょう}"],
  ["駅前の山本さんと木村さん、二十日と二十歳", "{駅前|えきまえ}の{山本|やまもと}さんと{木村|きむら}さん、{二十日|はつか}と{二十歳|はたち}"],
];
for (const [src, want] of rubyCases) {
  assert.equal(annotate(src), want, `Ruby mismatch for: ${src}`);
}

// 3. Scan every Japanese dialogue, reading, speaking & quiz option line across all 56 v3 lesson/quiz/review files!
const v3Dir = path.resolve(__dirname, "../docs/n5/v3");
const cnFilter = /阅读辅助注|换词练参考|随文注|本课语法目标|先完成|范围|区分|表示|后面|用于|例如|固定|提醒|原则|提示|句型|规则|场景|任务|选项|解析|答案|说明|总结|参考|注意|单元|前置：/;
let totalLines = 0;
const unannotated = [];
for (const fn of fs.readdirSync(v3Dir).sort()) {
  if (!/^(?:\d\d(?:-quiz)?|R[1-8])\.md$/.test(fn)) continue;
  const lines = fs.readFileSync(path.join(v3Dir, fn), "utf8").split("\n");
  let inDialogue = false;
  for (const line of lines) {
    if (/^\|\s*人物\s*\|\s*(?:日语)?课文\s*\|/.test(line)) {
      inDialogue = true;
      continue;
    }
    if (inDialogue && !line.startsWith("|")) inDialogue = false;
    let jp = "";
    if (inDialogue && !/^\|\s*---/.test(line)) {
      const cols = line.split("|").map(s => s.trim());
      jp = (cols[2] || "").replace(/\*\([^)]*\)\*/g, "").trim();
    } else if (/^>\s*/.test(line) && !cnFilter.test(line)) {
      const s = line.replace(/^>\s*/, "").replace(/\\$/, "").trim();
      if (/[ぁ-んァ-ヶ]/.test(s) && !/[的是在有和了把被将给让请从这那们个没不都也还又就很太最只吗吧呢啊]/.test(s)) jp = s;
    } else if (/^(?:-\s*)?[A-D]\s+/.test(line) && !cnFilter.test(line)) {
      const s = line.replace(/^(?:-\s*)?[A-D]\s+/, "").trim();
      if (/[ぁ-んァ-ヶ]/.test(s) && !/[的是在有和了把被将给让请从这那们个没不都也还又就很太最只吗吧呢啊]/.test(s)) jp = s;
    }
    if (!jp || jp === "—") continue;
    const clean = jp.replace(/\*\([^)]*\)\*/g, "").replace(/（[^）]*）/g, "").replace(/\*\*/g, "");
    totalLines++;
    const marked = annotate(clean);
    assert.equal(marked.replace(/\{([^|]+)\|[^}]+\}/g, "$1"), clean, `Roundtrip failed in ${fn}: ${clean}`);
    const leftover = marked.replace(/\{[^|]+\|[ぁ-んー]+\}/g, "");
    const kanji = leftover.match(/[一-龯々]+/g);
    if (kanji) unannotated.push(`${fn}: [${kanji.join(",")}] in ${clean}`);
  }
}
if (unannotated.length) {
  console.error("Unannotated kanji in v3:\n" + unannotated.join("\n"));
}
assert.equal(unannotated.length, 0, `${unannotated.length} v3 Japanese lines have unannotated kanji`);
console.log(`n5-ruby-v3 OK: ${rubyCases.length} regression suites + ${totalLines} v3 Japanese lines verified`);
