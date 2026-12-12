# 发布维护

日常提交触发 CI。只有推送匹配 `v*` 的标签才触发发布。版本格式、注释标签、说明和验证步骤见[发版技能](../../.agents/skills/hiyori-release/SKILL.md)和[说明模板](TEMPLATE.md)。

## 手动构建

在 Actions → Android APK 选择 main 运行，或执行 `gh workflow run android-apk.yml --ref main`。从该次运行的 `hiyori-android` 下载签名 APK 和 SHA256SUMS。产物保留 7 天，公开仓库的产物可供已登录的用户下载。此流程没有仓库写权限，不创建标签或 Release。

## 首次签名

在 GitHub 仓库的 Environments 中创建 `release`，仅允许 main 分支和 v* 标签，按需配置审批人。维护者在受控设备上生成并离线备份长期使用的 Android 签名密钥，不要提交密钥或将密码放在命令行中。设置以下环境机密。

| 名称 | 值 |
| --- | --- |
| ANDROID_KEYSTORE_BASE64 | 密钥库文件的 Base64 编码 |
| ANDROID_STORE_PASSWORD | 密钥库密码 |
| ANDROID_KEY_ALIAS | 签名条目的别名 |
| ANDROID_KEY_PASSWORD | 签名条目的密码 |

CI 验证版本文件、标签与 main 的关系，构建未签名 APK，使用 Android SDK 的 apksigner 签名并校验，再上传 APK 和 SHA256SUMS。手动构建与发版都用 `scripts/sign-apk.sh` 核对公开证书指纹。指纹不符或缺少机密时会停止发布。测试版使用 `-beta.N` 后缀。

调试版与正式版的签名不同，无法直接覆盖安装。卸载会清除本机学习记录和下载内容。正式发布后应一直使用相同的签名密钥。
