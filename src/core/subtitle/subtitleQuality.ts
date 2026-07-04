import type { SubtitleSegment } from './srtParser'

export interface QualityCheckResult {
  score: number
  warnings: string[]
  isAcceptable: boolean
}

/**
 * 检查字幕质量
 * @param segments 字幕段落
 * @param videoDurationMs 视频时长（毫秒）
 * @returns 质量检查结果
 */
export function checkSubtitleQuality(
  segments: SubtitleSegment[],
  videoDurationMs: number
): QualityCheckResult {
  const warnings: string[] = []
  let score = 100

  // 检查 1: 字幕数量是否过少
  const minSegments = Math.max(1, Math.floor(videoDurationMs / 1000 / 8))
  if (segments.length < minSegments && videoDurationMs > 10000) {
    warnings.push(`字幕条数过少（${segments.length} 条），建议重新识别`)
    score -= 30
  }

  // 检查 2: 是否有超长字幕（>10秒）
  const longSegments = segments.filter(s => (s.endMs - s.startMs) > 10000)
  if (longSegments.length > 0) {
    warnings.push(`存在 ${longSegments.length} 条超过 10 秒的字幕段`)
    score -= 20
  }

  // 检查 3: 每秒字符数是否异常
  const totalChars = segments.reduce((sum, s) => sum + s.text.length, 0)
  const durationSec = videoDurationMs / 1000
  const charsPerSecond = totalChars / durationSec
  if (charsPerSecond > 8) {
    warnings.push('字幕密度异常高，可能存在识别错误')
    score -= 25
  }

  // 检查 4: 是否有空字幕
  const emptySegments = segments.filter(s => !s.text.trim())
  if (emptySegments.length > 0) {
    warnings.push(`存在 ${emptySegments.length} 条空字幕`)
    score -= 15
  }

  // 检查 5: 字幕总字数是否过少
  if (totalChars < 10 && durationSec > 10) {
    warnings.push('字幕内容过少，可能识别不完整')
    score -= 20
  }

  // 检查 6: 是否有大量重复内容
  const uniqueTexts = new Set(segments.map(s => s.text))
  const duplicateRatio = 1 - (uniqueTexts.size / segments.length)
  if (duplicateRatio > 0.3) {
    warnings.push('字幕中存在大量重复内容')
    score -= 15
  }

  return {
    score: Math.max(0, score),
    warnings,
    isAcceptable: score >= 50
  }
}

/**
 * 获取质量等级描述
 */
export function getQualityLevel(score: number): 'good' | 'fair' | 'poor' {
  if (score >= 80) return 'good'
  if (score >= 50) return 'fair'
  return 'poor'
}
