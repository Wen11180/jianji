import type { EditPlanClip } from '../edit-plan/editPlanService'

export interface DownloadConfig {
  outputDir: string
  fileName?: string
}

export interface DownloadResult {
  success: boolean
  filePath?: string
  error?: string
}

/**
 * 生成下载文件名
 */
export function generateDownloadFileName(clip: EditPlanClip): string {
  return `${clip.name}.mp4`
}

/**
 * 构建下载目标路径
 */
export function buildDownloadPath(config: DownloadConfig, clip: EditPlanClip): string {
  const fileName = config.fileName || generateDownloadFileName(clip)
  return `${config.outputDir}/${fileName}`
}

/**
 * 验证片段是否可以下载
 */
export function canDownloadClip(clip: EditPlanClip): boolean {
  return clip.status === 'completed' && !!clip.outputPath
}

/**
 * 获取下载不可用的原因
 */
export function getDownloadDisabledReason(clip: EditPlanClip): string | null {
  if (clip.status === 'pending') {
    return '请先渲染该片段'
  }
  if (clip.status === 'rendering') {
    return '片段正在渲染中'
  }
  if (clip.status === 'failed') {
    return '片段渲染失败，请重试'
  }
  if (!clip.outputPath) {
    return '渲染输出文件不存在'
  }
  return null
}
