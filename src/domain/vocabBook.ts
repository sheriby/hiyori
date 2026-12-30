// Pure domain module for the Independent Vocabulary Book.
// Zero DOM, storage, Vue, or upward layer imports.
import { classifyWord } from "./wordGuide.ts";

export type VocabPackGroup = "overview" | "pos" | "theme";

export interface VocabPackSpec {
  id: string;
  group: VocabPackGroup;
  title: string;
  subtitle: string;
  ids: number[];
}

export type WordEntry = readonly [string, string, string];

// N5 6 synonym-duplicate pairs across data/words.js (0..673) and v4 additions (4783+):
// [baseId, extraId]: 終わる/終わります, 曲がる/曲がります, 欲しい/ほしい, いちばん/一番, おなか/お腹, かぎ/鍵.
export const N5_SYNONYM_DUPLICATE_PAIRS: readonly (readonly [number, number])[] = [
  [135, 4811],
  [579, 4900],
  [564, 4879],
  [58, 4875],
  [119, 4886],
  [148, 4795],
];

// Duplicate POS IDs excluded from POS packs when their base dictionary form is already present.
const N5_POS_DUPLICATE_SKIP = new Set<number>([4811, 4900, 4879]);

const N5_DUPLICATE_PARTNER: ReadonlyMap<number, number> = new Map(
  N5_SYNONYM_DUPLICATE_PAIRS.flatMap(([a, b]) => [
    [a, b],
    [b, a],
  ]),
);

// Explicit adverbs, conjunctions, demonstratives, interjections & grammar expressions that belong in expr-gram.
const EXPR_GRAM_EXACT_RE =
  /^(?:これ|それ|あれ|どれ|この|その|あの|どの|こんな|そんな|あんな|どんな|はい|いいえ|うん|ううん|ええ|さあ|さて|そして|そうして|そういえば|そこで|そのうち|でも|しかし|それから|それでは|だから|じゃあ|じゃ|では|もし|ぜひ|きっと|たぶん|だいたい|大体|とても|あまり|全然|たくさん|少し|ちょっと|もっと|一番|いちばん|ゆっくり|ゆっくりと|早く|まだ|もう|また|いつも|時々|よく|たまに|ほとんど|全部|だけ|から|まで|までに|など|や|と|か|の|は|が|を|に|へ|で|も|ね|よ|より|について|でしょう|だ|だった|じゃない|じゃなかった|という|ながら|てから|どうやって|何か|何も|なにも|何を|だれか|だれも|どこか|どこへも|もちろん|ちょうど|やっぱり|やはり|まず|特に|別々に|まっすぐ|必ず|すっと|ちっとも|中々|両方|大分|すぐ|すぐに|ほか|ほう|たい|とき|ほんとう|同じ|大きな|小さな|だんだん|どう|どうして|どんなに|なぜ|どうぞ|もしもし|あいにく|あっ|あらゆる|或|あるいは|あんなに|いえ|一層|一体|一通り|否|いらいら|いわゆる|大いに|おそらく|主に|思わず|必ずしも|かなり|かもしれない|きちんと|あいかわらず|あくまで|あたりまえ|改めて|生き生き|いきなり|いちいち|一段と|一斉|一旦|一定|いよいよ|うっかり|うろうろ|うんと|ええと|思いっきり|却って|ぎっしり|くれぐれも|これから|案外|一応|再三|始終|早速|至急|偶然|突然|当然|絶対|非常|結局|実際|実は|常に|既に|直ちに|要するに|すなわち|つまり|ただし|なお|しかも|ところが|ところで|したがって|よって|ゆえに|むしろ|せめて|まるで|あたかも|いわば|まさに|およそ|ほぼ|やや|ごく|極めて|非常に|相当|多少|随分|結構|相当に|比較的|一層|さらに|なおさら|ますます|次第に|徐々に|やがて|ついに|とうとう|ようやく|やっと|せっかく|折角|途端|流石|元々|やたらに|わりあいに|割と|わざわざ|わざと|つい|ふと|そっと|じっと|ほっと|さっと|ぱっと|どっと|ぐっと|ずっと|すっかり|しっかり|はっきり|ぴったり|たっぷり|ゆっくり|のんびり|にっこり|びっくり|がっかり|うっかり|ぼんやり|あっさり|こっそり|そっくり|たっぷり|ばらばら|ぺらぺら|ぴかぴか|ぎりぎり|そろそろ|わざわざ|ノー|イコール|フリー)$/;

// Compound food / animal / daily overrides that contain time/stationery/place/abstract substrings.
const FOOD_DAILY_OVERRIDE_RE =
  /^(?:朝ごはん|昼ごはん|晩ごはん|昼御飯|晩御飯|夕飯|お昼|昼食|昼寝|日用品|乾電池|電池|炊事|じゅうたん|風船|包帯|庖丁|小便|塵紙|蝋燭|ペンチ|梯子|空気|茶|飯|鍋|豆|餅|枕|箒|蓋|椀|鉢|鼠|虎|骨|膝|胸|頬|肘|瞳|へそ|まぶた|瓶|針|紐|モーター|レンズ|ペンギン|たばこ|タバコ|ウイスキー|アルコール|うどん|お代わり|薬指|クリーニング|紙屑|小遣い|睡眠|心臓|消化|診断|消毒|洗剤|扇子|雑巾|蕎麦|食卓|食欲|食糧|小麦|小包|酸素|公害|禁煙|サンダル|寝坊|うがい|あくび|しゃっくり|吐き気|酢|鈴|墨|栓|綱|粒|爪|艶|丼|ねじ|のこぎり|糊|秤|氷|粉|桜|霜|象|滝|竹|袖|宝|枝|草|林|火|光|湯|腰|舌|尻|姿|筋|咳|かっこう|形|力|事故|遊び|泳ぎ|競馬|水道|道具|猿|刀|杉|和服|プラスチック)$/;

// Exact whole-word overrides for roles, academic/cultural concepts & geography whose zh/kanji
// otherwise collides with broad PLACE_MOVE/TIME_NUM/PEOPLE_LIFE substrings (zero substring side-effects).
const PEOPLE_LIFE_OVERRIDE_RE =
  /^(?:代表|代理|大統領|技師|首相|助手|人物|サラリーマン|工員|車掌|重役|孫|姪|坊さん|こちらこそ)$/;
const SCHOOL_WORK_OVERRIDE_RE =
  /^(?:プログラム|代名詞|ポスター|長方形|平仮名|科目|進学|図書|学部|学級|奨学金|体育|部首|文体|抽象|筆)$/;
const PLACE_MOVE_OVERRIDE_RE =
  /^(?:私鉄|南米|乗換|別荘|平野|テニスコート|遊園地|ロビー|岬|麓|堀|流域|回り道|名所|国境|都会|県|塔|谷|畑|陸|湾)$/;

// Priority 1: Time, dates, numbers, counters, calendars, durations, order & measurement.
const TIME_NUM_RE =
  /時間|時刻|曜日|季節|四季|週末|休み|おやすみ|誕生日|番号|億|倍|以内|以上|以下|何歳|何時|何曜日|何日|何人|いくつ|いくら|ごろ|くらい|ぐらい|いつ|どのくらい|一週間|二週間|週間|一か月|一時間|半分|一度|一回|一日|一月|一年|二月|三月|四月|五月|六月|七月|八月|九月|十月|十一月|十二月|二日|三日|四日|五日|六日|七日|八日|九日|十日|十四日|二十日|二十四日|一つ|二つ|三つ|四つ|五つ|六つ|七つ|八つ|九つ|二十歳|カレンダー|ゼロ|(?<!ダイヤ|プロ)グラム|キロ|リットル|メートル|センチ|パーセント|^プラス$|マイナス|ダブル|秒|朝|昼|昼間|夜|晩|夕|午前|午後|正午|昨日|明日|あさって|おととい|毎日|毎朝|毎晩|毎年|毎週|毎月|今日|今朝|今晩|今月|今週|今年|今度|先週|先月|先々月|先日|去年|来週|来月|来年|一昨日|一昨年|このあいだ|このごろ|そのころ|さっき|最近|最初|将来|未来|昔|過去|現在|現代|近代|原始|月末|年末|学期|祭日|クリスマス|シーズン|一瞬|一生|以来|以後|以降|明け方|延期|延長|回数|期間|期限|時期|時代|世代|世紀|瞬間|当時|当日|日頃|年度|年中|年齢|早朝|深夜|真っ昼間|休養|一時|間隔|合計|平均|割合|過半数|四捨五入|順番|順序|順々|初旬|中旬|下旬|生年月日|西暦|速度|速力|小数|整数|奇数|偶数|寸法|重量|増減|大小|短期|長期|久しぶり|もうすぐ|途中|暮れ|盛り|^(?:一|二|三|四|五|六|七|八|九|十|百|千|万|零|円|時|分|半|年|月|日|週|歳|才|回|枚|冊|杯|台|個|番|匹|度|順|前|後|次|初め|初めて|最後|ずっと|先|春|夏|秋|冬|全部で|もう一度|昨日の晩|また明日|前に|後で|今|旧|級|永遠|永久|次第)$/;
const TIME_NUM_ZH_RE =
  /时间|时刻|几点|小时|分钟|昨天|明天|今天|后天|前天|每天|每周|每月|每年|本周|上周|下周|本月|上月|下月|今年|去年|明年|星期|月份|年龄|岁数|季节|四季|生日|数字|日元|量词|多久|多少|大约|总共|一共|总计|刚刚|刚才|最近|将来|以前|很久|最初|最后|瞬间|一生|今后|此后|黎明|拂晓|延期|延长|期间|期限|时期|时代|世代|世纪|当日|当时|年度|早朝|深夜|回数|次数|日历|过去|现在|现代|近代|月末|年末|学期|假期|假日|休息日|长度|千米|千克|厘米|百分比|比例|间隔|圣诞节|赛季|永恒|永久|顺序|顺位|正午|上旬|中旬|下旬|公元|速度|小数|整数|尺寸|重量|短期|长期|好久不见|黄昏|旺季|中途|前几天/;

// Priority 2: Places, buildings, directions, transport, geography & spatial motion.
// Note: avoid bare substrings like 日本/行き/角/所/道/空/家/国/池 that hijack cultural/business/social/device compounds.
const PLACE_MOVE_RE =
  /屋上|屋外|二階建て|交差点|交差|駅|学校|校舎|高校|大学|会社|銀行|病院|郵便局|図書館|図書室|本屋|八百屋|文房具屋|喫茶店|酒場|レストラン|食堂|デパート|スーパー|コンビニ|マーケット|ビル|公園|遊園地|動物園|美術館|神社|お寺|寺院|会場|展覧会|広場|牧場|駐車場|売店|切符売り場|売り場|店|受付|ガソリンスタンド|空港|飛行場|港|田舎|都会|アジア|アフリカ|アメリカ|南米|ヨーロッパ|世界|関西|関東|平野|流域|坂|丘|岬|麓|堀|沖|島|市|県庁|郡|湖|森|教会|講堂|とこや|部屋|ロビー|居間|客間|教室|台所|トイレ|お手洗い|玄関|廊下|(?<!家)庭|階段|窓|ドア|壁|押し入れ|物置|建物|うち|お宅|実家|自宅|別荘|大家|農家|商家|民家|借家|貸家|空き家|家屋|下宿|留守|小屋|倉庫|町|村|外国(?!人)|母国|祖国|国境|帰国|出国|入国|全国|国内|国外|各国|両国|隣国|大国|小国|王国|帝国|共和国|先進国|途上国|天国|地獄|東京|富士山|山|川|海|青空|夜空|星空|大空|上空|航空|空間|(?<!電)池|井戸|道路|歩道|車道|国道|県道|私道|林道|山道|近道|回り道|片道|大通り|通り|街道|参道|鉄道|私鉄|軌道|赤道|橋|曲がり角|街角|四つ角|信号|街|商店街|交番|消防署|税関|大使館|ホテル|アパート|寮|旅館|工場|事務所|役所|研究所|会議所|停留所|案内所|受付所|診療所|保健所|保育所|託児所|休憩所|待合所|営業所|出張所|検問所|観測所|発電所|製作所|造船所|印刷所|製鉄所|裁判所|刑務所|避難所|名所|近所|住所|場所|席|棚|入口|出口|改札|乗換|終点|電車|地下鉄|新幹線|急行|特急|下り|上り|バス|タクシー|自転車|オートバイ|トラック|飛行機|汽車|車|自動車|船|舟|ボート|ヨット|ロケット|切符|券|運転|交通|乗り物|高速|横断|経由|開通|出発|帰り|前進|侵入|接近|渋滞|宿泊|混雑|周り|後ろ|近く|遠く|そば|向こう|正面|手前|上下|左右|前後|内外|両側|先端|隙間|斜め|ここ|そこ|あそこ|どこ|こちら|そちら|あちら|どちら|こっち|そっち|あっち|どっち|エレベーター|エスカレーター|プール|テニスコート|映画館|トンネル|ダム|運河|ホーム|プラットホーム|センター|コース|あちこち|所々|行き先|位置|移動|宇宙|会館|往復|カーブ|海岸|海外|地域|地区|地方|地面|地盤|地平|首都|郊外|故郷|現場|通路|路線|踏切|方向|方面|周辺|境内|庭園|芝生|体育館|博物館|劇場|沿岸|半島|大陸|緯度|経度|温帯|熱帯|寒帯|キャンプ|基地|垣根|境界|ポスト|耕地|敷地|産地|高層|工事|建設|^(?:日本|家|国|道|空|角|所|都|県|塔|谷|畑|陸|湾|行き|上|下|中|外|左|右|東|西|南|北|横|隣|間|辺|裏|隅|奥|方|門|戸|線|州|城|巣|田|底|峠|たて|トップ)$/;
const PLACE_MOVE_ZH_RE =
  /车站|站台|终点|学校|校舍|高中|大学|公司|银行|医院|邮局|图书|书店|文具店|咖啡馆|酒吧|餐厅|饭店|食堂|百货|超市|便利店|市场|大楼|高层建筑|公园|游乐园|动物园|美术馆|展览会|神社|寺庙|佛寺|会场|广场|牧场|停车场|小卖部|售票|柜台|卖场|店铺|房间|起居室|客厅|教室|厨房|厕所|洗手间|玄关|走廊|院子|楼梯|窗户|大门|储藏室|住宅|您家|别墅|租住|寄宿|不在家|小屋|仓库|城镇|村庄|城市|都市|国家|国境|国界|县政府|东京|富士山|关西|关东|南美|外国(?!人)|平原|丘陵|外海|河流|流域|海洋|运河|天空|池塘|水井|道路|桥梁|隧道|大坝|拐角|红绿灯|信号灯|商店街|派出所|消防署|海关|大使馆|酒店|宾馆|公寓|宿舍|住宿|工厂|办公室|地点|场所|座位|架子|电车|地铁|新干线|快车|特快|下行|换乘|公交车|出租车|卡车|自行车|飞机|火箭|汽车|轮船|小船|划艇|帆船|车票|检票|上面|里面|外面|室外|左边|右边|东方|西方|南方|北方|旁边|附近|远处|对面|后面|正面|上下|中间|这里|那里|哪里|这边|那边|哪边|电梯|泳池|网球场|电影院|屋顶|周围|山坡|岛屿|湖泊|森林|草坪|教会|礼堂|理发店|位置|移动|出发|回程|前进|靠近|堵车|拥挤|太空|宇宙|大街|干道|会馆|往返|海岸|海外|地区|地方|首都|郊外|故乡|现场|通路|路线|方向|周边|博物馆|剧场|大陆|半岛|纬度|温带|露营|基地|边界|地皮|耕地|产地|邮筒|入口|出口|建筑物|城堡|山隘|名胜|间隙|倾斜|工程|施工|开通|^(?:日本|日本国)$/;

// Priority 3: People, family, social roles, greetings, emotions & interpersonal relations.
const PEOPLE_LIFE_RE =
  /(?!私鉄)私|わたし|僕|ぼく|あなた|君|きみ|おまえ|彼|彼女|だれ|誰|どなた|相手|握手|代表|代理|人物|御主人|主人|主婦|家内|奥さん|花嫁|大人|外国人|日本人|中国人|赤ちゃん|あかちゃん|赤ん坊|友達|友だち|知り合い|恋人|先輩|後輩|目上|目下|先生|教師|講師|校長|学者|技師|助手|学生|大学生|高校生|中学生|小学生|留学生|生徒|社員|会社員|サラリーマン|工員|車掌|重役|公務員|社長|課長|部長|知事|首相|大統領|天皇|総理大臣|アナウンサー|看護婦|歯医者|医者|警官|警察|おまわりさん|店員|お客|乗客|商人|職人|素人|大工|お手伝いさん|お嬢さん|主役|女王|坊さん|金持ち|家族|父|母|お父|お母|兄|お兄|姉|お姉|弟|妹|孫|姪|祖父|祖母|おじい|おばあ|叔父|伯父|叔母|伯母|親戚|親類|先祖|祖先|夫婦|夫|妻|両親|子孫|名前|苗字|名字|男の子|女の子|男の人|女の人|男子|女子|みんな|皆さん|皆|全員|一人|二人|三人|四人|独身|結婚|婚約|失恋|デート|葬式|送別|挨拶|お礼|お祝い|お祭り|約束|用事|お願い|こんにちは|おはよう|こんばんは|さようなら|ありがとう|すみません|ごめん|ご無沙汰|御無沙汰|御免|御覧|はじめまして|よろしく|こちらこそ|いらっしゃい|ただいま|おかえり|いただき|ごちそう|お邪魔|乾杯|図書委員|市民|人口|公衆|社会|世の中|人種|人生|泥棒|強盗|すり|遠慮|お見舞い|世話|人形|愛情|育児|孝行|王様|王子|王女|宴会|応接|応対|おかけください|おかげさまで|おさきに|御辞儀|お参り|おまたせしました|おまちください|おまちどおさま|応援|援助|案内|紹介|招待|承知|拝見|親子|家庭|夫妻|友人|知人|他人|本人|個人|前者|国民|住民|町民|大衆|世間|人類|男性|女性|青年|少年|少女|幼児|成人|老人|高齢|俳優|歌手|作家|著者|記者|監督|選手|審判|観客|視聴者|顧客|依頼|会員|患者|議長|方々|お互い|各自|各々|自分|大勢|人気|悪魔|鬼|神|神様|宗教|信仰|希望|夢|心|心身|心理|意志|意思|意識|印象|感覚|感情|気味|表情|悪口|早口|感心|感動|感激|感想|感謝|関心|期待|安心|心配|恐縮|教養|我慢|覚悟|恐怖|緊張|苦痛|苦労|苦情|苦心|恨み|哀れ|失望|自慢|冗談|洒落|おしゃべり|思い出|恩|恩恵|気配|礼儀|儀式|行事|会合|集まり|帰宅|起床|看病|パーティー|いたずら|居眠り|勘違い|活躍|義務|責任|権利|信頼|尊敬|友情|恋愛|性格|性質|性別|態度|立場|関係|交際|喧嘩|仲直り|出合い|噂|協力|相談|連絡|競争|気持ち|笑顔|涙|生まれ|老い|成長|自殺|死亡|相続|化粧|実感|謙遜|軍隊|組合|キャプテン|コーチ|グループ|チーム|メンバー|(?<!ポ)スター|パイロット|マスター|ウーマン|ウエートレス|コック|スチュワーデス|ギャング|ユーモア|ハンサム|^(?:人|男|女|子|愛|王|軍|組|位|氏|姓|癖|ちゃん|ください|いかが|どうも|方|心|夢)$/;
const PEOPLE_LIFE_ZH_RE =
  /同伴|伙伴|搭档|握手|代表人|代理人|助手|助理|孩子|儿子|女儿|孙辈|侄女|外甥女|婴儿|新娘|朋友|熟人|情人|恋人|学姐|学长|前辈|后辈|上级|下属|老师|教师|讲师|校长|学者|工程师|技术员|学生|职员|上班族|工人|乘务员|列车员|董事|医生|警察|店员|客人|乘客|商人|工匠|木匠|女仆|主妇|主角|业余人士|和尚|僧侣|富人|家人|父亲|母亲|爸爸|妈妈|哥哥|姐姐|弟弟|妹妹|爷爷|奶奶|外公|外婆|伯母|姨母|亲戚|亲属|祖先|夫妻|丈夫|妻子|父母|后代|姓名|姓氏|名字|大家|各位|全体人员|一个人|两个人|三个人|四个人|单身|结婚|订婚|失恋|约会|葬式|送别|打招呼|道谢|祝贺|干杯|约定|要事|拜托|你好|早上好|晚上好|再见|谢谢|对不起|初次见面|请多关照|欢迎|我回来|我开动|打扰|保重|委员|居民|人口|人种|人生|公众|小偷|抢劫|扒手|节庆|祭典|人偶|爱情|育儿|孝顺|国王|女王|皇帝|总统|首相|总理|知事|王子|公主|总理大臣|宴会|接待|礼仪|鞠躬|参拜|久等|声援|援助|引导|介绍|邀请|同意|自谦|亲子|友人|知己|个人|前者|国民|市民|青年|少年|少女|幼儿|成人|老人|演员|歌手|明星|作家|记者|导演|选手|裁判|教练|队长|飞行员|厨师|空姐|服务员|老板|帮派|团体|团队|成员|观众|顾客|礼貌|拜访|会员|患者|议长|军队|协会|恶魔|神灵|宗教|信仰|感情|情绪|内心|身心|心理|感动|感激|关心|期待|安心|惶恐|教养|恐惧|紧张|痛苦|劳苦|失望|自豪|玩笑|笑话|闲聊|回忆|印象|愿望|梦想|决心|忍耐|抱怨|怨恨|恩惠|仪式|集会|聚会|看病|护理|照顾病人|责任|义务|信任|尊敬|性格|性别|态度|立场|人际|交际|竞争|争吵|和好|相遇|谣言|幽默|谦虚|化妆|笑容|心情|自己|许多人|自杀|死亡|继承|成长|令爱|小姐/;

// Priority 4: School, study, stationery, work, culture, science, abstract concepts.
const SCHOOL_WORK_RE =
  /本棚|辞書|辞典|図鑑|図書|書物|教科書|テキスト|小説|物語|古典|雑誌|新聞|日記|まんが|漫画|ノート|手帳|メモ|手紙|はがき|葉書|電報|メール|ファックス|ワープロ|カード|名刺|招待状|説明書|地図|写真|アルバム|絵|切手|紙|封筒|ペン|鉛筆|ボールペン|万年筆|消しゴム|定規|チョーク|黒板|漢字|仮名|平仮名|片仮名|送り仮名|仮名遣い|部首|活字|五十音|字|言葉|熟語|代名詞|意味|意義|英語|日本語|中国語|漢和|語学|言語|翻訳|発音|文法|文体|形容詞|主語|目次|目印|問題|質問|疑問|答え|宿題|試験|テスト|授業|講義|休講|課程|科目|学部|学級|進学|奨学金|体育|ゼミ|クラス|勉強|予習|復習|練習|稽古|自習|暗記|書取|清書|下書き|研究|研修|教育|技術|卒業|入学|在学|初級|上級|分野|地理|数学|算数|角度|三角|四角|直角|正方形|長方形|化学|物理|電子|趣味|スポーツ|野球|サッカー|テニス|水泳|柔道|相撲|スキー|スケート|マラソン|ダンス|試合|ゲーム|碁|将棋|かるた|トランプ|手品|映画|音楽|クラシック|コンサート|番組|プログラム|放送|歌|歌謡|作曲|ギター|ピアノ|バイオリン|オルガン|琴|太鼓|コーラス|生け花|書道|カメラ|旅行|観光|ピクニック|レコード|ドラマ|仕事|アルバイト|出勤|失業|会議|打合せ|開会|出張|給料|月給|給与|ボーナス|産業|工業|貿易|商売|売れ行き|輸出|輸入|生産|デザイン|政治|国会|政党|専制|政府|外交|経済|金融|株|為替|課税|税|法律|憲法|裁判|戦争|国際|インターネット|コンピュータ|情報|製品|文章|原稿|索引|話|経験|意見|見解|空想|注目|抽象|準備|計画|予定|予約|予期|命令|レポート|手伝い|終わり|楽しみ|看板|ポスター|手作り|文化|歴史|科学|医学|文学|運動|散歩|買い物|コピー|暗証番号|金額|価格|財産|資本|支払|売上|送料|郵便|書留|速達|返事|印刷|引用|演説|講演|演奏|演技|営業|解説|改正|応用|オーケストラ|アクセント|英文|英和|インタビュー|あらすじ|オートメーション|アイデア|ダイヤグラム|実験|観察|観測|調査|検査|測定|測量|分析|計算|勘定|統計|理論|原理|概念|観念|思想|知識|学問|学習|成績|採点|資格|免許|就職|退職|転職|引退|経営|販売|宣伝|広告|契約|税金|予算|利益|損得|費用|収入|支出|預金|借金|農業|漁業|商業|通信|出版|記事|詩|絵画|写生|彫刻|建築|演劇|劇|芸術|工芸|娯楽|競技|優勝|記録|作文|作品|ページ|ニュース|会計|解決|開始|解釈|改善|回復|拡大|拡充|拡張|縮小|確認|活用|管理|関連|議会|官庁|機関|機能|記入|寄付|基本|価値|勝ち|活気|活動|学術|学力|学年|学科|概論|確率|掛け算|曲線|円周|引力|重力|記号|括弧|句読点|下線|敬語|傑作|楽器|鑑賞|見学|基準|規準|基礎|基盤|規律|形式|系統|継続|区分|区別|組合せ|改造|回転|回答|解答|解放|開放|可決|下降|過失|仮定|過程|強化|警備|貸し出し|貸し|型|係|影響|一致|一般|安定|維持|誤り|ミス|現れ|きっかけ|原因|結果|結論|理由|目的|方法|仕方|手段|制度|規則|組織|業務|資料|書類|報告|発表|公表|説明|議論|主張|判断|評価|比較|証明|発見|発明|工夫|努力|成功|失敗|上達|進歩|発展|変化|増加|激増|減少|傾向|状況|状態|現状|現実|現象|事情|事実|事件|物事|条件|環境|対策|課題|方針|実施|実行|運営|処理|対応|利用|使用|参加|交流|伝統|習慣|常識|能力|実力|専門|専攻|単位|ビザ|アウト|一流|一種|一方|運|害|可|勘|考え|完成|完了|加減|行列|決定|決まり|欠点|欠陥|弱点|長所|短所|例外|警告|掲示|禁止|違反|強調|共通|共同|限界|限度|効果|効力|交換|攻撃|貢献|構成|構造|功績|公務|公式|公共|合同|合理|合流|削除|作成|作製|執筆|実用|実例|吸収|救助|供給|支給|教授|許可|承認|賛成|反対|推薦|請求|申請|制限|選択|検討|見当|考慮|想像|集中|重視|修正|参考|記憶|誤解|需要|種類|焦点|省略|推定|図形|図表|接続|成立|相違|題名|注意|問い合わせ|出来上がり|諺|サイン|コード|サービス|タイプ|タイプライター|パスポート|サンプル|スライド|テーマ|パターン|バランス|シリーズ|コレクション|ステージ|コンクール|ラケット|ボール|チャンス|スタイル|デモ|ノック|スタート|ストップ|セット|算盤|絵の具|賞品|^(?:本|字引|課|局|句|語|学|案|計|訓|章|賞|図|点|用|逆|粗|同一|秘密|不可|不足|不平|有無|後者|高度|混合|自衛|催促|光景|合図|酸性|ケース|間接|全般|交替|圧縮|循環|集合|消耗)$/;
const SCHOOL_WORK_ZH_RE =
  /书架|书籍|词典|字典|图鉴|教科书|小说|古典|杂志|报纸|日记|漫画|笔记本|手账|笔记|明信片|邮件|卡片|名片|邀请函|说明书|地图|照片|相册|邮票|信封|铅笔|橡皮|直尺|粉笔|黑板|汉字|假名|部首|词语|代词|习语|意思|意义|英语|日语|中文|语言|翻译|发音|文法|语法|文体|目录|标记|问题|提问|疑问|答案|作业|考试|测验|听写|班级|学部|学院|升学|奖学金|体育|学习|自学|预习|复习|练习|背诵|研究|培训|教育|技术|毕业|入学|停课|课程|科目|研讨课|地理|数学|算术|角度|三角形|四边形|直角|正方形|化学|物理|电子|兴趣|爱好|运动|棒球|足球|网球|游泳|滑雪|滑冰|马拉松|舞蹈|围棋|将棋|相扑|扑克|游戏|魔术|电影|音乐|戏剧|节目|广播|吉他|钢琴|小提琴|风琴|插花|书法|合唱|相机|旅行|观光|野餐|唱片|工作|上班|兼职|会议|出差|工资|月薪|奖金|设计|政治|国会|政党|政府|外交|经济|金融|股票|课税|法律|宪法|审判|国际|互联网|网络|信息|产品|文章|原稿|索引|谈话|经验|意见|观点|白日梦|注目|准备|计划|预约|报告|商量|帮忙|结束|期待|招牌|海报|手工|文化|历史|科学|医学|文学|散步|购物|复印|密码|金额|价格|财产|资金|支付|销售|销量|邮资|挂号|快递|邮政|回信|印刷|引用|演讲|讲演|演奏|演技|营业|解说|修订|应用|管弦乐|重音|英文|采访|梗概|自动化|实验|观察|观测|调查|检查|测定|测量|分析|计算|统计|理论|原理|概念|观念|思想|知识|学问|成绩|批改|资格|执照|就职|失业|退休|经营|宣传|广告|合同|税金|预算|利益|费用|收入|支出|出版|报道|绘画|写生|建筑|艺术|工艺|娱乐|竞技|竞赛|优胜|记录|作文|作品|新闻|会计|解决|解释|改善|扩大|缩小|确认|管理|议会|机构|功能|基础|价值|学术|学科|概率|乘法|符号|括号|标点|敬语|乐器|鉴赏|标准|准则|纪律|制度|规则|组织|能力|专业|签证|方法|做法|目的|原因|结果|结论|条件|环境|变化|进程|机制|比较|判断|评价|证明|发现|发明|决定|优点|缺点|缺陷|弱点|例外|警告|通知|禁止|违反|强调|区别|极限|限度|效果|交换|攻击|贡献|构成|结构|公式|官方|公开|删除|制作|制造|写作|实用|实例|签名|代码|服务|护照|样品|主题|图案|平衡|系列|收藏|球拍|机会|风格|错误|许可|批准|赞成|反对|推荐|申请|限制|选择|考虑|估计|专注|重视|修正|参考|记忆|误解|需求|种类|省略|推定|图形|图表|表格|成立|差异|标题|查询|谚语|算盘|颜料|奖品/;

// Priority 5: Food, drinks, clothing, daily objects, appliances, body, health, nature & weather.
const FOOD_DAILY_RE =
  /サンドイッチ|パン|朝ごはん|昼ごはん|晩ごはん|夕飯|ご飯|ごはん|御飯|米|小麦|蕎麦|うどん|肉|牛肉|豚肉|鶏肉|魚|刺身|卵|野菜|果物|りんご|みかん|ぶどう|バナナ|お菓子|ケーキ|クッキー|ジャム|アイス|クリーム|チーズ|ガム|弁当|食料品|食糧|食卓|食欲|料理|食事|食べ物|メニュー|水|お茶|紅茶|コーヒー|ジュース|牛乳|ミルク|お酒|ビール|ワイン|ウイスキー|アルコール|ステーキ|サラダ|塩|砂糖|胡椒|しょうゆ|酢|スープ|カレー|ラーメン|寿司|天ぷら|飴|バター|油|稲|餌|たばこ|タバコ|灰皿|服|洋服|着物|浴衣|スーツ|下着|シャツ|ワイシャツ|セーター|コート|ジャケット|上着|背広|ズボン|ジーンズ|スカート|ドレス|袖|靴|くつ|靴下|下駄|サンダル|帽子|ネクタイ|リボン|スカーフ|ストッキング|マフラー|マスク|アクセサリー|指輪|ネックレス|ブローチ|眼鏡|めがね|時計|傘|かばん|ハンドバッグ|バッグ|財布|小遣い|お釣り|おつり|レジ|鍵|かぎ|ハンカチ|タオル|雑巾|石鹸|せっけん|洗剤|歯ブラシ|布団|ベッド|寝台|シーツ|机|テーブル|いす|椅子|ベンチ|ソファ|カーテン|障子|鏡|ガラス|糸|木綿|絹|畳|引き出し|ごみ|紙屑|ベル|品物|テレビ|ラジオ|ラジカセ|電話|電話番号|スマホ|パソコン|冷蔵庫|洗濯機|エアコン|クーラー|冷房|暖房|ストーブ|水道|ガス|ガソリン|電気|灯|電灯|スイッチ|コンセント|スピーカー|マイク|カップ|コップ|皿|お皿|茶碗|ちゃわん|丼|箸|はし|スプーン|フォーク|ナイフ|はさみ|マッチ|ライター|電池|機械|ステレオ|スクリーン|テープ|テープレコーダー|フィルム|カセット|おもちゃ|お土産|プレゼント|花|花見|桜|木|枝|草|林|竹|杉|葉|虫|猫|犬|鳥|象|動物|ペンギン|ペット|体|全身|頭|顔|目|耳|鼻|口|唇|歯|舌|喉|のど|首|肩|腕|手|指|爪|腹|お腹|おなか|腰|尻|足|背中|背|姿|筋|心臓|髪|ひげ|毛|血|声|熱|風邪|咳|吐き気|症状|薬|注射|入院|退院|保険証|病気|元気|くしゃみ|あくび|しゃっくり|うがい|睡眠|消化|診断|消毒|外科|傷|怪我|天気|天気予報|雨|雪|風|嵐|晴れ|曇り|雷|台風|氷|霜|蒸気|蒸発|滝|火事|地震|災難|公害|絶滅|事故|衝突|生活|掃除|洗濯|クリーニング|裁縫|換気|修理|修繕|整備|シャワー|お風呂|ふろ|温泉|引っ越し|記念|調子|味|におい|匂い|香り|音|色|青|赤|白|黒|茶色|緑|黄色|艶|現金|お金|硬貨|札|値段|物価|家賃|チップ|節約|故障|アイロン|オイル|おかず|ウール|エプロン|入れ物|荷物|小包|箱|ボタン|ファスナー|物|ほしいもの|医療|栄養|カロリー|ビタミン|汗|痛み|胃|息|命|エネルギー|エンジン|アンテナ|編物|落し物|売り切れ|園芸|収穫|自然|植物|森林|金属|鉄|鋼|銅|銀|錆|石|岩|砂|土|波|雲|霧|露|虹|星|太陽|地球|酸素|空気|兎|馬|牛|豚|羊|鹿|猿|熊|鯨|蚊|蜂|蟻|蝶|貝|資源|食品|食材|飲料|調味料|繊維|衣類|家具|器具|道具|装置|原料|明かり|泡|泉|板|梅|温度|影|陰|籠|革|皮|缶|気温|気候|湿気|湿度|生地|汚染|果実|釜|殻|冠|気圧|飢饉|釘|櫛|貨物|塊|原産|乾燥|煙|煙突|鎖|管|額|柄|穴|鐘|鈴|剃刀|桁|光線|光|火|湯|粉|墨|栓|綱|粒|扇子|宝|テント|バケツ|ブラシ|プラスチック|ナイロン|ゴム|セメント|コンクリート|ダイヤモンド|パイプ|ブレーキ|タイア|ハンドル|ピストル|銃|サイレン|ピン|カバー|インク|インキ|ねじ|のこぎり|糊|秤|^(?:スリッパ|ポケット|靴下|果物|金|球|火|光|湯|枝|草|林|氷|粉|桜|霜|象|滝|竹|袖|腰|舌|尻|姿|筋|咳|札|酢|鈴|墨|栓|綱|粒|爪|艶|丼|宝|銃|刀|切れ)$/;
const FOOD_DAILY_ZH_RE =
  /三明治|面包|早饭|午饭|晚饭|米饭|大米|小麦|荞麦|乌冬|牛肉|猪肉|鸡肉|鱼肉|刺身|鸡蛋|蔬菜|水果|苹果|橘子|葡萄|香蕉|点心|蛋糕|饼干|果酱|冰激凌|奶油|奶酪|口香糖|便当|食品|粮食|餐桌|食欲|料理|饮食|菜单|红茶|绿茶|咖啡|果汁|牛奶|啤酒|红酒|威士忌|酒精|食盐|砂糖|胡椒|酱油|醋|咖喱|拉面|寿司|糖果|黄油|香烟|烟灰缸|水稻|鱼饵|衣服|和服|西装|西服|内衣|衬衫|毛衣|大衣|外套|裤子|牛仔裤|裙子|连衣裙|袖|鞋子|木屐|拖鞋|凉鞋|袜子|长筒袜|帽子|领带|丝带|围巾|口罩|饰品|戒指|项链|胸针|眼镜|手表|钟表|雨伞|钱包|零花钱|找零|收银台|钥匙|手帕|毛巾|抹布|肥皂|洗涤剂|牙刷|被褥|床单|书桌|桌子|椅子|长椅|沙发|窗帘|镜子|玻璃|丝绸|棉布|布料|抽屉|垃圾|废纸|物品|东西|行李|包裹|盒子|袋子|电视|收音机|收录机|录音机|胶卷|胶带|磁带|电话|手机|电脑|冰箱|洗衣机|空调|暖炉|电灯|开关|插座|扬声器|麦克风|杯子|盘子|饭碗|瓷碗|筷子|勺子|叉子|小刀|剪刀|剃刀|火柴|打火机|电池|机器|特产|伴手礼|礼物|鲜花|樱花|树木|树枝|树林|树叶|竹子|虫子|宠物|动物|大象|猴子|企鹅|身体|全身|头发|眼睛|耳朵|鼻子|嘴唇|牙齿|舌头|喉咙|脖子|肩膀|手臂|手指|指甲|腰部|臀部|肚子|肌肉|心脏|身高|发烧|感冒|咳嗽|恶心|症状|药物|诊断|消毒|消化|医保|生病|疾病|伤口|伤害|喷嚏|哈欠|打嗝|漱口|睡眠|天气|晴天|阴天|风暴|雷电|台风|冰|霜|蒸汽|蒸发|瀑布|火灾|地震|灾难|公害|灭绝|事故|碰撞|生活|打扫|洗衣|干洗|缝纫|换气|修理|修缮|维修|淋浴|洗澡|浴池|温泉|搬家|纪念|状况|味道|气味|香气|响声|颜色|蓝色|红色|白色|黑色|茶色|绿色|黄色|光泽|现金|硬币|纸币|金钱|价格|物价|房租|小费|节约|故障|熨斗|配菜|羊毛|围裙|容器|医疗|营养|卡路里|维生素|汗水|疼痛|呼吸|生命|能量|发动机|天线|编织|遗失物|售罄|园艺|收获|植物|金属|铁锈|岩石|煤炭|钻石|塑料|尼龙|水泥|混凝土|兔子|蚊子|贝壳|食材|饮料|调味|家具|器具|道具|工具|装置|原料|气温|气候|温度|湿气|湿度|污染|果实|铁锅|钉子|螺丝|锯子|胶水|天平|梳子|刷子|拉链|水桶|帐篷|货物|干燥|气压|饥荒|皮肤|皮革|纽扣|按钮|口袋|烟囱|链条|轮胎|刹车|制动器|手枪|枪支|警笛|墨水|折扇|画框|热水|面粉|塞子|绳索|珍宝/;

// Stage >= 2 pure-kanji nouns (2-5 chars) semantic fallback hints (5-way balanced routing).
// Prioritize interpersonal/social and time/measurement before spatial/concrete single-kanji roots
// to avoid broad character hijacks (e.g. 手/目/口/端/外/所/空).
const ABSTRACT_NOUN_KANJI_RE = /^[一-龯々]{2,5}$/;
const PEOPLE_LIFE_KANJI_HINT_RE =
  /[人者員家師長主客民衆男女父母親子兄弟姉妹夫婦婚葬友仲心情感思念愛恋恨怒喜悲恐恥慮願望欲信敬礼儀恩義徳人格性態交際縁]/;
const TIME_NUM_KANJI_HINT_RE =
  /[日時秒週月年季旬代期齢歴回度番順率倍量数計高低増減多少早遅前後始終長短]/;
const PLACE_MOVE_KANJI_HINT_RE =
  /[地界域圏帯層岸島峰谷湾川湖海陸星方向側隅奥裏上下左右内東西南北道路橋港駅庁館院園場所室屋店門戸窓壁階出発着帰入退往通移運航鉄道]/;
const CONCRETE_OBJ_KANJI_HINT_RE =
  /[木竹草花虫魚鳥獣石金銀鉄銅火水氷雨雪風雲山川海土皮肉骨血耳足頭髪衣糸布紙器皿瓶箱袋車船機電灯鏡針刀食飲薬病医体身]/;

function classifyOtherTheme(entry: WordEntry | undefined, stage = 0): string {
  if (!entry) return "expr-gram";
  const [jp, , zh] = entry;
  const test = (jpRe: RegExp, zhRe: RegExp) => jpRe.test(jp) || zhRe.test(zh);
  // 1. Explicit adverbs, conjunctions, demonstratives & grammar expressions stay in expr-gram.
  if (EXPR_GRAM_EXACT_RE.test(jp)) {
    return "expr-gram";
  }
  // 2. Compound food/animal/daily overrides that contain time/stationery/place/abstract substrings.
  if (FOOD_DAILY_OVERRIDE_RE.test(jp)) {
    return "food-daily";
  }
  // 3. Disambiguate homographs 表 (表格 vs 表面/正面) and 角 (犄角/鹿角 vs 拐角).
  if (jp === "表") {
    return /表格|图表|列表/.test(zh) ? "school-work" : "place-move";
  }
  if (jp === "角") {
    return /犄角|鹿角|兽角|牛角|动物/.test(zh) ? "food-daily" : "place-move";
  }
  // 4. Exact whole-word overrides for roles, academic concepts & places (prevent broad zh/kanji hijacks).
  if (PEOPLE_LIFE_OVERRIDE_RE.test(jp)) return "people-life";
  if (SCHOOL_WORK_OVERRIDE_RE.test(jp)) return "school-work";
  if (PLACE_MOVE_OVERRIDE_RE.test(jp)) return "place-move";
  // 5. Time / dates / numbers / counters first (prevents 水/木/土曜日 or 時間/一週間 misrouting).
  if (test(TIME_NUM_RE, TIME_NUM_ZH_RE)) return "time-num";
  // 6. Places / directions / transport next (prevents 電車/喫茶店/銀行/入口/こっち falling into food-daily).
  if (test(PLACE_MOVE_RE, PLACE_MOVE_ZH_RE)) return "place-move";
  // 7. People / family / social / interpersonal emotions.
  if (test(PEOPLE_LIFE_RE, PEOPLE_LIFE_ZH_RE)) return "people-life";
  // 8. School / study / work / culture / science / abstract concepts.
  if (test(SCHOOL_WORK_RE, SCHOOL_WORK_ZH_RE)) return "school-work";
  // 9. Food / daily objects / clothing / appliances / body / nature.
  if (test(FOOD_DAILY_RE, FOOD_DAILY_ZH_RE)) return "food-daily";
  // 10. N3/N2 pure-kanji nouns (2-5 kanji, non-adverb) route across all 5 domain buckets evenly,
  // prioritizing social/time before spatial/concrete roots.
  if (stage >= 2 && ABSTRACT_NOUN_KANJI_RE.test(jp) && !/地$|的$|然$|然的/.test(zh)) {
    if (PEOPLE_LIFE_KANJI_HINT_RE.test(jp)) return "people-life";
    if (TIME_NUM_KANJI_HINT_RE.test(jp)) return "time-num";
    if (PLACE_MOVE_KANJI_HINT_RE.test(jp)) return "place-move";
    if (CONCRETE_OBJ_KANJI_HINT_RE.test(jp)) return "food-daily";
    return "school-work";
  }
  return "expr-gram";
}

export function dedupeVocabIds(ids: readonly number[], stage = 0): number[] {
  if (stage !== 0) return [...ids];
  const seen = new Set<number>();
  const out: number[] = [];
  for (const id of ids) {
    const partner = N5_DUPLICATE_PARTNER.get(id);
    if (seen.has(id) || (partner !== undefined && seen.has(partner))) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

export function buildVocabPacks(
  allIds: readonly number[],
  words: Record<number, WordEntry | undefined>,
  coreIdSet: ReadonlySet<number>,
  stage = 0,
  wordOffset = 0,
): VocabPackSpec[] {
  if (stage < 0 || stage > 3) return [];
  const levelLabel = ["N5", "N4", "N3", "N2"][stage];
  const lessonCount = [24, 12, 12, 15][stage];
  const allIdSet = new Set(allIds);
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
    const cls = classifyWord(stage, id - wordOffset, entry);
    if (cls.pos === "verb" || cls.pos === "adj") {
      // Avoid listing duplicate N5 base+extra synonym twins twice in POS packs.
      if (stage === 0 && N5_POS_DUPLICATE_SKIP.has(id)) {
        const partner = N5_DUPLICATE_PARTNER.get(id);
        if (partner !== undefined && allIdSet.has(partner)) continue;
      }
      if (cls.pos === "verb") {
        if (cls.sub === "v1") v1Ids.push(id);
        else if (cls.sub === "v2") v2Ids.push(id);
        else if (cls.sub === "v3") v3Ids.push(id);
      } else {
        if (cls.sub === "adj-i") adjIIds.push(id);
        else if (cls.sub === "adj-na") adjNaIds.push(id);
      }
    } else {
      const bucket = classifyOtherTheme(entry, stage);
      themeBuckets[bucket].push(id);
    }
  }

  return [
    {
      id: "core",
      group: "overview",
      title: stage === 0 ? "课内主线词" : "课内对白词",
      subtitle:
        stage === 0
          ? "与 24 课对话同步的核心词"
          : `在 ${lessonCount} 课情景对话与课程主线中登场的核心词`,
      ids: coreIds,
    },
    {
      id: "extra",
      group: "overview",
      title: stage === 0 ? "N5 补完高频词" : "拓展高频词",
      subtitle:
        stage === 0
          ? "解禁阅读与考纲高频拓展词"
          : `与对白解耦、由独立词汇书专项掌握的 ${levelLabel} 考纲词`,
      ids: extraIds,
    },
    {
      id: "verb-v1",
      group: "pos",
      title: "一类动词（五段）",
      subtitle:
        stage === 1
          ? "含特殊一类（滑る・参る）与敬语一类"
          : stage === 2
            ? "含特殊一类（減る・切る等）与音便变形"
            : stage === 3
              ? "含特殊一类与五段音便变形"
              : "含特殊一类与音便变形",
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
      subtitle:
        stage === 1
          ? "常用 する 复合动词（含あいさつ・びっくり）"
          : stage === 3
            ? "サ变复合动词与 〜ずる 动词"
            : "来る・する 与动作名词＋する",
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
      subtitle:
        stage === 1
          ? "含易误判な形 丁寧"
          : stage === 2
            ? "含易误判な形（得意・容易等）"
            : stage === 3
              ? "含易误判な形（あいまい・透明等）"
              : "含假い形 きれい・嫌い",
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
      subtitle: "称谓职业、家人与寒暄情感",
      ids: themeBuckets["people-life"],
    },
    {
      id: "food-daily",
      group: "theme",
      title: "饮食・穿戴・日用",
      subtitle: "食物饮品、衣物、家电与自然身体",
      ids: themeBuckets["food-daily"],
    },
    {
      id: "school-work",
      group: "theme",
      title: "校园・学习・职场・概念",
      subtitle: "课堂文具、社会职场与高频概念",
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
  wordOffset = 0,
): VocabPackSpec | null {
  return (
    buildVocabPacks(allIds, words, coreIdSet, stage, wordOffset).find(
      (p) => p.id === packId,
    ) || null
  );
}

export function selectVocabBatch(
  packIds: readonly number[],
  reviewMap: Record<number, { due?: number; known?: boolean } | undefined> | undefined,
  dueSet: ReadonlySet<number>,
  batchSize: number,
): number[] {
  const limit = Math.max(1, batchSize | 0);
  const isKnown = (id: number) => {
    if (reviewMap?.[id]?.known) return true;
    const partner = N5_DUPLICATE_PARTNER.get(id);
    return partner !== undefined && Boolean(reviewMap?.[partner]?.known);
  };
  const dedupeTake = (list: number[]): number[] => {
    const picked: number[] = [];
    const seen = new Set<number>();
    for (const id of list) {
      if (picked.length >= limit) break;
      const partner = N5_DUPLICATE_PARTNER.get(id);
      if (seen.has(id) || (partner !== undefined && seen.has(partner))) continue;
      seen.add(id);
      picked.push(id);
    }
    return picked;
  };
  const dueIds = packIds
    .filter((id) => dueSet.has(id) && !isKnown(id))
    .sort((a, b) => (reviewMap?.[a]?.due ?? 0) - (reviewMap?.[b]?.due ?? 0));
  const freshIds = packIds.filter((id) => {
    if (dueSet.has(id) || isKnown(id) || reviewMap?.[id]) return false;
    const partner = N5_DUPLICATE_PARTNER.get(id);
    if (partner !== undefined && reviewMap?.[partner]) return false;
    return true;
  });
  const picked = dedupeTake([...dueIds, ...freshIds]);
  if (picked.length > 0) return picked;
  // Fallback: only draw non-known cards ordered by oldest due; never resurface known cards.
  const activeIds = packIds
    .filter((id) => !isKnown(id))
    .sort((a, b) => (reviewMap?.[a]?.due ?? 0) - (reviewMap?.[b]?.due ?? 0));
  return dedupeTake(activeIds);
}

export interface VocabReviewEntry {
  due?: number;
  known?: boolean;
  level?: number;
  card?: {
    state?: number;
    stability?: number;
    reps?: number;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface StageVocabStats {
  stage: number;
  total: number;
  learned: number;
  mastered: number;
  known: number;
}

// Default global word ID ranges per stage (matches courseStore offsets without importing level packs).
const STAGE_WORD_ID_RANGES: Readonly<Record<number, readonly (readonly [number, number])[]>> = {
  0: [
    [0, 673],
    [4783, 5047],
  ],
  1: [[674, 1303]],
  2: [[1304, 2962]],
  3: [[2963, 4740]],
};

function defaultStageWordIds(stage: number): number[] {
  const ranges = STAGE_WORD_ID_RANGES[stage];
  if (!ranges) return [];
  const ids: number[] = [];
  for (const [start, end] of ranges) {
    for (let id = start; id <= end; id++) ids.push(id);
  }
  return ids;
}

function isMasteredReview(entry: VocabReviewEntry): boolean {
  if (entry.known) return true;
  const card = entry.card;
  if (card && typeof card === "object" && Number.isFinite(Number(card.stability))) {
    return Number(card.state) === 2 && Number(card.stability) >= 14;
  }
  return entry.level !== undefined && Number(entry.level) >= 3;
}

// Unified pure vocabulary statistics for HomeView & VocabBookView.
// Aligns FSRS mastery thresholds 100% with domain/insights.ts progress().
export function stageVocabStats(
  stage: number,
  reviewMap: Record<number | string, VocabReviewEntry | undefined> | undefined | null,
  wordIds?: readonly number[],
): StageVocabStats {
  const sourceIds = wordIds ? [...new Set(wordIds)] : defaultStageWordIds(stage);
  let learned = 0;
  let mastered = 0;
  let known = 0;
  if (reviewMap && sourceIds.length > 0) {
    for (const id of sourceIds) {
      const entry = reviewMap[id];
      if (!entry) continue;
      learned++;
      if (entry.known) {
        known++;
        mastered++;
      } else if (isMasteredReview(entry)) {
        mastered++;
      }
    }
  }
  return {
    stage,
    total: sourceIds.length,
    learned,
    mastered,
    known,
  };
}
