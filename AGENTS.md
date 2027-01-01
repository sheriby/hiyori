# Hiyori 开发指南

本文件适用于仓库根目录及其子目录。与用户沟通时默认使用简体中文。按功能拆分提交，同一功能的布局微调尽量放在一起。提交前检查工作区，只暂存本次任务相关改动。

## 从哪里开始

- [README_CN.md](README_CN.md) 和 [README.md](README.md) 面向使用者。启动方式、依赖或功能范围变化时同步更新两个版本。安卓安装和音频下载细节见 [ANDROID.md](ANDROID.md)。
- `core/` 放共享 TypeScript 模块。启动桌面服务和构建安卓时由 esbuild 生成 `data/core.js`，并从 n4.js、advanced.js 生成按等级解析的 `data/levels.js`。开发中修改后运行 `npm run build:core` 再刷新。类型检查用 `npm run typecheck`，不要提交生成文件。
- 桌面端由 `server.cjs` 提供本地服务。`index.html` 按顺序加载普通脚本，`app.js` 负责哈希路由、渲染、进度和播放。新增脚本时检查加载顺序和服务端静态文件白名单。
- `style.css` 是基础样式，`data/desktop.css` 放桌面专用规则。`data/mobile.css` 和 `data/touch.js` 也会加载到浏览器中。区分窄屏网页和 Capacitor 环境。
- `mobile/` 保存安卓交互和样式，`android/` 是原生工程。`scripts/mobile-build.cjs` 每次会重建 `dist/`，应修改源文件并重新构建。新增图片或其他资源时检查打包清单。
- `data/` 包含分级课程、分节计划、练习和复习逻辑。调整词条、语法、课文顺序前，核对跨文件索引、音频编号、收藏和旧进度的对应关系。
- `data/lexicon.js` 负责词典界面，`scripts/search.cjs` 负责查询。桌面端使用 Node SQLite，安卓端通过 OfflineDictionary 插件调用系统 SQLite，打包网页预览使用 `mobile/lookup-worker.js`。固定语句在 `scripts/lookup.cjs`，变更后重新构建 APK。修改查询逻辑时验证两端。
- `scripts/voice-data.cjs` 负责音频编号、文本和缓存键，`scripts/build-audio.cjs` 调用 `.sbv2/synth_course.py`（Style-Bert-VITS2）批量合成。调整发音时一起检查 `.sbv2/cache/` 命中、疑问句语调和现有 MP3 回退路径。

## 保留学习体验

- App 单一内容页直接使用页面底色，避免整屏大卡片和说明文字层层套框。保留有分组、交互或状态含义的边界。检查浅色和深色、展开和答题后的界面，并主动排查其他页面的同类问题。

- App 全局隐藏横向和纵向滚动条，保留滑动、滚轮和键盘滚动。新页面、列表和弹窗沿用这一规则，桌面端保留原有滚动条。

- 答对、答错的反馈区只使用一层状态底色。例句、译文和用法说明保持透明，避免嵌套深色或白色卡片。验证切页动画时检查过渡期间是否出现横向滚动条。

- 修改课程、学习流程和共享界面时同时考虑 PC 与手机。优先保留两端原有布局和操作习惯，用同一份课程数据分别验证。审稿版需在两端实际加载新稿，普通版回归不能代替新稿检查。

- 外观默认跟随系统。颜色使用 `data/theme.css` 的语义变量，保留浅色回退值。覆盖两种外观和系统切换。优先用清晰布局表达层级，避免重复标题、等级和操作说明。选择器沿用应用内控件。
- 桌面顶栏固定，切页避免横向跳动。浏览页可自然滚动，学习页尽量在一屏内完成操作。长课文与右侧速查可独立滚动。词卡按钮紧随内容。
- 日语学习文本复用现有分词和查词渲染，桌面悬停高亮整词、双击查词，触屏点击查词。保留假名标注、键盘操作和输入法组合输入。
- 词卡允许直接选择“记住了”。课文和盲听由用户启动播放，盲听只揭示当前句。尊重已选声线、音量和词卡自动朗读设置。
- 学习进度、等级、声线和自动朗读的存储键统一使用 `hiyori-*` 前缀。浏览器测试使用独立上下文，避免改动用户学习记录。
- 不提交本地引擎、合成缓存、解压后的词典、打包产物或个人配置。课程和音频来源见 [data/NOTICE.md](data/NOTICE.md)。

## 验证

使用 Node.js 24。首次运行用 `npm ci` 安装依赖。根据改动选择测试，并在交付时说明实际运行的项目和未覆盖的环境。

```sh
npm test
npm start
```

`npm test` 覆盖课程、学习逻辑、词典和统计。桌面浏览器测试需要本地服务和 Chrome。Playwright 已列为开发依赖。在另一个终端运行以下命令。

```sh
HIYORI_URL=http://127.0.0.1:5286/ npm run test:desktop
```

检查桌面布局时可对照 1280 × 720 和 1440 × 900，覆盖长词、展开译文、答错和空列表等状态。浏览器测试会拦截部分音频请求，涉及声音的改动另行试听。

修改共享界面或安卓端时，可用以下命令预览打包后的网页。

```sh
node scripts/mobile-build.cjs
python3 -m http.server 5299 --bind 127.0.0.1 --directory dist
```

在另一个终端运行以下测试。

```sh
HIYORI_URL=http://127.0.0.1:5299/ npm run test:mobile
```

浏览器预览只覆盖网页层。涉及原生通知、锁屏播放、系统返回键或下载存储时，另用安卓设备或模拟器验证。音频共享限可信局域网，避免公开配对码和私人查词记录。

## 项目工作流

- 编写、改写或审校课程时，先通读全系列唯一角色与世界观基准 [星川高校角色与世界观圣经](docs/characters.md) 严防 OOC 与跑偏，并使用 [日和备课](.agents/skills/hiyori-lesson-prep/SKILL.md) 按课节核对教学顺序、题目依据、接话信息与编译产物。
- 设计、调整或审校双端界面与深色样式时，优先遵循 [Expressive Airy Bento 设计与审查体系](.agents/skills/expressive-airy-bento/SKILL.md)（浅色干净亮白 + 深色纯正中性深灰 + 零 `backdrop-filter` / 零布局动画 + 9px 零断档振假名 + 48dp 隐形热区），并配合 [Apple 风格 UI 验收](.agents/skills/hiyori-apple-ui/SKILL.md) 完成双端浅/深色实拍目视核查与 `tests/ui-redlines.cjs` 门禁。
- 变更行为前参考 [测试驱动开发](.agents/skills/hiyori-tdd/SKILL.md)，先确认目标断言失败，再实现与回归。
- 每次提交前参考 [提交信息](.agents/skills/hiyori-commit-message/SKILL.md)，按功能划分提交并写明验证边界。
- 准备版本时参考 [发布流程](.agents/skills/hiyori-release/SKILL.md)。代码推送与公开发版分别处理。
