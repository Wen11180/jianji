import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { buildReleaseManifest, writeReleaseManifest } from '../../scripts/release-manifest'

const tempDirs: string[] = []

afterEach(async () => {
  await Promise.all(tempDirs.map((dir) => rm(dir, { recursive: true, force: true })))
  tempDirs.length = 0
})

describe('release manifest', () => {
  it('records checksums, file stats, and package version metadata for release artifacts', async () => {
    const workspaceDir = await createReleaseWorkspace()

    const manifest = await buildReleaseManifest({
      workspaceDir,
      generatedAt: new Date('2026-07-03T01:02:03.000Z')
    })

    expect(manifest.generatedAt).toBe('2026-07-03T01:02:03.000Z')
    expect(manifest.package).toEqual({
      name: 'auto-video-editor',
      version: '0.1.0'
    })
    expect(manifest.artifacts.installer).toMatchObject({
      name: '自动剪辑工具 Setup 0.1.0.exe',
      sha256: sha256('installer-bytes'),
      size: Buffer.byteLength('installer-bytes')
    })
    expect(manifest.artifacts.blockmap).toMatchObject({
      name: '自动剪辑工具 Setup 0.1.0.exe.blockmap',
      sha256: sha256('blockmap-bytes'),
      size: Buffer.byteLength('blockmap-bytes')
    })
    expect(manifest.artifacts.winUnpackedExe).toMatchObject({
      name: '自动剪辑工具.exe',
      sha256: sha256('app-bytes'),
      size: Buffer.byteLength('app-bytes')
    })
    expect(manifest.artifacts.installer.path).toContain(join('release', '自动剪辑工具 Setup 0.1.0.exe'))
    expect(manifest.artifacts.blockmap.mtime).toMatch(/^\d{4}-\d{2}-\d{2}T/)
    expect(manifest.artifacts.winUnpackedExe.path).toContain(join('release', 'win-unpacked', '自动剪辑工具.exe'))
  })

  it('writes the manifest JSON when an output path is provided', async () => {
    const workspaceDir = await createReleaseWorkspace()
    const outPath = join(workspaceDir, 'release', 'release-manifest.json')

    const manifest = await writeReleaseManifest({
      workspaceDir,
      outPath,
      generatedAt: new Date('2026-07-03T04:05:06.000Z')
    })

    const written = JSON.parse(await readFile(outPath, 'utf8'))
    expect(written).toEqual(manifest)
    expect(written.generatedAt).toBe('2026-07-03T04:05:06.000Z')
  })
})

async function createReleaseWorkspace(): Promise<string> {
  const workspaceDir = await mkdtemp(join(tmpdir(), 'release-manifest-'))
  tempDirs.push(workspaceDir)
  await writeFile(join(workspaceDir, 'package.json'), JSON.stringify({
    name: 'auto-video-editor',
    version: '0.1.0'
  }))
  await mkdir(join(workspaceDir, 'release', 'win-unpacked'), { recursive: true })
  await writeFile(join(workspaceDir, 'release', '自动剪辑工具 Setup 0.1.0.exe'), 'installer-bytes')
  await writeFile(join(workspaceDir, 'release', '自动剪辑工具 Setup 0.1.0.exe.blockmap'), 'blockmap-bytes')
  await writeFile(join(workspaceDir, 'release', 'win-unpacked', '自动剪辑工具.exe'), 'app-bytes')

  return workspaceDir
}

function sha256(content: string): string {
  return createHash('sha256').update(content).digest('hex')
}
