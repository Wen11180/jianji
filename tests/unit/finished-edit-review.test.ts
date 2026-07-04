import { describe, expect, it } from 'vitest'
import { reviewFinishedEdit } from '@shared/finished-edit-review'
import { createDefaultAudioAnalysisResult } from '@shared/project/create-project'

describe('finished edit review', () => {
  it('marks a polished edit as ready when delivery signals are complete', () => {
    const review = reviewFinishedEdit({
      durationMs: 42_000,
      titleCount: 2,
      hasCover: true,
      subtitlesEnabled: true,
      subtitleCues: [
        { id: 'cue-1', startMs: 0, endMs: 3000, text: '先说结论，这版可以直接发布。' },
        { id: 'cue-2', startMs: 3600, endMs: 7000, text: '字幕速度正常，声音也稳定。' }
      ],
      audioAnalysis: {
        ...createDefaultAudioAnalysisResult(),
        waveformPeaks: [{ timeMs: 1000, min: -0.4, max: 0.5, rms: 0.3 }]
      },
      brollCoverage: 0.55,
      qualityIssues: []
    })

    expect(review).toEqual({
      status: 'ready',
      score: 100,
      issues: []
    })
  })

  it('blocks publishing when required packaging or subtitle output is missing', () => {
    const review = reviewFinishedEdit({
      durationMs: 40_000,
      titleCount: 0,
      hasCover: false,
      subtitlesEnabled: true,
      subtitleCues: [],
      audioAnalysis: createDefaultAudioAnalysisResult(),
      brollCoverage: 0.6,
      qualityIssues: []
    })

    expect(review.status).toBe('blocking')
    expect(review.issues).toContainEqual({
      severity: 'blocking',
      category: 'packaging',
      message: '缺少标题建议'
    })
    expect(review.issues).toContainEqual({
      severity: 'blocking',
      category: 'subtitles',
      message: '已开启字幕但没有可导出的字幕'
    })
  })

  it('blocks publishing on clipped audio while preserving other professional review warnings', () => {
    const review = reviewFinishedEdit({
      durationMs: 95_000,
      titleCount: 1,
      hasCover: true,
      subtitlesEnabled: true,
      subtitleCues: [
        { id: 'cue-1', startMs: 0, endMs: 2000, text: '这是一条非常非常长的字幕会让观众在两秒内完全来不及读完' }
      ],
      audioAnalysis: {
        ...createDefaultAudioAnalysisResult(),
        waveformPeaks: [{ timeMs: 1000, min: -1, max: 0.99, rms: 0.8 }]
      },
      brollCoverage: 0.1,
      qualityIssues: ['节奏波动过大']
    })

    expect(review.status).toBe('blocking')
    expect(review.issues).toContainEqual({
      severity: 'blocking',
      category: 'audio',
      message: '检测到疑似爆音峰值'
    })
    expect(review.issues.map((issue) => issue.message)).toEqual([
      '成片超过 90 秒，短视频发布前建议再压缩',
      '字幕阅读速度过快',
      '检测到疑似爆音峰值',
      'B-roll 覆盖不足',
      '节奏波动过大'
    ])
  })

  it('blocks subtitle cue structural errors before export', () => {
    const review = reviewFinishedEdit({
      durationMs: 40_000,
      titleCount: 1,
      hasCover: true,
      subtitlesEnabled: true,
      subtitleCues: [
        { id: 'cue-1', startMs: 0, endMs: 2000, text: '   ' },
        { id: 'cue-2', startMs: 2400, endMs: 2400, text: '时间码不能倒挂。' },
        { id: 'cue-3', startMs: 3000, endMs: 5000, text: '这一句还没结束。' },
        { id: 'cue-4', startMs: 4500, endMs: 6200, text: '下一句已经重叠进来。' }
      ],
      audioAnalysis: createDefaultAudioAnalysisResult(),
      brollCoverage: 0.6,
      qualityIssues: []
    })

    expect(review.status).toBe('blocking')
    expect(review.issues).toContainEqual({
      severity: 'blocking',
      category: 'subtitles',
      message: '字幕包含空文本 cue'
    })
    expect(review.issues).toContainEqual({
      severity: 'blocking',
      category: 'subtitles',
      message: '字幕时间码无效'
    })
    expect(review.issues).toContainEqual({
      severity: 'blocking',
      category: 'subtitles',
      message: '字幕时间码重叠'
    })
  })

  it('flags long low-energy ranges for human review', () => {
    const review = reviewFinishedEdit({
      durationMs: 40_000,
      titleCount: 1,
      hasCover: true,
      subtitlesEnabled: true,
      subtitleCues: [{ id: 'cue-1', startMs: 0, endMs: 3000, text: '这一版需要检查静音段。' }],
      audioAnalysis: {
        ...createDefaultAudioAnalysisResult(),
        lowEnergyRanges: [{ startMs: 12_000, endMs: 18_500 }]
      },
      brollCoverage: 0.6,
      qualityIssues: []
    })

    expect(review.status).toBe('needs-review')
    expect(review.issues).toContainEqual({
      severity: 'warning',
      category: 'audio',
      message: '存在超过 5 秒的低能量/静音区间'
    })
  })
})
