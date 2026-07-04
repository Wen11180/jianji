import type {
  ProjectAudioAnalysis,
  ProjectAudioEventKind,
  TimeRange
} from './types'

export type SmartEditSegmentQualitySignal = 'high-energy' | 'low-energy' | 'clipping-risk'

export interface SmartEditEvidenceSegment extends TimeRange {
  id: string
  text?: string
}

export interface SmartEditSegmentEvidence {
  segmentId: string
  energy: number
  audioEvents: string[]
  qualitySignals: SmartEditSegmentQualitySignal[]
  reasons: string[]
}

export interface SmartEditSegmentEvidenceInput {
  segments: SmartEditEvidenceSegment[]
  audioAnalysis: Pick<
    ProjectAudioAnalysis,
    'lowEnergyRanges' | 'events' | 'chorusOrClimaxRanges' | 'waveformPeaks'
  >
}

export function buildSmartEditSegmentEvidence(input: SmartEditSegmentEvidenceInput): SmartEditSegmentEvidence[] {
  return input.segments.map((segment) => {
    const durationMs = Math.max(1, segment.endMs - segment.startMs)
    const lowEnergyOverlapMs = overlapTotal(segment, input.audioAnalysis.lowEnergyRanges)
    const lowEnergyRatio = lowEnergyOverlapMs / durationMs
    const segmentPeaks = input.audioAnalysis.waveformPeaks.filter((peak) => (
      peak.timeMs >= segment.startMs && peak.timeMs < segment.endMs
    ))
    const averageRms = average(segmentPeaks.map((peak) => peak.rms))
    const overlappingEvents = input.audioAnalysis.events.filter((event) => overlaps(segment, event))
    const overlappingChorusOrClimax = input.audioAnalysis.chorusOrClimaxRanges.filter((range) => overlaps(segment, range))
    const audioEvents = [
      ...overlappingEvents.map((event) => event.kind),
      ...overlappingChorusOrClimax.map((range) => range.kind)
    ]
    const qualitySignals: SmartEditSegmentQualitySignal[] = []
    const reasons: string[] = []

    if (overlappingChorusOrClimax.some((range) => range.kind === 'climax')) {
      qualitySignals.push('high-energy')
      reasons.push('重叠高潮音频段')
    } else if (overlappingChorusOrClimax.some((range) => range.kind === 'chorus')) {
      qualitySignals.push('high-energy')
      reasons.push('重叠副歌音频段')
    }

    for (const kind of orderedAudienceEvents(overlappingEvents.map((event) => event.kind))) {
      qualitySignals.push('high-energy')
      reasons.push(`包含 ${kind} 音频事件`)
    }

    if (lowEnergyRatio >= 0.5) {
      qualitySignals.push('low-energy')
      reasons.push('大部分落在低能量区间，推荐前需要确认是否冷场')
    }

    if (segmentPeaks.some((peak) => peak.max >= 0.98 || peak.min <= -0.98)) {
      qualitySignals.push('clipping-risk')
      reasons.push('检测到疑似爆音峰值，发布前需要复听')
    }

    return {
      segmentId: segment.id,
      energy: round(clamp(
        averageRms
        + strongestClimaxBoost(overlappingChorusOrClimax)
        + audienceEventBoost(overlappingEvents)
        - (lowEnergyRatio >= 0.5 ? 0.2 : 0),
        0,
        1
      ), 2),
      audioEvents,
      qualitySignals: unique(qualitySignals),
      reasons: unique(reasons)
    }
  })
}

function overlapTotal(segment: TimeRange, ranges: TimeRange[]): number {
  return ranges.reduce((sum, range) => sum + overlapMs(segment, range), 0)
}

function overlapMs(left: TimeRange, right: TimeRange): number {
  return Math.max(0, Math.min(left.endMs, right.endMs) - Math.max(left.startMs, right.startMs))
}

function overlaps(left: TimeRange, right: TimeRange): boolean {
  return overlapMs(left, right) > 0
}

function strongestClimaxBoost(ranges: SmartEditSegmentEvidenceInput['audioAnalysis']['chorusOrClimaxRanges']): number {
  return ranges.reduce((strongest, range) => Math.max(strongest, (range.score / 100) * (range.kind === 'climax' ? 0.35 : 0.22)), 0)
}

function audienceEventBoost(events: SmartEditSegmentEvidenceInput['audioAnalysis']['events']): number {
  return Math.min(0.28, events.reduce((sum, event) => {
    if (event.kind === 'cheer' || event.kind === 'applause') {
      return sum + event.confidence * 0.14
    }

    return sum + event.confidence * 0.08
  }, 0))
}

function orderedAudienceEvents(events: ProjectAudioEventKind[]): ProjectAudioEventKind[] {
  return events.filter((event) => event === 'cheer' || event === 'applause')
}

function average(values: number[]): number {
  if (values.length === 0) {
    return 0
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length
}

function unique<T>(values: T[]): T[] {
  return Array.from(new Set(values))
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}
