import type { TimeRange } from '@shared/types'
import type { SceneBoundary } from '@shared/visual-analysis'

export function parseSilenceDetectOutput(output: string): TimeRange[] {
  const ranges: TimeRange[] = []
  let currentStart: number | null = null

  for (const line of output.split(/\r?\n/)) {
    const startMatch = line.match(/silence_start:\s*(-?\d+(?:\.\d+)?)/)
    if (startMatch) {
      currentStart = secondsToMs(Number(startMatch[1]))
      continue
    }

    const endMatch = line.match(/silence_end:\s*(-?\d+(?:\.\d+)?)/)
    if (endMatch && currentStart !== null) {
      ranges.push({
        startMs: currentStart,
        endMs: secondsToMs(Number(endMatch[1]))
      })
      currentStart = null
    }
  }

  return ranges
}

export function parseSceneDetectOutput(output: string): SceneBoundary[] {
  const seen = new Set<number>()
  const boundaries: SceneBoundary[] = []

  for (const line of output.split(/\r?\n/)) {
    const match = line.match(/pts_time:\s*(-?\d+(?:\.\d+)?)/)
    if (!match) {
      continue
    }

    const timeMs = secondsToMs(Number(match[1]))
    if (timeMs <= 0 || seen.has(timeMs)) {
      continue
    }

    boundaries.push({ timeMs })
    seen.add(timeMs)
  }

  return boundaries.sort((a, b) => a.timeMs - b.timeMs)
}

function secondsToMs(seconds: number): number {
  return Math.round(seconds * 1000)
}
