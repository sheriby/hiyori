<h1 align="center"><img src="assets/mark-cat.svg" width="56" alt=""> hiyori</h1>

<p align="center">从五十音到听懂动画，在故事里学日语。</p>

<p align="center">
  <a href="https://github.com/sheriby/hiyori/actions/workflows/ci.yml"><img src="https://github.com/sheriby/hiyori/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/code-Apache--2.0-316DE4" alt="Apache-2.0"></a>
  <a href="ANDROID.md"><img src="https://img.shields.io/badge/Android-7.0%2B-168572" alt="Android 7.0+"></a>
</p>

[English](README.md) · [安卓指南](ANDROID.md) · [更新日志](CHANGELOG.md) · [资料来源](data/NOTICE.md)

Hiyori 是一款面向中文母语者的本地日语学习应用，围绕星川高校图书室与车站前喫茶店「ほしぞら」的六位固定角色日常，全面上线 **N5–N2 四级 63 课 TRY! 体系课程**（共计 **63 课、4,741 课程词、403 条体系化语法与 137 张同族语法对比速查表**，全册零过短解析与均衡题库）。可在顶栏（桌面端）或设置菜单（安卓端）自由切换等级：

| 等级 | 故事篇章 | 课程与专题 | 体系语法与对比表 |
| --- | --- | --- | --- |
| **N5** | [《星川图书室与喫茶店》第四版](docs/n5/v4/README.md) | 24 课 · 7 个零基础前置专题 · 独立词汇书 | 81 条体系语法（7 章） |
| **N4** | [《夏日日常与星川学园祭》](docs/n4/README.md) | 12 课 · 4 套情境单元复习 · 独立词汇书 | 98 条体系语法 · 49 张同族对比表 |
| **N3** | [《晚秋读书周与冬日喫茶店》](docs/n3/README.md) | 12 课 · 4 套情境单元复习 · 独立词汇书 | 101 条体系语法 · 41 张同族对比表 |
| **N2** | [《春日书市与学年收官》](docs/n2/README.md) | 15 课 · 5 套情境单元复习 · 独立词汇书 | 123 条体系语法 · 47 张同族对比表 |

**开箱即用，数据全留本机** · 无需账号，内置 3,390 条纯 Style-Bert-VITS2 语音与 217,506 词离线日中词典；按等级与路由懒加载，冷启动核心包仅 **`0.26 MB`**（0 Vite 构建警告），全仓 52 个 Vue SFC 均 `< 900` 行。

## 应用截图

### 桌面端

| 学习首页 | 课文与词句速查 |
| --- | --- |
| ![课程进度和今日复习](docs/screenshots/desktop-home.png) | ![N5 对话与右侧词句速查](docs/screenshots/desktop-lesson.png) |

### 安卓端

| 单词卡片 | 课文对话 | 专项练习 |
| --- | --- | --- |
| ![展开释义和例句的单词卡片](docs/screenshots/android-flash.png) | ![星川高校图书室的课后对话](docs/screenshots/android-lesson.png) | ![每日巩固和 N5 专项练习](docs/screenshots/android-practice.png) |

## 核心学习能力

- **FSRS-6 间隔复习与每日目标闭环**：词卡支持四档评分（再练 / 模糊 / 记住 / 简单）与实时间隔预览、首页可点击每日目标进度环（直达复习）、7 日待复习负载预测微柱图、难词速清（`#flash/leech`）以及到期积压一键顺延。
- **活用特训台（Dojo）与全等级专项练习**：覆盖 N5–N2 的动词与形容词活用特训台（`#dojo`），持久化记录 14 态分形掌握度并支持薄弱专攻、错题重练与键位提示；配套按等级严格隔离的听写、中文回忆、薄弱项定向测验与单元复习。
- **五十音与东京标准音调实验室（Kana Lab）**：提供形近假名诊所、清浊/长音/促音/拗音最小对立听辨、平↔片假名互认，以及**真人语音东京标准音调高低诊所**（4 大调型、7 组同音异调与尾高接助词「が」辨析），四项诊所掌握度持久化记录（`#kana-lab` / `#kana-lab/pitch`）。
- **影读 2.0（Shadowing）**：盲听与课文跟读支持自适应留白倒计时、5 档实时倍速与单句循环复读，变速与留白倍率偏好自动持久化。
- **217,506 词离线词典与个人生词挖句库**：桌面 Node / Tauri、Android 原生 SQLite 与 Mobile Web Worker 四端一致；词条内嵌 10 态动词 / 5 态形容词实时活用速查表、13,108 汉字结构化音训反查、五段使役被动与罗马音 `てわいけない` 等高阶反活用，并支持东京式音调折线。阅读或查词收藏生词自动保留原句语境与音频锚点（Sentence Mining），收藏页支持检索、一键定制复习以及**一键复制 Markdown / 防公式注入 Anki TSV 跨端导出**。
- **全站罗马音秒搜与 WCAG 2.1 AA 无障碍**：课程目录、词库、语法手册、词汇书、词性指南与收藏页支持罗马音秒搜及全局 `/` 快捷键快搜；首次进入提供非阻塞起点引导；Apple HIG 双端浅/深色体验与 WCAG 对比度达标，内置「跳到正文」、全站弹窗焦点闭环与关闭还原、WAI-ARIA 方向键标签导航与屏幕阅读器实时播报。

## 开始学习

准备好 Node.js 24 和 npm，在终端运行以下命令：

```sh
git clone https://github.com/sheriby/hiyori.git
cd hiyori
npm ci
npm start
```

浏览器打开 [Hiyori](http://127.0.0.1:5286/)。桌面网页模式无需构建，词典查询与本地音频由 Node 服务直接提供。

1. 零基础可以先学[五十音](http://127.0.0.1:5286/#kana)、[五十音与音调实验室](http://127.0.0.1:5286/#kana-lab)和[单元前置专题](http://127.0.0.1:5286/#topics)，也可以直接进入 [N5 第一课](http://127.0.0.1:5286/#lesson/0) 或切换至 N4 / N3 / N2 课程。
2. 每课按分节推进：对话小节同步学习核心词、课文、分段拆解、体系语法与同族对比表，并完成盲听与小测；阅读与口语小节分别提供「先读后解」的深度阅读和三步情景接话训练。打开[课程](http://127.0.0.1:5286/#lessons)按 `/` 即可快速检索课目、词条或语法。桌面端鼠标悬停高亮整词、双击查词，触屏点击即可查词采句。
3. 进入[盲听](http://127.0.0.1:5286/#listen/0)可开启影读留白与倍速复读，听不懂时单独揭示当前句的原文或译文。
4. 到[练习](http://127.0.0.1:5286/#practice)与[活用特训台](http://127.0.0.1:5286/#dojo)进行分形变形、错题重练、听写、中文回忆与弱项测验。拼写时输入罗马音即可实时转成假名，安卓端默认提供内置罗马音键盘。

进度、收藏、语境采词、特训掌握度与声线设置保存在本机。请沿用同一个浏览器用户配置、主机名和端口；清除网站或应用数据会删除本机记录。

桌面页脚或安卓右上角菜单中的「进度备份」支持**局域网双向同步**、**进度文件导出/导入合并**以及本机快照回滚：同一 Wi-Fi 下电脑端点击「开启局域网同步」生成 8 位配对码，手机端输入电脑 IP 与配对码点击「与电脑双向同步」，两端的已学课节、FSRS 复习记录、语境采词、收藏与每日时长会自动合并（合并前自动保留「上次保存」快照）。两端均强制校验 RFC1918 私有局域网与回环地址白名单，请勿将 5287 端口暴露到公网。

外观默认跟随系统。桌面端点顶栏的外观图标，安卓端打开「… → 外观」，即可在浅色、深色与跟随系统之间切换。

## 词典与音频

项目自带 217,506 词离线日中词典 `lexicon/ja-zh.sqlite.gz`（含 13,108 汉字结构化音训信息），支持 N5–N2 高阶复合变形（如五段使役被动与罗马音 `てわいけない` 等）反查、词条内嵌 10/5 态动词与形容词活用表以及东京式音调标注。桌面端首次查词会在同一目录生成 SQLite 缓存；安卓端内置精简核心库并在首次查词时解压至应用私有目录只读查询。

五十音、每日一句、声线试听、7 篇前置专题与 N5 全部 24 课均内置默认声线音频。五十音使用 [WEB JAPANESE BOOKS《Minimum Japanese》教材录音](https://webjapanese.com/archives/6539)（CC BY-SA），不随声线切换。站内课程音频全部由开源引擎 [Style-Bert-VITS2](https://github.com/litagin02/Style-Bert-VITS2) 合成（含 CC BY-SA 4.0 许可的 [JVNV](https://huggingface.co/litagin/style_bert_vits2_jvnv) 模型），共 **3,390 条随包纯 SBV2 音轨（全量纯 SBV2 合成无旧引擎残留、100% 无损母带响度对齐、0 削波）**：由心羽声线统一领读词卡，心羽、柚叶、美织、七濑学姐、星野老师与木下店长等[六位固定角色](docs/characters.md)均使用专属角色声线配音。

## 安卓与桌面原生应用

### Tauri v2 桌面端

项目内置基于 Tauri v2 的原生桌面壳（`src-tauri/`），无需先启动 `server.cjs`，即可在独立窗口中离线使用 N5–N2 全部课程、32 kbps N5 语音、离线 SQLite 词典与 5287 私网局域网双向同步，支持 macOS（Apple Silicon / Intel）、Windows 与 Linux 全平台，并提供窗口尺寸/位置防抖持久化、原生系统菜单以及 `.json` / `.tsv` / `.md` 原子安全导出。准备好 Rust 工具链（`rustc` / `cargo`）和对应平台构建工具（macOS 需 Xcode Command Line Tools，可选装 `ffmpeg` 压缩语音）后运行：

```sh
npm run desktop:dev    # 启动桌面开发窗口（热重载）
npm run desktop:build  # 打包当前平台独立安装包（macOS 为 Hiyori.app 与 .dmg）
```

推送版本标签发版时，GitHub Actions 会自动并行构建 Android APK 与全平台桌面安装包并汇总发布到 Release；日常也可在 Actions 中手动触发 `Desktop App` 工作流构建四平台测试包。

### 安卓离线学习

安卓端通过 Capacitor 复用网页课程，内置精简离线 SQLite 词库（39,348 词 / 4,305 汉字）、默认 N5 音频、27 项冷启原生持久化键、`FileProvider` `.json`/`.tsv`/`.md` 安全分享导出与内置罗马音键盘。安装 JDK 21 和 Android SDK 36 后，运行 `npm run android:apk` 构建调试版 APK，即可直接在手机上离线学习；无 JDK 环境下运行 `node scripts/mobile-build.cjs --android` 可自动回退 `ffmpeg` 完成封面切图。

需要补充整课音频时，让手机和电脑连接同一可信 Wi-Fi，电脑运行 `npm run android:share`，手机输入终端显示的局域网 IP 地址和配对码。下载完成后按 Ctrl+C 停止共享，请勿将 5287 端口暴露到公网。详细步骤见[安卓指南](ANDROID.md)。

## 开发与验证

主要校验与构建命令如下（项目架构与详细测试约定见 [docs/architecture.md](docs/architecture.md) 与 [AGENTS.md](AGENTS.md)）：

| 命令 | 说明 |
| --- | --- |
| `npm test` | 类型检查、核心构建与 36 项单元测试（课程数据、FSRS 复习、活用道场、五十音与音调诊所、语境采词、同步、词典、音调、架构与 Tauri 校验） |
| `npm run build:web` | 生产构建桌面 Web 产物（`dist-web/`） |
| `npm run test:bundle` | 校验首屏分包体积红线（`< 1.8 MB`，当前核心包 `0.26 MB`）、异步分包完整性与 0 Vite 警告 |
| `npm run test:desktop` | 桌面端 Playwright 端到端 UI 与无障碍回归（需先启动本地服务） |
| `npm run test:mobile` | 移动端打包网页 Playwright 回归（含触屏交互、双色与无障碍校验） |
| `npm run test:a11y` | 专项 WCAG 2.1 AA 无障碍回归（跳过导航、弹窗焦点闭环、方向键标签与实时播报） |
| `npm run test:soak` | 长会话稳定性与内存 / DOM / 事件监听器泄漏压测 |

[参与贡献](CONTRIBUTING.md) · [更新日志](CHANGELOG.md) · [安全反馈](SECURITY.md) · [发布流程](docs/releases/README.md)

## 资料与署名

原创程序代码采用 [Apache-2.0](LICENSE) 许可。课程、词典、配音及插画分别适用其[署名和使用条款](NOTICE)。

- 课程和词典使用了 OpenJLPT、Tomoshi、JMdict 等资料，授权与署名见[资料来源](data/NOTICE.md)。
- 站内课程配音全部使用 [Style-Bert-VITS2](https://github.com/litagin02/Style-Bert-VITS2)（含 CC BY-SA 4.0 许可的 JVNV 语音模型）。
- [插画记录](assets/illustrations.md) · [N5 美术记录](assets/n5-v3-art.md) · [角色设定](docs/characters.md)
