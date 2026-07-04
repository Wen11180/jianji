import type { TimeRange } from './types'

export interface AudioEnergyFrame {
  timeMs: number
  durationMs: number
  rms: number
  peak?: number
  spectralCentroidHz?: number
  zeroCrossingRate?: number
  voiceProbability?: number
  crowdProbability?: number
  tonalEnergy?: number
  transientScore?: number
}

export interface AudioEvent extends TimeRange {
  kind: 'laughter' | 'applause' | 'cheer' | 'explosion' | 'gunshot'
  confidence: number
}

export function buildAudioEnhancementFilter(options: {
  normalize?: boolean
  targetLufs?: number
  denoise?: {
    wind?: boolean
    floor?: boolean
    voiceEnhance?: boolean
  }
}): string {
  const filters: string[] = []

  if (options.normalize) {
    filters.push(`loudnorm=I=${options.targetLufs ?? -16}:TP=-1.5:LRA=11`)
  }
  if (options.denoise?.wind) {
    filters.push('highpass=f=120')
  }
  if (options.denoise?.floor) {
    filters.push('afftdn=nr=12')
  }
  if (options.denoise?.voiceEnhance) {
    filters.push('equalizer=f=3000:t=q:w=1:g=3', 'dynaudnorm=f=150:g=15')
  }

  return filters.join(',')
}

export function findLowEnergyRanges(
  frames: AudioEnergyFrame[],
  options: { thresholdRms: number; minDurationMs: number; mergeGapMs: number }
): TimeRange[] {
  const ranges: TimeRange[] = []

  for (const frame of frames) {
    if (frame.rms > options.thresholdRms) {
      continue
    }

    const startMs = frame.timeMs
    const endMs = frame.timeMs + frame.durationMs
    const previous = ranges.at(-1)
    if (previous && startMs - previous.endMs <= options.mergeGapMs) {
      previous.endMs = endMs
    } else {
      ranges.push({ startMs, endMs })
    }
  }

  return ranges.filter((range) => range.endMs - range.startMs >= options.minDurationMs)
}

export function estimateBpmFromEnergyPeaks(frames: AudioEnergyFrame[]): {
  bpm: number
  confidence: number
  peakTimesMs: number[]
} {
  const peakTimesMs = frames
    .filter((frame) => (frame.transientScore ?? frame.rms) >= 0.8)
    .map((frame) => frame.timeMs)

  if (peakTimesMs.length < 2) {
    return { bpm: 0, confidence: 0, peakTimesMs }
  }

  const intervals = peakTimesMs.slice(1).map((timeMs, index) => timeMs - peakTimesMs[index])
  const averageInterval = intervals.reduce((sum, item) => sum + item, 0) / intervals.length
  const bpm = Math.round(60_000 / averageInterval)
  const maxDeviation = Math.max(...intervals.map((item) => Math.abs(item - averageInterval)))
  const confidence = Math.max(0, Math.min(1, 1 - maxDeviation / averageInterval))

  return { bpm, confidence: round(confidence), peakTimesMs }
}

export function detectBeatMarkers(
  frames: AudioEnergyFrame[],
  options: { bpm: number; durationMs: number }
): number[] {
  if (options.bpm <= 0) {
    return []
  }

  const firstPeak = estimateBpmFromEnergyPeaks(frames).peakTimesMs[0] ?? 0
  const intervalMs = Math.round(60_000 / options.bpm)
  const markers: number[] = []
  for (let timeMs = firstPeak; timeMs <= options.durationMs; timeMs += intervalMs) {
    markers.push(timeMs)
  }
  return markers
}

export function detectChorusOrClimaxRanges(
  frames: AudioEnergyFrame[],
  options: { minDurationMs: number }
): Array<TimeRange & { kind: 'climax'; score: number }> {
  const hotRanges = findContiguousRanges(frames.filter((frame) => (
    frame.rms >= 0.7 &&
    (frame.spectralCentroidHz ?? 0) >= 2500 &&
    (frame.crowdProbability ?? 0) >= 0.5
  )))

  return hotRanges
    .filter((range) => range.endMs - range.startMs >= options.minDurationMs)
    .map((range) => ({ ...range, kind: 'climax' as const, score: 88 }))
}

export function classifyAudioEvents(frames: AudioEnergyFrame[]): AudioEvent[] {
  return frames.flatMap((frame) => {
    const kind = classifyAudioEvent(frame)
    return kind
      ? [{
          kind,
          startMs: frame.timeMs,
          endMs: frame.timeMs + frame.durationMs,
          confidence: round(Math.max(frame.rms, frame.transientScore ?? 0, frame.crowdProbability ?? 0))
        }]
      : []
  })
}

export function buildWaveformPeaks(samples: number[], options: { sampleRate: number; bucketMs: number }): Array<{
  timeMs: number
  min: number
  max: number
  rms: number
}> {
  const bucketSize = Math.max(1, Math.round(options.sampleRate * options.bucketMs / 1000))
  const buckets: Array<{ timeMs: number; min: number; max: number; rms: number }> = []

  for (let index = 0; index < samples.length; index += bucketSize) {
    const bucket = samples.slice(index, index + bucketSize)
    const squareMean = bucket.reduce((sum, sample) => sum + sample * sample, 0) / bucket.length
    buckets.push({
      timeMs: Math.round(index / options.sampleRate * 1000),
      min: Math.min(...bucket),
      max: Math.max(...bucket),
      rms: round(Math.sqrt(squareMean))
    })
  }

  return buckets
}

export function buildAudioDuckingAutomation(
  ranges: TimeRange[],
  options: { reductionDb: number; fadeMs: number }
): {
  enabled: boolean
  reductionDb: number
  fadeMs: number
  keyframes: Array<{ timeMs: number; gainDb: number }>
} {
  return {
    enabled: ranges.length > 0,
    reductionDb: options.reductionDb,
    fadeMs: options.fadeMs,
    keyframes: ranges.flatMap((range) => [
      { timeMs: Math.max(0, range.startMs - options.fadeMs), gainDb: 0 },
      { timeMs: range.startMs, gainDb: options.reductionDb },
      { timeMs: range.endMs, gainDb: options.reductionDb },
      { timeMs: range.endMs + options.fadeMs, gainDb: 0 }
    ])
  }
}

function findContiguousRanges(frames: AudioEnergyFrame[]): TimeRange[] {
  const ranges: TimeRange[] = []
  for (const frame of frames) {
    const startMs = frame.timeMs
    const endMs = frame.timeMs + frame.durationMs
    const previous = ranges.at(-1)
    if (previous && previous.endMs === startMs) {
      previous.endMs = endMs
    } else {
      ranges.push({ startMs, endMs })
    }
  }
  return ranges
}

function classifyAudioEvent(frame: AudioEnergyFrame): AudioEvent['kind'] | undefined {
  if (frame.durationMs <= 200 && (frame.peak ?? 0) >= 0.9 && (frame.spectralCentroidHz ?? 0) >= 3000 && (frame.transientScore ?? 0) >= 0.9) {
    return 'gunshot'
  }
  if ((frame.peak ?? 0) >= 0.95 && (frame.spectralCentroidHz ?? 0) <= 500 && (frame.transientScore ?? 0) >= 0.8) {
    return 'explosion'
  }
  if ((frame.crowdProbability ?? 0) >= 0.8 && (frame.voiceProbability ?? 0) >= 0.5) {
    return 'cheer'
  }
  if ((frame.voiceProbability ?? 0) >= 0.75 && (frame.zeroCrossingRate ?? 0) >= 0.3 && (frame.tonalEnergy ?? 0) >= 0.6) {
    return 'laughter'
  }
  if ((frame.transientScore ?? 0) >= 0.8 && (frame.spectralCentroidHz ?? 0) >= 3000) {
    return 'applause'
  }
  return undefined
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000
}
