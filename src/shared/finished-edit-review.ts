import type { ProjectAudioAnalysis, SubtitleCue } from './types'

export type FinishedEditReviewStatus = 'ready' | 'needs-review' | 'blocking'
export type FinishedEditReviewSeverity = 'warning' | 'blocking'
export type FinishedEditReviewCategory = 'packaging' | 'subtitles' | 'audio' | 'broll' | 'pacing'

export interface FinishedEditReviewIssue {
  severity: FinishedEditReviewSeverity
  category: FinishedEditReviewCategory
  message: string
}

export interface FinishedEditReviewInput {
  durationMs: number
  titleCount: number
  hasCover: boolean
  subtitlesEnabled: boolean
  subtitleCues: SubtitleCue[]
  audioAnalysis: ProjectAudioAnalysis
  brollCoverage: number
  qualityIssues: string[]
}

export interface FinishedEditReview {
  status: FinishedEditReviewStatus
  score: number
  issues: FinishedEditReviewIssue[]
}

export function reviewFinishedEdit(input: FinishedEditReviewInput): FinishedEditReview {
  const issues: FinishedEditReviewIssue[] = []

  if (input.titleCount === 0) {
    issues.push({ severity: 'blocking', category: 'packaging', message: '缺少标题建议' })
  }

  if (!input.hasCover) {
    issues.push({ severity: 'blocking', category: 'packaging', message: '缺少封面候选' })
  }

  if (input.durationMs > 90_000) {
    issues.push({ severity: 'warning', category: 'pacing', message: '成片超过 90 秒，短视频发布前建议再压缩' })
  }

  if (input.subtitlesEnabled && input.subtitleCues.length === 0) {
    issues.push({ severity: 'blocking', category: 'subtitles', message: '已开启字幕但没有可导出的字幕' })
  } else {
    for (const message of subtitleStructureMessages(input.subtitleCues)) {
      issues.push({ severity: 'blocking', category: 'subtitles', message })
    }
  }

  if (input.subtitleCues.some((cue) => subtitleCharsPerSecond(cue) > 9)) {
    issues.push({ severity: 'warning', category: 'subtitles', message: '字幕阅读速度过快' })
  }

  if (input.audioAnalysis.waveformPeaks.some((peak) => peak.max >= 0.98 || peak.min <= -0.98)) {
    issues.push({ severity: 'blocking', category: 'audio', message: '检测到疑似爆音峰值' })
  }

  if (input.audioAnalysis.lowEnergyRanges.some((range) => range.endMs - range.startMs > 5_000)) {
    issues.push({ severity: 'warning', category: 'audio', message: '存在超过 5 秒的低能量/静音区间' })
  }

  if (input.brollCoverage < 0.35) {
    issues.push({ severity: 'warning', category: 'broll', message: 'B-roll 覆盖不足' })
  }

  for (const issue of input.qualityIssues) {
    issues.push({ severity: 'warning', category: 'pacing', message: issue })
  }

  const blockingCount = issues.filter((issue) => issue.severity === 'blocking').length
  const warningCount = issues.length - blockingCount

  return {
    status: blockingCount > 0 ? 'blocking' : warningCount > 0 ? 'needs-review' : 'ready',
    score: Math.max(0, 100 - blockingCount * 25 - warningCount * 8),
    issues
  }
}

function subtitleCharsPerSecond(cue: SubtitleCue): number {
  const durationSeconds = Math.max(0.1, (cue.endMs - cue.startMs) / 1000)
  return cue.text.trim().length / durationSeconds
}

function subtitleStructureMessages(cues: SubtitleCue[]): string[] {
  const messages: string[] = []

  if (cues.some((cue) => cue.text.trim().length === 0)) {
    messages.push('字幕包含空文本 cue')
  }

  if (cues.some((cue) => cue.endMs <= cue.startMs)) {
    messages.push('字幕时间码无效')
  }

  const orderedCues = [...cues].sort((a, b) => a.startMs - b.startMs)
  if (orderedCues.some((cue, index) => index > 0 && cue.startMs < orderedCues[index - 1].endMs)) {
    messages.push('字幕时间码重叠')
  }

  return messages
}
