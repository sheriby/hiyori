---
name: hiyori-lesson-prep
description: 为日和（Hiyori）N5、N4、N3、N2 日语课程、五十音与专题课设计教学进阶，编写、改写或审校大纲、前置专题、词汇书词包、TRY! 级体系化语法手册、情景引入、课文、分段解析、阅读、接话与测验，并内置脚本质检、单测断言与跨模型 Astra 独立盲审 0-P0 闭环。适用于双轨课程规划（N5 方案 A / N4+ TRY! 方案 B）、单元写稿、局部改题和只读交叉审校；仅改界面、构建或合成音频时无需使用。
---

# 日和备课（双轨架构 · 0-P0 盲审闭环版）

本技能对齐 Hiyori 最新课程双轨战略，确保所有新增与修订内容通过「**确定性脚本/单测 ＋ 跨模型独立盲审（`0 项 P0` 绿灯签收）**」双闸门后再合入或提交：

- **N5｜方案 A（轻主线 ＋ 双引擎）**：保留 `docs/n5/v4/` 六节制轻主线（低阻力留住零基础新人），叠加**独立词汇书**（释放全部 936 词）与 **TRY! 级体系化语法手册**（7 章 81 条、482 条 SBV2 例句/对比句语音、243 道专项 Check）。
- **N4 / N3 / N2｜方案 B（TRY! 主题大单元制）**：彻底告别《大家的日本语》式碎切六节制，全面采用 **TRY! 主题大单元四步闭环**（独立词包前置 → 情景引入篇 → 同家族语法精讲与即时 Check → 文章文法完形＋JLPT 综合实战），**先打通 Unit 1 样板再铺开全册**。

## 1. 先锁定目标、架构、人设与数据基线

- **剧情与人设唯一基准（SSOT）**：编写、改写、配图或盲审任何剧情前，**必须先通读 [星川高校角色与世界观圣经](../../../docs/characters.md)** 与 [`docs/n5/v4/story.md`](../../../docs/n5/v4/story.md)，严守芳文社校园轻百日常 × 《魔女的夜宴》人设反差基调、星川高校图书委员＋喫茶店「ほしぞら」双核舞台、称呼/敬简体铁律与外观/声线对应（严禁混入已废除的动漫社、广播部、漫画店或跨年交棒设定）。
- 区分四种模式：**方案讨论 / 只读审校 / 备课写稿 / 接入应用**（先定稿验收，再统一接入与合成音频）。

| 等级 | 课程范式 | 源码与数据基线 | 参考索引 |
|---|---|---|---|
| 五十音 | 假名启蒙 | `data/lessons.js`（`KANA_GROUPS`） | 假名、音拍、拗/促/长音听辨（保留 104 条 `k*-*.mp3`） |
| **N5** | **方案 A**（轻主线 ＋ 独立词汇书 ＋ TRY! 语法手册） | 主线 `docs/n5/v4/` ＋ `data/words.js`（674 词）＋ `src/domain/vocabBook.ts`（936 词）＋ `src/domain/levels/n5/grammar/`（7 章 81 条） | [N5 版本与资料索引](references/n5.md) |
| **N4** | **方案 B（TRY! 主题大单元制・样板先行）** | 覆盖基线：`data/n4.js`（`N4_WORDS` 630 词、`N4_GRAMMAR` 98 语法） | [N4 索引](references/n4.md) ＋ [TRY! 方案 B 蓝图](references/try-blueprint.md) |
| **N3 / N2** | **方案 B（TRY! 主题大单元制）** | 覆盖基线：`data/advanced.js`（N3: 1659 词/101 语法；N2: 1778 词/123 语法） | [跨级备课指南](references/level-guide.md) ＋ [TRY! 方案 B 蓝图](references/try-blueprint.md) |

## 2. 备课标准流程（按方案 A / B 分流）

### 分流 1｜N5 方案 A（维护与精修）
- 维护主线 `docs/n5/v4/` 时保留六节制节奏、单文节分段解析 `breakdowns/01.json..24.json` 与 `src/domain/levels/n5/lessonGrammarMap.ts` 精确映射（106 条规则对应通用 `grammarGuide` 引擎）。
- 维护词汇书（`src/domain/vocabBook.ts`）或语法手册（`src/domain/levels/n5/grammar/ch1.ts..ch7.ts`、`src/domain/levels/n5/highlightRules.ts`）时，严格遵守**铁律 13～15**，同步更新单测并增量重合成改动句子的 SBV2 音频。

### 分流 2｜N4 / N3 / N2 方案 B（TRY! 主题大单元制）
1. **建总纲与交账表（开写 Unit 1 前必做）**：
   - 在本级目录建立真实日历验算、角色声线映射（纯 Style-Bert-VITS2 角色 ID 解耦）、陌生配角固定身份表，以及 **100% 闭环的原词库＋语法家族覆盖矩阵**。
2. **样板先行（强制闸门，详看 [TRY! 方案 B 蓝图](references/try-blueprint.md)）**：
   - 先完整制作 **Unit 1 样板单元**（Step 1 独立词包前置 50–60 词 → Step 2 情景引入篇 10–14 句＋SBV2 配音＋`breakdowns` → Step 3 语法家族 7–9 条五件套精讲＋`pairHighlights`＋3–4 题 Check＋同家族横评表 → Step 4 5 空文章文法＋JLPT 综合实战）。
   - 完成双端实学验收＋Astra `0 项 P0` 绿灯签收后，再以 **1～2 个单元为一批**扩编全册。
3. **写稿全程遵循 [备课防坑十六条铁律](references/pitfalls-and-rules.md)**：
   - 不误杀自然日语、不造伪规律、排序题强制互换测试、先修双层门禁、日历真实性、防同构防泄题、结构化 Check 零双解与三处口径一致、高亮无条件回退禁用、纯 SBV2 闭环。

## 3. 双闸门自审与签收（详看 [独立盲审与放行协议](references/review-protocol.md)）

- **闸门 A（确定性脚本 ＋ 自动化单测）**：
  - 课稿目录：`node .agents/skills/hiyori-lesson-prep/scripts/audit-curriculum.cjs --dir docs/n5/v4 --compile --ruby`（含 `--strict-coarse` 单文节分段解析校验）；
  - 结构化引擎与映射单测：`node tests/vocab-book.cjs`、`node tests/grammar-guide.cjs`、`node tests/lesson-grammar-map.cjs`（以及后续 N4 对应单测）与全量 `npm test`（含 `tests/audio.cjs` 离线清单校验）。
- **闸门 B（全新上下文只读对抗盲审・优先自有 `research` 子代理）**：
  - 默认并行拉起 2 个只读 `invoke_subagent`（`TypeName: "research"`，分别负责「内容/题目盲答」与「系统/高亮/映射 Node 内存全量扫描」），兼顾速度与独立上下文；仅在用户明确指定时才调用外部 `codex exec -m gpt-6.3-astra`。
  - **多轮闭环铁律**：每完成 1 个完整 3 课单元（3 课＋对应单元复习卷）后审校一次；修完任意 P0 后必须重新发起复审轮次确认「原 P0 闭环 ＋ 无新增回归 P0」，直到返回 **`🟢 终审通过（0 项 P0）`** 才允许放行提交。

## 4. 工程与音频硬提醒

- **纯 Style-Bert-VITS2 音频管线**：仓库已彻底清理 VOICEVOX，所有新录音统一走 `.sbv2/synth_course.py` 与 `scripts/build-audio.cjs`（`assets/voices/2/g<id>-<0..5>.mp3` 等稳定编号）。
- **改动必增量重合成**：凡修改已合成的 `examples[].jp`、`contrast.pair[]` 或课文台词，必须增量重合成、完成 240 字节帧对齐、更新对应音频清单并通过 `tests/audio.cjs`。
- **高亮边界**：严禁无条件单假名回退；`<mark>` 禁止加 `white-space: nowrap`（保持 `box-decoration-break: clone` 自然换行）；重复同形字走首处匹配，多目标用 `pairHighlights` 显式数组。

## 参考文献与工具

- [TRY! 方案 B 备课蓝图](references/try-blueprint.md) — N4 / N3 / N2 主题大单元四步闭环、N4 12 单元推荐地图与工程契约
- [N5 版本与资料索引](references/n5.md) — 现行正式版 `docs/n5/v4/` ＋ 方案 A 双引擎（独立词汇书＋81 条语法手册）
- [N4 版本与资料索引](references/n4.md) — 切换为 TRY! 方案 B（旧 `docs/n4/v2/` 等废案已彻底删除）
- [跨级备课与模板指南](references/level-guide.md) — 方案 A / 方案 B 双轨对照、四等级阶梯与旧六节制契约适用边界
- [备课防坑十六条铁律](references/pitfalls-and-rules.md) — B1～B50 经典十二条 ＋ N5 方案 A 与 Astra 四轮审校新增四条实战红线
- [独立盲审与放行协议](references/review-protocol.md) — 脚本/单测闸门 A ＋ Astra 优先跨模型盲审闸门 B ＋ 多轮 0-P0 绿灯签收
- [教案自动化质检脚本](scripts/audit-curriculum.cjs) — 选项均衡、键位校验、落卡核对、注音预检、编译/分段解析校验与日历星期验算
