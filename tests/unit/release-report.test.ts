import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { buildReleaseReport } from '../../scripts/release-report'

const tempDirs: string[] = []

afterEach(async () => {
  await Promise.all(tempDirs.map((dir) => rm(dir, { recursive: true, force: true })))
  tempDirs.length = 0
})

describe('release report', () => {
  it('summarizes package metadata, packaged app, installer, signing, and blockers', async () => {
    const workspaceDir = await createTempDir()
    await writeFile(join(workspaceDir, 'package.json'), JSON.stringify({
      name: 'auto-video-editor',
      version: '0.1.0'
    }))
    await mkdir(join(workspaceDir, 'release', 'win-unpacked'), { recursive: true })
    await writeFile(join(workspaceDir, 'release', 'win-unpacked', '自动剪辑工具.exe'), 'app')
    await writeFile(join(workspaceDir, 'release', '自动剪辑工具 Setup 0.1.0.exe'), 'installer')

    const report = await buildReleaseReport({ workspaceDir })

    expect(report.package).toEqual({ name: 'auto-video-editor', version: '0.1.0' })
    expect(report.packagedApp.exists).toBe(true)
    expect(report.installer.exists).toBe(true)
    expect(report.signing.status).toMatch(/unknown|not-signed|signed/)
    expect(report.releaseBlockers.ok).toBe(false)
    expect(report.releaseBlockers.blockers.map((blocker) => blocker.id)).toEqual(expect.arrayContaining([
      'installer-signing',
      'packaged-exe-signing',
      'electron-builder-icon-config'
    ]))
    expect(report.asrReleaseStrategy.releaseDecision).toBe('blocked')
    expect(report.asrReleaseStrategy.blockers).toEqual(expect.arrayContaining([
      'asr-whisper-cpp-runtime-incomplete',
      'asr-whisper-model-not-bundled',
      'asr-faster-whisper-runtime-not-bundled'
    ]))
    expect(report.knownBlockers).toEqual(expect.arrayContaining([
      'windows-code-signing',
      'final-app-icon',
      'asr-model-delivery-strategy'
    ]))
  })

  it('removes the final icon blocker when the configured icon exists', async () => {
    const workspaceDir = await createTempDir()
    await writeFile(join(workspaceDir, 'package.json'), JSON.stringify({
      name: 'auto-video-editor',
      version: '0.1.0'
    }))
    await mkdir(join(workspaceDir, 'build'), { recursive: true })
    await mkdir(join(workspaceDir, 'release', 'win-unpacked'), { recursive: true })
    await writeFile(join(workspaceDir, 'electron-builder.yml'), [
      'appId: com.local.auto-video-editor',
      'productName: 自动剪辑工具',
      'win:',
      '  icon: build/icon.ico',
      '  target:',
      '    - nsis'
    ].join('\n'))
    await writeFile(join(workspaceDir, 'build', 'icon.ico'), 'icon')
    await writeFile(join(workspaceDir, 'release', 'win-unpacked', '自动剪辑工具.exe'), 'app')
    await writeFile(join(workspaceDir, 'release', '自动剪辑工具 Setup 0.1.0.exe'), 'installer')

    const report = await buildReleaseReport({ workspaceDir })

    expect(report.releaseBlockers.checks).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'electron-builder-icon-config', status: 'passed' }),
      expect.objectContaining({ id: 'icon-file-exists', status: 'passed' })
    ]))
    expect(report.knownBlockers).not.toContain('final-app-icon')
  })
})

async function createTempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'release-report-'))
  tempDirs.push(dir)
  return dir
}
