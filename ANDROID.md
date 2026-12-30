# hiyori 安卓版

## 安装与离线学习

将 APK 传到手机，使用文件管理器打开安装。本地调试版覆盖更新时需保持同一签名；卸载或清除应用数据会删除本机学习记录与已下载音频。

> v0.2.0 起启用新版学习进度格式，旧版学习进度不自动迁移。

### 离线语音与角色声线

N5 全部 24 课、五十音、每日一句、声线试听、7 篇单元前置专题以及 N5 语法手账全部 482 条核心例句与对比句（含最新增补共 486 条 `g*-*` 音轨）均已内置默认离线音频，对应 `assets/n5-audio.json` 共 **3,390 条全量纯 Style-Bert-VITS2 音轨（100% 无损母带响度对齐、0 削波、无旧引擎残留）**：

- 五十音使用 [WEB JAPANESE BOOKS《Minimum Japanese》教材录音](https://webjapanese.com/archives/6539)（CC BY-SA），不随声线切换；
- 站内课程配音全部由开源引擎 [Style-Bert-VITS2](https://github.com/litagin02/Style-Bert-VITS2) 合成（含 CC BY-SA 4.0 许可的 [JVNV](https://huggingface.co/litagin/style_bert_vits2_jvnv) 模型），由**心羽声线统一领读词卡**，心羽、柚叶、美织、七濑学姐、星野老师与木下店长六位常驻角色均使用专属角色声线全配音。

需要补充 N4–N2 其他等级或切换其他声线的离线音频时，请让手机与 Mac 接入同一可信 Wi-Fi：

1. 在电脑端双击项目中的 `share-courses.command`，或在仓库根目录运行 `npm run android:share`（如 macOS 防火墙询问，请允许 Node 接受本地连接）；
2. 手机点击右上角下载图标，输入终端显示的 Mac 局域网 IPv4 地址和 8 位数字配对码，按课下载（若终端列出多个地址，选择与手机同网段的那一个）；
3. 已有片段会自动跳过并支持断点续传；下载完成后在电脑终端按 `Control+C` 停止共享。缺失片段需提前在 Mac 上通过 Style-Bert-VITS2（`scripts/build-audio.cjs` / `.sbv2/synth_course.py`）合成并写入 `assets/voices/` 或 `.sbv2/cache/`。

### 局域网同步、原生分享导出与离线下载安全

- **学习进度双向同步、27 项冷启原生持久化与 `FileProvider` 多格式导出（`StudyProgress`）**：在同一可信 Wi-Fi 下，可通过桌面页脚与手机右上角菜单的「进度备份」开启局域网双向同步，自动合并已学课节、FSRS 复习记录、语境采词、收藏与每日学习时长；也可一键导出学习数据，安卓端经由 `StudyProgress.exportFile` 与 Android `FileProvider` 原生安全分享/保存 **`.json`（进度备份）、`.tsv`（防公式注入 Anki 词卡）与 `.md`（个人语料库 Markdown）**。`StudyProgress` 原生托管全部 **27 项**冷启持久化键（含 `hiyori-progress-3*`、`hiyori-daily-goal`、`hiyori-shadow-gap`、`hiyori-dojo-stats`、`hiyori-kana-lab-stats` 等），切后台或退出前自动落盘，避免系统强杀丢记录。
- **严格私网白名单**：安卓端 `CourseAudio` 与 `StudyProgress` 均与桌面端保持一致，仅允许连接严格 RFC1918 私有局域网（`10.0.0.0/8`、`172.16.0.0/12`、`192.168.0.0/16`）与回环地址（`127.0.0.0/8`），拒绝公网 IP、运营商共享地址（CGNAT `100.64.0.0/10`）及链路本地地址（`169.254.0.0/16`）。请勿将 `5287` 端口映射到公网。
- **细粒度中文错误引导与 `<500ms` 即时取消**：下载面板关闭时会主动中断底层请求线程与连接，在 **500 ms 内即时取消**并保留已完成片段以便下次续传；遇到异常时会精准区分 5 类错误并给出中文排查指引：
  1. **非局域网地址**（`NON_LOCAL_HOST`）：提示核对与电脑同一 Wi-Fi 的局域网 IP；
  2. **配对码错误或缺少声线音频**（`BAD_PIN`）：提示核对终端显示的 8 位数字配对码；
  3. **局域网连接超时**（`TIMEOUT`）：提示确认同 Wi-Fi、Mac 未息屏且终端共享运行中；
  4. **存储空间不足**（`NO_SPACE`）：提示清理手机剩余空间后再续传；
  5. **用户主动取消**（`CANCELLED`）：提示已完成片段已保留，可随时继续续传。
- **离线词典与自愈重建（`OfflineDictionary`）**：APK 打包由 `scripts/android-lexicon.cjs` 生成的精简版离线日中 SQLite 词库（**39,348 词 / 4,305 汉字**，`< 14 MB` gzip，完整保留 JLPT N5–N1、高频词、全部课程词条与核心助词/助动词，并支持内嵌 10/5 态动词与形容词活用速查及汉字结构化音训反查）。首次查词时自动解压至应用免备份私有目录（`noBackupFilesDir`）并复用；更新词库时原子校验替换，若检测到 SQLite 损坏会自动清理并重新解压恢复。词典扩展词条的在线发音仍需桌面端。

### 安卓原生学习交互与无障碍体验

- **分层原生触觉反馈（`StudyFeedback`）**：尊重系统触觉反馈设置，仅使用短促原生触感常量（避免刺耳长震动），按学习动作分为三档：`light` 轻触（翻卡、揭示释义、切换影读/复读、活用特训与五十音实验室切档）、`success` 成功（记住/轻松评分、答对与结算）、`warn` 提醒（重来/还不熟与答错）。
- **影读 2.0 与锁屏连播协同（`ListeningService`）**：盲听「锁屏连播」由原生 `MediaSessionService` + `ExoPlayer` 驱动，支持在系统媒体面板暂停、恢复与切句；播放期间调节常用学习倍速（`0.75×`–`1.25×`）会通过 `PlaybackParameters` 原地平滑生效，不从头重播；切换进入**影读 2.0** 留白跟读模式时会自动调用 `yieldFocus()` 释放原生锁屏音频焦点，防止与 WebView 影读倒计时冲突。
- **词卡手势与防误触**：词卡支持右滑「记住 / 良好」、左滑翻面或标记「重来 / 还不熟」，正文点词可直接查词采句；触摸识别默认留出 24 px 系统边缘返回热区，并排除活用特训台、五十音实验室、欢迎引导、影读条、四档评分条、语法横评表、搜索框与内置键盘区域，防止误触切页。
- **TalkBack 无障碍与内置罗马音键盘**：拼写与听写题默认提供内置罗马音键盘（可随时切回系统输入法），键盘容器与全部字母键、长按连续退格键、拨音撇号、长音横杠、顿号、句号、空格、收起与切换键均配备清晰中文 `aria-label`、`aria-pressed`、`aria-controls` 与动态 `aria-hidden` 读屏语义；离线下载与提醒弹窗补齐 `aria-modal`、`aria-live="polite"`、`aria-busy` 与关闭焦点还原。长会话高频切题/切页保持 O(1) 全局监听与零孤立 DOM 滞留。
- **Android 原生返回键六级路径**：按系统返回键（或边缘手势返回）按以下优先级逐级响应，避免误退 App：
  1. 关闭顶层打开的 `<dialog>`（覆盖全部 9 个 Vue 弹窗与原生 `#downloads` 离线面板；查词弹窗处于词条详情态时先退回检索结果）；
  2. 整页查词详情态先退回检索结果；
  3. 内置罗马音键盘展开时优先收起键盘，不离开当前听写或特训题；
  4. 收起课文分段精讲面板或展开态词句速查栏；
  5. 仅在首页（`#home`）时调用 `App.minimizeApp()` 退至后台；
  6. 位于**活用特训台（`DojoView`）**、**五十音实验室（`KanaLabView`）**及课节、盲听、专题、复习等子页时，有历史栈走 `history.back()`，无历史栈优先触发页内返回并按语义父级回退（如 `#dojo → #practice`、`#kana-lab → #kana`、`#lesson → #lessons`、`#topic → #topics`）。
- **每日学习提醒**：默认关闭，按本机时间触发本地通知（系统省电策略可能导致轻微延迟）。

## 构建与验证

构建完整调试/发布版 `.apk` 需要 **Node.js 24**、**JDK 21** 和 **Android SDK 36**，并正确设置 `JAVA_HOME` 与 `ANDROID_HOME`（可选安装 `ffmpeg`，用于在 `--android` 模式下将 N5 内置音频压缩至 `< 36 MB`）。若本机未安装 JDK，执行 `node scripts/mobile-build.cjs --android` 会自动回退调用 **`ffmpeg`** 完成 27 张单课封面与首页头图裁切（完整 `.apk` 编译仍需 JDK 21 + Android SDK 36）。

### 1. 构建 APK 与同步原生工程

```sh
npm ci
npm test
npm run android:sync   # 执行 node scripts/mobile-build.cjs --android && node tests/android-art.cjs && cap sync android
npm run android:apk    # 同步后调用 Gradle 构建调试版 APK
```

生成的调试版 APK 位于 `android/app/build/outputs/apk/debug/app-debug.apk`。`scripts/mobile-build.cjs` 仅按白名单与 `assets/n5-audio.json` 收录 3,390 条默认音频、五十音、每日一句、声线试听、精简离线词库（`--android`）与裁切单课封面（`android-art.css`），绝不打包本地合成缓存、合成引擎或个人学习进度。

### 2. 移动端打包网页预览与自动化回归

仅预览打包后的移动端网页层（不含原生插件）时，可按以下流程在本地启动静态预览并运行 Playwright 回归（需已安装 Chrome）：

```sh
# 终端 1：构建 dist/ 并启动本地预览（若需校验 Android 单课封面与精简词库，改用 npm run android:sync）
node scripts/mobile-build.cjs
python3 -m http.server 5299 --bind 127.0.0.1 --directory dist

# 终端 2：运行移动端全量 UI、无障碍与长会话压测
HIYORI_URL=http://127.0.0.1:5299/ npm run test:mobile
HIYORI_URL=http://127.0.0.1:5299/ npm run test:a11y -- --mobile
HIYORI_URL=http://127.0.0.1:5299/ npm run test:soak -- --mobile
```

若使用 `--android` 模式构建（`npm run android:sync`），会自动运行 `node tests/android-art.cjs`，核验全部 27 张单课裁切封面、精简离线词库体积（`2–14 MB` gzip）与 `assets/n5-audio.json` 全部 3,390 条音轨完整性；`npm run test:mobile` 中的 `tests/mobile-ui.cjs` 会按当前 **N5–N2 四级 63 课**（N5 24 课、N4 12 单元、N3 12 单元、N2 15 单元）结构校验离线音频清单，确认 N5 全部内置片段 100% 命中且零额外缓存泄漏。

### 3. 自动化验证边界（需真机 / 模拟器另行实测的原生项）

浏览器预览与上述 Playwright 套件（`test:mobile`、`test:a11y`、`test:soak`）仅覆盖网页层与浏览器 Worker 模拟；涉及以下 Android 原生能力改动时，请安装调试版 APK 到 **Android 真机或模拟器**另行验收：

- `StudyProgress` 27 项键原生持久化强杀防丢、`FileProvider` 系统分享导出（`.json`/`.tsv`/`.md`）与局域网双向同步；
- `CourseAudio` 局域网真实按课下载、断点续传、`<500ms` 取消与 5 类错误提示；
- `ListeningService` 锁屏媒体通知栏控制、后台播放、实时倍速生效与影读音频焦点切换；
- `StudyFeedback` 三档原生触觉反馈与系统状态栏/导航栏深浅色同步；
- Android 物理/手势返回键全路径表现、TalkBack 真机语音朗读体验及本地每日学习提醒通知。
