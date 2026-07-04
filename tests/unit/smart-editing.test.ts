import { describe, expect, it } from 'vitest'
import {
  buildNarrativeArc,
  buildPacingPlan,
  compareRoughCutPlans,
  listSmartEditModePresets,
  matchBrollForSegment,
  scoreFinishedVideo,
  scoreHighlights,
  selectCoverFrame,
  suggestTitles
} from '@shared/smart-editing'

describe('smart editing primitives', () => {
  it('scores highlight moments with mode-specific evidence', () => {
    const scores = scoreHighlights(sampleSegments, 'product-demo')

    expect(scores[0]).toMatchObject({
      segmentId: 'demo',
      label: '高光',
      score: expect.any(Number)
    })
    expect(scores[0].score).toBeGreaterThan(80)
    expect(scores[0].reasons).toContain('商品信息清晰')
  })

  it('builds a narrative arc around hook, setup, build, climax, and resolution beats', () => {
    expect(buildNarrativeArc(sampleSegments).map((item) => ({
      role: item.role,
      segmentId: item.segmentId
    }))).toEqual([
      { role: 'hook', segmentId: 'hook' },
      { role: 'setup', segmentId: 'setup' },
      { role: 'build', segmentId: 'demo' },
      { role: 'climax', segmentId: 'result' },
      { role: 'resolution', segmentId: 'ending' }
    ])
  })

  it('suggests titles and selects a cover frame from high-quality visual evidence', () => {
    expect(suggestTitles({
      topic: '露营收纳箱',
      mode: 'product-demo',
      highlightTexts: ['一秒展开', '后备箱更整齐']
    })[0]).toBe('露营收纳箱：一秒展开')

    expect(selectCoverFrame([
      { timeMs: 1000, faceConfidence: 0.2, productConfidence: 0.3, textConfidence: 0.1, sharpness: 0.5, brightness: 0.6 },
      { timeMs: 2500, faceConfidence: 0.7, productConfidence: 0.9, textConfidence: 0.8, sharpness: 0.92, brightness: 0.55 },
      { timeMs: 4200, faceConfidence: 0.9, productConfidence: 0.2, textConfidence: 0.2, sharpness: 0.4, brightness: 0.5 }
    ])).toMatchObject({ timeMs: 2500, score: 91 })
  })

  it('matches B-roll by visual labels and transcript keywords', () => {
    const matches = matchBrollForSegment(
      { id: 'main', startMs: 0, endMs: 5000, transcript: '这家咖啡店适合下午探店，甜品也很稳', visualLabels: ['host'], energy: 0.5 },
      [
        { id: 'street', startMs: 0, endMs: 3000, visualLabels: ['road', 'sign'], transcript: '门头路牌' },
        { id: 'cafe', startMs: 0, endMs: 3000, visualLabels: ['coffee', 'dessert', 'store'], transcript: '咖啡甜品环境' }
      ],
      'local-shop'
    )

    expect(matches[0]).toMatchObject({
      brollId: 'cafe',
      score: expect.any(Number),
      reasons: expect.arrayContaining(['命中模式关键词'])
    })
  })

  it('does not match B-roll from source-side mode keywords without candidate evidence', () => {
    const matches = matchBrollForSegment(
      { id: 'main', startMs: 0, endMs: 5000, transcript: '这个产品最惊喜的地方来了', visualLabels: ['product', 'feature'] },
      [
        { id: 'family', startMs: 0, endMs: 3000, transcript: 'family holiday' }
      ],
      'product-demo'
    )

    expect(matches).toEqual([])
  })

  it('compares rough-cut plans and controls pacing by mode', () => {
    const plans = compareRoughCutPlans(sampleSegments, ['vlog', 'product-demo', 'sports'])

    expect(plans[0]).toMatchObject({
      mode: 'product-demo',
      segmentIds: ['hook', 'demo', 'result', 'ending']
    })
    expect(plans[0].score).toBeGreaterThan(plans[1].score)

    expect(buildPacingPlan(sampleSegments.slice(0, 2), 'live-slice').map((item) => ({
      segmentId: item.segmentId,
      targetDurationMs: item.targetDurationMs,
      speed: item.speed
    }))).toEqual([
      { segmentId: 'hook', targetDurationMs: 3500, speed: 1.14 },
      { segmentId: 'setup', targetDurationMs: 3500, speed: 1.43 }
    ])
  })

  it('scores finished video quality with concrete issue messages', () => {
    expect(scoreFinishedVideo({
      durationMs: 42_000,
      selectedSegmentCount: 5,
      averageHighlightScore: 82,
      narrativeComplete: true,
      hasTitle: true,
      hasCover: true,
      brollCoverage: 0.55,
      pacingVariance: 0.18
    })).toEqual({
      score: 88,
      grade: 'A',
      issues: []
    })

    expect(scoreFinishedVideo({
      durationMs: 95_000,
      selectedSegmentCount: 2,
      averageHighlightScore: 48,
      narrativeComplete: false,
      hasTitle: false,
      hasCover: false,
      brollCoverage: 0.1,
      pacingVariance: 0.62
    }).issues).toEqual([
      '成片时长偏长',
      '高光强度不足',
      '叙事结构不完整',
      '缺少标题',
      '缺少封面',
      'B-roll 覆盖不足',
      '节奏波动过大'
    ])
  })

  it('ships the requested smart-editing mode presets', () => {
    expect(listSmartEditModePresets().map((preset) => preset.id)).toEqual([
      'vlog',
      'travel',
      'product-demo',
      'live-slice',
      'game-highlight',
      'course-slice',
      'podcast',
      'local-shop',
      'sports'
    ])
  })
})

const sampleSegments = [
  { id: 'hook', startMs: 0, endMs: 4000, transcript: '这个露营收纳箱最惊喜的点来了', visualLabels: ['host', 'product'], energy: 0.72, motion: 0.4, productConfidence: 0.72 },
  { id: 'setup', startMs: 4000, endMs: 9000, transcript: '普通箱子在后备箱里很占空间', visualLabels: ['car', 'storage'], energy: 0.42, motion: 0.2, productConfidence: 0.35 },
  { id: 'demo', startMs: 9000, endMs: 15_000, transcript: '一秒展开，杯架和隔层都能直接用', visualLabels: ['product', 'hands', 'feature'], energy: 0.86, motion: 0.58, productConfidence: 0.94 },
  { id: 'result', startMs: 15_000, endMs: 21_000, transcript: '收完之后后备箱立刻整齐很多', visualLabels: ['product', 'car', 'before-after'], energy: 0.92, motion: 0.65, productConfidence: 0.9, audioEvents: ['cheer'] },
  { id: 'ending', startMs: 21_000, endMs: 25_000, transcript: '适合周末露营和日常车载收纳', visualLabels: ['product', 'outdoor'], energy: 0.58, motion: 0.25, productConfidence: 0.82 }
]
