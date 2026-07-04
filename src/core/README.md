# 自动剪辑工具核心模块

## 模块结构

```
core/
├── media/                    # 媒体导入和元数据
│   ├── importService.ts      # 视频导入、URL 生成
│   └── metadataService.ts    # ffprobe 元数据解析
│
├── preprocess/               # 预处理服务
│   ├── ffmpegService.ts      # FFmpeg 命令构建
│   ├── audioExtractService.ts # 音频提取配置
│   └── processRunner.ts      # 进程执行器
│
├── subtitle/                 # 字幕处理
│   ├── srtParser.ts          # SRT 解析和导出
│   ├── whisperService.ts     # whisper.cpp 配置
│   ├── subtitleQuality.ts    # 字幕质量检查
│   └── subtitleExport.ts     # 字幕导出工具
│
├── analysis/                 # 剪辑分析
│   └── clipSuggestionService.ts # 片段建议生成
│
├── edit-plan/                # 编辑计划
│   └── editPlanService.ts    # 计划管理和状态
│
├── render/                   # 渲染和导出
│   ├── renderService.ts      # 视频渲染配置
│   └── downloadService.ts    # 下载功能
│
└── project/                  # 项目管理
    ├── projectState.ts       # 项目状态管理
    └── projectPersistence.ts # 项目持久化
```

## 模块说明

### media 模块

**importService.ts**
- `getPlayableUrl(filePath)` - 将本地路径转换为可播放的 file:// URL
- `extractFileName(filePath)` - 从路径提取文件名

**metadataService.ts**
- `parseProbeOutput(output)` - 解析 ffprobe JSON 输出为元数据

### preprocess 模块

**ffmpegService.ts**
- `checkFFmpegAvailable(path)` - 检查 FFmpeg 是否可用
- `buildExtractAudioArgs()` - 构建音频提取参数
- `buildCutSegmentArgs()` - 构建视频切片参数

**audioExtractService.ts**
- `buildAudioFilters()` - 构建音频滤波器
- `buildFallbackAudioFilters()` - 构建备用滤波器

**processRunner.ts**
- `runProcess()` - 执行外部进程
- `runProcessStreaming()` - 流式执行进程

### subtitle 模块

**srtParser.ts**
- `parseSrt(text)` - 解析 SRT 文本
- `exportSrt(segments)` - 导出为 SRT 格式
- `srtTimeToMs(time)` - SRT 时间转毫秒
- `msToSrtTime(ms)` - 毫秒转 SRT 时间
- `formatTime(ms)` - 格式化为 mm:ss

**whisperService.ts**
- `buildWhisperArgs()` - 构建 whisper 参数
- `isSmallModel(path)` - 检查是否为小模型
- `getModelWarning(path)` - 获取模型警告

**subtitleQuality.ts**
- `checkSubtitleQuality(segments, duration)` - 检查字幕质量
- `getQualityLevel(score)` - 获取质量等级

**subtitleExport.ts**
- `generateExportFileName(videoName)` - 生成导出文件名
- `canExportSubtitles(segments)` - 检查是否可导出
- `prepareExportContent(segments)` - 准备导出内容

### analysis 模块

**clipSuggestionService.ts**
- `generateClipSuggestions(segments, duration)` - 生成剪辑建议

### edit-plan 模块

**editPlanService.ts**
- `createEditPlan(videoPath, duration)` - 创建编辑计划
- `addClipToPlan(plan, clip)` - 添加片段
- `updateClipStatus(plan, id, status)` - 更新片段状态
- `removeClipFromPlan(plan, id)` - 移除片段
- `getCompletedClips(plan)` - 获取已完成片段
- `getPendingClips(plan)` - 获取待渲染片段

### render 模块

**renderService.ts**
- `buildOutputPath(dir, name)` - 构建输出路径
- `buildRenderArgs()` - 构建渲染参数
- `validateRenderConfig(config)` - 验证配置

**downloadService.ts**
- `generateDownloadFileName(clip)` - 生成下载文件名
- `canDownloadClip(clip)` - 检查是否可下载
- `getDownloadDisabledReason(clip)` - 获取不可下载原因

### project 模块

**projectState.ts**
- `createInitialState()` - 创建初始状态
- `updateMediaInfo()` - 更新媒体信息
- `updateSubtitles()` - 更新字幕
- `updateSuggestions()` - 更新建议

**projectPersistence.ts**
- `createProjectFile()` - 创建项目文件
- `validateProjectFile()` - 验证项目文件
- `generateProjectFileName()` - 生成项目文件名

## 使用示例

```typescript
import {
  parseSrt,
  checkSubtitleQuality,
  generateClipSuggestions,
  createEditPlan,
  addClipToPlan
} from '@/core'

// 解析字幕
const segments = parseSrt(srtContent)

// 检查质量
const quality = checkSubtitleQuality(segments, videoDurationMs)

// 生成建议
const suggestions = generateClipSuggestions(segments, videoDurationMs)

// 创建编辑计划
const plan = createEditPlan(videoPath, videoDurationMs)

// 添加片段
const updatedPlan = addClipToPlan(plan, {
  name: 'clip_01',
  startMs: 3000,
  endMs: 15000,
  title: '片段标题',
  reason: '推荐理由',
  subtitleSegments: segments.slice(0, 3)
})
```
