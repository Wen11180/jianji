export interface BenchmarkSample {
  name: string
  durationMs: number
}

export interface BenchmarkSummary {
  sampleCount: number
  totalMs: number
  averageMs: number
  p95Ms: number
  slowest?: BenchmarkSample
}

export interface BenchmarkBudget {
  maxAverageMs?: number
  maxP95Ms?: number
}

export interface BenchmarkBudgetViolation {
  metric: 'averageMs' | 'p95Ms'
  actualMs: number
  budgetMs: number
}

export interface BenchmarkBudgetResult {
  passed: boolean
  violations: BenchmarkBudgetViolation[]
}

export function summarizeBenchmarkSamples(samples: BenchmarkSample[]): BenchmarkSummary {
  if (samples.length === 0) {
    return {
      sampleCount: 0,
      totalMs: 0,
      averageMs: 0,
      p95Ms: 0,
      slowest: undefined
    }
  }

  const sortedDurations = samples.map((sample) => sample.durationMs).sort((left, right) => left - right)
  const totalMs = sortedDurations.reduce((sum, duration) => sum + duration, 0)
  const p95Index = Math.max(0, Math.ceil(sortedDurations.length * 0.95) - 1)

  return {
    sampleCount: samples.length,
    totalMs,
    averageMs: totalMs / samples.length,
    p95Ms: sortedDurations[p95Index],
    slowest: samples.reduce((slowest, sample) => sample.durationMs > slowest.durationMs ? sample : slowest, samples[0])
  }
}

export function evaluateBenchmarkBudget(summary: BenchmarkSummary, budget: BenchmarkBudget): BenchmarkBudgetResult {
  const violations: BenchmarkBudgetViolation[] = []

  if (budget.maxAverageMs !== undefined && summary.averageMs > budget.maxAverageMs) {
    violations.push({
      metric: 'averageMs',
      actualMs: summary.averageMs,
      budgetMs: budget.maxAverageMs
    })
  }

  if (budget.maxP95Ms !== undefined && summary.p95Ms > budget.maxP95Ms) {
    violations.push({
      metric: 'p95Ms',
      actualMs: summary.p95Ms,
      budgetMs: budget.maxP95Ms
    })
  }

  return {
    passed: violations.length === 0,
    violations
  }
}
