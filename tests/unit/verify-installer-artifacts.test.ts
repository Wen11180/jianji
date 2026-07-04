import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { verifyInstallerArtifacts } from '../../scripts/verify-installer-artifacts'

const tempDirs: string[] = []

afterEach(async () => {
  await Promise.all(tempDirs.map((dir) => rm(dir, { recursive: true, force: true })))
  tempDirs.length = 0
})

describe('installer artifact verification', () => {
  it('reports a current NSIS installer and optional blockmap', async () => {
    const releaseDir = await createTempDir()
    await writeFile(join(releaseDir, 'win-unpacked.marker'), 'current')
    await writeFile(join(releaseDir, '自动剪辑工具 Setup 0.1.0.exe'), 'installer')
    await writeFile(join(releaseDir, '自动剪辑工具 Setup 0.1.0.exe.blockmap'), 'blockmap')

    const now = new Date()
    const result = await verifyInstallerArtifacts({
      releaseDir,
      minInstallerBytes: 1,
      minModifiedAt: new Date(now.getTime() - 60_000)
    })

    expect(result.ok).toBe(true)
    expect(result.installer.name).toBe('自动剪辑工具 Setup 0.1.0.exe')
    expect(result.blockmap?.name).toBe('自动剪辑工具 Setup 0.1.0.exe.blockmap')
    expect(result.issues).toEqual([])
  })

  it('rejects an installer older than the required build time', async () => {
    const releaseDir = await createTempDir()
    await writeFile(join(releaseDir, '自动剪辑工具 Setup 0.1.0.exe'), 'installer')

    const result = await verifyInstallerArtifacts({
      releaseDir,
      minInstallerBytes: 1,
      minModifiedAt: new Date(Date.now() + 60_000)
    })

    expect(result.ok).toBe(false)
    expect(result.issues).toContain('installer is older than the required build time')
  })
})

async function createTempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'installer-artifacts-'))
  tempDirs.push(dir)
  return dir
}
