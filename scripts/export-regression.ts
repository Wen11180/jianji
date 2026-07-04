import { mkdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { formatMissingFixtureMessage } from '../src/shared/fixture-catalog'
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

const fixtureRelativePath = 'fixtures/sample-10s.mp4'
const fixturePath = join(process.cwd(), fixtureRelativePath)
const outputDir = join(process.cwd(), 'test-results', 'export-regression')
const outputPath = join(outputDir, 'sample-2s-export.mp4')

await ensureFixtureExists(fixturePath, fixtureRelativePath)
await mkdir(outputDir, { recursive: true })

const service = new FfmpegService({
  ffmpegPath,
  ffprobePath: ffprobeStatic.path
})

await service.exportVideo(fixturePath, outputPath, [{ startMs: 0, endMs: 2_000 }], undefined, undefined, undefined, 'fast')

const exported = await service.probe(outputPath)
const duration = (exported.durationMs ?? 0) / 1000

if (duration < 1.8 || duration > 2.5) {
  throw new Error(`Export regression duration out of range: ${duration}`)
}

console.log(JSON.stringify({
  outputPath,
  duration
}, null, 2))

async function ensureFixtureExists(path: string, displayPath: string): Promise<void> {
  try {
    await stat(path)
  } catch {
    throw new Error(formatMissingFixtureMessage(displayPath))
  }
}
