import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { buildReleaseArtifactPaths, verifyRequiredReleaseFiles } from '../../scripts/verify-release-artifacts'

const tempDirs: string[] = []

afterEach(async () => {
  await Promise.all(tempDirs.map((dir) => rm(dir, { recursive: true, force: true })))
  tempDirs.length = 0
})

describe('release artifact verification', () => {
  it('includes whisper cpp binaries and DLLs in required packaged artifacts', async () => {
    const appDir = await createPackagedAppDir()
    const result = await verifyRequiredReleaseFiles(buildReleaseArtifactPaths(appDir))

    expect(result.checked).toEqual(expect.arrayContaining([
      expect.stringContaining('whisper-cli.exe'),
      expect.stringContaining('whisper.dll'),
      expect.stringContaining('ggml.dll'),
      expect.stringContaining('README.md')
    ]))
  })
})

async function createPackagedAppDir(): Promise<string> {
  const appDir = await mkdtemp(join(tmpdir(), 'release-artifacts-'))
  tempDirs.push(appDir)
  const files = [
    '自动剪辑工具.exe',
    'resources/resources/ffmpeg/ffmpeg.exe',
    'resources/resources/ffmpeg/ffprobe.exe',
    'resources/resources/asr/transcribe_faster_whisper.py',
    'resources/resources/whisper/whisper-cli.exe',
    'resources/resources/whisper/whisper.dll',
    'resources/resources/whisper/ggml.dll',
    'resources/resources/whisper/ggml-base.dll',
    'resources/resources/whisper/ggml-cpu.dll',
    'resources/resources/whisper/README.md'
  ]

  await Promise.all(files.map(async (file) => {
    const target = join(appDir, file)
    await mkdir(target.replace(/[\\/][^\\/]+$/u, ''), { recursive: true })
    await writeFile(target, 'artifact')
  }))
  return appDir
}
