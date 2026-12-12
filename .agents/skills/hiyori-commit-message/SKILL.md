---
name: hiyori-commit-message
description: 在 Hiyori 拆分改动、提交、审查提交信息或写 PR 摘要时使用。
---

# 提交信息

1. 查看 `git status --short` 和 `git diff --cached`，一次只提交一个可以独立验证的改动。回归测试与修复放在一起，避免混入本机缓存、私人记录和无关格式化。
2. 标题采用 `类型(范围): 动词开头的简述`。使用中文，范围可省，建议 50 字以内，最多 72 个字符，末尾不加句号。范围可选 audio、course、review、lookup、android、desktop、release 等。
3. 类型限 feat、fix、docs、style、refactor、perf、test、build、ci、chore、revert。涉及用户可见行为时准确区分新功能与修复。
4. 复杂修改在空行后交代复现条件或动机、关键实现、影响与验证。写实测命令和结果，明确未覆盖的平台。不要把对话、个人信息或未经验证的结论写进提交。
5. 不兼容变更用 `!` 并附 `BREAKING CHANGE: 影响及迁移办法`。只有确实关联时才写 Refs、Closes 和协作者。
6. 提交后运行 `npm run check:commits` 检查最新提交，或传入 `-- 基线SHA..HEAD` 检查整组。不要为统一格式重写已发布的历史。

```text
fix(audio): 补齐默认声线的第一课对话

新克隆缺少本机合成缓存，课文首句请求返回 404。
将默认声线的课程音频纳入打包清单，排除私人词典查词记录。

在空缓存环境验证首句返回音频，并检查离线清单。
```
