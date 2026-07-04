# 自动剪辑工具

Electron + React + TypeScript 桌面 MVP，用于导入视频、检测静音片段、生成剪辑建议、编辑 SRT 字幕并导出 MP4。

## 当前范围

- Windows 桌面应用。
- 单主视频工作流。
- 视频、音频、图片素材可导入为类型化资产；导入时提取容器、编解码、帧率、采样率、拍摄时间、GPS 等可用元数据。
- FFmpeg 探测、视频/音频规范化原语、缩略图提取、静音检测、场景边界检测、裁剪、拼接、硬字幕导出。
- 时间线合成计划可按轨道和时间线顺序整理视频、音频、字幕层；当前导出可从单源或多源视频时间线片段顺序生成成片，支持硬切、淡入淡出、滑动、缩放等基础转场；导入音频会进入音频轨，可混入导出并可基于字幕时间窗自动降低音量。
- whisper.cpp CLI 转录接口。未配置 whisper.cpp 时，应用会提示缺失；仍可导入 SRT。
- 字幕面板支持语气词清理：纯语气词字幕段会转成视频裁剪区间，混在正文中的语气词会从字幕文本移除。
- Vlog 素材分组已有底层原语：可按拍摄日期和近似 GPS 位置把导入素材归组。
- 项目保存为 `.veproj` JSON，只保存媒体路径引用。

## 基本工作流

1. 点击“导入”或左侧素材入口，选择视频、音频或图片素材。
2. 点击“分析”，生成静音剪辑建议。
3. 检查右侧建议，点击“应用”写入时间轴。
4. 需要字幕时，可以点击“字幕”调用 whisper.cpp，或点击“导入SRT”手动导入。
5. 点击“保存”保存 `.veproj` 工程。
6. 点击“导出”生成 MP4。没有应用剪辑建议时，会导出完整视频；有字幕时会烧录硬字幕。

## 开发命令

```bash
npm install
npm run fixtures
npm run dev
npm run typecheck
npm test
npm run test:e2e:export
npm run test:export-regression
npm run bench
npm run build
```

如果 Electron 下载失败，可以使用镜像：

```powershell
$env:ELECTRON_MIRROR='https://registry.npmmirror.com/-/binary/electron/'
npm install
```

## 夹具

生成 10 秒测试视频和音频：

```bash
npm run fixtures
```

输出文件：

- `fixtures/sample-10s.mp4`
- `fixtures/sample-10s.wav`

`npm run test:e2e:export` 会启动 Electron，并通过 renderer -> IPC -> main 的导出链路生成 2 秒样例成片。`npm run test:export-regression` 是更轻量的导出服务 smoke；两者都依赖上述夹具。

## Whisper 配置

开发环境设置：

```powershell
$env:WHISPER_CPP_PATH='C:\path\to\whisper-cli.exe'
```

把 `ggml-base.bin` 放到应用用户数据目录的 `models` 文件夹，或后续接入模型下载 UI。未配置时可以使用 SRT 导入/编辑/导出流程。

也可以在项目根目录创建本地 `settings.json`（该文件已忽略，不要提交密钥）。本地 faster-whisper 与 GPU 配置示例：

```json
{
  "modelMode": "local",
  "speechEngine": "faster-whisper",
  "fasterWhisperModel": "medium",
  "gpuAcceleration": "auto"
}
```

`gpuAcceleration` 支持 `auto`、`on`、`off`。云模式配置示例：

```json
{
  "modelMode": "cloud",
  "cloudEndpoint": "https://example.com/transcribe",
  "cloudApiKey": "replace-with-local-secret",
  "language": "zh"
}
```

云端接口接收 `multipart/form-data` 的 `file` 和 `language` 字段，并使用 `Authorization: Bearer <key>`。响应可以是 `{ "cues": [...] }`、`{ "srt": "..." }`，或直接返回 SRT 文本。

## 打包

```bash
npm run dist:win
```

可选：把 `ffmpeg.exe`、`ffprobe.exe` 放到 `resources/ffmpeg`，把 `whisper-cli.exe` 放到 `resources/whisper`，打包后会作为 extra resources 带入。

## 已知限制

- 目前只支持单主视频轨导出。
- 多源视频已有最小顺序拼接导出和基础转场渲染，音频轨已有基础混入和基于字幕时间窗的自动闪避；多机位决策、批量随机/节奏化转场策略和特效轨还未接入完整 FFmpeg 多轨渲染。
- 自动剪辑 UI 目前只使用静音检测；场景边界检测和基础画面质量评分已有底层原语，但尚未并入推荐排序。
- 已具备素材摄取和规范化基础能力，但导入时尚未自动批量生成所有规范化工作副本。
- Vlog 分组、画面质量评分等仍是底层能力，尚未接入主界面的一键成片流程。
- 字幕导出以 SRT 和硬字幕为主；语气词清理是字幕段级能力，基于逐词时间戳的 Word 式精剪和 ASS/VTT 完整编辑暂未实现。
- Windows 安装包未签名，首次运行可能出现系统安全提示。
- whisper.cpp 二进制和模型不内置，需要用户自行配置。
