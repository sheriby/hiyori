---
name: hiyori-apple-ui
description: Design, refine, and visually audit Hiyori's desktop and mobile interfaces to an Apple HIG native-app standard (especially crisp iOS-like mobile study surfaces, topics, reading, speaking, dialogues, and dark mode). Use whenever modifying UI layout, CSS, themes, topic/lesson rendering, mobile views, or conducting visual polish and UI reviews in Hiyori.
---

# Hiyori Apple 风格双端 UI 设计与实拍验收

本技能确保日和（Hiyori）的**手机端与桌面端界面始终像精致的 Apple 原生 App**，杜绝“网页教辅感”与只看单测绿灯却没看真实画面的返工。

## 1. 核心原则（写样式前必守）

1. **手机端原生质感优先**：单一内容页直接使用页面底色，禁止整屏大卡片与说明文字层层套框；全局隐藏滚动条并保留顺滑触摸滚动；保留呼吸留白与清晰字号阶梯。
2. **拒绝照搬 Markdown 网页**：绝不把教案表格/长列表原样渲染成网页教辅——按教学语义映射为原生控件（词砖网格、单行横向时间轴、带左细竖条的柔和浅蓝规则块、可折叠举例、行内带假名大触控读音芯片）。
3. **每屏只有一个视觉焦点**：
   - 手机顶栏只做轻定位（课号/课节），绝不与正文带假名主标题重复，主标题允许双行不粗暴省略号截断；
   - 同一操作引导全屏只说一次；辅助入口（如目录专题条）视觉退居正式课程之后；
   - 切节控件与播放器上一句/下一句箭头必须有明确文字或形态区分。
4. **原生级微交互与即达反馈**：
   - 有效触控热区 ≥ 40×40px（小图标用外扩透明伪元素补足热区）；
   - 勾选答案等局部状态变更严禁整页 `render()` 导致滚回顶部；
   - 答题后核心价值区（参考音频、精讲、换词练）必须首屏可见（压缩未选项＋平滑滚入视口）；
   - 反馈状态色语义唯一（答对纯绿系、答错纯红系，绝不绿底配蓝框；且只用一层状态底色，内部例句与译文保持透明）。
5. **双端布局与深色模式一等公民**：
   - 桌面端无右侧辅栏时必须单列居中（注意 `#app .lesson-sheet .sheet-body` 的 CSS 优先级覆盖陷阱）；
   - 颜色一律走 `data/theme.css` 语义变量并留浅色回退；深色模式底部栏跟随 `--surface`（绝不露纯黑 `--canvas` 贴片），假名注音与教学辅文保持高可读亮度。

> 完整组件映射规范、高频反例清单与自查表见 [Apple HIG 细节规范与避坑清单](references/apple-hig-checklist.md)。

## 2. 强制双闸门验收流程（改完 UI 提交前必跑）

### 闸门 1：自动化 DOM 体检＋多视角实拍
修改共享或手机端界面后，先 `node scripts/mobile-build.cjs` 重建 `dist/`，再运行本技能内置审计脚本：

```sh
node .agents/skills/hiyori-apple-ui/scripts/capture-ui-audit.cjs --out /tmp/hiyori-ui-audit
```

脚本会在 **手机 390×844（浅色＋深色）** 与 **桌面 1440×900** 下自动核查：
- 零横向溢出、桌面无侧栏专题居中宽度、专题速练点选不跳顶、称谓/阅读/接话核心结构；
- 并输出全组高保真实拍截图供目视检查。

### 闸门 2：肉眼逐张审图（禁止跳过）
用 `read_file` 亲自查看本次改动涉及的**浅色＋深色、展开前＋答题后、长标题＋长句子**真实截图，逐条对照 [Apple HIG 细节规范与避坑清单](references/apple-hig-checklist.md) 确认：
1. 是否有网页教辅感、套框过重、无意义大片空白或标题截断；
2. 是否有重复引导、语义打架的颜色、难点的迷你按钮或深色可读性问题；
3. 若本次改动涉及多页视觉重构，向用户交付时优先生成并排「修改前 / 修改后」对比图集。

完成双闸门后，再运行仓库全套 `npm test`、`test:desktop`、`test:mobile`（注明未覆盖的真机安卓边界）。

## 参考文献与工具

- [Apple HIG 细节规范与避坑清单](references/apple-hig-checklist.md) — 手机/桌面组件设计模式、深色对比度红线与历史真实踩坑案例
- [双端实拍与 DOM 体检脚本](scripts/capture-ui-audit.cjs) — 一键截图＋自动化布局/交互健康度检查
