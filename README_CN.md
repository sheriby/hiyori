<h1 align="center"><img src="assets/mark-cat.svg" width="56" alt=""> hiyori</h1>

<p align="center">从五十音到听懂动画，在故事里学日语。</p>

<p align="center">
  <a href="https://github.com/sheriby/hiyori/actions/workflows/ci.yml"><img src="https://github.com/sheriby/hiyori/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/code-Apache--2.0-316DE4" alt="Apache-2.0"></a>
  <a href="ANDROID.md"><img src="https://img.shields.io/badge/Android-7.0%2B-168572" alt="Android 7.0+"></a>
</p>

[English](README.md) · [安卓指南](ANDROID.md) · [资料来源](data/NOTICE.md)

Hiyori 是一款面向中文母语者的本地日语学习应用。从五十音起步，按 N5 到 N2 的顺序学习，共 78 课。[N5](docs/n5/v2/README.md) 包含 8 个单元、24 课、144 节。N4、N3、N2 各 18 课。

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

1. 零基础可以先学[五十音](http://127.0.0.1:5286/#kana)，也可以直接听 [N5 第一课](http://127.0.0.1:5286/#lesson/0)。
2. N5 每课有六节。[分节学](http://127.0.0.1:5286/#flash/lesson/0)的前四节学习单词、课文和语法，完成盲听与每节 8 题的小测。第五节依次阅读原文、答题、学习精讲，第六节根据提示完成 3 轮口语接话。整课测验 20 题，每三课另有 12 题单元复习。打开[课程](http://127.0.0.1:5286/#lessons)即可按单元查看进度和复习。点击课名，在目录中选择小节，或直接进入「整课单词」「课文」「整课测验」。单独练习整课词卡会保留分节学习位置。鼠标悬停高亮整词，双击查词。
3. 进入[盲听](http://127.0.0.1:5286/#listen/0)，听不懂时单独查看当前句的原文或译文。
4. 到[练习](http://127.0.0.1:5286/#practice)做听写、中文回忆和测验。拼写时输入罗马音即可转成假名。安卓默认使用内置罗马音键盘，点左下角的键盘图标可直接输入日语。完成后可以回看错题。

进度、收藏和声线设置保存在浏览器本地。请沿用同一个浏览器用户配置、主机名和端口。清除网站数据会删除本地记录。安卓端和桌面端分别保存进度。

桌面页脚或安卓右上角菜单中的「进度备份」可手动保存一份学习进度，也可恢复上一次写入前的记录。备份和原记录存放在同一设备，清除应用数据会同时删除两者。学习时长和外观等偏好独立保存。

外观默认跟随系统。桌面端点顶栏的半圆图标，安卓端打开「… → 外观」，即可选浅色、深色或恢复跟随系统。

## 词典与音频

项目自带日中词典 `lexicon/ja-zh.sqlite.gz`。桌面端首次查词会在同一目录生成 SQLite 缓存。安卓端首次查词会在应用私有目录解压约 80 MiB 的词库，之后使用系统 SQLite 只读查询。

五十音、每日一句、声线试听和 N5 全部 24 课共内置 2,769 个音频片段。五十音使用 [WEB JAPANESE BOOKS《Minimum Japanese》教材录音](https://webjapanese.com/archives/6539)（CC BY-SA），不随声线切换。领读和对话 A 默认使用四国めたん「标准」，对话 B 使用雨晴はう「标准」。升级后保留已保存的声线，可在「声线与音量」中点「恢复默认声线」并保存。更换声线、学习其他等级或查询扩展词条时，部分发音需要[本地 VOICEVOX 合成](docs/voicevox.md)。

## 安卓离线学习

安卓端通过 Capacitor 复用网页课程，内置日中词典和默认 N5 音频。安装 JDK 21 和 Android SDK 36 后，运行 `npm run android:apk` 构建调试版 APK。可直接在手机上离线学习 N5。

需要补充整课音频时，让手机和电脑连接同一可信 Wi-Fi，电脑运行 `npm run android:share`，手机输入终端显示的 IP 地址和配对码。下载完成后按 Ctrl+C 停止共享。请勿将 5287 端口暴露到公网。安装和下载步骤见[安卓指南](ANDROID.md)。

## 开发与测试

运行 `npm test` 检查课程数据、复习逻辑、罗马音转换、词典和学习统计。项目结构和浏览器测试方法见 [AGENTS.md](AGENTS.md)。

[参与贡献](CONTRIBUTING.md) · [更新日志](CHANGELOG.md) · [安全反馈](SECURITY.md) · [发布流程](docs/releases/README.md)

## 资料与署名

原创程序代码采用 [Apache-2.0](LICENSE) 许可。课程、词典、配音及插画分别适用其[署名和使用条款](NOTICE)。

- 课程和词典使用了 OpenJLPT、Tomoshi、JMdict 等资料，授权与署名见[资料来源](data/NOTICE.md)。
- VOICEVOX:四国めたん · VOICEVOX:雨晴はう · VOICEVOX:春日部つむぎ
- [插画记录](assets/illustrations.md) · [N5 封面记录](assets/n5-covers.md)
