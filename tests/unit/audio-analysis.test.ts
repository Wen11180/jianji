import { describe, expect, it } from 'vitest'
import {
  buildAudioDuckingAutomation,
  buildAudioEnhancementFilter,
  buildWaveformPeaks,
  classifyAudioEvents,
  detectBeatMarkers,
  detectChorusOrClimaxRanges,
  estimateBpmFromEnergyPeaks,
  findLowEnergyRanges
} from '@shared/audio-analysis'

describe('audio analysis primitives', () => {
  it('builds a deterministic FFmpeg filter chain for normalization, denoise, and voice enhancement', () => {
    expect(buildAudioEnhancementFilter({
      normalize: true,
      targetLufs: -16,
      denoise: {
        wind: true,
        floor: true,
        voiceEnhance: true
      }
    })).toBe('loudnorm=I=-16:TP=-1.5:LRA=11,highpass=f=120,afftdn=nr=12,equalizer=f=3000:t=q:w=1:g=3,dynaudnorm=f=150:g=15')
  })

  it('detects silence and low-energy cold ranges from energy frames', () => {
    expect(findLowEnergyRanges([
      { timeMs: 0, durationMs: 500, rms: 0.04 },
      { timeMs: 500, durationMs: 500, rms: 0.05 },
      { timeMs: 1000, durationMs: 500, rms: 0.22 },
      { timeMs: 2000, durationMs: 500, rms: 0.03 },
      { timeMs: 2500, durationMs: 500, rms: 0.02 },
      { timeMs: 3000, durationMs: 500, rms: 0.03 }
    ], { thresholdRms: 0.08, minDurationMs: 900, mergeGapMs: 200 })).toEqual([
      { startMs: 0, endMs: 1000 },
      { startMs: 2000, endMs: 3500 }
    ])
  })

  it('estimates BPM from repeated energy peaks and exposes beat markers', () => {
    const frames = [
      frame(0, 0.95),
      frame(250, 0.18),
      frame(500, 0.96),
      frame(750, 0.16),
      frame(1000, 0.98),
      frame(1250, 0.2),
      frame(1500, 0.94)
    ]

    expect(estimateBpmFromEnergyPeaks(frames)).toEqual({
      bpm: 120,
      confidence: 1,
      peakTimesMs: [0, 500, 1000, 1500]
    })
    expect(detectBeatMarkers(frames, { bpm: 120, durationMs: 1600 })).toEqual([0, 500, 1000, 1500])
  })

  it('detects chorus and climax ranges from sustained loud, bright, crowd-heavy frames', () => {
    expect(detectChorusOrClimaxRanges([
      { timeMs: 0, durationMs: 1000, rms: 0.3, spectralCentroidHz: 900, crowdProbability: 0.1 },
      { timeMs: 1000, durationMs: 1000, rms: 0.78, spectralCentroidHz: 2800, crowdProbability: 0.6 },
      { timeMs: 2000, durationMs: 1000, rms: 0.82, spectralCentroidHz: 3200, crowdProbability: 0.72 },
      { timeMs: 3000, durationMs: 1000, rms: 0.76, spectralCentroidHz: 3000, crowdProbability: 0.68 },
      { timeMs: 4000, durationMs: 1000, rms: 0.28, spectralCentroidHz: 800, crowdProbability: 0.1 }
    ], { minDurationMs: 2500 })).toEqual([
      { startMs: 1000, endMs: 4000, kind: 'climax', score: 88 }
    ])
  })

  it('classifies common audio events from frame-level acoustic hints', () => {
    expect(classifyAudioEvents([
      { timeMs: 1000, durationMs: 400, rms: 0.55, spectralCentroidHz: 1600, zeroCrossingRate: 0.34, voiceProbability: 0.82, tonalEnergy: 0.7 },
      { timeMs: 2000, durationMs: 400, rms: 0.72, spectralCentroidHz: 3600, transientScore: 0.86, voiceProbability: 0.1 },
      { timeMs: 3000, durationMs: 700, rms: 0.8, spectralCentroidHz: 2200, voiceProbability: 0.74, crowdProbability: 0.9 },
      { timeMs: 4000, durationMs: 500, rms: 0.96, peak: 1, spectralCentroidHz: 180, transientScore: 0.9 },
      { timeMs: 5000, durationMs: 120, rms: 0.86, peak: 1, spectralCentroidHz: 4300, transientScore: 0.96 }
    ]).map((event) => event.kind)).toEqual(['laughter', 'applause', 'cheer', 'explosion', 'gunshot'])
  })

  it('builds waveform peaks for timeline display', () => {
    expect(buildWaveformPeaks([0, 1, -1, 0, 0.5, -0.5, 0.25, -0.25], {
      sampleRate: 1000,
      bucketMs: 4
    })).toEqual([
      { timeMs: 0, min: -1, max: 1, rms: 0.707 },
      { timeMs: 4, min: -0.5, max: 0.5, rms: 0.395 }
    ])
  })

  it('builds automatic ducking keyframes for UI preview and export settings', () => {
    expect(buildAudioDuckingAutomation([
      { startMs: 1000, endMs: 2200 },
      { startMs: 3000, endMs: 3600 }
    ], { reductionDb: -12, fadeMs: 200 })).toEqual({
      enabled: true,
      reductionDb: -12,
      fadeMs: 200,
      keyframes: [
        { timeMs: 800, gainDb: 0 },
        { timeMs: 1000, gainDb: -12 },
        { timeMs: 2200, gainDb: -12 },
        { timeMs: 2400, gainDb: 0 },
        { timeMs: 2800, gainDb: 0 },
        { timeMs: 3000, gainDb: -12 },
        { timeMs: 3600, gainDb: -12 },
        { timeMs: 3800, gainDb: 0 }
      ]
    })
  })
})

function frame(timeMs: number, rms: number) {
  return { timeMs, durationMs: 250, rms, transientScore: rms }
}
