# 参与 Hiyori

欢迎提交课程纠错、可复现的缺陷和功能建议。讨论和提交信息优先使用中文。安装步骤见 [README_CN.md](README_CN.md)。

## 课程纠错

请附等级、课号、小节、原句、建议与依据。发音问题请补充声线与播放位置。使用原创例句或允许再分发的资料，记录来源和授权。请勿上传教材扫描件、受限音频或私人学习记录。

## 提交改动

1. 从 main 创建分支。每次聚焦一个问题，保留词条、音频与既有学习进度之间的索引关系。
2. 按 [TDD 流程](.agents/skills/hiyori-tdd/SKILL.md)先写能复现问题的断言，确认失败后修复。纯文档改动可检查链接与命令。
3. 运行 `npm test`。界面改动按 [AGENTS.md](AGENTS.md) 运行浏览器回归，附关键界面的前后对比。
4. 采用 [提交规范](.agents/skills/hiyori-commit-message/SKILL.md)，例如 `fix(lookup): 修复假名标注被拆开时的整词查询`。用 `npm run check:commits` 校验最新一笔。
5. 在 PR 中说明原因、影响、验证步骤和未验证的场景。不要附带签名文件、私有缓存或本地配置。

原创代码采用 [Apache-2.0](LICENSE)。数据和素材分别见 [NOTICE](NOTICE) 与 [课程署名](data/NOTICE.md)。提交前请确认你有权按适用条款贡献相关内容。
