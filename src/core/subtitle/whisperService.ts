import type { SubtitleSegment } from './srtParser'

export interface WhisperConfig {
  executablePath: string
  modelPath: string
  language?: string
}

export interface WhisperResult {
  success: boolean
  segments: SubtitleSegment[]
  error?: string
  quality?: QualityResult
}

export interface QualityResult {
  score: number
  warnings: string[]
  isAcceptable: boolean
}

/**
 * 构建 whisper.cpp 调用参数
 */
export function buildWhisperArgs(
  audioPath: string,
  outputPath: string,
  config: WhisperConfig
): string[] {
  const args = [
    '-m', config.modelPath,
    '-f', audioPath,
    '-l', config.language || 'zh',
    '-osrt',
    '-of', outputPath
  ]

  return args
}

/**
 * 检查模型是否为小模型（可能影响质量）
 */
export function isSmallModel(modelPath: string): boolean {
  const modelName = modelPath.toLowerCase()
  return modelName.includes('tiny') || modelName.includes('base')
}

/**
 * 获取模型警告信息
 */
export function getModelWarning(modelPath: string): string | null {
  if (isSmallModel(modelPath)) {
    return '当前模型较小，中文识别质量可能较低，建议使用 small 或 medium 模型'
  }
  return null
}
