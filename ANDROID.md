# hiyori 安卓版

## 安装和离线学习

将 APK 传到手机，用文件管理器打开安装。当前为个人测试版，更新时用同一台 Mac 的同一签名直接覆盖安装。卸载或清除应用数据会删除本机学习记录和下载内容。电脑和手机分别保存进度。

手机和 Mac 接入同一可信 Wi-Fi。双击项目中的「share-courses.command」，或在项目目录运行 `npm run android:share`。如 macOS 防火墙询问，允许 Node 接受本地连接。手机点右上角下载图标，输入 Mac 的 Wi-Fi IPv4 地址和 8 位配对码，按课下载。若显示多个地址，选与手机同网段的那一个。首次生成时保持应用在前台，完成后在终端按 Control+C 停止共享。

- 课程文字、练习和日中词典随安装包提供。词典扩展词条的在线发音仍需电脑。
- 音频按当前声线匹配。更换声线后重新打开下载面板补齐，已有文件会跳过。关闭面板可中止后续下载。点击已下载的课程可删除本机下载的非共用文件。
- 词卡右滑记住，左滑查看释义，再左滑标记还不熟。点击正文中的日语词可查词。
- 盲听的「锁屏连播」从当前句播放到本篇末尾，系统媒体面板可暂停和切句。
- 每日提醒默认关闭，按手机本地时间安排，系统省电策略可能延迟通知。

共享只提供课程音频，使用局域网 HTTP 和每次启动随机生成的配对码。不要将 5287 端口映射到公网。共享期间需要 Mac 上的 VOICEVOX 环境来合成缺少的片段。

## 构建

使用 Node 24、JDK 21 和 Android SDK 36。在本次配置的 Mac 上可先运行 `source ~/.hiyori-build/env`。

```sh
npm ci
npm test
npm run android:apk
```

APK 位于 `android/app/build/outputs/apk/debug/app-debug.apk`。构建脚本只收录本机已生成的课程及试听音频，其他机器重新构建时内置音频可能不同。私有词典查询音频、学习进度和合成引擎不会打包。

运行 `npm run android:sync` 后可用 `python3 -m http.server 5299 --bind 127.0.0.1 --directory dist` 预览。在有 Playwright 和 Chrome 的环境运行 `node tests/mobile-ui.cjs`。加上 `STARTER_PACK=1` 可额外验证默认声线的 N5 前两课已完整内置。
