import type { SubtitleSegment } from '../subtitle/srtParser'
import { formatTime } from '../subtitle/srtParser'

export interface ClipSuggestion {
  id: string
  startTime: string
  endTime: string
  startMs: number
  endMs: number
  title: string
  reason: string
  subtitleSegments: SubtitleSegment[]
}

export interface SuggestionConfig {
  minClipDurationMs?: number
  maxClipDurationMs?: number
  targetClipCount?: number
}

const DEFAULT_CONFIG: SuggestionConfig = {
  minClipDurationMs: 5000,
  maxClipDurationMs: 15000,
  targetClipCount: 4
}

/**
 * 根据字幕生成剪辑建议
 */
export function generateClipSuggestions(
  segments: SubtitleSegment[],
  videoDurationMs: number,
  config: SuggestionConfig = {}
): ClipSuggestion[] {
  const { minClipDurationMs, maxClipDurationMs, targetClipCount } = { ...DEFAULT_CONFIG, ...config }

  if (segments.length === 0) return []

  const suggestions: ClipSuggestion[] = []
  const durationSec = videoDurationMs / 1000

  // 根据视频时长调整目标片段数
  let adjustedTargetCount = targetClipCount!
  if (durationSec <= 15) {
    adjustedTargetCount = 1
  } else if (durationSec <= 45) {
    adjustedTargetCount = Math.min(4, Math.max(2, Math.floor(durationSec / 12)))
  } else if (durationSec <= 120) {
    adjustedTargetCount = Math.min(6, Math.max(3, Math.floor(durationSec / 20)))
  }

  // 计算每个片段的理想时长
  const idealClipDuration = Math.min(maxClipDurationMs!, videoDurationMs / adjustedTargetCount)

  let currentStartMs = 0
  let clipIndex = 0

  while (currentStartMs < videoDurationMs && clipIndex < adjustedTargetCount) {
    const targetEndMs = Math.min(currentStartMs + idealClipDuration, videoDurationMs)

    // 找到这个时间范围内的字幕
    const rangeSegments = segments.filter(
      s => s.startMs >= currentStartMs && s.startMs < targetEndMs
    )

    if (rangeSegments.length > 0) {
      const clipStartMs = rangeSegments[0].startMs
      const clipEndMs = Math.min(rangeSegments[rangeSegments.length - 1].endMs, targetEndMs)
      const clipDuration = clipEndMs - clipStartMs

      if (clipDuration >= minClipDurationMs!) {
        // 生成标题：取第一句字幕的前 20 个字
        const firstText = rangeSegments[0].text
        const title = firstText.length > 20 ? firstText.substring(0, 20) + '...' : firstText

        // 生成理由
        const reason = generateReason(clipIndex, clipDuration)

        suggestions.push({
          id: `suggestion-${clipIndex + 1}`,
          startTime: formatTime(clipStartMs),
          endTime: formatTime(clipEndMs),
          startMs: clipStartMs,
          endMs: clipEndMs,
          title,
          reason,
          subtitleSegments: rangeSegments
        })

        clipIndex++
      }
    }

    currentStartMs = targetEndMs
  }

  return suggestions
}

/**
 * 生成推荐理由
 */
function generateReason(index: number, durationMs: number): string {
  const reasons = [
    '信息密度高，适合短视频传播',
    '内容完整，适合单独发布',
    '适合作为口播视频开头',
    '时间长度适合短视频平台',
    '话题切入自然，可作为独立片段'
  ]

  // 根据片段特征选择理由
  if (durationMs < 8000) {
    return '片段精炼，适合快节奏短视频'
  } else if (durationMs > 12000) {
    return '内容详实，适合深度讲解'
  }

  return reasons[index % reasons.length]
}
