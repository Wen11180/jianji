import { describe, expect, it } from 'vitest'
import { createClipPlan, defaultClipSettings } from '@shared/clip-advisor'

describe('clip advisor', () => {
  it('cuts only silence long enough after preserving margins', () => {
    const plan = createClipPlan({
      durationMs: 10_000,
      silenceRanges: [
        { startMs: 1000, endMs: 1400 },
        { startMs: 3000, endMs: 5000 }
      ],
      settings: defaultClipSettings
    })

    expect(plan.suggestions).toEqual([
      {
        id: 'silence-1',
        startMs: 3200,
        endMs: 4800,
        action: 'cut',
        reason: 'silence',
        confidence: 1
      }
    ])
    expect(plan.keepSegments).toEqual([
      { startMs: 0, endMs: 3200 },
      { startMs: 4800, endMs: 10_000 }
    ])
  })

  it('merges nearby cut ranges and clamps project bounds', () => {
    const plan = createClipPlan({
      durationMs: 6000,
      silenceRanges: [
        { startMs: 0, endMs: 1200 },
        { startMs: 1300, endMs: 2400 },
        { startMs: 5000, endMs: 6000 }
      ],
      settings: defaultClipSettings
    })

    expect(plan.suggestions.map((item) => [item.startMs, item.endMs])).toEqual([
      [0, 2200],
      [5200, 6000]
    ])
  })

  it('flags plans that exceed the maximum cut ratio', () => {
    const plan = createClipPlan({
      durationMs: 10_000,
      silenceRanges: [{ startMs: 0, endMs: 9000 }],
      settings: defaultClipSettings
    })

    expect(plan.totalCutMs).toBe(8800)
    expect(plan.exceedsMaxCutRatio).toBe(true)
  })

  it('splits kept segments at detected scene boundaries', () => {
    const plan = createClipPlan({
      durationMs: 10_000,
      silenceRanges: [{ startMs: 3000, endMs: 5000 }],
      sceneBoundaries: [{ timeMs: 1200 }, { timeMs: 7000 }],
      settings: defaultClipSettings
    })

    expect(plan.keepSegments).toEqual([
      { startMs: 0, endMs: 1200 },
      { startMs: 1200, endMs: 3200 },
      { startMs: 4800, endMs: 7000 },
      { startMs: 7000, endMs: 10_000 }
    ])
  })

  it('cuts visual quality issue ranges alongside silence', () => {
    const plan = createClipPlan({
      durationMs: 10_000,
      silenceRanges: [{ startMs: 6000, endMs: 7000 }],
      visualIssueRanges: [{ startMs: 2000, endMs: 3500 }],
      settings: defaultClipSettings
    })

    expect(plan.suggestions).toEqual([
      {
        id: 'silence-1',
        startMs: 6200,
        endMs: 6800,
        action: 'cut',
        reason: 'silence',
        confidence: 1
      },
      {
        id: 'visual-1',
        startMs: 2000,
        endMs: 3500,
        action: 'cut',
        reason: 'visual',
        confidence: 0.8
      }
    ])
    expect(plan.keepSegments).toEqual([
      { startMs: 0, endMs: 2000 },
      { startMs: 3500, endMs: 6200 },
      { startMs: 6800, endMs: 10_000 }
    ])
  })
})
