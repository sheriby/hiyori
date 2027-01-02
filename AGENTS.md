# Hiyori 开发指南（AGENTS.md）

本文件适用于 Hiyori 仓库根目录及其子目录。与用户沟通默认使用简体中文。

- [COPY.md](COPY.md) 定义用户可见文案、术语与反馈语气。
- [GRILL.md](GRILL.md) 负责大需求开工前的需求拷打与收敛（需要时产出 `PRD.md`）。
- [LEAD.md](LEAD.md) 负责 Tier 1 / Tier 2 执行、独立审查循环、集成与交付（Tier 2 里程碑使用 `TASKS.md`）。
- [REVIEW.md](REVIEW.md) 负责独立只读对抗审查。
- [MISSIONS.md](MISSIONS.md) 提供可收敛大目标模板。
- 使用者说明见 [README_CN.md](README_CN.md) 与 [README.md](README.md)（启动方式、依赖或功能范围变更时同步更新）；安卓安装与音频下载见 [ANDROID.md](ANDROID.md)；代码布局直接读 `package.json`、`src/`、`core/`、`scripts/`、`mobile/`、`android/` 与 `src-tauri/`，历史决策见 `git log -p AGENTS.md`。

---

## Routing (正交：需求对齐 × 执行档位)

**需求清不清楚**与**执行走多重**相互独立，始终选最轻档位：

1. **需求对齐（`GRILL.md` — 适用于 T0/T1/T2 任意档位）**：
   - 仅在需求存在真实产品歧义或主观设计取舍时运行：先查代码，能不问就不问（明显最优默认直接定并一句话带过），把必须拍板的关键问题**一次性打包一轮问清**（附推荐默认）。
   - 需求清晰则跳过。跑 `GRILL.md` **绝不意味着升入 Tier 2 或新建 `PRD.md`/`TASKS.md`**（T0/T1 仅口头对齐即可开干）。

2. **执行档位（按风险与体量独立选择，与是否 Grill 无关）**：
   - **Tier 0 — Direct（默认日常开发）**：常规单目标开发（样式/文案微调、修 Bug、算法/参数调优、常规小功能或局部重构——**不卡死 1–2 文件**，跨多个关联文件也可），只要**不碰下方高危排除项**且非架构大重写。直接按 `Rules` 开发并通过 `npm run verify`；**不建 `PRD.md`/`TASKS.md`、不拉独立审查员**。
     - **高危排除项（至少 Tier 1）**：改动 `scripts/verify.cjs`、CI、lint/tsconfig、测试删减或放宽、`AGENTS.md`、`REVIEW.md`、持久化进度/同步 schema、Tauri CSP/SQL 白名单或 `server.cjs` 安全校验（涉及人类专属权限走 Proposal）。
     - **中途升档**：执行中命中高危排除项或演变为核心大重写时，切独立分支走 Tier 1。
   - **Tier 1 — Solo-Dual**：命中高危排除项、实质性核心模块大重写，或人类显式要求审查。在**独立任务分支（严禁直接写 `main`）**实现并通过 `npm run verify`，交独立只读 Reviewer 做 **1 轮审查（`REVIEW.md`）**——普通 `FIX` 修完过 `verify` 直接合入，仅高危 `FIX & RE-REVIEW` / `FIX`-escalation 触发 1 轮复审。**不建 `PRD.md`/`TASKS.md`**。
   - **Tier 2 — Full Flow（显式开启）**：0→1 新应用、大型新子系统、多阶段大里程碑或 `MISSIONS.md` 目标。**仅在人类显式开启（或先一句话征得同意）时进入**，严禁仅因跑过 `GRILL.md` 或能拆成多步就自行升入 Tier 2。

---

## Gate

唯一通用完成门禁（非零退出码即未完成，使用 Node.js 24，首次运行 `npm ci`）：

- **Command**: `npm run verify`（按序执行 `npm run build:web`、`npm test`、随机空闲端口 `server.cjs` 真实运行与安全冒烟、仓库机械规则检查；支持多 worktree 并发且忽略 `.worktrees/`）
- **提交信息检查**：`npm run check:commits`（或传入 `-- <base>..<head>`）
- **按改动范围追加对应端实测（并在交付时写明已测与未覆盖端）**：
  - 共享界面 / 桌面端：`npm start` 后在另一终端跑 `HIYORI_URL=http://127.0.0.1:5286/ npm run test:desktop`（对照 1280×720 与 1440×900，覆盖浅/深色、长词、展开译文、答错与空列表）
  - 手机网页 / 安卓共享层：`node scripts/mobile-build.cjs && python3 -m http.server 5299 --bind 127.0.0.1 --directory dist`，另一终端跑 `HIYORI_URL=http://127.0.0.1:5299/ npm run test:mobile`
  - 安卓原生 / 桌面 Tauri：`npm run android:apk`、`npm run build:desktop` 与 `src-tauri` `cargo test --lib --locked` / `cargo clippy --locked --all-targets -- -D warnings`；涉及声音、通知、锁屏播放、返回键或下载存储时须用真机/模拟器或实听补验

---

## Rules

**仅保留机器查不了的规则，硬上限 12 条**（当前 10 条，预留 2 个扩展槽）。

1. **不猜接口与现有实现**：先读源码、清单和领域文档；复用已有模块（`src/`、`core/`、`scripts/`），不重复造轮子。
2. **只做要求的事**：不加无第二使用者的抽象层、不留扩展点、不改无关文件；按功能拆分提交，只暂存本次改动。
3. **错误必须暴露**：不吞错、不写静默兜底；修根因；定位不到就补日志并报 `BLOCKED`。
4. **修缺陷先测后写**：先用能命中的失败断言证明问题（优先属性/不变量测试），再实现修复与回归。
5. **守住目录、存储与资产边界**：不在项目目录外写文件（缓存与清理后的临时目录除外）；不提交本地引擎、`.sbv2/` 合成缓存、解压词典、打包产物、密钥或个人配置；存储键统一 `hiyori-*`，测试使用独立上下文；数据与音频来源见 [data/NOTICE.md](data/NOTICE.md)。
6. **遵守文案契约**：task brief、`PRD.md`（若启用）或 [COPY.md](COPY.md) 术语表给定逐字文案时必须照抄；未给定时按 [COPY.md](COPY.md) 克制原则与模板起草，仅在语义歧义或启用独立 Writer 漏给文案时报 `BLOCKED`。
7. **保持双端与浅/深色一致体验**：修改课程、学习流程或共享界面时同步验证 PC 与手机及系统浅/深色切换；单一内容页直用页面底色，不层层套大卡片；答对/答错反馈区仅用一层状态底色；App 全局隐藏滚动条（保留滑动/滚轮/键盘滚动），桌面保留原有滚动条；审稿版须在两端加载新稿实测。
8. **尊重日语学习交互与音频习惯**：复用统一分词与查词渲染（桌面悬停整词/双击查词，触屏点击查词），保留振假名、键盘与 IME 组合；词卡允许直选“记住了”；课文与盲听由用户启动播放，盲听仅揭示当前句；尊重已选声线、音量与自动朗读设置。
9. **遵循领域专项基准**：写/改/审课程必读 [星川高校角色与世界观圣经](docs/characters.md) 与 [日和备课](.agents/skills/hiyori-lesson-prep/SKILL.md)；改双端 UI 与深色遵循 [Expressive Airy Bento](.agents/skills/expressive-airy-bento/SKILL.md) 与 [Apple 风格 UI 验收](.agents/skills/hiyori-apple-ui/SKILL.md)；发版遵循 [发布流程](.agents/skills/hiyori-release/SKILL.md)（推送代码与公开发版分离）。
10. **无兼容垫片，如实声明验证边界**：不保留版本化命名或新旧并存代码；交付时如实说明已运行测试与未覆盖端（网页预览/模拟器不冒充真机，拦截音频的浏览器测试不替代实听）。

---

## Self-Evolution & Constitutional Guardrails

- **严禁放宽检查**：禁止跳过测试、删断言、加 sleep/retry 掩盖不稳定或未经批准压制检查。
- **同类错误两次进门禁**：同一类问题导致审查 `FAIL` 两次时，开独立任务将其转化为 `scripts/verify.cjs` 或测试套件中的自动检查，并删除被取代的文字规则。
- **人类专属权限（Agent 仅可提案，绝不擅自执行）**：
  - 放宽或删除 `verify`、测试、CI 或 lint 中的任何检查项
  - 在没有等价自动检查替代的前提下，删除或弱化现有 `AGENTS.md` 规则
  - 修改 `REVIEW.md`
  - 接受超出既定产品范围的新功能
  - 签发模块/版本稳定性认证

---

## Project-Specific Review Pitfalls (Max 12)

由 Reviewer 从基线分支与 `REVIEW.md` 一并读取。格式：`改了什么 → 查什么（来源）`。

- 改 `src/` 样式或 `.vue` 模板 → 查 `tests/ui-redlines.cjs`（零 `backdrop-filter` / 零布局动画）与 `-webkit-` 前缀顺序，防止 Vite LightningCSS 丢弃标准属性（`tests/vue-architecture.cjs`）。
- 改 `src-tauri/` 配置、CSP 或桌面样式 → 查 `style-src-attr` CSP、macOS WebKit 振假名居中、顶栏固定与滚动容器，防止盲听白屏或滚动锁死（`e3020483`, `97f4c1a1`）。
- 改词条、语法、课文顺序或音频编号 → 查跨文件索引、`.sbv2/cache/` 命中、离线打包清单与既有 `hiyori-*` 学习进度兼容（`tests/course-invariants.cjs`, `tests/audio.cjs`）。
- 改查词或 SQLite 查询（`scripts/search.cjs`、`scripts/lookup.cjs`、`mobile/lookup-worker.js`）→ 查桌面 Node SQLite、安卓原生 OfflineDictionary 与离线网页 Worker 三端一致性及固定 SQL 白名单（`tests/lexicon.cjs`, `tests/desktop-tauri.cjs`）。
- 改 `server.cjs` 或 `/api/sync/*` → 查 loopback 限制、`Host`/`Origin`/`Sec-Fetch-Site` 防护、LAN PIN 限流与 WebDAV 私网/4 MB 限制，防泄露私人查词记录或配对码（`tests/sync.cjs`）。
- 改共享模块、构建脚本或资源清单 → 查 `dist-web/`、`dist-mobile-vite/` 与 `android/` 产物路径、冷启动包体预算（`tests/bundle-budget.cjs`）及不提交生成文件。

---

## Decisions No Code Holds

- **已否决（勿重做）**：不加入口语录音/跟读/麦克风权限（`RECORD_AUDIO`、`getUserMedia`、`ShadowingBar` 等由 `tests/vue-architecture.cjs` 锁死）；不恢复已退休的单体 `app.js` 或全局 `renderTick`；不引入破坏 100% TypeScript 的 `src/*.js` 或 `@ts-ignore`。
- **退出条件**：`tests/bundle-budget.cjs` 保留离线异步分包预算豁免（N4/N3/N2 课包与音调数据）直至资源格式重构；音频共享限可信局域网，不向公网暴露。
