// Pure Simplified Chinese -> Japanese Shinjitai / Joyo Kanji mapping helpers.
// Zero DOM, Vue, Pinia, or runtime dependencies.

const SINGLE_PAIRS =
  "两両严厳举挙义義习習乡郷书書买買亚亜亲親仅僅亿億从従仪儀优優伙夥伞傘传伝伪偽伦倫佣傭侣侶侦偵侧側侨僑俭倹债債倾傾偿償储儲" +
  "儿児兰蘭关関兴興养養兽獣冈岡军軍农農冲沖决決况況冻凍净浄准準凉涼减減凑湊几幾凤鳳凭憑凯凱击撃刘劉则則刚剛创創别別剂剤剑剣剧劇劝勧办弁务務动動劲勁劳労势勢勋勲" +
  "华華协協单単卖売卢盧卫衛厂廠厅庁历歴厉厲压圧厌厭厕厠厢廂县県发発变変叠畳叶葉叹嘆吓嚇吕呂听聴启啓吴呉员員呜嗚咏詠响響哑唖哗嘩唤喚啸嘯喷噴" +
  "团団园園围囲图図圆円圣聖场場坏壊块塊坚堅坛壇坝壩坞塢坟墳坠墜垒塁垦墾垫墊墙牆增増壳殻壶壺处処备備复複够夠头頭夸誇夺奪奋奮奖奨妆粧妇婦妈媽娇嬌娱娯婴嬰孙孫宁寧实実宠寵审審宪憲宫宮宽寛宾賓" +
  "对対寻尋导導尔爾尘塵尝嘗尸屍层層屿嶼岁歳岂豈岗崗岛島岭嶺巢巣巩鞏币幣帅帥师師帐帳带帯帧幀帮幫干乾并並广広庄荘庆慶库庫应応庙廟庞龐废廃" +
  "开開异異弃棄张張弹弾强強归帰录録彻徹后後德徳忆憶忧憂态態总総耻恥恳懇恶悪恼悩悦悦悔悔患患闷悶惊驚惠恵惧懼惩懲惫憊惭慚惯慣爱愛愤憤愿願懒懶怀懐悬懸" +
  "战戦戏戯户戸扑撲执執扩拡扫掃扬揚扰擾抢搶护護报報抬抬拔抜拜拝拟擬拥擁拦欄拨撥择択挤擠挥揮损損捡検换換捣搗据拠采採插挿搜捜摇揺摊攤撑撐" +
  "收収效効敌敵败敗敛斂斋斎斗闘时時显顕晓暁晚晩暂暫曾曽术術机機杀殺杂雑权権杨楊杰傑极極构構枣棗枪槍枫楓柜櫃查査标標栈桟栋棟栏欄树樹栖棲样様桥橋桦樺梦夢检検棉綿棱稜椭楕榄欖榨搾樱桜" +
  "欢歓步歩毁毀每毎毕畢气気汇彙汉漢污汚汤湯汹洶沟溝沧滄泪涙泽沢浇澆浊濁测測济済浑渾浓濃涂塗涉渉涌湧涨漲润潤涧澗渊淵渐漸渔漁渗滲游遊溪渓满満滤濾滥濫滨浜滩灘潜潜" +
  "灭滅灵霊灶竈灾災灿燦炮砲炼練烂爛烧焼烦煩热熱焰焔熏燻爷爺牵牽牺犠犹猶狮獅狱獄猎猟玛瑪环環现現琐瑣产産电電畅暢畴疇疏疎疗療疯瘋瘦痩瘫癱" +
  "皱皺监監盖蓋盘盤睁睜矫矯矿鉱码碼砖煉础礎硕碩确確碳炭祸禍离離种種积積稳穏稻稲穷窮窑窯窗窓竖竪竞競笔筆笼籠筑築筛篩筹籌签簽简簡篮籃" +
  "类類粮糧纠糾红紅约約级級纪紀纬緯纯純纳納纵縦纷紛纸紙纹紋纺紡纽紐线線练練组組绅紳细細织織终終绊絆经経绑縛结結绕繞绘絵给給绝絶统統继継绩績绪緒续続维維绵綿综綜绿緑缓緩编編缘縁缝縫缩縮缴繳" +
  "缺欠罐缶网網罗羅罚罰罢罷职職联連聪聡肃粛肠腸胜勝胶膠脉脈脏臓脑脳脸顔腊臘腾騰舍舎舰艦艰艱艳艶艺芸节節苍蒼苏蘇范範荐薦荣栄药薬获獲营営萧蕭萨薩蓝藍蕴蘊藏蔵" +
  "虑慮虽雖虾蝦蚀蝕蚂蟻蜡蠟补補衬襯袭襲裤袴见見观観规規视視览覧觉覚" +
  "计計订訂认認讨討让譲训訓议議讯訊记記讲講讳諱讶訝许許讹訛论論讼訟讽諷设設访訪证証评評识識诉訴词詞译訳试試诗詩诚誠话話诞誕询詢该該详詳语語误誤说説请請诸諸诺諾读読课課谁誰调調谅諒谈談谊誼谋謀谍諜谐諧谓謂谜謎谢謝谣謡谨謹谦謙谱譜" +
  "丰豊贝貝贞貞负負财財贡貢贫貧货貨贩販贪貪贯貫责責贤賢账帳质質购購贮貯贴貼贵貴贷貸贸貿费費贺賀贼賊资資赏賞赐賜赔賠赖頼赛賽赞賛赠贈" +
  "赵趙赶趕趋趨跃躍车車轧軋轨軌轩軒转転轮輪软軟轰轟轻軽载載较較辅輔辆両辈輩辉輝辑輯输輸" +
  "边辺辽遼达達迁遷过過迈邁运運还還这這进進远遠违違连連迟遅适適选選逊遜递逓逻邏遗遺" +
  "邓鄧邮郵邻隣郁鬱郑鄭酿醸醉酔醋酢释釈针針钉釘钓釣钟鐘钢鋼钦欽钩鉤钱銭钻鑽铁鉄铃鈴铅鉛铜銅铭銘银銀铺舗销銷锁鎖锅鍋锋鋒错錯锡錫锦錦键鍵镜鏡镇鎮" +
  "长長门門闪閃闭閉问問闯闖闰閏闲閑间間闻聞闽閩阀閥阁閣阅閲队隊阳陽阴陰阵陣阶階际際陆陸陈陳险険陷陥隐隠难難雕彫云雲雾霧霸覇" +
  "韵韻页頁顶頂顷頃项項顺順须須顽頑顾顧顿頓颁頒颂頌预予领領颇頗颈頸颊頬频頻颗顆题題颜顔额額风風飘漂飞飛饥飢饭飯饮飲饰飾饱飽饲飼饼餅馆館" +
  "马馬驱駆驳駁驻駐驾駕驶駛骄驕验験骑騎骗騙骚騒骤驟鱼魚鲁魯鲜鮮鸟鳥鸡鶏鸣鳴鸭鴨鹅鵞鹤鶴鹰鷹盐塩黑黒默黙齐斉齿歯龄齢龙竜龟亀";

const MULTI_MAP: Readonly<Record<string, readonly string[]>> = {
  听: ["聞", "聴"],
  写: ["書", "写"],
  卖: ["売"],
  看: ["見", "看"],
  吃: ["食", "喫"],
  喝: ["飲", "喝"],
  跑: ["走", "跑"],
  找: ["探", "捜"],
  换: ["換", "替"],
  发: ["発", "髪"],
  干: ["乾", "幹"],
  复: ["複", "復"],
  后: ["後"],
  面: ["面", "麺"],
  里: ["里", "裏"],
  系: ["系", "係"],
  制: ["制", "製"],
  转: ["転", "轉"],
  广: ["広", "廣"],
  龙: ["竜", "龍"],
};

const CN_TO_JP: Record<string, string> = Object.create(null);
for (let i = 0; i + 1 < SINGLE_PAIRS.length; i += 2) {
  const cn = SINGLE_PAIRS[i];
  const jp = SINGLE_PAIRS[i + 1];
  if (cn !== jp) CN_TO_JP[cn] = jp;
}

export function mapSimplifiedCharToJp(ch: string): string[] {
  const out: string[] = [];
  const multi = MULTI_MAP[ch];
  if (multi) {
    for (const c of multi) {
      if (c !== ch && !out.includes(c)) out.push(c);
    }
  }
  const single = CN_TO_JP[ch];
  if (single && single !== ch && !out.includes(single)) {
    out.push(single);
  }
  return out;
}

export function expandSimplifiedToJapanese(raw: string): string[] {
  if (!raw) return [];
  const chars = [...raw];
  let changed = false;
  const primary = chars
    .map((ch) => {
      const mapped = CN_TO_JP[ch] ?? MULTI_MAP[ch]?.[0];
      if (mapped && mapped !== ch) {
        changed = true;
        return mapped;
      }
      return ch;
    })
    .join("");

  const out: string[] = [];
  if (changed && primary !== raw) out.push(primary);

  if (chars.length === 1) {
    for (const alt of mapSimplifiedCharToJp(chars[0])) {
      if (alt !== raw && !out.includes(alt)) out.push(alt);
    }
  } else {
    // Also provide secondary variant when a multi-map char appears (e.g. 听写 -> 聴写 / 聞書)
    const secondary = chars
      .map((ch) => MULTI_MAP[ch]?.[0] ?? CN_TO_JP[ch] ?? ch)
      .join("");
    if (secondary !== raw && !out.includes(secondary)) out.push(secondary);
  }
  return out;
}
