# 发布维护

日常提交触发 CI。只有推送匹配 `v*` 的标签才触发发布。版本格式、注释标签、说明和验证步骤见[发版技能](../../.agents/skills/hiyori-release/SKILL.md)和[说明模板](TEMPLATE.md)。

## 首次签名

在 GitHub 仓库的 Environments 中创建 `release`，限定受信任的发布标签和审批人。维护者在受控设备上生成并离线备份长期使用的 Android 签名密钥，不要提交密钥或将密码放在命令行中。设置以下环境机密。

| 名称 | 值 |
| --- | --- |
| ANDROID_KEYSTORE_BASE64 | 密钥库文件的 Base64 编码 |
| ANDROID_STORE_PASSWORD | 密钥库密码 |
| ANDROID_KEY_ALIAS | 签名条目的别名 |
| ANDROID_KEY_PASSWORD | 签名条目的密码 |

CI 验证版本文件、标签与 main 的关系，构建未签名 APK，使用 Android SDK 的 apksigner 签名并校验，再上传 APK 和 SHA256SUMS。缺少机密时会停止发布。测试版使用 `-beta.N` 后缀。

调试版与正式版的签名不同，无法直接覆盖安装。卸载会清除本机学习记录和下载内容。正式发布后应一直使用相同的签名密钥。
