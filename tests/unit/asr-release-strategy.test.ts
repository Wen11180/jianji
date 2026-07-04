import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { buildAsrReleaseStrategy } from '../../scripts/asr-release-strategy'

const tempDirs: string[] = []

afterEach(async () => {
  await Promise.all(tempDirs.map((dir) => rm(dir, { recursive: true, force: true })))
  tempDirs.length = 0
})

describe('ASR release strategy', () => {
  it('reports bundled Whisper and faster-whisper capabilities without requiring models to exist', async () => {
    const workspaceDir = await createWorkspace()
    const packagedAppDir = await createPackagedAppDir()

    const report = await buildAsrReleaseStrategy({
      workspaceDir,
      packagedAppDir,
      generatedAt: '2026-07-03T00:00:00.000Z'
    })

    expect(report.generatedAt).toBe('2026-07-03T00:00:00.000Z')
    expect(report.package).toEqual({ name: 'auto-video-editor', version: '0.1.0' })
    expect(report.engines.whisperCpp.runtime.status).toBe('present')
    expect(report.engines.whisperCpp.runtime.files).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'whisper-cli.exe', exists: true }),
      expect.objectContaining({ name: 'whisper.dll', exists: true }),
      expect.objectContaining({ name: 'ggml.dll', exists: true })
    ]))
    expect(report.engines.whisperCpp.models.includedInPackage).toBe(false)
    expect(report.engines.whisperCpp.models.bundledModels).toEqual([])
    expect(report.engines.whisperCpp.models.requiredUserAction).toContain('ggml')

    expect(report.engines.fasterWhisper.status).toBe('script-only')
    expect(report.engines.fasterWhisper.script.exists).toBe(true)
    expect(report.engines.fasterWhisper.bundledPythonRuntime).toBe(false)
    expect(report.engines.fasterWhisper.requiredUserAction).toContain('Python')

    expect(report.blockers).toEqual(expect.arrayContaining([
      'asr-whisper-model-not-bundled',
      'asr-faster-whisper-runtime-not-bundled'
    ]))
    expect(report.releaseDecision).toBe('blocked')
  })

  it('marks Whisper models as included when a ggml model is packaged', async () => {
    const workspaceDir = await createWorkspace()
    const packagedAppDir = await createPackagedAppDir(['resources/resources/whisper/ggml-base.bin'])

    const report = await buildAsrReleaseStrategy({ workspaceDir, packagedAppDir })

    expect(report.engines.whisperCpp.models).toMatchObject({
      includedInPackage: true,
      bundledModels: ['ggml-base.bin']
    })
    expect(report.blockers).not.toContain('asr-whisper-model-not-bundled')
  })
})

async function createWorkspace(): Promise<string> {
  const workspaceDir = await mkdtemp(join(tmpdir(), 'asr-release-workspace-'))
  tempDirs.push(workspaceDir)
  await writeFile(join(workspaceDir, 'package.json'), JSON.stringify({
    name: 'auto-video-editor',
    version: '0.1.0'
  }))
  return workspaceDir
}

async function createPackagedAppDir(extraFiles: string[] = []): Promise<string> {
  const appDir = await mkdtemp(join(tmpdir(), 'asr-release-app-'))
  tempDirs.push(appDir)
  const files = [
    '自动剪辑工具.exe',
    'resources/resources/asr/transcribe_faster_whisper.py',
    'resources/resources/whisper/whisper-cli.exe',
    'resources/resources/whisper/whisper.dll',
    'resources/resources/whisper/ggml.dll',
    'resources/resources/whisper/ggml-base.dll',
    'resources/resources/whisper/ggml-cpu.dll',
    'resources/resources/whisper/README.md',
    ...extraFiles
  ]

  await Promise.all(files.map(async (file) => {
    const target = join(appDir, file)
    await mkdir(target.replace(/[\\/][^\\/]+$/u, ''), { recursive: true })
    await writeFile(target, 'artifact')
  }))
  return appDir
}
