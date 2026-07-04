import { mkdir, stat } from 'node:fs/promises'
import { performance } from 'node:perf_hooks'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { defaultClipSettings } from '../src/shared/clip-advisor'
import {
  evaluateBenchmarkBudget,
  summarizeBenchmarkSamples,
  type BenchmarkBudget,
  type BenchmarkSample
} from '../src/shared/performance-benchmark'
import { formatMissingFixtureMessage, testFixtureCatalog } from '../src/shared/fixture-catalog'
import { FfmpegService } from '../src/main/services/ffmpeg-service'

const require = createRequire(import.meta.url)
const ffmpegPath = require('ffmpeg-static') as string | null
const ffprobeStatic = require('ffprobe-static') as { path?: string }

if (!ffmpegPath) {
  throw new Error('ffmpeg-static did not provide an executable path')
}

if (!ffprobeStatic.path) {
  throw new Error('ffprobe-static did not provide an executable path')
}

const samples: BenchmarkSample[] = []
const benchmarkBudget: BenchmarkBudget = {
  maxAverageMs: 2_000,
  maxP95Ms: 5_000
}
const fixturePaths = new Map<string, string>()

for (const fixture of testFixtureCatalog) {
  const absolutePath = join(process.cwd(), fixture.path)
  try {
    await stat(absolutePath)
  } catch {
    throw new Error(formatMissingFixtureMessage(fixture.path))
  }
  fixturePaths.set(fixture.id, absolutePath)
}

const service = new FfmpegService({
  ffmpegPath,
  ffprobePath: ffprobeStatic.path
})
const videoPath = fixturePaths.get('sample-10s-video')
const audioPath = fixturePaths.get('sample-10s-audio')

if (!videoPath || !audioPath) {
  throw new Error('Benchmark fixture catalog must include sample-10s-video and sample-10s-audio')
}

const outputDir = join(process.cwd(), 'test-results', 'benchmarks')
await mkdir(outputDir, { recursive: true })

await service.probe(videoPath)

await measure('probe:sample-10s-video', () => service.probe(videoPath))
await measure('probe:sample-10s-audio', () => service.probe(audioPath))
await measure('silence-detect:sample-10s-video', () => service.detectSilence(videoPath, defaultClipSettings))
await measure('scene-detect:sample-10s-video', () => service.detectSceneBoundaries(videoPath, { threshold: 0.35 }))
await measure('export:sample-2s-clip', () => service.exportVideo(
  videoPath,
  join(outputDir, 'sample-2s-benchmark.mp4'),
  [{ startMs: 0, endMs: 2_000 }],
  undefined,
  undefined,
  undefined,
  'veryfast'
))

const summary = summarizeBenchmarkSamples(samples)
const budgetResult = evaluateBenchmarkBudget(summary, benchmarkBudget)

console.log(JSON.stringify({
  summary,
  budget: benchmarkBudget,
  budgetResult,
  samples
}, null, 2))

if (!budgetResult.passed) {
  console.error(`Benchmark budget exceeded: ${budgetResult.violations.map((violation) => (
    `${violation.metric} ${violation.actualMs}ms > ${violation.budgetMs}ms`
  )).join(', ')}`)
  process.exitCode = 1
}

async function measure(name: string, task: () => Promise<unknown>): Promise<void> {
  const startedAt = performance.now()
  await task()
  samples.push({
    name,
    durationMs: Math.round((performance.now() - startedAt) * 100) / 100
  })
}
