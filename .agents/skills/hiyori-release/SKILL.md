---
name: hiyori-release
description: 准备 Hiyori 版本、变更日志、注释标签、Android 安装包和 GitHub Release 时使用。
---

# 发布流程

- 只有明确要求发版时才更新版本、创建标签或发布。日常推送 main 只运行 CI。
- 先查看 `git status --short` 和最近的正式标签。已有正式标签时用 `git log 上一标签..HEAD` 核对范围，首次发布从当前功能与测试结果整理。按学习入口归类，说明已知限制和数据变更。
- 正式版采用 `vX.Y.Z`，测试版采用 `vX.Y.Z-beta.N`。用 `npm version 版本号 --no-git-tag-version` 同步 npm 两份文件，在 android/app/build.gradle 更新 versionName 并递增 versionCode。
- 维护 CHANGELOG.md，按 docs/releases/TEMPLATE.md 创建 docs/releases/标签.md。写清 APK 签名及升级条件、音频范围、桌面依赖、破坏性变更和实测范围。
- 在干净环境跑 `npm ci`、`npm test`、浏览器回归、`npm run android:apk` 和 `npm run check:release -- 标签`。核对签名密钥可用、下载文件名和 GitHub Actions 配置。签名材料不得入库。
- 只提交版本文件、变更日志与说明，标题采用 `chore(release): 更新 vX.Y.Z 版本与发布说明`。确认 main 的 CI 通过和工作区干净。
- 在推送标签前核对目标提交、版本、说明和产物，并确认发布授权涵盖该版本。用 `git tag -a vX.Y.Z -m "vX.Y.Z: 一句话概述"` 创建注释标签，仅推送该标签。禁止移动已发布的标签。
- 追踪 release 工作流至完成，核对 Release 状态、APK、SHA-256、安装和离线播放。失败时核对原因，避免重复发布。
