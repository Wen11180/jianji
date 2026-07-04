import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

const tempDirs: string[] = []

afterEach(async () => {
  await Promise.all(tempDirs.map((dir) => rm(dir, { recursive: true, force: true })))
  tempDirs.length = 0
})

describe('release blocker detection', () => {
  it('reports unsigned Windows artifacts and a missing configured icon as blockers', async () => {
    const { detectReleaseBlockers } = await importReleaseBlockers()
    const projectRoot = await createTempDir()
    const releaseDir = join(projectRoot, 'release')
    const unpackedDir = join(releaseDir, 'win-unpacked')
    await mkdir(unpackedDir, { recursive: true })
    await writeFile(join(projectRoot, 'electron-builder.yml'), [
      'productName: 自动剪辑工具',
      'win:',
      '  icon: build/icon.ico'
    ].join('\n'))
    await writeFile(join(releaseDir, '自动剪辑工具 Setup 0.1.0.exe'), 'installer')
    await writeFile(join(unpackedDir, '自动剪辑工具.exe'), 'app')

    const result = await detectReleaseBlockers({
      projectRoot,
      releaseDir,
      platform: 'win32',
      getSignatureStatus: vi.fn(async () => ({
        status: 'NotSigned',
        signer: null
      }))
    })

    expect(result.ok).toBe(false)
    expect(result.blockers.map((blocker) => blocker.id)).toEqual([
      'installer-signing',
      'packaged-exe-signing',
      'icon-file-exists'
    ])
    expect(result.checks).toEqual(expect.arrayContaining([
      expect.objectContaining({
        id: 'electron-builder-icon-config',
        status: 'passed',
        iconPath: join(projectRoot, 'build', 'icon.ico')
      }),
      expect.objectContaining({
        id: 'installer-signing',
        status: 'blocked',
        signatureStatus: 'NotSigned'
      }),
      expect.objectContaining({
        id: 'packaged-exe-signing',
        status: 'blocked',
        signatureStatus: 'NotSigned'
      })
    ]))
  })

  it('skips signing blockers off Windows while still validating icon configuration', async () => {
    const { detectReleaseBlockers } = await importReleaseBlockers()
    const projectRoot = await createTempDir()
    const releaseDir = join(projectRoot, 'release')
    const unpackedDir = join(releaseDir, 'win-unpacked')
    const iconPath = join(projectRoot, 'build', 'icon.ico')
    await mkdir(unpackedDir, { recursive: true })
    await mkdir(join(projectRoot, 'build'), { recursive: true })
    await writeFile(join(projectRoot, 'electron-builder.yml'), [
      'productName: 自动剪辑工具',
      'win:',
      '  icon: build/icon.ico'
    ].join('\n'))
    await writeFile(iconPath, 'icon')
    await writeFile(join(releaseDir, '自动剪辑工具 Setup 0.1.0.exe'), 'installer')
    await writeFile(join(unpackedDir, '自动剪辑工具.exe'), 'app')
    const getSignatureStatus = vi.fn()

    const result = await detectReleaseBlockers({
      projectRoot,
      releaseDir,
      platform: 'linux',
      getSignatureStatus
    })

    expect(result.ok).toBe(true)
    expect(result.blockers).toEqual([])
    expect(getSignatureStatus).not.toHaveBeenCalled()
    expect(result.checks).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'installer-signing', status: 'skipped' }),
      expect.objectContaining({ id: 'packaged-exe-signing', status: 'skipped' }),
      expect.objectContaining({ id: 'icon-file-exists', status: 'passed', iconPath })
    ]))
  })

  it('reports a blocker when electron-builder.yml has no icon configuration', async () => {
    const { detectReleaseBlockers } = await importReleaseBlockers()
    const projectRoot = await createTempDir()
    await writeFile(join(projectRoot, 'electron-builder.yml'), [
      'productName: 自动剪辑工具',
      'win:',
      '  target:',
      '    - nsis'
    ].join('\n'))

    const result = await detectReleaseBlockers({
      projectRoot,
      releaseDir: join(projectRoot, 'release'),
      platform: 'linux'
    })

    expect(result.ok).toBe(false)
    expect(result.blockers).toEqual([
      expect.objectContaining({
        id: 'installer-signing',
        status: 'blocked'
      }),
      expect.objectContaining({
        id: 'packaged-exe-signing',
        status: 'blocked'
      }),
      expect.objectContaining({
        id: 'electron-builder-icon-config',
        status: 'blocked'
      })
    ])
    expect(result.checks).toContainEqual(expect.objectContaining({
      id: 'icon-file-exists',
      status: 'skipped'
    }))
  })
})

async function createTempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'release-blockers-'))
  tempDirs.push(dir)
  return dir
}

async function importReleaseBlockers(): Promise<typeof import('../../scripts/release-blockers')> {
  const scriptPath = '../../scripts/release-blockers'
  return import(scriptPath)
}
