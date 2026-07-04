import type { CutSuggestion, TimeRange } from './types'
import type { SceneBoundary } from './visual-analysis'

export interface ClipSettings {
  silenceThresholdDb: number
  minSilenceDurationMs: number
  silenceMarginMs: number
  minClipDurationMs: number
  maxCutRatio: number
  mergeGapMs: number
}

export interface CreateClipPlanParams {
  durationMs: number
  silenceRanges: TimeRange[]
  sceneBoundaries?: SceneBoundary[]
  visualIssueRanges?: TimeRange[]
  settings: ClipSettings
}

export interface ClipPlan {
  suggestions: CutSuggestion[]
  keepSegments: TimeRange[]
  totalCutMs: number
  exceedsMaxCutRatio: boolean
}

export const defaultClipSettings: ClipSettings = {
  silenceThresholdDb: -30,
  minSilenceDurationMs: 500,
  silenceMarginMs: 200,
  minClipDurationMs: 1000,
  maxCutRatio: 0.4,
  mergeGapMs: 300
}

export function createClipPlan(params: CreateClipPlanParams): ClipPlan {
  const { durationMs, silenceRanges, sceneBoundaries = [], visualIssueRanges = [], settings } = params
  const silenceCutRanges = mergeRanges(
    mergeRanges(
      silenceRanges
        .filter((range) => range.endMs - range.startMs >= settings.minSilenceDurationMs)
        .map((range) => ({
          startMs: clamp(range.startMs, 0, durationMs),
          endMs: clamp(range.endMs, 0, durationMs)
        })),
      settings.mergeGapMs
    )
      .map((range) => trimSilenceRange(range, durationMs, settings.silenceMarginMs))
      .filter((range) => range.endMs > range.startMs),
    settings.mergeGapMs
  )
  const visualCutRanges = mergeRanges(
    visualIssueRanges
      .map((range) => ({
        startMs: clamp(range.startMs, 0, durationMs),
        endMs: clamp(range.endMs, 0, durationMs)
      }))
      .filter((range) => range.endMs > range.startMs),
    settings.mergeGapMs
  )
  const cutRanges = mergeRanges([...silenceCutRanges, ...visualCutRanges], settings.mergeGapMs)

  const silenceSuggestions = silenceCutRanges.map<CutSuggestion>((range, index) => ({
    id: `silence-${index + 1}`,
    startMs: range.startMs,
    endMs: range.endMs,
    action: 'cut',
    reason: 'silence',
    confidence: 1
  }))
  const visualSuggestions = visualCutRanges.map<CutSuggestion>((range, index) => ({
    id: `visual-${index + 1}`,
    startMs: range.startMs,
    endMs: range.endMs,
    action: 'cut',
    reason: 'visual',
    confidence: 0.8
  }))

  const keepSegments = splitRangesAtSceneBoundaries(toKeepSegments(durationMs, cutRanges), sceneBoundaries)
  const totalCutMs = cutRanges.reduce((sum, range) => sum + range.endMs - range.startMs, 0)

  return {
    suggestions: [...silenceSuggestions, ...visualSuggestions],
    keepSegments,
    totalCutMs,
    exceedsMaxCutRatio: durationMs > 0 ? totalCutMs / durationMs > settings.maxCutRatio : false
  }
}

export function toKeepSegments(durationMs: number, cutRanges: TimeRange[]): TimeRange[] {
  const keepSegments: TimeRange[] = []
  let cursor = 0

  for (const range of cutRanges) {
    if (range.startMs > cursor) {
      keepSegments.push({ startMs: cursor, endMs: range.startMs })
    }
    cursor = Math.max(cursor, range.endMs)
  }

  if (cursor < durationMs) {
    keepSegments.push({ startMs: cursor, endMs: durationMs })
  }

  return keepSegments
}

function splitRangesAtSceneBoundaries(ranges: TimeRange[], boundaries: SceneBoundary[]): TimeRange[] {
  const points = [...new Set(boundaries.map((boundary) => boundary.timeMs))]
    .filter((timeMs) => Number.isFinite(timeMs))
    .sort((a, b) => a - b)

  return ranges.flatMap((range) => {
    const innerPoints = points.filter((timeMs) => timeMs > range.startMs && timeMs < range.endMs)
    const segmentPoints = [range.startMs, ...innerPoints, range.endMs]

    return segmentPoints.slice(0, -1)
      .map((startMs, index) => ({ startMs, endMs: segmentPoints[index + 1] }))
      .filter((segment) => segment.endMs > segment.startMs)
  })
}

function trimSilenceRange(range: TimeRange, durationMs: number, marginMs: number): TimeRange {
  const startsAtBeginning = range.startMs <= 0
  const endsAtEnd = range.endMs >= durationMs

  return {
    startMs: startsAtBeginning ? 0 : clamp(range.startMs + marginMs, 0, durationMs),
    endMs: endsAtEnd
      ? clamp(range.endMs, 0, durationMs)
      : clamp(range.endMs - marginMs, 0, durationMs)
  }
}

function mergeRanges(ranges: TimeRange[], mergeGapMs: number): TimeRange[] {
  const sorted = [...ranges].sort((a, b) => a.startMs - b.startMs)
  const merged: TimeRange[] = []

  for (const range of sorted) {
    const previous = merged.at(-1)
    if (!previous || range.startMs - previous.endMs > mergeGapMs) {
      merged.push({ ...range })
      continue
    }

    previous.endMs = Math.max(previous.endMs, range.endMs)
  }

  return merged
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)))
}
