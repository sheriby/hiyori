<h1 align="center"><img src="assets/mark-cat.svg" width="56" alt=""> hiyori</h1>

<p align="center">从五十音到听懂动画，在故事里学日语。</p>

<p align="center">
  <a href="https://github.com/sheriby/hiyori/actions/workflows/ci.yml"><img src="https://github.com/sheriby/hiyori/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/code-Apache--2.0-316DE4" alt="Apache-2.0"></a>
  <a href="ANDROID.md"><img src="https://img.shields.io/badge/Android-7.0%2B-168572" alt="Android 7.0+"></a>
</p>

[English](README.md) · [安卓指南](ANDROID.md) · [资料来源](data/NOTICE.md)

Hiyori 是一款面向中文母语者的本地日语学习应用。当前版本涵盖 **[N5《星川图书室与喫茶店》第四版](docs/n5/v4/README.md)**（轻主线 24 课、7 个零基础前置专题、独立词汇书与 7 章 81 条体系化语法手册），可在顶栏（桌面端）或设置菜单（安卓端）自由切换等级；N4 / N3 / N2 正在按 TRY! 主题大单元制（方案 B）重新编排，待样板验收后陆续接入。

**N5 开箱即用** · 默认声线和离线词典随项目提供。无需账号，学习进度保存在本机。

## 应用截图

### 桌面端

| 学习首页 | 课文与词句速查 |
| --- | --- |
| ![课程进度和今日复习](docs/screenshots/desktop-home.png) | ![N5 对话与右侧词句速查](docs/screenshots/desktop-lesson.png) |

### 安卓端

| 单词卡片 | 课文对话 | 专项练习 |
| --- | --- | --- |
| ![展开释义和例句的单词卡片](docs/screenshots/android-flash.png) | ![凛和美绪的晨间对话](docs/screenshots/android-lesson.png) | ![每日巩固和 N5 专项练习](docs/screenshots/android-practice.png) |

## 开始学习

准备好 Node.js 24 和 npm，在终端运行以下命令。

```sh
git clone https://github.com/sheriby/hiyori.git
cd hiyori
npm ci
npm start
```

浏览器打开 [Hiyori](http://127.0.0.1:5286/)。桌面端无需构建。词典查询和音频请求由本地 Node 服务处理。

1. 零基础可以先学[五十音](http://127.0.0.1:5286/#kana)与[单元前置专题](http://127.0.0.1:5286/#topics)，也可以直接听 [N5 第一课](http://127.0.0.1:5286/#lesson/0)。
2. N5 每课有六节。[分节学](http://127.0.0.1:5286/#flash/lesson/0)的前四节学习单词、课文和语法，完成盲听与每节 8 题的小测。第五节先读原文并完成 3 题阅读理解，提交后解锁全文对照译文、证据拆解与排错精讲；第六节走「先开口试说 → 三选一辨析 → 选后精讲与换词练」三步口语训练。整课测验 20 题，每三课另有 12 题独立情境单元复习。打开[课程](http://127.0.0.1:5286/#lessons)即可按单元查看前置专题、进度和复习。点击课名，在目录中选择小节，或直接进入「整课单词」「课文」「整课测验」。单独练习整课词卡会保留分节学习位置。鼠标悬停高亮整词，双击查词。
3. 进入[盲听](http://127.0.0.1:5286/#listen/0)，听不懂时单独查看当前句的原文或译文。
4. 到[练习](http://127.0.0.1:5286/#practice)做听写、中文回忆和测验。拼写时输入罗马音即可转成假名。安卓默认使用内置罗马音键盘，点左下角的键盘图标可直接输入日语。完成后可以回看错题。

进度、收藏和声线设置保存在本机。请沿用同一个浏览器用户配置、主机名和端口。清除网站或应用数据会删除本机记录。

桌面页脚或安卓右上角菜单中的「进度备份」支持**局域网双向同步**、**进度文件导出/导入合并**以及本机快照回滚：同一 Wi-Fi 下电脑端点击「开启局域网同步」生成 8 位配对码，手机端输入电脑 IP 与配对码点击「与电脑双向同步」，两端的已学课节、FSRS 复习记录、收藏与每日时长会自动智能合并（合并前自动保留「上次保存」快照）。请勿将 5287 端口暴露到公网。

外观默认跟随系统。桌面端点顶栏的半圆图标，安卓端打开「… → 外观」，即可选浅色、深色或恢复跟随系统。

## 词典与音频

项目自带日中词典 `lexicon/ja-zh.sqlite.gz`。桌面端首次查词会在同一目录生成 SQLite 缓存。安卓端首次查词会在应用私有目录解压约 80 MiB 的词库，之后使用系统 SQLite 只读查询。

五十音、每日一句、声线试听、7 篇前置专题与 N5 全部 24 课均内置默认声线音频。五十音使用 [WEB JAPANESE BOOKS《Minimum Japanese》教材录音](https://webjapanese.com/archives/6539)（CC BY-SA），不随声线切换。站内课程配音由开源引擎 [Style-Bert-VITS2](https://github.com/litagin02/Style-Bert-VITS2) 合成（含 CC BY-SA 4.0 许可的 [JVNV](https://huggingface.co/litagin/style_bert_vits2_jvnv) 模型），由柚叶统一领读词卡、例句与阅读，心羽、柚叶、七濑学姐、美织、星野老师与木下店长均使用对应角色声线。

## 安卓与桌面原生应用

### Tauri 桌面端

项目内置基于 Tauri v2 的桌面端壳子（`src-tauri/`），无需先启动 `server.cjs`，即可在独立窗口中离线使用全部课程、32 kbps N5 语音、核心离线 SQLite 词典（完整覆盖 JLPT N5–N1、高频词、课程词表、用法辨析与汉字）与 5287 局域网同步，支持 macOS（Apple Silicon / Intel）、Windows 与 Linux 全平台。准备好 Rust 工具链（`rustc` / `cargo`）和对应平台构建工具（macOS 需 Xcode Command Line Tools，可选装 `ffmpeg` 压缩语音）后运行：

```sh
npm run desktop:dev    # 启动桌面开发窗口（热重载）
npm run desktop:build  # 打包当前平台独立安装包（macOS 为 Hiyori.app 与 .dmg）
```

推送版本标签发版时，GitHub Actions 会自动并行构建 Android APK 与全平台桌面安装包并汇总发布到 Release；日常也可在 Actions 中手动触发 `Desktop App` 工作流构建四平台测试包。

### 安卓离线学习

安卓端通过 Capacitor 复用网页课程，内置日中词典和默认 N5 音频。安装 JDK 21 和 Android SDK 36 后，运行 `npm run android:apk` 构建调试版 APK。可直接在手机上离线学习 N5。

需要补充整课音频时，让手机和电脑连接同一可信 Wi-Fi，电脑运行 `npm run android:share`，手机输入终端显示的 IP 地址和配对码。下载完成后按 Ctrl+C 停止共享。请勿将 5287 端口暴露到公网。安装和下载步骤见[安卓指南](ANDROID.md)。

## 开发与测试

运行 `npm test` 检查课程数据、复习逻辑、罗马音转换、词典和学习统计。项目结构和浏览器测试方法见 [AGENTS.md](AGENTS.md)。

[参与贡献](CONTRIBUTING.md) · [更新日志](CHANGELOG.md) · [安全反馈](SECURITY.md) · [发布流程](docs/releases/README.md)

## 资料与署名

原创程序代码采用 [Apache-2.0](LICENSE) 许可。课程、词典、配音及插画分别适用其[署名和使用条款](NOTICE)。

- 课程和词典使用了 OpenJLPT、Tomoshi、JMdict 等资料，授权与署名见[资料来源](data/NOTICE.md)。
- 站内课程配音使用 [Style-Bert-VITS2](https://github.com/litagin02/Style-Bert-VITS2)（含 CC BY-SA 4.0 许可的 JVNV 语音模型）。
- [插画记录](assets/illustrations.md) · [N5 美术记录](assets/n5-v3-art.md) · [N4 美术记录](assets/n4-v2-art.md) · [角色设定](docs/characters.md)
