# Whisper 语音识别配置

## 快速配置步骤

### 1. 下载 whisper.cpp 可执行文件

从以下地址下载 Windows 版本的 whisper.cpp：
- https://github.com/ggerganov/whisper.cpp/releases

下载后将 `whisper-cli.exe` 或 `main.exe` 放到此目录。

### 2. 下载模型文件

模型文件需要放到用户数据目录的 models 文件夹：

```
%APPDATA%/auto-video-editor/models/
```

推荐下载 `ggml-base.bin`（约 142MB）：
- https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin

### 3. 验证配置

配置完成后，重启应用，点击"字幕"按钮即可自动识别视频中的语音。

## 配置说明

| 文件 | 位置 | 说明 |
|------|------|------|
| whisper-cli.exe | resources/whisper/ | whisper.cpp 可执行文件 |
| ggml-base.bin | %APPDATA%/auto-video-editor/models/ | 语音识别模型 |

## 环境变量（可选）

也可以通过环境变量指定路径：
- `WHISPER_CPP_PATH`: whisper.cpp 可执行文件的完整路径

## 支持的语言

默认识别中文（zh）。如需识别其他语言，可在 settings.json 中修改 whisperLanguage 配置。
