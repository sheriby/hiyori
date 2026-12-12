# 可选的 VOICEVOX 本地合成

使用默认声线学习 N5 无需安装引擎。切换到其他声线、查询扩展词条或学习没有预录音频的内容时，桌面服务可在本机补齐音频。生成的片段保存在 `.voicevox/cache/`。

## Apple Silicon Mac

先阅读 [VOICEVOX 条款](https://voicevox.hiroshiba.jp/term/) 与 [声线署名](../NOTICE)。安装脚本面向原生 arm64 终端，使用 CPU 和 4 个推理线程。

```sh
brew install uv lame
npm run voicevox:setup
npm start
```

脚本会下载并验证 VOICEVOX Core 0.17.1、ONNX Runtime 1.17.3、Open JTalk 1.11 词典和模型 0、5。uv 会准备 Python 3.12 和 NumPy。全程独立于系统 Python 环境。

- 已有 `.voicevox/` 时脚本会退出。更换环境前请先停止本地服务，备份整个目录及缓存。
- 若下载中断，可用 `HIYORI_DOWNLOADS=/path/to/downloads npm run voicevox:setup` 复用已下载的原始文件。文件名和 SHA-256 见[安装脚本](../scripts/setup-voicevox.sh)。
- 验证时在声线设置中换用非默认领读，播放一个没有预录的单词，检查缓存目录中是否生成对应的 MP3。
- 课程音频按编号和语调版本缓存。合成引擎、模型和私人词典发音均不随仓库分发。

## Android

手机使用已打包和已下载的音频。要补齐新声线，在电脑执行 `npm run android:share`，按[安卓指南](../ANDROID.md)下载课程。局域网共享只接受课程音频请求。
