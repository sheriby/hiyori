---
name: expressive-airy-bento
description: >-
  Expressive Airy Bento（清透轻盈现代平面）跨应用 UI/UX 设计与审查体系，融合
  干净通透浅色亮白与纯正中性深灰分层、零开销清透空气光感、克制版式秩序、
  弹簧空间动效与 Android WebView 60–120fps 渲染性能红线。
  适用于需要高审美温度、保留手绘/角色陪伴、拒绝性冷淡极简、拒绝拟物风、
  拒绝花哨脏色块与点击圆角抽风的 Android / Web 消费级应用设计、重构与实机审查。
---

# Expressive Airy Bento 设计与审查指南

本技能定义了一套**经真实手机端验证、零拟物、零性能负担、兼顾干净清爽与情感温度**的现代平面设计体系，适用于 Android（Capacitor / WebView / 原生）、Web 及跨端消费级应用（学习伴学、效率工具、内容阅读、媒体播放、生活记录等）。

核心公式：**浅色干净亮白 + 深色纯正中性灰打底 + 局部柔光点缀造清透感 + 尊重原画与直觉版式 + 空间阻尼弹簧 + Android WebView 120fps 零卡顿**。

---

## 一、明确红线（绝对不要什么）

在设计、写代码或审查任何界面时，以下六条为不可触碰的否决项：

| 禁区 | 典型反例（出现即不合格） | 正确替代方向 |
| :--- | :--- | :--- |
| **1. 性冷淡白开水极简** | 把首页拍扁成黑白表格、以“内容为王/克制”为名砍掉品牌色温、看板娘立绘、晴空/夜空插画或精致手绘功能图标 | 保留品牌天光氛围、角色陪伴与定制手绘图标，用干净秩序与清晰层次托举内容 |
| **2. 满屏脏底色与深色发蓝发闷** | 浅色全屏糊一层淡蓝/脏彩底（如 `#ebf3fc`）显得又灰又脏；深色强行刷成蓝靛泥底（`#0b0f1a / #182032`）；为凑小字 `4.5:1` 把轻盈晴空主按钮压成政务暗深蓝 | 浅色用**干净亮白**为主体（仅顶部天光区轻盈过渡）；深色默认用**纯正中性深灰阶梯**（`#0b0b0d → #1c1c1e → #2c2c2e → #36363a`），在中性灰内拉开清晰层级差 |
| **3. 拟物风与吃 GPU 的假高级** | 3D 凹凸按钮、金属拉丝/唱臂/纸纹堆料、滚动列表挂 `backdrop-filter: blur()`、`0.95+` 实底空跑 blur、`transition: box-shadow`、全站常驻 `will-change` | 现代干净平面 + 实底微边 + 轻克制阴影；进度条/波纹全走 GPU `transform`；长列表去重阴影并启用 `content-visibility: auto` |
| **4. 机械套用 M3/Bento 教条破坏真机体验** | 按钮/芯片点击时从圆角变成方角（Shape Morphing 抽风）；在检索列表页顶部硬塞 1+2 彩色 Bento 大色块；把底栏带字高频按钮拆成右上角 4 个无字浮球挡插画；把探头角色塞到卡片背后拦腰切掉 | 按压只做轻缩放 `scale(0.96)`，**严禁圆角方圆跳变**；列表页直接出清单不堆 Bento；大屏高频开关留拇指可达的带字底栏；立绘层级服从构图自然观感 |
| **5. 破坏性替换优质美术资产** | 把原本精致的手绘/水彩核心图标一刀切替换成千篇一律的线框小图标 | 统一线性 SVG 规范**仅用于系统导航、工具栏与常规控件**，保留核心功能手绘图标与品牌插画 |
| **6. 平台教条错配** | 给 Android App 硬套 iOS Large Title、iPadOS Sidebar、在 Android 上劫持系统左边缘返回手势 | 立足 Android 竖屏真机体验：`48dp` 隐形触控热区、避让系统手势边缘、打通 Edge-to-Edge |

---

## 二、四大核心参考手册索引

按任务按需读取 `references/` 下的专项规范（Progressive Disclosure）：

1. **色彩、清爽明暗分层与对比度准则** → 见 [tokens-and-palettes.md](./references/tokens-and-palettes.md)
   - 浅色**纯净亮白基底 + 局部晴空光晕**，深色**纯正中性深灰 5 阶分层**（杜绝脏蓝底与发闷蓝靛暗色）。
   - 区分正文小字对比度（严格 `≥ 4.5:1`）与大号主按钮视觉通透感，不再把轻盈主按钮逼成政务深蓝。
   - 零 `backdrop-filter` 实底卡片与克制阴影配方。
2. **版式秩序、图标边界、角色构图与 CJK 振假名** → 见 [components-and-bento.md](./references/components-and-bento.md)
   - 严格划清**首页/总览 vs 检索列表页**边界（严禁列表页硬塞 Bento 色块）。
   - 大屏拇指可达性原则（带中文短标签的紧凑底栏优于右上角无字浮球堆砌）。
   - 系统 SVG 图标统一规范 vs 定制手绘资产保护规则；伴学角色探头前层/后层构图准则。
   - 中日混排振假名精准 **`9px`** 绕过中文区 Chrome 12px 锁死且正文零断档配方、同心圆角与 `48dp` 热区外扩。
3. **空间弹簧物理与 Android WebView 120fps 性能红线** → 见 [motion-and-performance.md](./references/motion-and-performance.md)
   - 3 条标准运动曲线（严格限定空间位移/滑块/弹窗，**明确禁止按钮点击圆角方圆跳变**）。
   - Android 10+ 边缘手势避让、Bottom Sheet 防漏缝裙边与 Chromium WebView 零掉帧渲染纪律。
4. **6 维度实机审查清单与自动化检测** → 见 [audit-checklist.md](./references/audit-checklist.md)
   - 6 维度 10 分制评审表、P0/P1/P2 严重度判据、源码正则扫描脚本与标准审查报告模板。

---

## 三、三大标准执行工作流

### 工作流 A｜从零设计并实现新应用 / 新页面
1. **定色盘与层级**：读取 [tokens-and-palettes.md](./references/tokens-and-palettes.md)，浅色保持干净亮白基底，深色采用纯正中性深灰分层，只在品牌主按钮、焦点状态与顶部氛围区克制注入主题色。
2. **定信息架构与版式**：读取 [components-and-bento.md](./references/components-and-bento.md)，首页/总览可做轻盈分区卡片，词典/文法/记录等检索页保持「顶栏 + 轻筛选条 + 直接内容流」，严禁硬插 Bento 大色块。
3. **定动效与 WebView 性能**：读取 [motion-and-performance.md](./references/motion-and-performance.md)，接入 3 条标准曲线与轻压 `scale(0.96)`，严禁点击圆角形变，严禁在滚动区写 `backdrop-filter` 或 `transition: box-shadow`。
4. **真机验收**：对照 [audit-checklist.md](./references/audit-checklist.md) 完成源码扫描 + 浅/深色手机竖屏真机（或移动端视口）核验，确保 **0 P0** 且肉眼观感干净耐看。

### 工作流 B｜重构升级存量项目（先保美观底子，再提工程上限）
重构存量应用时，**优先保留用户原本喜欢的视觉气质、配色明亮度、手绘图标与顺手布局**，严禁打着“体系升级”的旗号大拆大改把页面改丑：
1. **Phase 1 · 零视觉破坏的性能清障**：先清零滚动区与实底 `backdrop-filter`、`transition: box-shadow`、进度条/波纹改纯 GPU `transform`、长列表去重阴影加 `content-visibility: auto`、清理滥用的常驻 `will-change`。
2. **Phase 2 · 真 Bug 与手感硬修复**：修复文字重复渲染、引导气泡同屏打架、小屏底部按钮截断、Android 原生手势冲突、Sheet 底部露缝；用透明 `::after` 补齐 `< 44px` 按钮的 `48dp` 触控热区（不撑大外观）。
3. **Phase 3 · 细节工艺抛光**：统一系统 UI 图标线宽与选中态（不碰手绘插画资产）、清理明显低对比度的小字与深色糊成一团的控件、收口散乱动效与空态大片死白。
4. **Phase 4 · 重大布局变动先确认**：凡涉及改动首页配色基调、替换手绘图标、重构核心页底栏/顶栏或加减 Bento 模块的改动，必须以真机视觉清爽为最高标准，宁可少改也不强套教条。

### 工作流 C｜对现有应用进行严苛 UI/UX 审查
1. 完整阅读 [audit-checklist.md](./references/audit-checklist.md) 与三份参考手册。
2. **双轨取证（只读）**：结合确定性源码扫描与目标视口（Android 竖屏 `393×852` 浅/深色、`375×667` 小屏）实拍像素，**重点抓真机体验硬伤与 WebView 性能雷区**，不要为了凑字数挑刺合理设计（如中性深灰、纯净亮白底、手绘功能图标、拇指顺手的带字底栏、绕过 Chrome 12px 限制的 9px 振假名）。
3. 按 [audit-checklist.md](./references/audit-checklist.md) 输出 6 维度打分、P0/P1/P2 问题清单与克制可落地的分期建议。

---

## 四、跨项目复用说明

本技能目录 `.agents/skills/expressive-airy-bento/` 完全自包含、零业务代码耦合：
- **单仓库复用**：直接将整个 `expressive-airy-bento/` 文件夹复制到任意新项目的 `.agents/skills/` 下即可被自动发现。
- **全局跨所有仓库生效**：将其复制到 `~/.gemini/config/skills/expressive-airy-bento/`，即可在所有项目中随时唤起。
