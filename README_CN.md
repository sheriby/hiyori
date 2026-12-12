# hiyori

[English](README.md) · [安卓指南](ANDROID.md) · [资料来源](data/NOTICE.md)

Hiyori 是一款面向中文母语者的本地日语学习应用。从五十音起步，按 N5 到 N2 的顺序学习，每个等级 18 课。目前 N5 的内容最完整，包含 108 个场景、840 句日语。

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

准备好 Node.js 24 和 npm，在项目根目录运行以下命令。

```sh
npm ci
npm start
```

浏览器打开 [Hiyori](http://127.0.0.1:5286/)。桌面端无需构建。词典查询和音频请求由本地 Node 服务处理。

1. 零基础可以先学[五十音](http://127.0.0.1:5286/#kana)，也可以直接听 [N5 第一课](http://127.0.0.1:5286/#lesson/0)。
2. 分节学单词和语法，再回到课文看用法。鼠标悬停高亮整词，双击查词。
3. 进入[盲听](http://127.0.0.1:5286/#listen/0)，听不懂时单独查看当前句的原文或译文。
4. 到[练习](http://127.0.0.1:5286/#practice)做听写、中文回忆和测验。拼写时输入罗马音即可转成假名，完成后可以回看错题。

进度、收藏和声线设置保存在浏览器本地。请沿用同一个浏览器用户配置、主机名和端口。清除网站数据会删除本地记录。安卓端和桌面端分别保存进度。

## 词典与音频

项目自带日中词典 `lexicon/ja-zh.sqlite.gz`。桌面端首次查词会在同一目录生成 SQLite 缓存。

`assets/voices/` 中已有的 MP3 可以直接播放。不同声线的音频覆盖范围有所差异。缺少的片段需要本地 VOICEVOX 按需合成，仓库不包含引擎、声线模型和生成缓存。

当前合成脚本使用 macOS 的 CPU 推理。它需要安装了 NumPy 和 `voicevox_core` 的 `.voicevox/bin/python`，以及放在 `.voicevox/` 下的 VOICEVOX ONNX Runtime 动态库、Open JTalk 1.11 词典和模型 `0.vvm`、`5.vvm`。编码还需要 `lame`。具体路径见[合成脚本](scripts/word-voice.py)，生成的音频保存在 `.voicevox/cache/`。

## 安卓离线学习

安卓端通过 Capacitor 复用网页课程，内置离线词典。安装 JDK 21 和 Android SDK 36 后，运行 `npm run android:apk` 构建调试版 APK。构建脚本会从本机合成缓存中收录符合条件的课程音频，内置音频范围取决于构建机器。

需要补充整课音频时，让手机和电脑连接同一可信 Wi-Fi，电脑运行 `npm run android:share`，手机输入终端显示的 IP 地址和配对码。下载完成后按 Ctrl+C 停止共享。请勿将 5287 端口暴露到公网。安装和下载步骤见[安卓指南](ANDROID.md)。

## 开发与测试

运行 `npm test` 检查课程数据、复习逻辑、罗马音转换、词典和学习统计。项目结构和浏览器测试方法见 [AGENTS.md](AGENTS.md)。

## 资料与署名

- 课程和词典使用了 OpenJLPT、Tomoshi、JMdict 等资料，授权与署名见[资料来源](data/NOTICE.md)。
- VOICEVOX:四国めたん · VOICEVOX:雨晴はう · VOICEVOX:春日部つむぎ
- [插画记录](assets/illustrations.md) · [N5 封面记录](assets/n5-covers.md)
