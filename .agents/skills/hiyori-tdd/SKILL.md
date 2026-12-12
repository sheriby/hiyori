---
name: hiyori-tdd
description: 开发功能、修复缺陷或修改 Hiyori 可观察行为时，先用失败断言证明问题，再实现和回归。
---

# 测试驱动开发

1. 用实际课程编号、操作顺序、视口或输入串描述期望。新功能先定义使用者能观察到的结果。
2. 选能覆盖问题的最小测试。运行并确认失败命中目标断言。依赖缺失、启动错误或无关超时需要先排除。
3. 最小化实现，重跑同一测试。通过后再重构，同时保留回归用例。若无法自动化，说明原因、替代验证与剩余风险。
4. 检查相邻行为，再跑 `npm test`。共享界面要跑桌面和移动端浏览器测试，命令见 AGENTS.md。
5. 提交中写明验证结果。不要把模拟器当作真机，也不要用已有的音频缓存证明新克隆可以播放。

| 变更 | 优先检查 |
| --- | --- |
| 课程、音频、分词 | tests/courses.cjs，编号、角色、实际媒体文件和分词覆盖 |
| 复习、统计和输入 | tests/study.cjs、tests/insights.cjs、tests/romaji-ui.cjs，跨天、撤销和输入法组合 |
| 查词 | tests/lexicon.cjs、tests/lookup-ui.cjs，完整词形、读音和释义 |
| 导航与学习布局 | tests/home-ui.cjs、tests/desktop-ui.cjs，点击后状态和真实尺寸 |
| 手机离线、手势与播放 | tests/mobile-ui.cjs 与安卓设备，覆盖下载中断、重启和缺少音频 |
| 发布流程 | tests/conventions.cjs、版本检查、干净构建和产物检查 |
