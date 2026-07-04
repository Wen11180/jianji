import { describe, expect, it } from 'vitest'
import { evaluateBenchmarkBudget, summarizeBenchmarkSamples } from '@shared/performance-benchmark'

describe('performance benchmark summary', () => {
  it('summarizes deterministic benchmark samples', () => {
    expect(summarizeBenchmarkSamples([
      { name: 'probe', durationMs: 10 },
      { name: 'probe', durationMs: 30 },
      { name: 'probe', durationMs: 20 }
    ])).toEqual({
      sampleCount: 3,
      totalMs: 60,
      averageMs: 20,
      p95Ms: 30,
      slowest: { name: 'probe', durationMs: 30 }
    })
  })

  it('returns an empty summary without throwing', () => {
    expect(summarizeBenchmarkSamples([])).toEqual({
      sampleCount: 0,
      totalMs: 0,
      averageMs: 0,
      p95Ms: 0,
      slowest: undefined
    })
  })

  it('flags summaries that exceed average and p95 budgets', () => {
    expect(evaluateBenchmarkBudget(
      summarizeBenchmarkSamples([
        { name: 'probe', durationMs: 10 },
        { name: 'probe', durationMs: 30 },
        { name: 'probe', durationMs: 50 }
      ]),
      {
        maxAverageMs: 25,
        maxP95Ms: 45
      }
    )).toEqual({
      passed: false,
      violations: [
        { metric: 'averageMs', actualMs: 30, budgetMs: 25 },
        { metric: 'p95Ms', actualMs: 50, budgetMs: 45 }
      ]
    })
  })
})
