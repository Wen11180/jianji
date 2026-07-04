# 自动剪辑工具

本项目是一个 Windows 桌面端自动剪辑工具，基于 Electron、React、TypeScript 和本地 FFmpeg 工作流构建。它面向中文视频创作者和剪辑流程验证，重点覆盖素材导入、静音剪辑建议、字幕处理、时间线编辑、成片导出和 Windows 安装包发布验证。

![自动剪辑工具工作台](artifacts/p0-ai-workbench.png)

## 当前能力

- Windows 桌面应用，支持 Electron 打包为 NSIS 安装器。
- 视频、音频、图片素材导入，并提取容器、编解码、帧率、采样率、拍摄时间、GPS 等可用元数据。
- FFmpeg 探测、视频/音频规范化、缩略图提取、静音检测、场景边界检测、裁剪、拼接和硬字幕导出。
- 时间线支持视频、音频、字幕层组织；导出可按单源或多源片段生成成片。
- 基础转场支持硬切、淡入淡出、滑动和缩放。
- 音频轨可混入导出，并可基于字幕时间窗做自动闪避。
- SRT 字幕导入、编辑、清理和硬字幕烧录。
- whisper.cpp Windows runtime 已作为资源打包；实际转录仍需要用户提供 ggml Whisper 模型。
- faster-whisper 当前提供 Python bridge script；Python runtime、依赖和模型仍由用户环境提供。
- 项目保存为 `.veproj` JSON，只保存媒体路径引用。
- 发布流程包含 typecheck、单元/集成测试、E2E、导出回归、性能基准、Windows 打包、安装器校验、manifest 和 release report。

## 基本工作流

1. 导入视频、音频或图片素材。
2. 点击分析，生成静音剪辑建议。
3. 检查建议并应用到时间线。
4. 导入 SRT，或在配置 ASR 模型后调用转录。
5. 调整字幕、时间线片段、音频和输出设置。
6. 导出 MP4。
7. 保存 `.veproj` 工程以便后续继续编辑。

## 快速开始

```bash
npm install
npm run fixtures
npm run dev
```

如果 Electron 下载失败，可以临时使用镜像：

```powershell
$env:ELECTRON_MIRROR='https://registry.npmmirror.com/-/binary/electron/'
npm install
```

## 常用命令

```bash
npm run typecheck
npm test
npm run build
npm run test:e2e
npm run test:export-regression
npm run bench
```

生成测试夹具：

```bash
npm run fixtures
```

生成 Windows app icon：

```bash
npm run assets:icon
```

## 发布验证

完整 release gate：

```bash
npm run release:gate
```

当前 gate 包含 14 个阻塞步骤：

1. fixtures
2. typecheck
3. test
4. build
5. test:e2e
6. test:export-regression
7. bench
8. package:win
9. release:verify-artifacts
10. release:smoke-packaged
11. release:verify-installer
12. release:installer-smoke
13. release:manifest
14. release:report

辅助发布检查：

```bash
npm run release:blockers
npm run release:asr-strategy
npm run release:manifest
npm run release:report
```

说明：

- `release:blockers` 在发现真实发布 blocker 时会返回非零退出码。当前未配置代码签名，因此该命令预期会报告签名 blocker。
- `release:report` 会输出报告但不因外部材料 blocker 失败，适合放在 release gate 末尾。
- `release:manifest` 会为 installer、blockmap 和 win-unpacked exe 生成 sha256、size、mtime 信息。

## 打包

```bash
npm run dist:win
```

打包产物位于 `release/`，该目录不提交到 Git。Windows 安装包、blockmap 和 release manifest 由 release gate 重新生成。

## ASR 配置

whisper.cpp runtime 已随 `resources/whisper` 打包。要启用本地 whisper.cpp 转录，需要准备 ggml 模型，例如 `ggml-base.bin` 或 `ggml-small.bin`，并放到应用用户数据目录的 `models` 文件夹。

开发环境可以显式指定 whisper.cpp CLI：

```powershell
$env:WHISPER_CPP_PATH='C:\path\to\whisper-cli.exe'
```

本地 `settings.json` 已被忽略，不会提交。可以用于配置 faster-whisper 或云端 ASR：

```json
{
  "modelMode": "local",
  "speechEngine": "faster-whisper",
  "fasterWhisperModel": "medium",
  "gpuAcceleration": "auto"
}
```

云端配置示例：

```json
{
  "modelMode": "cloud",
  "cloudEndpoint": "https://example.com/transcribe",
  "cloudApiKey": "replace-with-local-secret",
  "language": "zh"
}
```

云端接口接收 `multipart/form-data` 的 `file` 和 `language` 字段，并使用 `Authorization: Bearer <key>`。响应可以是 `{ "cues": [...] }`、`{ "srt": "..." }`，或直接返回 SRT 文本。

## 发布状态

已完成：

- 正式 Windows app icon 已配置到 `electron-builder.yml`。
- release gate 可完整跑通。
- 安装器、blockmap、packaged exe 的 artifact 验证已自动化。
- installer smoke 为非侵入式静态检查，不会自动安装或卸载。
- release report 会明确列出签名和 ASR 交付状态。

仍需外部材料或产品决策：

- Windows 代码签名证书。当前 installer 和 packaged exe 未签名。
- ASR 模型交付策略。当前不内置 ggml Whisper 模型。
- faster-whisper 是否作为外部高级运行时，还是做完整离线打包。
- 干净 Windows 环境中的真实安装、启动、导入、导出、卸载验收。

## 已知限制

- 目前主要面向 Windows。
- 自动剪辑 UI 主要使用静音检测；场景边界检测和画面质量评分已有底层能力，但尚未完全并入推荐排序。
- Vlog 分组、画面质量评分等仍偏底层能力，尚未接入一键成片主流程。
- 字幕导出以 SRT 和硬字幕为主；逐词时间戳精剪和完整 ASS/VTT 编辑暂未实现。
- Windows 安装包未签名，首次运行可能出现系统安全提示。

## 项目结构

```text
backend/              ASR bridge scripts
build/                app icon and release assets committed to source
docs/                 design specs and implementation notes
resources/            packaged external runtime resources
scripts/              fixtures, release gates, manifests, smoke checks
src/core/             editing, media, render and subtitle domain logic
src/main/             Electron main process and IPC services
src/preload/          Electron preload bridge
src/renderer/         React UI
src/shared/           shared contracts, types and pure logic
tests/                unit, integration and E2E tests
```
