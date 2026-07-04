import type { EditPlanClip } from '../edit-plan/editPlanService'

export interface RenderConfig {
  videoPath: string
  outputDir: string
  codec?: string
  preset?: string
}

export interface RenderResult {
  success: boolean
  outputPath?: string
  error?: string
  durationMs?: number
}

/**
 * 构建渲染输出路径
 */
export function buildOutputPath(outputDir: string, clipName: string): string {
  return `${outputDir}/${clipName}.mp4`
}

/**
 * 构建渲染命令参数
 */
export function buildRenderArgs(
  videoPath: string,
  outputPath: string,
  clip: EditPlanClip,
  config: RenderConfig
): string[] {
  const { codec = 'libx264', preset = 'fast' } = config

  return [
    '-y',
    '-ss', String(clip.startMs / 1000),
    '-to', String(clip.endMs / 1000),
    '-i', videoPath,
    '-c:v', codec,
    '-c:a', 'aac',
    '-preset', preset,
    '-movflags', '+faststart',
    outputPath
  ]
}

/**
 * 验证渲染配置
 */
export function validateRenderConfig(config: RenderConfig): string[] {
  const errors: string[] = []

  if (!config.videoPath) {
    errors.push('视频路径不能为空')
  }
  if (!config.outputDir) {
    errors.push('输出目录不能为空')
  }

  return errors
}
