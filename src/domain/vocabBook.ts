// Pure domain module for the Independent Vocabulary Book.
// Zero DOM, storage, Vue, or upward layer imports.
import { classifyN5Word } from "./wordGuide.ts";

export type VocabPackGroup = "overview" | "pos" | "theme";

export interface VocabPackSpec {
  id: string;
  group: VocabPackGroup;
  title: string;
  subtitle: string;
  ids: number[];
}

export type WordEntry = readonly [string, string, string];

const TIME_NUM_RE =
  /時|分|半|秒|朝|昼|夜|晩|夕|午前|午後|今|昨日|明日|あさって|おととい|毎日|毎朝|毎晩|毎年|毎週|毎月|今日|今朝|今晩|今月|今週|今年|先週|先月|去年|来週|来月|来年|一昨日|一昨年|曜日|月|日|年|週|歳|才|春|夏|秋|冬|季節|時間|週末|休み|誕生日|一|二|三|四|五|六|七|八|九|十|百|千|万|零|円|回|枚|冊|本|杯|台|個|人|番|匹|度|何歳|何時|何曜日|何日|何人|いくつ|いくら|ごろ|くらい|ぐらい|間|前|後|次|初め|初めて|最後|ずっと|すぐ|いつ|どのくらい|番号/;
const TIME_NUM_ZH_RE =
  /时间|时刻|几点|小时|分钟|半|早|晚|午|今天|明天|昨天|后天|前天|每天|每周|每月|每年|本周|上周|下周|本月|上月|下月|今年|去年|明年|星期|周|月份|日|号|岁|年|季|春|夏|秋|冬|生日|数字|零|一|二|三|四|五|六|七|八|九|十|百|千|万|日元|次|回|张|片|册|杯|台|个|只|量词|多久|多少|大约|总共|一共|第一|第/;

const PLACE_MOVE_RE =
  /駅|学校|高校|大学|会社|銀行|病院|郵便局|図書館|図書室|本屋|文房具屋|喫茶店|レストラン|デパート|スーパー|コンビニ|ビル|公園|動物園|美術館|神社|お寺|会場|広場|駐車場|売店|切符売り場|売り場|店|部屋|教室|台所|トイレ|お手洗い|お風呂|玄関|廊下|庭|階段|窓|ドア|家|うち|町|村|国|日本|東京|富士山|外国|山|川|海|空|池|道|橋|角|信号|町|街|商店街|交番|警察|大使館|ホテル|アパート|寮|工場|事務所|所|場所|席|棚|電車|地下鉄|新幹線|バス|タクシー|自転車|飛行機|車|自動車|船|切符|上|下|中|外|左|右|東|西|南|北|横|隣|近く|近く|そば|向こう|後ろ|前|間|辺|方|ここ|そこ|あそこ|どこ|こちら|そちら|あちら|どちら|エレベーター|エスカレーター|プール/;
const PLACE_MOVE_ZH_RE =
  /车站|学校|高中|大学|公司|银行|医院|邮局|图书|书店|文具店|咖啡|餐厅|饭店|百货|超市|便利店|大楼|公园|动物园|美术馆|神社|寺庙|会场|广场|停车场|小卖部|售票|柜台|卖场|店铺|房间|教室|厨房|厕所|洗手间|浴室|澡堂|玄关|走廊|院子|楼梯|窗户|门|家|住宅|城镇|村|国家|日本|东京|富士山|外国|山|河|海|天空|池|路|桥|拐角|红绿灯|信号|商店街|派出所|警察|大使馆|酒店|宾馆|公寓|宿舍|工厂|办公室|地点|场所|座位|架子|电车|地铁|新干线|公交|出租车|自行车|飞机|汽车|车|船|票|上面|下面|里面|外面|左边|右边|东|西|南|北|旁边|附近|对面|后面|前面|中间|这里|那里|哪里|电梯|泳池/;

const PEOPLE_LIFE_RE =
  /私|わたし|僕|ぼく|あなた|君|きみ|彼|彼女|だれ|誰|どなた|人|男|女|子|大人|赤ちゃん|友達|友だち|先輩|後輩|先生|学生|大学生|留学生|社員|会社員|医者|警官|店員|お客|家族|父|母|お父|お母|兄|お兄|姉|お姉|弟|妹|祖父|祖母|おじい|おばあ|叔父|伯父|叔母|伯母|夫婦|夫|妻|奥さん|主人|名前|苗字|名字|男の子|女の子|日本人|中国人|中国人|留学生|みんな|皆|一人|二人|三人|四人|独身|結婚|家族|挨拶|お礼|お祝い|約束|用事|お願い|こんにちは|おはよう|こんばんは|さようなら|ありがとう|すみません|ごめん|はじめまして|よろしく|いらっしゃい|ただいま|おかえり|いただき|ごちそう|もしもし|お邪魔|大事|図書委員/;
const PEOPLE_LIFE_ZH_RE =
  /我|你|他|她|谁|哪位|人|男|女|孩子|婴儿|朋友|学姐|学长|前辈|后辈|老师|学生|职员|医生|警察|店员|客人|家人|父|母|爸|妈|哥|姐|弟|妹|爷爷|奶奶|外公|外婆|叔|伯|姑|姨|夫妻|丈夫|妻子|姓名|名字|大家|一个人|两个人|单身|结婚|打招呼|道谢|祝贺|约定|要事|拜托|你好|早上好|晚上好|再见|谢谢|对不起|初次见|请多关照|欢迎|我回来|我开动|喂|打扰|保重|委员/;

const FOOD_DAILY_RE =
  /パン|ご飯|ごはん|朝ごはん|昼ごはん|晩ごはん|米|肉|牛肉|豚肉|鶏肉|魚|卵|野菜|果物|りんご|みかん|バナナ|お菓子|ケーキ|クッキー|アイス|弁当|料理|食事|水|お茶|紅茶|コーヒー|ジュース|牛乳|ミルク|お酒|ビール|ワイン|塩|砂糖|しょうゆ|スープ|カレー|ラーメン|寿司|天ぷら|服|洋服|着物|シャツ|セーター|コート|ジャケット|上着|ズボン|スカート|靴|くつ|靴下|帽子|ネクタイ|リボン|眼鏡|めがね|時計|傘|かばん|財布|鍵|かぎ|ハンカチ|タオル|石鹸|歯ブラシ|布団|ベッド|机|テーブル|いす|椅子|ソファ|テレビ|ラジオ|電話|スマホ|パソコン|カメラ|時計|冷蔵庫|洗濯機|エアコン|電気|灯|スイッチ|カップ|コップ|皿|茶碗|箸|スプーン|フォーク|ナイフ|はさみ|マッチ|電池|機械|お土産|プレゼント|花|木|虫|猫|犬|鳥|動物|ペンギン|魚|体|頭|顔|目|耳|鼻|口|歯|喉|のど|首|肩|腕|手|指|腹|お腹|足|背|髪|声|熱|風邪|薬|保険証|病気|元気|天気|雨|雪|風|晴れ|曇り|雷|生活|掃除|洗濯|シャワー|旅行|花見|温泉|お祭り|引っ越し|記念|笑顔|涙|気持ち|調子|味|匂い|音|色|青|赤|白|黒|茶色|緑|黄色|現金|お金|お釣り|財布|値段|物価|家賃|故障/;
const FOOD_DAILY_ZH_RE =
  /面包|饭|米|肉|鱼|蛋|蔬菜|水果|苹果|橘|香蕉|点心|蛋糕|饼干|冰激凌|便当|料理|餐|水|茶|咖啡|果汁|牛奶|酒|啤酒|盐|糖|酱油|汤|咖喱|拉面|寿司|衣服|和服|衬衫|毛衣|大衣|外套|裤子|裙子|鞋|袜|帽|领带|丝带|眼镜|手表|钟|伞|包|钱包|钥匙|手帕|毛巾|肥皂|牙刷|被褥|床|桌|椅|沙发|电视|收音机|电话|手机|电脑|相机|冰箱|洗衣机|空调|电|灯|开关|杯|盘|碗|筷|勺|叉|刀|剪刀|火柴|电池|机器|特产|伴手礼|礼物|花|树|虫|猫|狗|鸟|动物|企鹅|身体|头|脸|眼|耳|鼻|口|牙|喉|脖|肩|臂|手|指|肚|脚|腿|背|头发|声音|发烧|感冒|药|医保|生病|天气|雨|雪|风|晴|阴|雷|生活|打扫|洗衣|淋浴|旅行|赏花|温泉|祭典|搬家|纪念|笑容|心情|状况|味道|声音|颜色|蓝|红|白|黑|褐|绿|黄|现金|钱|找零|价格|物价|房租|故障/;

const SCHOOL_WORK_RE =
  /本|辞書|教科書|小説|雑誌|新聞|まんが|漫画|ノート|手帳|日記|手紙|はがき|メール|カード|名刺|招待状|説明書|地図|写真|絵|切手|紙|封筒|ペン|鉛筆|ボールペン|万年筆|消しゴム|チョーク|黒板|漢字|仮名|言葉|意味|英語|日本語|中国語|問題|質問|答え|宿題|試験|テスト|授業|クラス|勉強|練習|研究|趣味|スポーツ|野球|サッカー|テニス|水泳|スキー|ダンス|ゲーム|映画|音楽|歌|ギター|ピアノ|カメラ|旅行|仕事|会議|出張|給料|会社|デザイン|政治|経済|国際|インターネット|情報|製品|文章|話|経験|思い出|意見|準備|手伝い|終わり|楽しみ|人気|看板|手作り|たばこ|タバコ|文化|歴史|科学|医学|文学|運動|散歩|買い物|コピー|番号|暗証番号|金額|郵便|電話/;
const SCHOOL_WORK_ZH_RE =
  /书|词典|教科书|小说|杂志|报纸|漫画|笔记本|手账|日记|信|明信片|邮件|卡片|名片|邀请函|说明书|地图|照片|画|邮票|纸|信封|笔|铅笔|橡皮|粉笔|黑板|汉字|假名|词语|意思|英语|日语|中文|问题|提问|答案|作业|考试|测验|课|班级|学习|练习|研究|兴趣|爱好|运动|棒球|足球|网球|游泳|滑雪|舞蹈|游戏|电影|音乐|歌|吉他|钢琴|相机|旅行|工作|会议|出差|工资|公司|设计|政治|经济|国际|互联网|网络|信息|产品|文章|话|经验|回忆|意见|准备|帮忙|结束|期待|人气|招牌|手工|香烟|文化|历史|科学|医学|散步|购物|复印|号码|密码|金额|邮政/;

function classifyOtherTheme(entry: WordEntry | undefined): string {
  if (!entry) return "expr-gram";
  const [jp, , zh] = entry;
  const test = (jpRe: RegExp, zhRe: RegExp) => jpRe.test(jp) || zhRe.test(zh);
  // Check expressions/particles/demonstratives that shouldn't slip into noun packs
  if (/^(?:これ|それ|あれ|どれ|この|その|あの|どの|こんな|そんな|あんな|どんな|はい|いいえ|うん|ううん|そして|でも|しかし|それから|だから|じゃあ|では|もし|ぜひ|きっと|たぶん|だいたい|とても|あまり|全然|たくさん|少し|ちょっと|もっと|一番|ゆっくり|早く|まだ|もう|また|いつも|時々|よく|たまに|あまり|ほとんど|全部|だけ|から|まで|までに|など|や|と|か|の|は|が|を|に|へ|で|も|ね|よ|について|でしょう|だ|だった|じゃない|じゃなかった|という|ながら|てから|どうやって|何か|何も|だれか|だれも|どこか|どこへも|何を|もちろん|ちょうど|やっぱり|やはり|まず|特に|別々に|まっすぐ)$/.test(jp)) {
    return "expr-gram";
  }
  if (test(TIME_NUM_RE, TIME_NUM_ZH_RE)) return "time-num";
  if (test(PLACE_MOVE_RE, PLACE_MOVE_ZH_RE)) return "place-move";
  if (test(PEOPLE_LIFE_RE, PEOPLE_LIFE_ZH_RE)) return "people-life";
  if (test(FOOD_DAILY_RE, FOOD_DAILY_ZH_RE)) return "food-daily";
  if (test(SCHOOL_WORK_RE, SCHOOL_WORK_ZH_RE)) return "school-work";
  return "expr-gram";
}

export function buildVocabPacks(
  allIds: readonly number[],
  words: Record<number, WordEntry | undefined>,
  coreIdSet: ReadonlySet<number>,
  stage = 0,
): VocabPackSpec[] {
  if (stage !== 0) return [];
  const coreIds: number[] = [];
  const extraIds: number[] = [];
  const v1Ids: number[] = [];
  const v2Ids: number[] = [];
  const v3Ids: number[] = [];
  const adjIIds: number[] = [];
  const adjNaIds: number[] = [];
  const themeBuckets: Record<string, number[]> = {
    "time-num": [],
    "place-move": [],
    "people-life": [],
    "food-daily": [],
    "school-work": [],
    "expr-gram": [],
  };

  for (const id of allIds) {
    if (coreIdSet.has(id)) coreIds.push(id);
    else extraIds.push(id);

    const entry = words[id];
    const cls = classifyN5Word(id, entry);
    if (cls.pos === "verb") {
      if (cls.sub === "v1") v1Ids.push(id);
      else if (cls.sub === "v2") v2Ids.push(id);
      else if (cls.sub === "v3") v3Ids.push(id);
    } else if (cls.pos === "adj") {
      if (cls.sub === "adj-i") adjIIds.push(id);
      else if (cls.sub === "adj-na") adjNaIds.push(id);
    } else {
      const bucket = classifyOtherTheme(entry);
      themeBuckets[bucket].push(id);
    }
  }

  return [
    {
      id: "core",
      group: "overview",
      title: "课内主线词",
      subtitle: "与 24 课对话同步的核心词",
      ids: coreIds,
    },
    {
      id: "extra",
      group: "overview",
      title: "N5 补完高频词",
      subtitle: "解禁阅读与考纲高频拓展词",
      ids: extraIds,
    },
    {
      id: "verb-v1",
      group: "pos",
      title: "一类动词（五段）",
      subtitle: "含特殊一类与音便变形",
      ids: v1Ids,
    },
    {
      id: "verb-v2",
      group: "pos",
      title: "二类动词（一段）",
      subtitle: "去る直接接变形",
      ids: v2Ids,
    },
    {
      id: "verb-v3",
      group: "pos",
      title: "三类动词（不规则）",
      subtitle: "来る・する 与动作名词＋する",
      ids: v3Ids,
    },
    {
      id: "adj-i",
      group: "pos",
      title: "い形容词",
      subtitle: "くない・かった 活用",
      ids: adjIIds,
    },
    {
      id: "adj-na",
      group: "pos",
      title: "な形容词",
      subtitle: "含假い形 きれい・嫌い",
      ids: adjNaIds,
    },
    {
      id: "time-num",
      group: "theme",
      title: "时间・日期・数量",
      subtitle: "时刻、星期、月份与常用量词",
      ids: themeBuckets["time-num"],
    },
    {
      id: "place-move",
      group: "theme",
      title: "场所・方位・交通",
      subtitle: "建筑地点、上下左右与出行工具",
      ids: themeBuckets["place-move"],
    },
    {
      id: "people-life",
      group: "theme",
      title: "人物・家庭・社交",
      subtitle: "称谓职业、家人与寒暄表达",
      ids: themeBuckets["people-life"],
    },
    {
      id: "food-daily",
      group: "theme",
      title: "饮食・穿戴・日用",
      subtitle: "食物饮品、衣物、家电与身体",
      ids: themeBuckets["food-daily"],
    },
    {
      id: "school-work",
      group: "theme",
      title: "校园・学习・文具・兴趣",
      subtitle: "课堂用品、工作与文体爱好",
      ids: themeBuckets["school-work"],
    },
    {
      id: "expr-gram",
      group: "theme",
      title: "副词・连词・常用表达",
      subtitle: "指示词、程度副词与高频衔接",
      ids: themeBuckets["expr-gram"],
    },
  ];
}

export function getVocabPack(
  packId: string,
  allIds: readonly number[],
  words: Record<number, WordEntry | undefined>,
  coreIdSet: ReadonlySet<number>,
  stage = 0,
): VocabPackSpec | null {
  return (
    buildVocabPacks(allIds, words, coreIdSet, stage).find((p) => p.id === packId) ||
    null
  );
}

export function selectVocabBatch(
  packIds: readonly number[],
  reviewMap: Record<number, { due?: number } | undefined> | undefined,
  dueSet: ReadonlySet<number>,
  batchSize: number,
): number[] {
  const limit = Math.max(1, batchSize | 0);
  const dueIds = packIds
    .filter((id) => dueSet.has(id))
    .sort((a, b) => (reviewMap?.[a]?.due ?? 0) - (reviewMap?.[b]?.due ?? 0));
  const freshIds = packIds.filter(
    (id) => !dueSet.has(id) && !reviewMap?.[id],
  );
  const picked = [...dueIds, ...freshIds].slice(0, limit);
  if (picked.length > 0) return picked;
  return [...packIds]
    .sort((a, b) => (reviewMap?.[a]?.due ?? 0) - (reviewMap?.[b]?.due ?? 0))
    .slice(0, limit);
}
