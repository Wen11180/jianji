# 视频自动剪辑工具实现计划

## 计划定位

这份计划从当前空项目起步，目标是先交付一个可验证的 Windows MVP，再扩展到完整视频编辑器。原设计文档里的功能范围较大，不能按 23 个工作日全部承诺交付。

### 明确假设

- 首版目标平台：Windows 桌面应用。
- 首版技术路线：Electron + React + TypeScript，本地 FFmpeg 处理，本地 Whisper 识别。
- 首版用户价值：导入视频后自动识别静音片段，生成可调整的剪辑建议，导出可播放成片。
- 内部时间单位统一使用毫秒；调用 FFmpeg 时再转换为秒。
- 计划里的依赖版本不手写固定版本，以实际 `package-lock.json` 为准。需要固定版本时在阶段 0 统一锁定。

### MVP 必做范围

- 项目初始化、Electron 安全 IPC、主进程服务边界。
- 视频导入、媒体信息探测、基础播放预览。
- 静音检测、剪辑建议生成、用户确认或调整剪辑点。
- 基础时间轴：显示片段、播放头、缩放、选中、删除。
- Whisper 字幕生成、SRT 导入导出、字幕文本和时间编辑。
- 导出：按剪辑点合成视频，支持 MP4/H.264/AAC，支持硬字幕。
- 项目保存和加载。
- Windows 打包和最小 E2E 工作流测试。

### MVP 延后范围

- OpenCV 画面变化检测和 AI 语义重要度评分。
- PixiJS/WebGL 复杂实时特效。
- Lottie 贴纸、粒子、复杂转场导出。
- H.265、VP9、AV1、MOV、WebM、AVI 多格式完整支持。
- macOS/Linux 安装包。
- 后台导出、教程模板、复杂自动保存版本管理。

---

## 技术栈决策

### MVP 依赖

| 模块 | 选择 | 说明 |
|------|------|------|
| 桌面框架 | electron-vite | Electron + Vite 项目骨架 |
| UI | React + TypeScript | 渲染进程 UI |
| 样式 | Tailwind CSS | 保持轻量，复杂组件按需引入 Radix UI |
| 状态 | Zustand | 管理项目、时间轴、导出状态 |
| 视频处理 | FFmpeg + FFprobe | 探测、裁剪、拼接、转码、硬字幕 |
| FFmpeg 调用 | fluent-ffmpeg 或直接 child_process | 阶段 0 spike 后确定，优先选择更易取消和进度解析的方案 |
| Whisper | whisper.cpp CLI | 与设计文档保持一致，模型管理和打包更可控 |
| 字幕 | subtitle + 自定义 SRT 工具 | 先覆盖 SRT，ASS/VTT 延后完善 |
| 测试 | Vitest + Testing Library + Playwright | 单元、组件、E2E 分层验证 |

### 阶段 0 必须确认的技术问题

- Whisper.cpp 在 Windows 上的二进制来源、模型目录、CLI 参数、输出格式。
- FFmpeg 二进制在开发环境和打包环境的路径解析方式。
- FFmpeg 任务取消方式：是否保留 child process 引用，是否按 jobId 管理。
- 硬字幕导出的字体路径、中文字体兼容性和路径转义规则。
- 测试夹具视频的生成方式，避免依赖大文件入库。

---

## 共享数据模型

这些类型先作为实现边界，后续只能按实际需求扩展。

```typescript
export type MediaKind = 'video' | 'audio' | 'image'
export type TrackKind = 'video' | 'audio' | 'subtitle'

export interface MediaAsset {
  id: string
  path: string
  kind: MediaKind
  durationMs?: number
  width?: number
  height?: number
  fps?: number
}

export interface TimelineClip {
  id: string
  mediaId: string
  trackId: string
  sourceStartMs: number
  sourceEndMs: number
  timelineStartMs: number
  timelineEndMs: number
}

export interface TimelineTrack {
  id: string
  kind: TrackKind
  name: string
  clips: TimelineClip[]
}

export interface SubtitleStyle {
  fontFamily: string
  fontSize: number
  color: string
  position: 'top' | 'center' | 'bottom'
}

export interface SubtitleCue {
  id: string
  startMs: number
  endMs: number
  text: string
  style?: Partial<SubtitleStyle>
}

export interface SubtitleTrack {
  id: string
  name: string
  language?: string
  cues: SubtitleCue[]
  style: SubtitleStyle
}

export interface CutSuggestion {
  id: string
  startMs: number
  endMs: number
  action: 'keep' | 'cut'
  reason: 'silence'
  confidence: number
}

export interface ProjectFile {
  version: 1
  name: string
  createdAt: string
  updatedAt: string
  media: MediaAsset[]
  tracks: TimelineTrack[]
  subtitles: SubtitleTrack[]
  settings: {
    width: number
    height: number
    frameRate: number
  }
}
```

---

## 阶段 0：技术验证和项目初始化（第 1 周）

### 目标

建立可运行项目，并用最小样例验证 FFmpeg、Whisper、打包路径和测试框架。

### 任务

1. 初始化 electron-vite React TypeScript 项目。
2. 配置 TypeScript、Tailwind、ESLint、Vitest、Playwright。
3. 建立 `src/main`、`src/preload`、`src/renderer`、`src/shared` 目录边界。
4. 生成或准备 `fixtures/sample-10s.mp4` 和 `fixtures/sample-10s.wav`。
5. spike FFmpeg probe、静音检测、裁剪。
6. spike Whisper.cpp base 模型识别，并确定模型下载/缓存目录。
7. spike Windows 打包后 FFmpeg/Whisper 资源路径。

### 验证

- [ ] `npm run dev` 可以启动 Electron 窗口。
- [ ] `npm run typecheck` 通过。
- [ ] `npm test` 至少运行一个共享工具测试。
- [ ] FFmpeg 可以读取样例视频时长、分辨率、编码。
- [ ] FFmpeg 可以把样例视频裁剪为 3 秒输出。
- [ ] Whisper.cpp 可以把样例音频输出为带时间戳文本。
- [ ] 记录阶段 0 spike 结论到本文件的“已确认技术决策”小节。

---

## 阶段 1：安全 IPC 和任务模型（第 2 周）

### 目标

建立渲染进程只能通过受控 API 访问主进程能力的边界。

### 任务

1. 创建 `src/shared/ipc/channels.ts`，集中定义频道名。
2. 创建 `src/shared/types`，放置媒体、时间轴、字幕、项目、任务进度类型。
3. 创建 `src/preload/index.ts`，只暴露 `window.videoEditor` API。
4. 创建 jobId 任务模型：开始、进度、成功、失败、取消。
5. 主进程实现统一错误对象：`code`、`message`、`details`、`recoverable`。
6. 渲染进程封装 `useMediaTasks`、`useProjectFile` 等 hooks。

### 验证

- [ ] 渲染进程不能直接访问 Node API。
- [ ] 一个 mock IPC 任务可以发送进度、完成、失败、取消事件。
- [ ] IPC 输入参数有运行时校验，非法路径或非法时间范围会返回明确错误。
- [ ] `npm run typecheck` 通过。

---

## 阶段 2：FFmpeg 核心服务（第 3 周）

### 目标

实现所有 MVP 视频处理能力：探测、静音检测、裁剪、拼接、音频提取、硬字幕导出。

### 任务

1. 创建 `src/main/services/ffmpeg-service.ts`。
2. 实现 `probe(inputPath)`，返回 `MediaAsset` 需要的元数据。
3. 实现 `detectSilence(inputPath, settings)`，解析 FFmpeg `silencedetect` 输出为毫秒区间。
4. 实现 `extractAudio(inputPath, outputPath)`，输出 Whisper 需要的 16kHz mono WAV。
5. 实现 `cutSegments(inputPath, segments, outputPath)`。
6. 实现 `concatSegments(segmentPaths, outputPath)`。
7. 实现 `burnSubtitles(inputPath, srtPath, outputPath, style)`。
8. 所有长任务支持 jobId 进度和取消。

### 验证

- [ ] 单元测试覆盖 FFmpeg 输出解析逻辑。
- [ ] 集成测试用样例视频验证 probe、静音检测、裁剪、拼接。
- [ ] 取消导出任务后不会留下仍在运行的 FFmpeg 进程。
- [ ] 输出视频可由 FFprobe 读取，时长误差在 300ms 内。

---

## 阶段 3：剪辑建议引擎（第 4 周）

### 目标

先实现确定性的静音剪辑建议，不做 AI 或画面分析。

### 规则

- 静音阈值默认 `-30 dB`。
- 最小静音时长默认 `500ms`。
- 静音前后保留边距默认 `200ms`。
- 最小保留片段时长默认 `1000ms`。
- 最大剪辑比例默认 `40%`，超过则提示用户确认，不自动应用。
- 相邻剪除区间间隔小于 `300ms` 时合并。

### 任务

1. 创建 `src/main/services/clip-advisor.ts`。
2. 输入 `durationMs`、静音区间、规则设置，输出 `CutSuggestion[]`。
3. 创建纯函数测试：合并区间、边距处理、最大剪辑比例、最小片段保护。
4. 创建渲染进程建议列表：显示剪除原因、起止时间、预计节省时长。
5. 支持用户接受、禁用、手动调整建议。

### 验证

- [ ] 单元测试覆盖边界场景：开头静音、结尾静音、短静音、重叠静音、剪太多。
- [ ] UI 可以显示建议并切换 keep/cut 状态。
- [ ] 接受建议后能生成时间轴片段。
- [ ] 不依赖真实视频也能测试核心决策逻辑。

---

## 阶段 4：播放器和基础时间轴（第 5 周）

### 目标

提供用户确认剪辑结果所需的最小编辑体验。

### 任务

1. 创建视频播放器组件，支持播放、暂停、seek、当前时间回调。
2. 创建时间轴 store，管理媒体、轨道、片段、选中状态。
3. 创建基础时间轴 UI：刻度、播放头、片段块、缩放。
4. 支持点击片段选中、Delete 删除、拖动播放头跳转。
5. 支持从剪辑建议生成视频轨道片段。
6. 先不实现复杂片段拖拽变速、多轨混音和特效轨。

### 验证

- [ ] 导入样例视频后能播放。
- [ ] 时间轴显示的视频总时长和 FFprobe 结果一致。
- [ ] 播放头移动不会造成明显 UI 卡顿。
- [ ] 删除片段后项目状态和时间轴 UI 一致。
- [ ] 关键状态变更有单元测试覆盖。

---

## 阶段 5：Whisper 字幕 MVP（第 6 周）

### 目标

实现本地语音识别到可编辑 SRT 字幕的完整闭环。

### 任务

1. 创建 `src/main/services/whisper-service.ts`。
2. 创建 `src/main/services/model-manager.ts`，管理 base 模型下载和本地缓存。
3. 创建转录流水线：视频 -> WAV -> Whisper.cpp -> `SubtitleCue[]`。
4. 实现 SRT 导入、导出、时间格式转换。
5. 创建字幕编辑 UI：列表、文本编辑、起止时间编辑。
6. 字幕样式 MVP 只支持字体大小、颜色、上中下位置。

### 验证

- [ ] 模型缺失时给出下载入口和明确错误。
- [ ] 样例音频可以生成至少一条带时间戳字幕。
- [ ] SRT 导入后再导出，时间和文本不丢失。
- [ ] 编辑字幕文本后，项目保存和导出使用最新内容。
- [ ] Whisper 失败不会破坏当前项目状态。

---

## 阶段 6：项目保存、加载和导出（第 7 周）

### 目标

把用户确认后的剪辑和字幕导出为真实视频，并能保存工程继续编辑。

### 任务

1. 实现 `.veproj` JSON 保存和加载。
2. 保存时只保存媒体路径引用，不复制大媒体文件。
3. 加载项目时校验媒体文件是否仍存在，缺失时提示重新定位。
4. 创建导出对话框：输出路径、分辨率、帧率、质量预设、硬字幕开关。
5. 导出 MVP 固定优先 MP4/H.264/AAC。
6. 导出流程：按时间轴裁剪临时片段 -> concat -> 可选硬字幕 -> 最终转码。
7. 导出失败时清理临时文件，保留可诊断日志。

### 验证

- [ ] 保存后重新打开项目，媒体、片段、字幕一致。
- [ ] 媒体文件缺失时不崩溃，并提示重新定位。
- [ ] 导出的视频可正常播放。
- [ ] 导出视频时长与时间轴总时长误差在 500ms 内。
- [ ] 硬字幕导出后字幕实际出现在画面中。
- [ ] 导出取消后临时目录被清理。

---

## 阶段 7：UI 整合和 Windows 打包（第 8 周）

### 目标

把 MVP 工作流整合成一个可交付的 Windows 桌面应用。

### 任务

1. 创建主编辑器页面：素材区、预览区、时间轴、属性/建议面板。
2. 创建菜单和工具栏：导入、保存、打开、自动分析、生成字幕、导出。
3. 实现快捷键：Space、Ctrl+S、Ctrl+O、Ctrl+E、Delete、Ctrl+Z。
4. 实现最小撤销/重做：片段删除、建议应用、字幕编辑。
5. 配置 electron-builder Windows NSIS。
6. 打包 FFmpeg、Whisper.cpp 二进制，不内置 medium 模型。
7. 编写 README：安装、模型下载、已知限制。

### 验证

- [ ] Playwright E2E 覆盖：导入 -> 分析 -> 接受建议 -> 生成字幕 -> 保存 -> 导出。
- [ ] `npm run build` 通过。
- [ ] Windows 安装包可以安装并启动。
- [ ] 打包后 FFmpeg 和 Whisper 路径正常。
- [ ] 空项目、缺失模型、缺失媒体、导出失败都有用户可理解的提示。

---

## 阶段 8：增强功能（MVP 之后）

这些功能必须在 MVP 验证后再排期，不能阻塞首版。

### 自动剪辑增强

- OpenCV.js 或 FFmpeg scene detection 画面变化检测。
- 画面静止检测。
- Whisper 文本关键词和语义重要度评分。
- 多规则评分系统和可解释建议。

### 特效增强

- 转场：淡入淡出、滑动、缩放。
- 视觉调整：亮度、对比度、饱和度。
- Lottie 贴纸和基础位置/缩放/旋转。
- 明确预览效果和最终导出效果的一致性策略。

### 导出增强

- MOV、WebM、AVI。
- H.265、VP9、AV1。
- 平台预设：YouTube、抖音/快手、微信朋友圈。
- macOS/Linux 安装包。

---

## 测试策略

测试随阶段推进，不集中放在最后补。

| 层级 | 覆盖内容 | 阶段 |
|------|----------|------|
| 单元测试 | 时间转换、SRT 解析、剪辑建议规则、项目序列化 | 阶段 1-6 |
| 集成测试 | FFmpeg probe/cut/concat/silence、Whisper 转录 | 阶段 2、5 |
| 组件测试 | 建议列表、时间轴状态、字幕编辑 | 阶段 3-5 |
| E2E 测试 | MVP 完整工作流 | 阶段 7 |
| 打包验证 | Windows 安装包启动和资源路径 | 阶段 7 |

### 推荐脚本

```bash
npm run typecheck
npm test
npm run test:integration
npm run test:e2e
npm run build
npm run dist:win
```

---

## 风险和缓解措施

| 风险 | 影响 | 缓解措施 |
|------|------|----------|
| Whisper.cpp 集成不稳定 | 字幕功能延期 | 阶段 0 先 spike，失败时降级为导入 SRT |
| FFmpeg 路径和打包资源问题 | 打包版不可用 | 阶段 0 验证打包路径，阶段 7 再验证安装包 |
| 自动剪辑不准确 | 用户不信任结果 | MVP 只给建议，不直接不可逆删除，支持用户确认 |
| 硬字幕中文字体问题 | 导出字幕乱码或不显示 | 阶段 0 验证 Windows 字体路径和 filter 转义 |
| 导出临时文件堆积 | 占用磁盘 | 每个 job 使用独立临时目录，成功/失败/取消都清理 |
| 时间轴和导出不一致 | 预览与成片不同 | 阶段 6 用 E2E 和 FFprobe 校验时长，MVP 避免复杂特效 |
| 范围继续膨胀 | MVP 无法完成 | 延后范围不进入 MVP，新增功能必须替换而不是叠加 |

---

## 里程碑

| 里程碑 | 时间 | 交付物 |
|--------|------|--------|
| M1 技术闭环 | 第 1 周 | Electron 启动，FFmpeg/Whisper spike 通过 |
| M2 媒体处理 | 第 3 周 | probe、静音检测、裁剪、拼接可用 |
| M3 自动剪辑 MVP | 第 4 周 | 静音剪辑建议可生成和调整 |
| M4 编辑闭环 | 第 6 周 | 播放器、时间轴、字幕编辑可用 |
| M5 导出闭环 | 第 7 周 | 保存项目并导出 MP4 硬字幕视频 |
| M6 Windows MVP | 第 8 周 | 安装包、E2E、README 完成 |

---

## 总开发时间

MVP 预计 8 周。这个估算假设单人全职开发，并且阶段 0 的 FFmpeg/Whisper 技术验证通过。

完整功能版预计 10-12 周以上，取决于 OpenCV/AI 规则、复杂特效导出、多平台安装包和性能优化的实际要求。

---

## 已确认技术决策

- `ffmpeg-static` 可在当前 Windows 环境生成 `fixtures/sample-10s.mp4` 和 `fixtures/sample-10s.wav`，验证命令：`npm run fixtures`。
- Electron 二进制下载需要使用 `https://registry.npmmirror.com/-/binary/electron/` 或 GitHub release；`https://npmmirror.com/mirrors/electron/` 在当前环境 TLS 握手失败。
- Electron/React/TypeScript 构建已通过，验证命令：`npm run build`。
- FFmpeg 服务已通过真实夹具集成测试，覆盖 probe、空片段整段导出、SRT 硬字幕导出，验证命令：`npm run test:integration`。
- Windows NSIS 安装包已生成，验证命令：`npm run dist:win`，输出在 `release/自动剪辑工具 Setup 0.1.0.exe`。
- whisper.cpp CLI 尚未在当前机器验证；应用会在缺失时提示用户配置 `WHISPER_CPP_PATH`，字幕流程可通过 SRT 导入降级使用。
