import { copyFile, access, stat, readFile } from 'node:fs/promises'
import { basename, dirname, extname, join } from 'node:path'
import { app, dialog, ipcMain } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc/channels'
import type { AnalyzeAudioParams, DetectSceneParams, DetectSilenceParams, DownloadClipParams, ExportSrtParams, ExportVideoParams, ExtractThumbnailParams, NormalizeMediaParams, OpenMediaParams, RenderClipParams, SaveProjectParams, TranscribeParams } from '@shared/ipc/contracts'
import { parseSrt, serializeSrt } from '@shared/subtitles/srt'
import { FfmpegService } from '../services/ffmpeg-service'
import { MediaIngestService } from '../services/media-ingest-service'
import { ModelManager } from '../services/model-manager'
import { ProjectManager } from '../services/project-manager'
import { WhisperService } from '../services/whisper-service'
import { buildMediaOpenDialogFilters } from '../services/media-dialog-filters'
import { CancellationRegistry } from '../services/cancellation-registry'
import { writeFileAtomic } from '../services/atomic-file'

export function registerIpcHandlers(): void {
  const ffmpeg = new FfmpegService()
  const mediaIngest = new MediaIngestService(ffmpeg)
  const modelManager = new ModelManager()
  const whisper = new WhisperService(modelManager, ffmpeg)
  const projects = new ProjectManager()
  const cancellations = new CancellationRegistry()

  ipcMain.handle(IPC_CHANNELS.APP_INFO, () => ({
    name: app.getName(),
    version: app.getVersion(),
    isPackaged: app.isPackaged
  }))

  ipcMain.handle(IPC_CHANNELS.FILE_OPEN_MEDIA, async (_event, params?: OpenMediaParams) => {
    const result = await dialog.showOpenDialog({
      title: '导入媒体',
      properties: ['openFile', 'multiSelections'],
      filters: buildMediaOpenDialogFilters(params?.kind)
    })

    return {
      canceled: result.canceled,
      paths: result.filePaths
    }
  })

  ipcMain.handle(IPC_CHANNELS.MEDIA_PROBE, (_event, inputPath: string) => {
    assertPath(inputPath)
    return mediaIngest.inspect(inputPath)
  })

  ipcMain.handle(IPC_CHANNELS.MEDIA_NORMALIZE, (_event, params: NormalizeMediaParams) => {
    assertPath(params.asset.path)
    const outputPath = params.outputPath ?? defaultNormalizedPath(params.asset)
    assertPath(outputPath)
    return cancellations.run(params.taskId, (signal) => mediaIngest.normalize(params.asset, outputPath, {
      frameRate: params.frameRate ?? 30,
      signal
    }))
  })

  ipcMain.handle(IPC_CHANNELS.MEDIA_DETECT_SILENCE, (_event, params: DetectSilenceParams) => {
    assertPath(params.inputPath)
    return cancellations.run(params.taskId, (signal) => ffmpeg.detectSilence(params.inputPath, params.settings, { signal }))
  })

  ipcMain.handle(IPC_CHANNELS.MEDIA_ANALYZE_AUDIO, (_event, params: AnalyzeAudioParams) => {
    assertPath(params.inputPath)
    return cancellations.run(params.taskId, (signal) => ffmpeg.analyzeAudio(params.inputPath, { signal }))
  })

  ipcMain.handle(IPC_CHANNELS.MEDIA_DETECT_SCENES, (_event, params: DetectSceneParams) => {
    assertPath(params.inputPath)
    return cancellations.run(params.taskId, (signal) => ffmpeg.detectSceneBoundaries(params.inputPath, {
      threshold: params.threshold,
      signal
    }))
  })

  ipcMain.handle(IPC_CHANNELS.MEDIA_EXTRACT_THUMBNAIL, async (_event, params: ExtractThumbnailParams) => {
    assertPath(params.inputPath)
    const outputPath = params.outputPath ?? defaultThumbnailPath(params.inputPath)
    assertPath(outputPath)
    await cancellations.run(params.taskId, (signal) => ffmpeg.extractThumbnail(params.inputPath, outputPath, { signal }))
    return { outputPath }
  })

  ipcMain.handle(IPC_CHANNELS.FILE_SAVE_PROJECT, (_event, params: SaveProjectParams) => {
    return projects.save(params.project, params.path)
  })

  ipcMain.handle(IPC_CHANNELS.FILE_OPEN_PROJECT, () => {
    return projects.load()
  })

  ipcMain.handle(IPC_CHANNELS.FILE_CHOOSE_EXPORT, async (_event, defaultName?: string) => {
    const result = await dialog.showSaveDialog({
      title: '导出视频',
      defaultPath: defaultName ?? 'output.mp4',
      filters: [{ name: 'MP4 Video', extensions: ['mp4'] }]
    })

    return {
      canceled: result.canceled,
      path: result.filePath
    }
  })

  ipcMain.handle(IPC_CHANNELS.MEDIA_EXPORT, async (_event, params: ExportVideoParams) => {
    assertPath(params.inputPath)
    assertPath(params.outputPath)
    await cancellations.run(params.taskId, async (signal) => {
      if (params.timelineSegments?.length) {
        for (const segment of params.timelineSegments) {
          assertPath(segment.inputPath)
        }
        await ffmpeg.exportTimelineVideo(params.outputPath, params.timelineSegments, {
          audioSegments: params.timelineAudioSegments,
          transitions: params.timelineTransitions,
          outputSize: params.outputSize,
          srtContent: params.srtContent,
          subtitleStyle: params.subtitleStyle,
          encodingPreset: params.encodingPreset,
          signal
        })
      } else {
        await ffmpeg.exportVideo(params.inputPath, params.outputPath, params.keepSegments, params.srtContent, params.subtitleStyle, params.outputSize, params.encodingPreset, { signal })
      }
    })
    return { outputPath: params.outputPath }
  })

  ipcMain.handle(IPC_CHANNELS.MEDIA_RENDER_CLIP, async (_event, params: RenderClipParams) => {
    assertPath(params.inputPath)
    assertPath(params.outputDir)

    const outputPath = `${params.outputDir}/${params.clipName}.mp4`

    try {
      await cancellations.run(params.taskId, (signal) => ffmpeg.renderClip(
          params.inputPath,
          outputPath,
          params.startMs,
          params.endMs,
          params.width,
          params.height,
          { signal }
        ))

      const exists = await ffmpeg.fileExists(outputPath)
      if (!exists) {
        return { success: false, error: '渲染失败：输出文件未生成' }
      }

      return { success: true, outputPath }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : '渲染失败：未知错误'
      }
    }
  })

  ipcMain.handle(IPC_CHANNELS.MEDIA_VERIFY_CLIP, async (_event, outputPath: string, expectedDurationMs: number) => {
    try {
      // 检查文件是否存在
      await access(outputPath)

      // 检查文件大小
      const fileStat = await stat(outputPath)
      if (fileStat.size <= 0) {
        return { success: false, error: '输出文件为空' }
      }

      // 使用 ffprobe 验证文件
      const metadata = await ffmpeg.probe(outputPath)

      if (!metadata.durationMs || metadata.durationMs <= 0) {
        return { success: false, error: '无法读取输出视频时长' }
      }

      // 检查时长是否合理（允许 2 秒误差）
      const expectedDurationSec = expectedDurationMs / 1000
      const actualDurationSec = metadata.durationMs / 1000
      const diff = Math.abs(actualDurationSec - expectedDurationSec)

      if (diff > 2) {
        return {
          success: false,
          error: `输出时长异常，期望 ${expectedDurationSec.toFixed(1)}s，实际 ${actualDurationSec.toFixed(1)}s`
        }
      }

      return {
        success: true,
        fileSize: fileStat.size,
        duration: actualDurationSec
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : '文件验证失败'
      }
    }
  })

  ipcMain.handle(IPC_CHANNELS.FILE_DOWNLOAD_CLIP, async (_event, params: DownloadClipParams) => {
    try {
      // 检查源文件是否存在
      await access(params.sourcePath)

      // 弹出保存对话框
      const result = await dialog.showSaveDialog({
        title: '保存成品片段',
        defaultPath: params.defaultName,
        filters: [{ name: 'MP4 Video', extensions: ['mp4'] }]
      })

      if (result.canceled || !result.filePath) {
        return { success: false, canceled: true, error: '已取消下载' }
      }

      // 复制文件
      await copyFile(params.sourcePath, result.filePath)

      return {
        success: true,
        filePath: result.filePath
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : '下载失败'
      }
    }
  })

  ipcMain.handle(IPC_CHANNELS.WHISPER_STATUS, () => {
    return whisper.getStatus()
  })

  ipcMain.handle(IPC_CHANNELS.SUBTITLE_TRANSCRIBE, (_event, params: TranscribeParams) => {
    assertPath(params.mediaPath)
    return cancellations.run(params.taskId, (signal) => whisper.transcribe(params.mediaPath, params.modelPath, { signal }))
  })

  ipcMain.handle(IPC_CHANNELS.TASK_CANCEL, (_event, taskId: string) => {
    if (!taskId?.trim()) {
      return { canceled: false }
    }

    return cancellations.cancel(taskId)
  })

  ipcMain.handle(IPC_CHANNELS.FILE_IMPORT_SRT, async () => {
    const result = await dialog.showOpenDialog({
      title: '导入字幕',
      properties: ['openFile'],
      filters: [{ name: 'SRT Subtitle', extensions: ['srt'] }]
    })

    if (result.canceled || !result.filePaths[0]) {
      return { canceled: true }
    }

    const content = await readFile(result.filePaths[0], 'utf8')
    return {
      canceled: false,
      path: result.filePaths[0],
      cues: parseSrt(content)
    }
  })

  ipcMain.handle(IPC_CHANNELS.FILE_EXPORT_SRT, async (_event, params: ExportSrtParams) => {
    const path = params.path ?? await pickSrtSavePath()
    if (!path) {
      return { canceled: true }
    }

    await writeFileAtomic(path, serializeSrt(params.cues), 'utf8')
    return { canceled: false, path }
  })
}

function assertPath(path: string | undefined): asserts path is string {
  if (!path?.trim()) {
    throw new Error('Missing file path')
  }
}

async function pickSrtSavePath(): Promise<string | undefined> {
  const result = await dialog.showSaveDialog({
    title: '导出字幕',
    defaultPath: 'subtitles.srt',
    filters: [{ name: 'SRT Subtitle', extensions: ['srt'] }]
  })

  return result.canceled ? undefined : result.filePath
}

function defaultThumbnailPath(inputPath: string): string {
  const extension = extname(inputPath)
  const fileName = basename(inputPath, extension)
  return join(dirname(inputPath), 'outputs', 'thumbnails', `${fileName}-cover.jpg`)
}

function defaultNormalizedPath(asset: NormalizeMediaParams['asset']): string {
  const extension = extname(asset.path)
  const fileName = basename(asset.path, extension)
  const outputExtension = asset.kind === 'audio' ? '.wav' : '.mp4'
  return join(dirname(asset.path), 'outputs', 'normalized', `${fileName}-normalized${outputExtension}`)
}
