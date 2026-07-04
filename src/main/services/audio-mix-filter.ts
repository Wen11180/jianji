import type { TimelineAudioExportSegment } from '@shared/timeline-composition'
import type { TimeRange } from '@shared/types'

export interface AudioMixFilter {
  inputArgs: string[]
  filterComplex: string
  outputLabel: string
}

const DUCKING_VOLUME_RATIO = 0.35

export function buildAudioMixFilter(segments: TimelineAudioExportSegment[]): AudioMixFilter {
  const inputArgs = segments.flatMap((segment) => ['-i', segment.inputPath])
  const filters = segments.map((segment, index) => {
    const inputIndex = index + 1
    const label = `a${index}`
    const delayMs = Math.max(0, Math.round(segment.timelineStartMs))

    return `[${inputIndex}:a]${[
      `atrim=start=${formatSeconds(segment.startMs)}:end=${formatSeconds(segment.endMs)}`,
      'asetpts=PTS-STARTPTS',
      buildVolumeFilter(segment),
      `adelay=${delayMs}|${delayMs}`
    ].join(',')}[${label}]`
  })

  const mixedInputs = ['[0:a]', ...segments.map((_, index) => `[a${index}]`)].join('')
  filters.push(`${mixedInputs}amix=inputs=${segments.length + 1}:duration=first:dropout_transition=0[aout]`)

  return {
    inputArgs,
    filterComplex: filters.join(';'),
    outputLabel: '[aout]'
  }
}

function buildVolumeFilter(segment: TimelineAudioExportSegment): string {
  const baseVolume = segment.volume ?? 1
  const localDuckingWindows = getLocalDuckingWindows(segment)

  if (localDuckingWindows.length === 0) {
    return `volume=${formatNumber(baseVolume)}`
  }

  const condition = localDuckingWindows
    .map((window) => `between(t,${formatSeconds(window.startMs)},${formatSeconds(window.endMs)})`)
    .join('+')
  const duckedVolume = baseVolume * DUCKING_VOLUME_RATIO

  return `volume='if(${condition},${formatNumber(duckedVolume)},${formatNumber(baseVolume)})':eval=frame`
}

function getLocalDuckingWindows(segment: TimelineAudioExportSegment): TimeRange[] {
  const durationMs = Math.max(0, segment.endMs - segment.startMs)

  return (segment.duckingWindows ?? []).flatMap((window) => {
    const startMs = Math.max(0, window.startMs - segment.timelineStartMs)
    const endMs = Math.min(durationMs, window.endMs - segment.timelineStartMs)

    return endMs > startMs ? [{ startMs, endMs }] : []
  })
}

function formatSeconds(ms: number): string {
  return formatNumber(ms / 1000)
}

function formatNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(6)))
}
