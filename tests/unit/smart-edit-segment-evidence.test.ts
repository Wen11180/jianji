import { describe, expect, it } from 'vitest'
import { buildSmartEditSegmentEvidence } from '@shared/smart-edit-segment-evidence'
import { createDefaultAudioAnalysisResult } from '@shared/project/create-project'
import type { ProjectAudioAnalysis } from '@shared/types'

describe('smart edit segment evidence', () => {
  it('raises segment energy when climax and audience reactions overlap', () => {
    const evidence = buildSmartEditSegmentEvidence({
      segments: [
        { id: 'setup', startMs: 0, endMs: 3000, text: '先铺垫一下背景' },
        { id: 'highlight', startMs: 3000, endMs: 7000, text: '这里就是最精彩的一段' }
      ],
      audioAnalysis: audioAnalysis({
        events: [
          { kind: 'cheer', startMs: 3600, endMs: 4600, confidence: 0.9 },
          { kind: 'applause', startMs: 5000, endMs: 6400, confidence: 0.85 }
        ],
        chorusOrClimaxRanges: [
          { kind: 'climax', startMs: 3400, endMs: 6800, score: 88 }
        ],
        waveformPeaks: [
          { timeMs: 1000, min: -0.1, max: 0.18, rms: 0.1 },
          { timeMs: 4200, min: -0.5, max: 0.58, rms: 0.48 }
        ]
      })
    })

    const setup = evidence.find((item) => item.segmentId === 'setup')
    const highlight = evidence.find((item) => item.segmentId === 'highlight')

    expect(highlight?.energy).toBeGreaterThan(setup?.energy ?? 0)
    expect(highlight?.audioEvents).toEqual(['cheer', 'applause', 'climax'])
    expect(highlight?.qualitySignals).toContain('high-energy')
    expect(highlight?.reasons).toEqual(expect.arrayContaining([
      '重叠高潮音频段',
      '包含 cheer 音频事件',
      '包含 applause 音频事件'
    ]))
  })

  it('marks low-energy when most of the segment overlaps low energy ranges', () => {
    const [evidence] = buildSmartEditSegmentEvidence({
      segments: [
        { id: 'quiet', startMs: 10_000, endMs: 14_000, text: '这段声音比较平' }
      ],
      audioAnalysis: audioAnalysis({
        lowEnergyRanges: [
          { startMs: 10_200, endMs: 13_700 }
        ],
        waveformPeaks: [
          { timeMs: 11_000, min: -0.05, max: 0.08, rms: 0.04 }
        ]
      })
    })

    expect(evidence.qualitySignals).toContain('low-energy')
    expect(evidence.reasons).toContain('大部分落在低能量区间，推荐前需要确认是否冷场')
  })

  it('marks clipping risk when a waveform peak clips inside the segment', () => {
    const [evidence] = buildSmartEditSegmentEvidence({
      segments: [
        { id: 'loud', startMs: 20_000, endMs: 24_000, text: '这一段音量突然冲高' }
      ],
      audioAnalysis: audioAnalysis({
        waveformPeaks: [
          { timeMs: 21_200, min: -0.4, max: 0.99, rms: 0.72 }
        ]
      })
    })

    expect(evidence.qualitySignals).toContain('clipping-risk')
    expect(evidence.reasons).toContain('检测到疑似爆音峰值，发布前需要复听')
  })
})

function audioAnalysis(patch: Partial<ProjectAudioAnalysis>): ProjectAudioAnalysis {
  return {
    ...createDefaultAudioAnalysisResult(),
    ...patch
  }
}
