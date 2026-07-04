import type { SubtitleSegment } from './srtParser'
import { exportSrt } from './srtParser'

export interface ExportResult {
  success: boolean
  filePath?: string
  error?: string
}

/**
 * 生成默认导出文件名
 */
export function generateExportFileName(videoFileName: string): string {
  const baseName = videoFileName.replace(/\.[^/.]+$/, '')
  return `${baseName}_subtitles.srt`
}

/**
 * 验证字幕是否可以导出
 */
export function canExportSubtitles(segments: SubtitleSegment[]): boolean {
  return segments.length > 0 && segments.some(s => s.text.trim())
}

/**
 * 准备导出内容
 */
export function prepareExportContent(segments: SubtitleSegment[]): string {
  return exportSrt(segments)
}
